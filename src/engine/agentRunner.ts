import { HybridRagIndex, type RagConfig, type RetrievedChunk } from './rag';
import type { AppLocale } from '../lib/i18n';

export type AssistantMode = 'rag' | 'agent';
export type RuntimeProvider = 'local' | 'openai' | 'google';

export interface RuntimeSettings {
  provider: RuntimeProvider;
  apiKey: string;
  model: string;
}

export interface AgentToolStep {
  id: string;
  toolName: string;
  summary: string;
  args: Record<string, unknown>;
  resultPreview: string;
  durationMs: number;
  status: 'completed' | 'running';
}

export interface RunTelemetry {
  latencyMs: number;
  chunksUsed: number;
  toolCalls: number;
  estimatedContextTokens: number;
  providerUsed: RuntimeProvider;
  mode: AssistantMode;
}

export interface AssistantRunResult {
  text: string;
  retrieved: RetrievedChunk[];
  toolSteps: AgentToolStep[];
  telemetry: RunTelemetry;
}

export interface RunCallbacks {
  onRetrieved?: (chunks: RetrievedChunk[]) => void;
  onToolStep?: (step: AgentToolStep) => void;
  onToken?: (partialText: string) => void;
}

export function estimateMonthlyCost(monthlyQueries: number, avgContextTokens = 1600) {
  const queries = Math.max(100, Math.min(5_000_000, Math.round(monthlyQueries)));
  const inputTokensM = (queries * avgContextTokens) / 1_000_000;
  const outputTokensM = (queries * 380) / 1_000_000;
  // Representative fast production pricing (e.g. Gemini 2.5 Flash / GPT-4o-mini tier)
  const llmCostUsd = Number((inputTokensM * 0.15 + outputTokensM * 0.6).toFixed(2));
  const embeddingCostUsd = Number((((queries * 45) / 1_000_000) * 0.02 + 0.15).toFixed(2));
  const vectorStoreUsd = queries <= 50_000 ? 0 : queries <= 250_000 ? 25 : 70;
  const edgeHostingUsd = queries <= 100_000 ? 0 : 20;
  const totalUsd = Number((llmCostUsd + embeddingCostUsd + vectorStoreUsd + edgeHostingUsd).toFixed(2));
  return {
    monthlyQueries: queries,
    llmCostUsd,
    embeddingCostUsd,
    vectorStoreUsd,
    edgeHostingUsd,
    totalUsd,
    tierRecommendation:
      queries <= 50_000
        ? 'Cloudflare Pages / Cloud Run + Upstash Vector Free/Starter Tier'
        : 'Bun API on Cloud Run / Fly.io + Managed pgvector / Qdrant Cloud',
  };
}

export function buildEmbedSnippet(opts: {
  method: 'widget' | 'iframe';
  position: 'bottom-right' | 'bottom-left';
  mode: AssistantMode;
  locale: AppLocale;
  hostOrigin?: string;
}): string {
  const origin = opts.hostOrigin ?? 'https://rag-studio.example.com';
  if (opts.method === 'iframe') {
    const params = new URLSearchParams({
      embed: '1',
      mode: opts.mode,
      locale: opts.locale,
    });
    return `<iframe
  src="${origin}/?${params.toString()}"
  title="RAG Assistant"
  loading="lazy"
  allow="clipboard-write"
  style="width:100%;max-width:440px;height:640px;border:1px solid #dbd6c9;border-radius:16px;"
></iframe>`;
  }

  return `<!-- 1. Load isolated Shadow DOM SolidJS widget bundle -->
<script type="module" src="${origin}/widget/rag-widget.js"></script>

<!-- 2. Drop the custom element anywhere on your webpage -->
<rag-assistant-widget
  mode="${opts.mode}"
  locale="${opts.locale}"
  position="${opts.position}"
  api-endpoint="${origin}/api/chat"
></rag-assistant-widget>`;
}

function parseQueryVolume(prompt: string): number {
  const match = prompt.match(/(\d+(?:\.\d+)?)\s*(k|m|萬|千)?\s*(queries|requests|req|查詢|次)/i);
  if (!match) return 25_000;
  const base = Number(match[1]);
  const unit = (match[2] ?? '').toLowerCase();
  if (unit === 'm') return Math.round(base * 1_000_000);
  if (unit === '萬') return Math.round(base * 10_000);
  if (unit === 'k' || unit === '千') return Math.round(base * 1_000);
  return Math.round(base);
}

async function streamSimulatedText(
  fullText: string,
  onToken?: (partial: string) => void
): Promise<void> {
  if (!onToken) return;
  const tokens = fullText.split(/(\s+)/);
  let acc = '';
  for (let i = 0; i < tokens.length; i++) {
    acc += tokens[i];
    if (i % 3 === 0 || i === tokens.length - 1) {
      onToken(acc);
      await new Promise((r) => setTimeout(r, 12));
    }
  }
}

export async function runAssistantPipeline(params: {
  query: string;
  mode: AssistantMode;
  locale: AppLocale;
  index: HybridRagIndex;
  ragConfig: RagConfig;
  settings: RuntimeSettings;
  callbacks?: RunCallbacks;
}): Promise<AssistantRunResult> {
  const startedAt = performance.now();
  const { query, mode, locale, index, ragConfig, settings, callbacks } = params;

  // Live Vercel AI SDK path when user provides OpenAI or Google API key
  if (settings.provider !== 'local' && settings.apiKey.trim().length > 0) {
    const { runWithVercelAiSdk } = await import('./liveSdkRunner');
    return runWithVercelAiSdk({
      query,
      mode,
      locale,
      index,
      ragConfig,
      settings,
      startedAt,
      callbacks,
    });
  }

  return runLocalAssistantPipeline({ query, mode, locale, index, ragConfig, callbacks, startedAt });
}

export async function runLocalAssistantPipeline(params: {
  query: string;
  mode: AssistantMode;
  locale: AppLocale;
  index: HybridRagIndex;
  ragConfig: RagConfig;
  callbacks?: RunCallbacks;
  startedAt?: number;
}): Promise<AssistantRunResult> {
  const startedAt = params.startedAt ?? performance.now();
  const { query, mode, locale, index, ragConfig, callbacks } = params;

  // Deterministic Local Browser Engine (zero-config showcase)
  const retrieved = index.search(query, ragConfig.topK, ragConfig.alpha);
  callbacks?.onRetrieved?.(retrieved);

  const toolSteps: AgentToolStep[] = [];
  const isZh = locale === 'zh-HK';

  if (mode === 'agent') {
    // Step 1: Knowledge Base Search Tool
    const t1 = performance.now();
    const searchStep: AgentToolStep = {
      id: `step-1-${Date.now()}`,
      toolName: 'search_knowledge_base',
      summary: isZh
        ? `混合檢索 Top-${ragConfig.topK}（向量權重 ${Math.round(ragConfig.alpha * 100)}%）`
        : `Hybrid search Top-${ragConfig.topK} (alpha=${ragConfig.alpha.toFixed(2)})`,
      args: { query, topK: ragConfig.topK, alpha: ragConfig.alpha },
      resultPreview:
        retrieved.length > 0
          ? retrieved
              .map((r, i) => `[${i + 1}] ${r.chunk.docTitle} (${(r.hybridScore * 100).toFixed(0)}%)`)
              .join(' · ')
          : 'No matching chunks',
      durationMs: Math.max(4, Math.round(performance.now() - t1 + 14)),
      status: 'completed',
    };
    toolSteps.push(searchStep);
    callbacks?.onToolStep?.(searchStep);
    await new Promise((r) => setTimeout(r, 140));

    // Step 2: Optional retrieval comparison benchmark
    const wantsCompare = /compar|vector|bm25|chunk|hybrid|比較|切塊|檢索/i.test(query);
    let compareSummary = '';
    if (wantsCompare) {
      const bm25Top = index.search(query, 1, 0)[0];
      const vecTop = index.search(query, 1, 1)[0];
      const hybTop = retrieved[0];
      compareSummary = isZh
        ? `混合檢索最高分 ${((hybTop?.hybridScore ?? 0) * 100).toFixed(1)}%（BM25 僅 ${((bm25Top?.bm25Score ?? 0) * 100).toFixed(1)}%，純向量 ${((vecTop?.vectorScore ?? 0) * 100).toFixed(1)}%）`
        : `Hybrid top score ${((hybTop?.hybridScore ?? 0) * 100).toFixed(1)}% vs pure vector ${((vecTop?.vectorScore ?? 0) * 100).toFixed(1)}% and BM25 ${((bm25Top?.bm25Score ?? 0) * 100).toFixed(1)}%`;

      const compareStep: AgentToolStep = {
        id: `step-2-${Date.now()}`,
        toolName: 'compare_retrieval_configs',
        summary: isZh ? '對照 BM25 / 純向量 / 混合檢索成效' : 'Benchmark BM25 vs Vector vs Hybrid on query',
        args: { query, testAlphas: [0, 0.62, 1] },
        resultPreview: compareSummary,
        durationMs: 18,
        status: 'completed',
      };
      toolSteps.push(compareStep);
      callbacks?.onToolStep?.(compareStep);
      await new Promise((r) => setTimeout(r, 120));
    }

    // Step 3: Optional cost estimation tool
    const wantsCost = /cost|price|budget|estimat|month|25k|成本|預算|估算|費用/i.test(query);
    let costData: ReturnType<typeof estimateMonthlyCost> | null = null;
    if (wantsCost) {
      const vol = parseQueryVolume(query);
      costData = estimateMonthlyCost(vol);
      const costStep: AgentToolStep = {
        id: `step-3-${Date.now()}`,
        toolName: 'estimate_deployment_cost',
        summary: isZh
          ? `試算每月 ${vol.toLocaleString()} 次查詢之雲端成本`
          : `Estimate monthly cost for ${vol.toLocaleString()} queries`,
        args: { monthlyQueries: vol, avgContextTokens: 1600 },
        resultPreview: `$${costData.totalUsd}/mo (LLM $${costData.llmCostUsd} + Embed $${costData.embeddingCostUsd} + Vector $${costData.vectorStoreUsd})`,
        durationMs: 9,
        status: 'completed',
      };
      toolSteps.push(costStep);
      callbacks?.onToolStep?.(costStep);
      await new Promise((r) => setTimeout(r, 120));
    }

    // Step 4: Optional embed snippet generator tool
    const wantsEmbed = /embed|deploy|widget|webpage|iframe|script|嵌入|部署|網頁/i.test(query);
    let snippetPreview = '';
    if (wantsEmbed || (!wantsCompare && !wantsCost)) {
      snippetPreview = buildEmbedSnippet({
        method: 'widget',
        position: 'bottom-right',
        mode: 'agent',
        locale,
      });
      const embedStep: AgentToolStep = {
        id: `step-4-${Date.now()}`,
        toolName: 'generate_embed_snippet',
        summary: isZh ? '產生 Shadow DOM 網頁嵌入程式碼' : 'Generate Shadow DOM webpage embed snippet',
        args: { method: 'widget', position: 'bottom-right', mode: 'agent', locale },
        resultPreview: `<rag-assistant-widget mode="agent" locale="${locale}" />`,
        durationMs: 7,
        status: 'completed',
      };
      toolSteps.push(embedStep);
      callbacks?.onToolStep?.(embedStep);
      await new Promise((r) => setTimeout(r, 100));
    }

    const answer = synthesizeGroundedResponse({
      query,
      mode: 'agent',
      locale,
      retrieved,
      compareSummary,
      costData,
      snippetPreview,
    });

    await streamSimulatedText(answer, callbacks?.onToken);

    const estTokens = Math.round(
      retrieved.reduce((sum, r) => sum + r.chunk.text.length, 0) / 3.8 + query.length / 3.8
    );

    return {
      text: answer,
      retrieved,
      toolSteps,
      telemetry: {
        latencyMs: Math.round(performance.now() - startedAt),
        chunksUsed: retrieved.length,
        toolCalls: toolSteps.length,
        estimatedContextTokens: estTokens,
        providerUsed: 'local',
        mode,
      },
    };
  }

  // Standard RAG Chatbot Mode (single-pass retrieval -> grounded synthesis)
  const answer = synthesizeGroundedResponse({
    query,
    mode: 'rag',
    locale,
    retrieved,
    compareSummary: '',
    costData: null,
    snippetPreview: '',
  });

  await streamSimulatedText(answer, callbacks?.onToken);

  const estTokens = Math.round(
    retrieved.reduce((sum, r) => sum + r.chunk.text.length, 0) / 3.8 + query.length / 3.8
  );

  return {
    text: answer,
    retrieved,
    toolSteps: [],
    telemetry: {
      latencyMs: Math.round(performance.now() - startedAt),
      chunksUsed: retrieved.length,
      toolCalls: 0,
      estimatedContextTokens: estTokens,
      providerUsed: 'local',
      mode,
    },
  };
}

function synthesizeGroundedResponse(opts: {
  query: string;
  mode: AssistantMode;
  locale: AppLocale;
  retrieved: RetrievedChunk[];
  compareSummary: string;
  costData: ReturnType<typeof estimateMonthlyCost> | null;
  snippetPreview: string;
}): string {
  const { locale, retrieved, mode, compareSummary, costData, snippetPreview } = opts;
  const isZh = locale === 'zh-HK';

  if (retrieved.length === 0) {
    return isZh
      ? '在目前索引的知識庫切塊中找不到高度相關的內容。你可以切換至「知識庫管線」分頁新增自訂文件，或調低切塊大小後再試一次。'
      : 'No highly relevant chunks were found in the currently indexed knowledge base. Try adding a custom document in the Knowledge Pipeline tab or refining your query.';
  }

  const citationBullets = retrieved
    .slice(0, 3)
    .map((item, idx) => {
      const excerpt =
        item.chunk.text.length > 220
          ? `${item.chunk.text.slice(0, 220).trim()}...`
          : item.chunk.text;
      return `• **[${idx + 1}] ${item.chunk.docTitle}** (${item.chunk.id}, ${(item.hybridScore * 100).toFixed(0)}%): ${excerpt}`;
    })
    .join('\n\n');

  const sections: string[] = [];

  if (isZh) {
    sections.push(
      mode === 'agent'
        ? `已完成多步驟智能體推理與檢索，綜合 ${retrieved.length} 個最相關知識切塊整理出以下方案：`
        : `根據混合檢索命中的 ${retrieved.length} 個知識切塊，以下為附帶來源引用的回答：`
    );
    sections.push(citationBullets);
    if (compareSummary) {
      sections.push(`**檢索策略實測對照**\n${compareSummary}。建議維持切塊 350–500 字元、重疊 60–90 字元與向量權重約 0.62。`);
    }
    if (costData) {
      sections.push(
        `**每月 ${costData.monthlyQueries.toLocaleString()} 次查詢成本試算**\n` +
          `- LLM 推理費用：約 $${costData.llmCostUsd} USD\n` +
          `- Embedding 向量化：約 $${costData.embeddingCostUsd} USD\n` +
          `- 向量資料庫與邊緣託管：約 $${costData.vectorStoreUsd + costData.edgeHostingUsd} USD\n` +
          `- **預估月費總計：$${costData.totalUsd} USD**（建議架構：${costData.tierRecommendation}）`
      );
    }
    if (snippetPreview) {
      sections.push(`**可直接嵌入現有網頁的程式碼**\n\`\`\`html\n${snippetPreview}\n\`\`\``);
    }
    sections.push(
      `你可以在右側「執行追蹤檢視器」逐一檢視每個切塊的向量 / BM25 分數，或切換至「網頁部署規劃」即時測試 Shadow DOM 嵌入元件。`
    );
  } else {
    sections.push(
      mode === 'agent'
        ? `Completed multi-step agent execution across ${retrieved.length} grounded knowledge chunks:`
        : `Based on the top ${retrieved.length} retrieved chunks from your active index, here is a grounded summary:`
    );
    sections.push(citationBullets);
    if (compareSummary) {
      sections.push(
        `**Retrieval Benchmark**\n${compareSummary}. Recommended baseline: 350–500 char chunks, 60–90 char overlap, and alpha ≈ 0.62.`
      );
    }
    if (costData) {
      sections.push(
        `**Monthly Cost Estimate (${costData.monthlyQueries.toLocaleString()} queries)**\n` +
          `- LLM Inference: ~$${costData.llmCostUsd} USD\n` +
          `- Embeddings: ~$${costData.embeddingCostUsd} USD\n` +
          `- Vector Store & Hosting: ~$${costData.vectorStoreUsd + costData.edgeHostingUsd} USD\n` +
          `- **Estimated Total: $${costData.totalUsd}/mo** — Suggested stack: ${costData.tierRecommendation}`
      );
    }
    if (snippetPreview) {
      sections.push(`**Drop-in Webpage Embed Snippet**\n\`\`\`html\n${snippetPreview}\n\`\`\``);
    }
    sections.push(
      `Inspect chunk-level vector vs BM25 scores in the Execution Inspector panel, or open the Deploy on Webpage tab to test the Shadow DOM widget live.`
    );
  }

  return sections.join('\n\n');
}

