import { HybridRagIndex, type RagConfig, type RetrievedChunk } from './rag';
import type { AppLocale } from '../lib/i18n';
import {
  buildEmbedSnippet,
  estimateMonthlyCost,
  type AgentToolStep,
  type AssistantMode,
  type AssistantRunResult,
  type RunCallbacks,
  type RuntimeSettings,
} from './agentRunner';

export async function runWithVercelAiSdk(opts: {
  query: string;
  mode: AssistantMode;
  locale: AppLocale;
  index: HybridRagIndex;
  ragConfig: RagConfig;
  settings: RuntimeSettings;
  startedAt: number;
  callbacks?: RunCallbacks;
}): Promise<AssistantRunResult> {
  const { query, mode, locale, index, ragConfig, settings, startedAt, callbacks } = opts;

  const [{ streamText, tool, stepCountIs }, { z }] = await Promise.all([
    import('ai'),
    import('zod'),
  ]);

  let model;
  if (settings.provider === 'openai') {
    const { createOpenAI } = await import('@ai-sdk/openai');
    model = createOpenAI({ apiKey: settings.apiKey })(settings.model || 'gpt-4o-mini');
  } else {
    const { createGoogleGenerativeAI } = await import('@ai-sdk/google');
    model = createGoogleGenerativeAI({ apiKey: settings.apiKey })(
      settings.model || 'gemini-2.5-flash'
    );
  }

  let retrieved: RetrievedChunk[] = index.search(query, ragConfig.topK, ragConfig.alpha);
  callbacks?.onRetrieved?.(retrieved);
  const toolSteps: AgentToolStep[] = [];

  const contextBlock = retrieved
    .map((r, i) => `[${i + 1}] (${r.chunk.id} — ${r.chunk.docTitle}): ${r.chunk.text}`)
    .join('\n\n');

  const localeInstruction =
    locale === 'zh-HK'
      ? 'Respond in clear Traditional Chinese (Hong Kong) and cite retrieved chunks with [1], [2], etc.'
      : 'Respond in clear, concise English and cite retrieved chunks with [1], [2], etc.';

  const systemPrompt =
    mode === 'agent'
      ? `You are RAG Studio Agent. Use the provided tools when helpful to search the knowledge base, estimate monthly deployment costs, or generate embed snippets. ${localeInstruction}`
      : `You are RAG Studio Assistant. Answer strictly grounded in the retrieved context below. ${localeInstruction}\n\nRetrieved Context:\n${contextBlock}`;

  const tools =
    mode === 'agent'
      ? {
          search_knowledge_base: tool({
            description:
              'Search the local hybrid BM25 + vector knowledge base for architecture, deployment, or agent documentation.',
            inputSchema: z.object({
              searchQuery: z.string().describe('Focused search query'),
            }),
            execute: async ({ searchQuery }) => {
              const t0 = performance.now();
              const hits = index.search(searchQuery, ragConfig.topK, ragConfig.alpha);
              retrieved = hits;
              callbacks?.onRetrieved?.(hits);
              const step: AgentToolStep = {
                id: `sdk-search-${Date.now()}`,
                toolName: 'search_knowledge_base',
                summary: `Searched "${searchQuery}"`,
                args: { searchQuery },
                resultPreview: `${hits.length} chunks matched`,
                durationMs: Math.max(2, Math.round(performance.now() - t0)),
                status: 'completed',
              };
              toolSteps.push(step);
              callbacks?.onToolStep?.(step);
              return hits.map((h, i) => ({
                citation: `[${i + 1}]`,
                id: h.chunk.id,
                title: h.chunk.docTitle,
                score: Number(h.hybridScore.toFixed(3)),
                text: h.chunk.text,
              }));
            },
          }),
          estimate_deployment_cost: tool({
            description:
              'Estimate monthly infrastructure and LLM token cost for a given monthly query volume.',
            inputSchema: z.object({
              monthlyQueries: z.number().min(100).max(5000000),
            }),
            execute: async ({ monthlyQueries }) => {
              const t0 = performance.now();
              const est = estimateMonthlyCost(monthlyQueries);
              const step: AgentToolStep = {
                id: `sdk-cost-${Date.now()}`,
                toolName: 'estimate_deployment_cost',
                summary: `Estimated cost for ${monthlyQueries.toLocaleString()} queries/mo`,
                args: { monthlyQueries },
                resultPreview: `$${est.totalUsd}/mo`,
                durationMs: Math.max(1, Math.round(performance.now() - t0)),
                status: 'completed',
              };
              toolSteps.push(step);
              callbacks?.onToolStep?.(step);
              return est;
            },
          }),
          generate_embed_snippet: tool({
            description:
              'Generate ready-to-paste HTML embed snippet for Web Component or iframe deployment.',
            inputSchema: z.object({
              method: z.enum(['widget', 'iframe']),
              position: z.enum(['bottom-right', 'bottom-left']).default('bottom-right'),
            }),
            execute: async ({ method, position }) => {
              const t0 = performance.now();
              const snippet = buildEmbedSnippet({ method, position, mode: 'agent', locale });
              const step: AgentToolStep = {
                id: `sdk-embed-${Date.now()}`,
                toolName: 'generate_embed_snippet',
                summary: `Generated ${method} embed snippet`,
                args: { method, position },
                resultPreview: `${method} snippet (${snippet.length} chars)`,
                durationMs: Math.max(1, Math.round(performance.now() - t0)),
                status: 'completed',
              };
              toolSteps.push(step);
              callbacks?.onToolStep?.(step);
              return { snippet };
            },
          }),
        }
      : undefined;

  const result = streamText({
    model,
    system: systemPrompt,
    prompt: query,
    tools,
    stopWhen: stepCountIs(4),
  });

  let fullText = '';
  for await (const delta of result.textStream) {
    fullText += delta;
    callbacks?.onToken?.(fullText);
  }

  const estTokens = Math.round(
    retrieved.reduce((sum, r) => sum + r.chunk.text.length, 0) / 3.8 + query.length / 3.8
  );

  return {
    text: fullText,
    retrieved,
    toolSteps,
    telemetry: {
      latencyMs: Math.round(performance.now() - startedAt),
      chunksUsed: retrieved.length,
      toolCalls: toolSteps.length,
      estimatedContextTokens: estTokens,
      providerUsed: settings.provider,
      mode,
    },
  };
}
