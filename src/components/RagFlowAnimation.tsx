import { createEffect, createMemo, createSignal, For, onCleanup, Show } from 'solid-js';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  ArrowRight,
  Sparkles,
  Bot,
  Layers,
} from 'lucide-solid';
import { css } from 'styled-system/css';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { SegmentedControl } from './ui/ArkControls';
import { currentLocale, t } from '../lib/i18n';
import type { AssistantMode } from '../engine/agentRunner';
import type { HybridRagIndex, RagConfig } from '../engine/rag';

interface StageSpec {
  id: string;
  stepNum: number;
  label: string;
  shortTag: string;
  tone: 'accent' | 'vector' | 'agent' | 'neutral';
  headline: string;
  summary: string;
  whyItMatters: string;
  payloadTitle: string;
  payload: string;
}

export function RagFlowAnimation(props: {
  index: () => HybridRagIndex;
  ragConfig: () => RagConfig;
  onJumpToWorkbench: () => void;
}) {
  const [flowMode, setFlowMode] = createSignal<AssistantMode>('rag');
  const [activeStage, setActiveStage] = createSignal(0);
  const [isPlaying, setIsPlaying] = createSignal(true);
  const [speed, setSpeed] = createSignal<number>(1);

  const isZh = () => currentLocale() === 'zh-HK';

  const stages = createMemo<StageSpec[]>(() => {
    const cfg = props.ragConfig();
    const totalChunks = props.index().chunks.length;
    const alphaPct = Math.round(cfg.alpha * 100);
    const bm25Pct = 100 - alphaPct;

    if (flowMode() === 'rag') {
      if (isZh()) {
        return [
          {
            id: 'rag-query',
            stepNum: 1,
            label: '使用者提問',
            shortTag: 'INPUT',
            tone: 'neutral',
            headline: '1. 接收使用者自然語言提問',
            summary:
              '使用者透過獨立網站或嵌入式 <rag-assistant-widget> 發送問題，系統保留目前 Paraglide 語系（zh-HK）與檢索參數。',
            whyItMatters:
              '明確的輸入邊界讓同一套 RAG 管線可無縫服務獨立網頁、Shadow DOM 元件與 iframe 嵌入。',
            payloadTitle: 'Incoming Query Event',
            payload: `{\n  "query": "如何把 RAG 聊天機械人嵌入現有網站並建議切塊大小？",\n  "locale": "zh-HK",\n  "topK": ${cfg.topK},\n  "alpha": ${cfg.alpha.toFixed(2)}\n}`,
          },
          {
            id: 'rag-tokenize',
            stepNum: 2,
            label: '分詞與向量化',
            shortTag: 'EMBED',
            tone: 'vector',
            headline: '2. 雙語分詞與查詢向量編碼',
            summary:
              '查詢同時拆解為英文技術詞與中文二元詞組（CJK bigrams），並轉換為查詢向量以比對知識庫中的 ' +
              `${totalChunks} 個有效切塊。`,
            whyItMatters:
              '中英雙語分詞確保「混合檢索」、「Shadow DOM」與專有名詞都不會因語系差異而漏檢。',
            payloadTitle: 'Query Representation',
            payload: `tokens: ["rag", "嵌入", "現有", "網站", "切塊", "大小"]\nvector_preview: [0.418, -0.192, 0.774, 0.085, ...]\nactive_index: ${totalChunks} chunks (${cfg.chunkSize} ch / ${cfg.chunkOverlap} overlap)`,
          },
          {
            id: 'rag-dual',
            stepNum: 3,
            label: '雙路混合檢索',
            shortTag: 'HYBRID',
            tone: 'accent',
            headline: '3. 平行執行向量餘弦與 BM25 關鍵字檢索',
            summary:
              '查詢同時流向兩條檢索分支：上方「向量餘弦」捕捉語意相近段落；下方「BM25」精準匹配專有名詞與設定參數。',
            whyItMatters:
              '純向量容易漏掉 API 名稱與錯誤代碼，純關鍵字不懂同義詞；雙路平行檢索兼顧召回率與精準度。',
            payloadTitle: 'Parallel Branch Scores',
            payload: `Vector Cosine (${alphaPct}% weight):\n  doc-webpage-embed#c1   → 0.74\n  doc-rag-architecture#c2 → 0.68\n\nBM25 Lexical (${bm25Pct}% weight):\n  doc-webpage-embed#c1   → 1.00\n  doc-rag-architecture#c2 → 0.81`,
          },
          {
            id: 'rag-fusion',
            stepNum: 4,
            label: '融合排序 Top-K',
            shortTag: 'RERANK',
            tone: 'vector',
            headline: `4. 權重融合並選出 Top-${cfg.topK} 知識切塊`,
            summary:
              `套用公式 score = ${cfg.alpha.toFixed(2)} × Vector + ${(1 - cfg.alpha).toFixed(2)} × BM25，濾除雜訊後僅保留最相關的前 ${cfg.topK} 筆切塊。`,
            whyItMatters:
              '只送最精準的 Top-K 進上下文，能有效壓低 Token 成本、減少延遲並防止無關資訊干擾模型。',
            payloadTitle: `Top-${cfg.topK} Ranked Context`,
            payload: `[1] doc-webpage-embed#c1     hybrid=84% (Shadow DOM / iframe)\n[2] doc-rag-architecture#c2  hybrid=73% (350–550 ch, 60–90 overlap)\n[3] doc-production-bun#c1    hybrid=56% (Bun.serve + pgvector)`,
          },
          {
            id: 'rag-prompt',
            stepNum: 5,
            label: '提示詞組裝',
            shortTag: 'GROUND',
            tone: 'accent',
            headline: '5. 組裝帶編號引用的受限提示詞',
            summary:
              '將系統規則、語言要求與帶編號 [1] [2] [3] 的命中切塊封裝進 Prompt，要求模型嚴格依據檢索內容作答。',
            whyItMatters:
              '將知識來源顯性化並要求標註 [1]、[2] 編號，大幅降低模型幻覺並讓團隊能稽核每一句話的出處。',
            payloadTitle: 'Grounded Prompt Window',
            payload: `SYSTEM: Answer in Traditional Chinese (zh-HK) grounded ONLY in sources.\nCONTEXT:\n  [1] Shadow DOM <rag-assistant-widget> isolates host CSS...\n  [2] Recommended chunk size: 350–550 chars, 60–90 overlap...\nUSER: 如何把 RAG 聊天機械人嵌入現有網站並建議切塊大小？`,
          },
          {
            id: 'rag-stream',
            stepNum: 6,
            label: '附引用串流回覆',
            shortTag: 'STREAM',
            tone: 'accent',
            headline: '6. 即時串流輸出附帶來源引用的回答',
            summary:
              '透過 Vercel AI SDK streamText 逐字串流至前端介面，並在右側「執行追蹤檢視器」同步呈現每個切塊的相似度分數。',
            whyItMatters:
              '串流大幅縮短首字延遲（TTFT），搭配可展開的引用與遙測指標，讓使用者對回答更有信心。',
            payloadTitle: 'Streamed UI Output',
            payload: `"建議採用 Shadow DOM <rag-assistant-widget> 單一 <script> 嵌入 [1]，避免影響既有網站樣式；知識庫切塊則建議設為 350–550 字元、重疊 60–90 字元並搭配混合檢索 [2]。"\n\nTelemetry: latency=180ms · chunks=${cfg.topK} · citations=[1],[2]`,
          },
        ];
      }

      return [
        {
          id: 'rag-query',
          stepNum: 1,
          label: 'User Query',
          shortTag: 'INPUT',
          tone: 'neutral',
          headline: '1. Receive User Query & Active Locale',
          summary:
            'A question arrives from either the standalone RAG Studio portal or an embedded <rag-assistant-widget>, carrying active Paraglide locale and retrieval settings.',
          whyItMatters:
            'A clean input contract lets the exact same RAG pipeline power a full documentation portal, a Shadow DOM widget, or an iframe.',
          payloadTitle: 'Incoming Query Event',
          payload: `{\n  "query": "How should we embed this RAG chatbot on our webpage and tune chunk size?",\n  "locale": "en",\n  "topK": ${cfg.topK},\n  "alpha": ${cfg.alpha.toFixed(2)}\n}`,
        },
        {
          id: 'rag-tokenize',
          stepNum: 2,
          label: 'Tokenize & Embed',
          shortTag: 'EMBED',
          tone: 'vector',
          headline: '2. Bilingual Tokenization & Vector Encoding',
          summary:
            `The query is tokenized into technical terms and CJK bigrams, then projected into a weighted vector space against ${totalChunks} active indexed chunks.`,
          whyItMatters:
            'Encoding both exact lexical tokens and vector weights prevents misses on framework names, SKUs, or bilingual terms.',
          payloadTitle: 'Query Representation',
          payload: `tokens: ["embed", "rag", "chatbot", "webpage", "chunk", "size"]\nvector_preview: [0.418, -0.192, 0.774, 0.085, ...]\nactive_index: ${totalChunks} chunks (${cfg.chunkSize} ch / ${cfg.chunkOverlap} overlap)`,
        },
        {
          id: 'rag-dual',
          stepNum: 3,
          label: 'Dual Retrieval',
          shortTag: 'HYBRID',
          tone: 'accent',
          headline: '3. Parallel Vector Cosine + BM25 Search',
          summary:
            'The query fans out simultaneously across two retrieval engines: Vector Cosine (semantic similarity) and BM25 (exact term frequency & IDF).',
          whyItMatters:
            'Pure vector search misses exact identifiers; pure BM25 misses paraphrases. Running both in parallel outperforms either alone.',
          payloadTitle: 'Parallel Branch Scores',
          payload: `Vector Cosine (${alphaPct}% weight):\n  doc-webpage-embed#c1    → 0.74\n  doc-rag-architecture#c2 → 0.68\n\nBM25 Lexical (${bm25Pct}% weight):\n  doc-webpage-embed#c1    → 1.00\n  doc-rag-architecture#c2 → 0.81`,
        },
        {
          id: 'rag-fusion',
          stepNum: 4,
          label: 'Hybrid Fusion',
          shortTag: 'RERANK',
          tone: 'vector',
          headline: `4. Weighted Fusion & Top-${cfg.topK} Selection`,
          summary:
            `Branch scores merge via α·Vector + (1-α)·BM25 (α=${cfg.alpha.toFixed(2)}), pruning noise and keeping only the top ${cfg.topK} highest-signal chunks.`,
          whyItMatters:
            'Tight Top-K filtering keeps prompt token cost low, speeds up inference, and prevents low-relevance passages from diluting answers.',
          payloadTitle: `Top-${cfg.topK} Ranked Context`,
          payload: `[1] doc-webpage-embed#c1     hybrid=84% (Shadow DOM / iframe)\n[2] doc-rag-architecture#c2  hybrid=73% (350–550 ch, 60–90 overlap)\n[3] doc-production-bun#c1    hybrid=56% (Bun.serve + pgvector)`,
        },
        {
          id: 'rag-prompt',
          stepNum: 5,
          label: 'Grounded Prompt',
          shortTag: 'GROUND',
          tone: 'accent',
          headline: '5. Assemble Citation-Grounded Context Window',
          summary:
            'System instructions, active Paraglide locale rules, numbered source chunks [1]–[3], and the user query are packed into a single grounded prompt.',
          whyItMatters:
            'Explicit source numbering enforces verifiability—every claim in the final answer maps back to a concrete chunk ID.',
          payloadTitle: 'Grounded Prompt Window',
          payload: `SYSTEM: Answer concisely in English grounded ONLY in retrieved chunks.\nCONTEXT:\n  [1] Shadow DOM <rag-assistant-widget> isolates host CSS...\n  [2] Recommended chunk size: 350–550 chars, 60–90 overlap...\nUSER: How should we embed this RAG chatbot on our webpage?`,
        },
        {
          id: 'rag-stream',
          stepNum: 6,
          label: 'Cited Stream',
          shortTag: 'STREAM',
          tone: 'accent',
          headline: '6. Stream Grounded Answer with Live Telemetry',
          summary:
            'Tokens stream incrementally to the chat UI via Vercel AI SDK streamText while the Execution Inspector exposes chunk scores and latency.',
          whyItMatters:
            'Streaming cuts perceived latency immediately, while transparent citations build stakeholder and user trust.',
          payloadTitle: 'Streamed UI Output',
          payload: `"Drop in <rag-assistant-widget> via a single <script> tag for zero CSS leakage [1], and configure recursive chunking around 350–550 chars with 60–90 char overlap [2]."\n\nTelemetry: latency=180ms · chunks=${cfg.topK} · citations=[1],[2]`,
        },
      ];
    }

    // Agentic Loop Mode
    if (isZh()) {
      return [
        {
          id: 'ag-goal',
          stepNum: 1,
          label: '複合任務目標',
          shortTag: 'GOAL',
          tone: 'neutral',
          headline: '1. 接收需要多步驟完成的複合任務',
          summary:
            '使用者提出單次 RAG 無法直接算出的複合需求：「檢索部署文件、試算每月 25,000 次查詢成本，並產生網頁嵌入程式碼」。',
          whyItMatters:
            '當任務同時牽涉知識查詢、精確計算與結構化輸出時，需要將單次對話升級為智能體（Agent）。',
          payloadTitle: 'Compound User Goal',
          payload: `{\n  "goal": "檢索部署文件、估算每月 25k 查詢成本並產生嵌入碼",\n  "mode": "agent",\n  "maxSteps": 4\n}`,
        },
        {
          id: 'ag-planner',
          stepNum: 2,
          label: 'AI SDK 規劃器',
          shortTag: 'PLAN',
          tone: 'agent',
          headline: '2. Vercel AI SDK 規劃器啟動工具迴圈',
          summary:
            '透過 streamText() 與 stopWhen: stepCountIs(4) 檢視可用 Zod 工具清單，規劃依序呼叫「知識檢索 → 成本試算 → 嵌入碼產生」。',
          whyItMatters:
            '有上限的迴圈（stepCountIs）兼顧自主推理與安全邊界，避免智能體失控或產生無上限 API 費用。',
          payloadTitle: 'Registered Zod Tools',
          payload: `tools: [\n  "search_knowledge_base(searchQuery)",\n  "estimate_deployment_cost(monthlyQueries)",\n  "generate_embed_snippet(method, position)"\n]\nguardrail: stopWhen(stepCountIs(4))`,
        },
        {
          id: 'ag-tool-1',
          stepNum: 3,
          label: '工具 1：知識檢索',
          shortTag: 'ACT 1',
          tone: 'vector',
          headline: '3. 呼叫 search_knowledge_base 並回收觀察結果',
          summary:
            '智能體呼叫混合檢索工具取得部署與正式架構切塊，並將結果沿著回傳弧線送回規劃器進行下一步判斷。',
          whyItMatters:
            'RAG 成為智能體手中的第一把工具（Agentic RAG），必要時模型還能改寫關鍵字發動二次檢索。',
          payloadTitle: 'Tool Call #1 → Observation',
          payload: `call: search_knowledge_base({ topK: ${cfg.topK}, alpha: ${cfg.alpha.toFixed(2)} })\n→ returned: 4 chunks (doc-webpage-embed, doc-production-bun)\n→ duration: 14ms · returning observation to Planner`,
        },
        {
          id: 'ag-tool-2',
          stepNum: 4,
          label: '工具 2：成本試算',
          shortTag: 'ACT 2',
          tone: 'accent',
          headline: '4. 呼叫 estimate_deployment_cost 精確計算費用',
          summary:
            '不讓 LLM 憑空心算價格，改以 TypeScript 確定性工具輸入 monthlyQueries: 25000，精準算出各項雲端與 Token 月費。',
          whyItMatters:
            '把數學計算、庫存查詢或計費交給型別安全工具，徹底杜絕語言模型算錯數字的風險。',
          payloadTitle: 'Tool Call #2 → Observation',
          payload: `call: estimate_deployment_cost({ monthlyQueries: 25000 })\n→ returned: {\n    "llmCostUsd": 11.70,\n    "embeddingCostUsd": 0.17,\n    "vectorStoreUsd": 0,\n    "totalUsd": 11.87\n  } (9ms)`,
        },
        {
          id: 'ag-tool-3',
          stepNum: 5,
          label: '工具 3：嵌入碼產生',
          shortTag: 'ACT 3',
          tone: 'agent',
          headline: '5. 呼叫 generate_embed_snippet 產生驗證程式碼',
          summary:
            '智能體帶入目前語系 zh-HK 與模式 agent 呼叫模板工具，產出語法正確、可直接貼上官網的 Shadow DOM 標籤。',
          whyItMatters:
            '結構化輸出工具確保生成的 HTML/API 程式碼與實際元件屬性 100% 同步。',
          payloadTitle: 'Tool Call #3 → Observation',
          payload: `call: generate_embed_snippet({ method: "widget", locale: "zh-HK" })\n→ returned: "<script type=\\"module\\" src=\\".../rag-widget.js\\"></script>\n   <rag-assistant-widget mode=\\"agent\\" locale=\\"zh-HK\\" />" (7ms)`,
        },
        {
          id: 'ag-finish',
          stepNum: 6,
          label: '整合最終方案',
          shortTag: 'SYNTH',
          tone: 'accent',
          headline: '6. 彙整所有工具結果並串流完整方案',
          summary:
            '規劃器確認目標已滿足、終止迴圈，將引用文件、$11.87/月成本表與嵌入碼一次串流輸出，同時留下完整工具追蹤軌跡。',
          whyItMatters:
            '從「回答問題」進化為「查資料 + 算成本 + 交付程式碼」的端到端工作流，且每一步皆可稽核。',
          payloadTitle: 'Final Agent Audit Summary',
          payload: `status: COMPLETED\nsteps_executed: 3 tool calls (30ms total tools)\ngrounded_chunks: ${cfg.topK}\ndeliverables: [Architecture Citations, $11.87/mo Cost Table, Widget HTML]`,
        },
      ];
    }

    return [
      {
        id: 'ag-goal',
        stepNum: 1,
        label: 'Complex Goal',
        shortTag: 'GOAL',
        tone: 'neutral',
        headline: '1. Receive Multi-Part User Objective',
        summary:
          'The user asks for something a single RAG lookup cannot finish alone: "Search deployment docs, estimate monthly cost for 25k queries, and generate an embed snippet."',
        whyItMatters:
          'When requests mix documentation lookup, deterministic math, and structured code generation, an Agentic Loop outperforms single-pass chat.',
        payloadTitle: 'Compound User Goal',
        payload: `{\n  "goal": "Search docs, estimate 25k query cost & output embed snippet",\n  "mode": "agent",\n  "maxSteps": 4\n}`,
      },
      {
        id: 'ag-planner',
        stepNum: 2,
        label: 'AI SDK Planner',
        shortTag: 'PLAN',
        tone: 'agent',
        headline: '2. Vercel AI SDK Planner Enters Tool Loop',
        summary:
          'streamText() inspects registered Zod tools under a bounded stopWhen: stepCountIs(4) guardrail and plans a 3-tool execution sequence.',
        whyItMatters:
          'Bounded step loops give the model autonomy to chain tools while guaranteeing predictable latency and spend.',
        payloadTitle: 'Registered Zod Tools',
        payload: `tools: [\n  "search_knowledge_base(searchQuery)",\n  "estimate_deployment_cost(monthlyQueries)",\n  "generate_embed_snippet(method, position)"\n]\nguardrail: stopWhen(stepCountIs(4))`,
      },
      {
        id: 'ag-tool-1',
        stepNum: 3,
        label: 'Tool 1: RAG Search',
        shortTag: 'ACT 1',
        tone: 'vector',
        headline: '3. Invoke search_knowledge_base & Observe Chunks',
        summary:
          'The agent calls hybrid retrieval as a tool, receives the top deployment & production chunks, and loops the observation back to the Planner.',
        whyItMatters:
          'Treating RAG as a callable tool (Agentic RAG) lets the agent refine queries or perform follow-up lookups when confidence is low.',
        payloadTitle: 'Tool Call #1 → Observation',
        payload: `call: search_knowledge_base({ topK: ${cfg.topK}, alpha: ${cfg.alpha.toFixed(2)} })\n→ returned: 4 chunks (doc-webpage-embed, doc-production-bun)\n→ duration: 14ms · returning observation to Planner`,
      },
      {
        id: 'ag-tool-2',
        stepNum: 4,
        label: 'Tool 2: Cost Calc',
        shortTag: 'ACT 2',
        tone: 'accent',
        headline: '4. Invoke estimate_deployment_cost Deterministically',
        summary:
          'Instead of letting an LLM guess pricing, the agent calls a typed TypeScript calculator with monthlyQueries: 25000 and observes exact line-item totals.',
        whyItMatters:
          'Offloading arithmetic, pricing, and API mutations to deterministic tools eliminates hallucinated numbers.',
        payloadTitle: 'Tool Call #2 → Observation',
        payload: `call: estimate_deployment_cost({ monthlyQueries: 25000 })\n→ returned: {\n    "llmCostUsd": 11.70,\n    "embeddingCostUsd": 0.17,\n    "vectorStoreUsd": 0,\n    "totalUsd": 11.87\n  } (9ms)`,
      },
      {
        id: 'ag-tool-3',
        stepNum: 5,
        label: 'Tool 3: Embed Gen',
        shortTag: 'ACT 3',
        tone: 'agent',
        headline: '5. Invoke generate_embed_snippet for Verified Code',
        summary:
          'The agent calls the snippet builder with active locale and mode to return a ready-to-paste Shadow DOM <rag-assistant-widget> snippet.',
        whyItMatters:
          'Code-generator tools keep outputted HTML/SDK snippets 100% aligned with your real production component attributes.',
        payloadTitle: 'Tool Call #3 → Observation',
        payload: `call: generate_embed_snippet({ method: "widget", locale: "en" })\n→ returned: "<script type=\\"module\\" src=\\".../rag-widget.js\\"></script>\n   <rag-assistant-widget mode=\\"agent\\" locale=\\"en\\" />" (7ms)`,
      },
      {
        id: 'ag-finish',
        stepNum: 6,
        label: 'Final Synthesis',
        shortTag: 'SYNTH',
        tone: 'accent',
        headline: '6. Synthesize Cited Plan + Full Execution Trace',
        summary:
          'The planner sees all sub-goals satisfied, exits the loop, and streams the final answer combining citations, the $11.87/mo breakdown, and widget HTML.',
        whyItMatters:
          'Upgrades chat from passive Q&A into auditable, multi-step technical execution with complete observability.',
        payloadTitle: 'Final Agent Audit Summary',
        payload: `status: COMPLETED\nsteps_executed: 3 tool calls (30ms total tools)\ngrounded_chunks: ${cfg.topK}\ndeliverables: [Architecture Citations, $11.87/mo Cost Table, Widget HTML]`,
      },
    ];
  });

  // Reset stage to 0 when switching between RAG and Agent flow
  const handleModeChange = (next: AssistantMode) => {
    setFlowMode(next);
    setActiveStage(0);
    setIsPlaying(true);
  };

  // Auto-advance timer when playing
  createEffect(() => {
    if (!isPlaying()) return;
    const ms = Math.round(2600 / speed());
    const timer = window.setInterval(() => {
      setActiveStage((prev) => (prev + 1) % 6);
    }, ms);
    onCleanup(() => window.clearInterval(timer));
  });

  const currentStage = createMemo(() => stages()[activeStage()] ?? stages()[0]);

  const jumpToStage = (idx: number) => {
    setActiveStage(idx);
    setIsPlaying(false);
  };

  const stepPrev = () => {
    setIsPlaying(false);
    setActiveStage((prev) => (prev + 5) % 6);
  };

  const stepNext = () => {
    setIsPlaying(false);
    setActiveStage((prev) => (prev + 1) % 6);
  };

  const replay = () => {
    setActiveStage(0);
    setIsPlaying(true);
  };

  const cycleSpeed = () => {
    const cur = speed();
    setSpeed(cur === 1 ? 1.5 : cur === 1.5 ? 0.75 : 1);
  };

  // Helper to compute SVG node visual colors based on active/completed state
  const nodePalette = (idx: number, accentHex: string, softHex: string) => {
    const active = activeStage() === idx;
    const passed = activeStage() > idx;
    return {
      fill: active ? softHex : passed ? '#FFFFFF' : '#FAF9F6',
      stroke: active ? accentHex : passed ? '#0F766E' : '#DBD6C9',
      strokeWidth: active ? 2.4 : 1.3,
      badgeFill: active ? accentHex : passed ? '#EDF8F6' : '#EBE7DE',
      badgeText: active ? '#FFFFFF' : passed ? '#0A4B46' : '#575C68',
      titleFill: active || passed ? '#141518' : '#575C68',
    };
  };

  const edgeProps = (activeWhen: boolean, passedWhen: boolean, color: string) => ({
    stroke: activeWhen ? color : passedWhen ? '#8CCAC2' : '#DBD6C9',
    'stroke-width': activeWhen ? 2.6 : passedWhen ? 1.8 : 1.4,
    class: activeWhen ? 'rag-flow-active-edge' : undefined,
  });

  return (
    <div class={css({ display: 'flex', flexDirection: 'column', gap: '5' })}>
      {/* Header + Mode Switch + Transport Controls */}
      <div
        class={css({
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '4',
        })}
      >
        <div>
          <h2
            class={css({
              fontSize: 'xl',
              fontWeight: '700',
              color: 'ink.primary',
              letterSpacing: '-0.02em',
            })}
          >
            {t('anim_title')}
          </h2>
          <p class={css({ fontSize: 'sm', color: 'ink.secondary', mt: '1', maxW: '700px' })}>
            {t('anim_subtitle')}
          </p>
        </div>

        <SegmentedControl
          id="anim-flow-mode-switch"
          ariaLabel="Animation flow mode"
          value={flowMode()}
          onChange={handleModeChange}
          options={[
            { value: 'rag', label: t('mode_rag') },
            { value: 'agent', label: t('mode_agent') },
          ]}
        />
      </div>

      {/* Main Animated SVG Stage Canvas */}
      <section
        aria-label="Animated pipeline architecture diagram"
        class={css({
          bg: 'surface.elevated',
          borderRadius: 'xl',
          borderWidth: '1px',
          borderColor: 'border.subtle',
          boxShadow: 'card',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        })}
      >
        {/* Transport Toolbar */}
        <div
          class={css({
            px: '4',
            py: '3',
            bg: 'canvas',
            borderBottomWidth: '1px',
            borderColor: 'border.subtle',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '3',
          })}
        >
          <div class={css({ display: 'flex', alignItems: 'center', gap: '2', flexWrap: 'wrap' })}>
            <Button
              id="anim-play-toggle"
              size="sm"
              variant={isPlaying() ? 'solid' : 'outline'}
              onClick={() => setIsPlaying((v) => !v)}
            >
              {isPlaying() ? <Pause size={13} /> : <Play size={13} />}
              {isPlaying() ? t('anim_pause') : t('anim_play')}
            </Button>
            <Button id="anim-prev-btn" size="sm" variant="subtle" onClick={stepPrev}>
              <SkipBack size={13} />
              {t('anim_prev')}
            </Button>
            <Button id="anim-next-btn" size="sm" variant="subtle" onClick={stepNext}>
              {t('anim_next')}
              <SkipForward size={13} />
            </Button>
            <Button id="anim-replay-btn" size="sm" variant="ghost" onClick={replay}>
              <RotateCcw size={13} />
              {t('anim_replay')}
            </Button>
            <Button id="anim-speed-btn" size="sm" variant="ghost" onClick={cycleSpeed}>
              {t('anim_speed')}: {speed()}×
            </Button>
          </div>

          {/* Clickable Stage Pills */}
          <div class={css({ display: 'flex', alignItems: 'center', gap: '1.5', flexWrap: 'wrap' })}>
            <span class={css({ fontFamily: 'mono', fontSize: '11px', color: 'ink.muted', mr: '1' })}>
              {t('anim_step_of')} {activeStage() + 1}/6
            </span>
            <For each={stages()}>
              {(st, i) => (
                <button
                  type="button"
                  aria-label={`Jump to stage ${i() + 1}: ${st.label}`}
                  onClick={() => jumpToStage(i())}
                  class={css({
                    h: '2.5',
                    w: activeStage() === i() ? '7' : '2.5',
                    borderRadius: 'full',
                    border: 'none',
                    cursor: 'pointer',
                    transition: 'all 200ms ease',
                    bg:
                      activeStage() === i()
                        ? flowMode() === 'agent'
                          ? 'agent.default'
                          : 'accent.default'
                        : activeStage() > i()
                          ? 'accent.border'
                          : 'border.default',
                  })}
                />
              )}
            </For>
          </div>
        </div>

        {/* Interactive SVG Canvas */}
        <div
          class={css({
            px: { base: '2', md: '4' },
            py: '4',
            bg: '#FDFCFA',
            overflowX: 'auto',
          })}
        >
          <Show
            when={flowMode() === 'rag'}
            fallback={
              /* ================= AGENTIC LOOP SVG DIAGRAM ================= */
              <svg
                viewBox="0 0 960 310"
                role="img"
                aria-label="Animated Agentic RAG Loop Architecture"
                class={css({ width: 'full', minW: '720px', height: 'auto', display: 'block' })}
              >
                <defs>
                  <marker
                    id="arrow-agent-ochre"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#B45309" />
                  </marker>
                  <marker
                    id="arrow-agent-teal"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#0F766E" />
                  </marker>
                  <marker
                    id="arrow-agent-cobalt"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#1D4ED8" />
                  </marker>
                </defs>

                {/* Connectors */}
                {/* Goal -> Planner */}
                <path
                  id="ag-edge-01"
                  d="M 164 152 L 222 152"
                  fill="none"
                  {...edgeProps(activeStage() === 1, activeStage() > 1, '#B45309')}
                  marker-end={activeStage() >= 1 ? 'url(#arrow-agent-ochre)' : undefined}
                />
                {/* Planner -> Tool 1 (RAG) */}
                <path
                  id="ag-edge-p-t1"
                  d="M 380 124 C 416 96, 428 60, 466 56"
                  fill="none"
                  {...edgeProps(activeStage() === 2, activeStage() > 2, '#1D4ED8')}
                  marker-end={activeStage() >= 2 ? 'url(#arrow-agent-cobalt)' : undefined}
                />
                {/* Tool 1 -> Planner (Observe loop back) */}
                <path
                  id="ag-edge-t1-p"
                  d="M 466 74 C 432 82, 422 114, 380 136"
                  fill="none"
                  stroke={activeStage() === 2 ? '#1D4ED8' : '#E5E1D8'}
                  stroke-width={activeStage() === 2 ? 1.8 : 1.1}
                  stroke-dasharray="4 4"
                />
                {/* Planner -> Tool 2 (Cost) */}
                <path
                  id="ag-edge-p-t2"
                  d="M 380 152 L 466 152"
                  fill="none"
                  {...edgeProps(activeStage() === 3, activeStage() > 3, '#0F766E')}
                  marker-end={activeStage() >= 3 ? 'url(#arrow-agent-teal)' : undefined}
                />
                {/* Planner -> Tool 3 (Embed) */}
                <path
                  id="ag-edge-p-t3"
                  d="M 380 180 C 416 208, 428 244, 466 248"
                  fill="none"
                  {...edgeProps(activeStage() === 4, activeStage() > 4, '#B45309')}
                  marker-end={activeStage() >= 4 ? 'url(#arrow-agent-ochre)' : undefined}
                />
                {/* Tools -> Final Synthesis */}
                <path
                  id="ag-edge-t1-out"
                  d="M 674 56 C 718 56, 720 128, 764 138"
                  fill="none"
                  {...edgeProps(activeStage() === 5, false, '#0F766E')}
                />
                <path
                  id="ag-edge-t2-out"
                  d="M 674 152 L 764 152"
                  fill="none"
                  {...edgeProps(activeStage() === 5, false, '#0F766E')}
                  marker-end={activeStage() === 5 ? 'url(#arrow-agent-teal)' : undefined}
                />
                <path
                  id="ag-edge-t3-out"
                  d="M 674 248 C 718 248, 720 176, 764 166"
                  fill="none"
                  {...edgeProps(activeStage() === 5, false, '#0F766E')}
                />

                {/* Animated Data Packets along active Agent edges */}
                <Show when={activeStage() === 1}>
                  <circle r="4.5" fill="#B45309">
                    <animateMotion dur="0.9s" repeatCount="indefinite" path="M 164 152 L 222 152" />
                  </circle>
                </Show>
                <Show when={activeStage() === 2}>
                  <circle r="4.5" fill="#1D4ED8">
                    <animateMotion
                      dur="1.05s"
                      repeatCount="indefinite"
                      path="M 380 124 C 416 96, 428 60, 466 56"
                    />
                  </circle>
                  <circle r="3.5" fill="#1D4ED8" opacity="0.7">
                    <animateMotion
                      dur="1.05s"
                      begin="0.5s"
                      repeatCount="indefinite"
                      path="M 466 74 C 432 82, 422 114, 380 136"
                    />
                  </circle>
                </Show>
                <Show when={activeStage() === 3}>
                  <circle r="4.5" fill="#0F766E">
                    <animateMotion dur="0.95s" repeatCount="indefinite" path="M 380 152 L 466 152" />
                  </circle>
                </Show>
                <Show when={activeStage() === 4}>
                  <circle r="4.5" fill="#B45309">
                    <animateMotion
                      dur="1.05s"
                      repeatCount="indefinite"
                      path="M 380 180 C 416 208, 428 244, 466 248"
                    />
                  </circle>
                </Show>
                <Show when={activeStage() === 5}>
                  <circle r="4" fill="#0F766E">
                    <animateMotion
                      dur="1.0s"
                      repeatCount="indefinite"
                      path="M 674 56 C 718 56, 720 128, 764 138"
                    />
                  </circle>
                  <circle r="4.5" fill="#0F766E">
                    <animateMotion
                      dur="1.0s"
                      begin="0.15s"
                      repeatCount="indefinite"
                      path="M 674 152 L 764 152"
                    />
                  </circle>
                  <circle r="4" fill="#0F766E">
                    <animateMotion
                      dur="1.0s"
                      begin="0.3s"
                      repeatCount="indefinite"
                      path="M 674 248 C 718 248, 720 176, 764 166"
                    />
                  </circle>
                </Show>

                {/* Loop Label */}
                <text
                  x="302"
                  y="240"
                  text-anchor="middle"
                  fill="#727885"
                  font-size="10.5"
                  font-family="JetBrains Mono, monospace"
                >
                  Plan → Act → Observe
                </text>

                {/* Node 0: Goal */}
                {(() => {
                  const p = nodePalette(0, '#141518', '#F5F3EE');
                  return (
                    <g
                      role="button"
                      tabindex="0"
                      onClick={() => jumpToStage(0)}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x="18"
                        y="108"
                        width="146"
                        height="88"
                        rx="12"
                        fill={p.fill}
                        stroke={p.stroke}
                        stroke-width={p.strokeWidth}
                      />
                      <rect x="30" y="120" width="46" height="18" rx="6" fill={p.badgeFill} />
                      <text
                        x="53"
                        y="132"
                        text-anchor="middle"
                        fill={p.badgeText}
                        font-size="9.5"
                        font-weight="700"
                        font-family="JetBrains Mono, monospace"
                      >
                        1 · GOAL
                      </text>
                      <text x="30" y="158" fill={p.titleFill} font-size="12.5" font-weight="700">
                        {stages()[0].label}
                      </text>
                      <text x="30" y="177" fill="#727885" font-size="10.5">
                        Multi-part prompt
                      </text>
                    </g>
                  );
                })()}

                {/* Node 1: Planner */}
                {(() => {
                  const p = nodePalette(1, '#B45309', '#FEF7EC');
                  const isLoopActive = activeStage() >= 1 && activeStage() <= 4;
                  return (
                    <g
                      role="button"
                      tabindex="0"
                      onClick={() => jumpToStage(1)}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x="224"
                        y="96"
                        width="156"
                        height="112"
                        rx="14"
                        fill={isLoopActive && activeStage() !== 1 ? '#FFFDF8' : p.fill}
                        stroke={isLoopActive ? '#B45309' : p.stroke}
                        stroke-width={activeStage() === 1 ? 2.6 : isLoopActive ? 1.8 : 1.3}
                      />
                      <rect x="236" y="110" width="54" height="18" rx="6" fill={p.badgeFill} />
                      <text
                        x="263"
                        y="122"
                        text-anchor="middle"
                        fill={p.badgeText}
                        font-size="9.5"
                        font-weight="700"
                        font-family="JetBrains Mono, monospace"
                      >
                        2 · PLAN
                      </text>
                      <text x="236" y="148" fill={p.titleFill} font-size="13" font-weight="700">
                        {stages()[1].label}
                      </text>
                      <text
                        x="236"
                        y="168"
                        fill="#727885"
                        font-size="10.5"
                        font-family="JetBrains Mono, monospace"
                      >
                        streamText()
                      </text>
                      <text
                        x="236"
                        y="186"
                        fill="#B45309"
                        font-size="10"
                        font-family="JetBrains Mono, monospace"
                      >
                        stepCountIs(4)
                      </text>
                    </g>
                  );
                })()}

                {/* Node 2: Tool 1 */}
                {(() => {
                  const p = nodePalette(2, '#1D4ED8', '#EFF5FF');
                  return (
                    <g
                      role="button"
                      tabindex="0"
                      onClick={() => jumpToStage(2)}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x="468"
                        y="18"
                        width="206"
                        height="76"
                        rx="12"
                        fill={p.fill}
                        stroke={p.stroke}
                        stroke-width={p.strokeWidth}
                      />
                      <rect x="480" y="29" width="52" height="17" rx="5" fill={p.badgeFill} />
                      <text
                        x="506"
                        y="40.5"
                        text-anchor="middle"
                        fill={p.badgeText}
                        font-size="9"
                        font-weight="700"
                        font-family="JetBrains Mono, monospace"
                      >
                        3 · ACT 1
                      </text>
                      <text x="480" y="63" fill={p.titleFill} font-size="12" font-weight="700">
                        {stages()[2].label}
                      </text>
                      <text
                        x="480"
                        y="81"
                        fill="#575C68"
                        font-size="10"
                        font-family="JetBrains Mono, monospace"
                      >
                        search_knowledge_base()
                      </text>
                    </g>
                  );
                })()}

                {/* Node 3: Tool 2 */}
                {(() => {
                  const p = nodePalette(3, '#0F766E', '#EDF8F6');
                  return (
                    <g
                      role="button"
                      tabindex="0"
                      onClick={() => jumpToStage(3)}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x="468"
                        y="114"
                        width="206"
                        height="76"
                        rx="12"
                        fill={p.fill}
                        stroke={p.stroke}
                        stroke-width={p.strokeWidth}
                      />
                      <rect x="480" y="125" width="52" height="17" rx="5" fill={p.badgeFill} />
                      <text
                        x="506"
                        y="136.5"
                        text-anchor="middle"
                        fill={p.badgeText}
                        font-size="9"
                        font-weight="700"
                        font-family="JetBrains Mono, monospace"
                      >
                        4 · ACT 2
                      </text>
                      <text x="480" y="159" fill={p.titleFill} font-size="12" font-weight="700">
                        {stages()[3].label}
                      </text>
                      <text
                        x="480"
                        y="177"
                        fill="#575C68"
                        font-size="10"
                        font-family="JetBrains Mono, monospace"
                      >
                        estimate_deployment_cost()
                      </text>
                    </g>
                  );
                })()}

                {/* Node 4: Tool 3 */}
                {(() => {
                  const p = nodePalette(4, '#B45309', '#FEF7EC');
                  return (
                    <g
                      role="button"
                      tabindex="0"
                      onClick={() => jumpToStage(4)}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x="468"
                        y="210"
                        width="206"
                        height="76"
                        rx="12"
                        fill={p.fill}
                        stroke={p.stroke}
                        stroke-width={p.strokeWidth}
                      />
                      <rect x="480" y="221" width="52" height="17" rx="5" fill={p.badgeFill} />
                      <text
                        x="506"
                        y="232.5"
                        text-anchor="middle"
                        fill={p.badgeText}
                        font-size="9"
                        font-weight="700"
                        font-family="JetBrains Mono, monospace"
                      >
                        5 · ACT 3
                      </text>
                      <text x="480" y="255" fill={p.titleFill} font-size="12" font-weight="700">
                        {stages()[4].label}
                      </text>
                      <text
                        x="480"
                        y="273"
                        fill="#575C68"
                        font-size="10"
                        font-family="JetBrains Mono, monospace"
                      >
                        generate_embed_snippet()
                      </text>
                    </g>
                  );
                })()}

                {/* Node 5: Final Synthesis */}
                {(() => {
                  const p = nodePalette(5, '#0F766E', '#EDF8F6');
                  return (
                    <g
                      role="button"
                      tabindex="0"
                      onClick={() => jumpToStage(5)}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x="766"
                        y="102"
                        width="174"
                        height="100"
                        rx="14"
                        fill={p.fill}
                        stroke={p.stroke}
                        stroke-width={p.strokeWidth}
                      />
                      <rect x="778" y="114" width="58" height="18" rx="6" fill={p.badgeFill} />
                      <text
                        x="807"
                        y="126"
                        text-anchor="middle"
                        fill={p.badgeText}
                        font-size="9.5"
                        font-weight="700"
                        font-family="JetBrains Mono, monospace"
                      >
                        6 · SYNTH
                      </text>
                      <text x="778" y="152" fill={p.titleFill} font-size="12.5" font-weight="700">
                        {stages()[5].label}
                      </text>
                      <text x="778" y="171" fill="#575C68" font-size="10.5">
                        Citations + Cost + HTML
                      </text>
                      <text
                        x="778"
                        y="188"
                        fill="#0F766E"
                        font-size="10"
                        font-family="JetBrains Mono, monospace"
                      >
                        3 tools traced
                      </text>
                    </g>
                  );
                })()}
              </svg>
            }
          >
            {/* ================= RAG CHATBOT SVG DIAGRAM ================= */}
            <svg
              viewBox="0 0 960 310"
              role="img"
              aria-label="Animated Hybrid RAG Pipeline Architecture"
              class={css({ width: 'full', minW: '720px', height: 'auto', display: 'block' })}
            >
              <defs>
                <marker
                  id="arrow-teal"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#0F766E" />
                </marker>
                <marker
                  id="arrow-cobalt"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#1D4ED8" />
                </marker>
              </defs>

              {/* Edges */}
              {/* 0 -> 1 */}
              <path
                id="rag-edge-01"
                d="M 146 154 L 184 154"
                fill="none"
                {...edgeProps(activeStage() === 1, activeStage() > 1, '#1D4ED8')}
                marker-end={activeStage() >= 1 ? 'url(#arrow-cobalt)' : undefined}
              />
              {/* 1 -> 2a (Vector branch) */}
              <path
                id="rag-edge-12a"
                d="M 320 132 C 344 126, 344 74, 372 74"
                fill="none"
                {...edgeProps(activeStage() === 2, activeStage() > 2, '#1D4ED8')}
                marker-end={activeStage() >= 2 ? 'url(#arrow-cobalt)' : undefined}
              />
              {/* 1 -> 2b (BM25 branch) */}
              <path
                id="rag-edge-12b"
                d="M 320 176 C 344 182, 344 234, 372 234"
                fill="none"
                {...edgeProps(activeStage() === 2, activeStage() > 2, '#0F766E')}
                marker-end={activeStage() >= 2 ? 'url(#arrow-teal)' : undefined}
              />
              {/* 2a -> 3 (Fusion) */}
              <path
                id="rag-edge-2a3"
                d="M 520 74 C 548 74, 548 136, 574 142"
                fill="none"
                {...edgeProps(activeStage() === 3, activeStage() > 3, '#1D4ED8')}
              />
              {/* 2b -> 3 (Fusion) */}
              <path
                id="rag-edge-2b3"
                d="M 520 234 C 548 234, 548 172, 574 166"
                fill="none"
                {...edgeProps(activeStage() === 3, activeStage() > 3, '#0F766E')}
              />
              {/* 3 -> 4 (Prompt) */}
              <path
                id="rag-edge-34"
                d="M 696 154 L 716 154"
                fill="none"
                {...edgeProps(activeStage() === 4, activeStage() > 4, '#0F766E')}
                marker-end={activeStage() >= 4 ? 'url(#arrow-teal)' : undefined}
              />
              {/* 4 -> 5 (Stream) */}
              <path
                id="rag-edge-45"
                d="M 836 154 L 854 154"
                fill="none"
                {...edgeProps(activeStage() === 5, false, '#0F766E')}
                marker-end={activeStage() === 5 ? 'url(#arrow-teal)' : undefined}
              />

              {/* Animated SVG Data Packets */}
              <Show when={activeStage() === 1}>
                <circle r="4.5" fill="#1D4ED8">
                  <animateMotion dur="0.8s" repeatCount="indefinite" path="M 146 154 L 184 154" />
                </circle>
              </Show>
              <Show when={activeStage() === 2}>
                <circle r="4.5" fill="#1D4ED8">
                  <animateMotion
                    dur="0.95s"
                    repeatCount="indefinite"
                    path="M 320 132 C 344 126, 344 74, 372 74"
                  />
                </circle>
                <circle r="4.5" fill="#0F766E">
                  <animateMotion
                    dur="0.95s"
                    begin="0.15s"
                    repeatCount="indefinite"
                    path="M 320 176 C 344 182, 344 234, 372 234"
                  />
                </circle>
              </Show>
              <Show when={activeStage() === 3}>
                <circle r="4.5" fill="#1D4ED8">
                  <animateMotion
                    dur="0.95s"
                    repeatCount="indefinite"
                    path="M 520 74 C 548 74, 548 136, 574 142"
                  />
                </circle>
                <circle r="4.5" fill="#0F766E">
                  <animateMotion
                    dur="0.95s"
                    begin="0.15s"
                    repeatCount="indefinite"
                    path="M 520 234 C 548 234, 548 172, 574 166"
                  />
                </circle>
              </Show>
              <Show when={activeStage() === 4}>
                <circle r="4.5" fill="#0F766E">
                  <animateMotion dur="0.75s" repeatCount="indefinite" path="M 696 154 L 724 154" />
                </circle>
              </Show>
              <Show when={activeStage() === 5}>
                <circle r="4.5" fill="#0F766E">
                  <animateMotion dur="0.7s" repeatCount="indefinite" path="M 832 154 L 854 154" />
                </circle>
              </Show>

              {/* Active Index Pill under Dual Retrieval */}
              <rect
                x="382"
                y="138"
                width="128"
                height="32"
                rx="8"
                fill="#F5F3EE"
                stroke="#DBD6C9"
                stroke-width="1"
              />
              <text
                x="446"
                y="158"
                text-anchor="middle"
                fill="#575C68"
                font-size="10.5"
                font-weight="600"
                font-family="JetBrains Mono, monospace"
              >
                {props.index().chunks.length} indexed chunks
              </text>

              {/* Node 0: Query */}
              {(() => {
                const p = nodePalette(0, '#141518', '#F5F3EE');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToStage(0)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="14"
                      y="108"
                      width="132"
                      height="92"
                      rx="12"
                      fill={p.fill}
                      stroke={p.stroke}
                      stroke-width={p.strokeWidth}
                    />
                    <rect x="24" y="120" width="52" height="17" rx="5" fill={p.badgeFill} />
                    <text
                      x="50"
                      y="131.5"
                      text-anchor="middle"
                      fill={p.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      1 · INPUT
                    </text>
                    <text x="24" y="158" fill={p.titleFill} font-size="12.5" font-weight="700">
                      {stages()[0].label}
                    </text>
                    <text x="24" y="177" fill="#727885" font-size="10.5">
                      EN / zh-HK
                    </text>
                  </g>
                );
              })()}

              {/* Node 1: Tokenize & Embed */}
              {(() => {
                const p = nodePalette(1, '#1D4ED8', '#EFF5FF');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToStage(1)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="186"
                      y="108"
                      width="134"
                      height="92"
                      rx="12"
                      fill={p.fill}
                      stroke={p.stroke}
                      stroke-width={p.strokeWidth}
                    />
                    <rect x="196" y="120" width="54" height="17" rx="5" fill={p.badgeFill} />
                    <text
                      x="223"
                      y="131.5"
                      text-anchor="middle"
                      fill={p.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      2 · EMBED
                    </text>
                    <text x="196" y="158" fill={p.titleFill} font-size="12" font-weight="700">
                      {stages()[1].label}
                    </text>
                    <text
                      x="196"
                      y="177"
                      fill="#575C68"
                      font-size="10"
                      font-family="JetBrains Mono, monospace"
                    >
                      [0.42, -0.19...]
                    </text>
                  </g>
                );
              })()}

              {/* Node 2a + 2b: Dual Retrieval (click either selects stage 2) */}
              {(() => {
                const pVec = nodePalette(2, '#1D4ED8', '#EFF5FF');
                const pBm = nodePalette(2, '#0F766E', '#EDF8F6');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToStage(2)}
                    style={{ cursor: 'pointer' }}
                  >
                    {/* Upper: Vector Cosine */}
                    <rect
                      x="374"
                      y="30"
                      width="146"
                      height="84"
                      rx="12"
                      fill={pVec.fill}
                      stroke={pVec.stroke}
                      stroke-width={pVec.strokeWidth}
                    />
                    <rect x="384" y="41" width="56" height="17" rx="5" fill={pVec.badgeFill} />
                    <text
                      x="412"
                      y="52.5"
                      text-anchor="middle"
                      fill={pVec.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      3A · VEC
                    </text>
                    <text x="384" y="76" fill={pVec.titleFill} font-size="12" font-weight="700">
                      Vector Cosine
                    </text>
                    <text
                      x="384"
                      y="95"
                      fill="#1D4ED8"
                      font-size="10.5"
                      font-family="JetBrains Mono, monospace"
                    >
                      α = {Math.round(props.ragConfig().alpha * 100)}% weight
                    </text>

                    {/* Lower: BM25 */}
                    <rect
                      x="374"
                      y="194"
                      width="146"
                      height="84"
                      rx="12"
                      fill={pBm.fill}
                      stroke={pBm.stroke}
                      stroke-width={pBm.strokeWidth}
                    />
                    <rect x="384" y="205" width="58" height="17" rx="5" fill={pBm.badgeFill} />
                    <text
                      x="413"
                      y="216.5"
                      text-anchor="middle"
                      fill={pBm.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      3B · BM25
                    </text>
                    <text x="384" y="240" fill={pBm.titleFill} font-size="12" font-weight="700">
                      BM25 Lexical
                    </text>
                    <text
                      x="384"
                      y="259"
                      fill="#0F766E"
                      font-size="10.5"
                      font-family="JetBrains Mono, monospace"
                    >
                      1-α = {100 - Math.round(props.ragConfig().alpha * 100)}% weight
                    </text>
                  </g>
                );
              })()}

              {/* Node 3: Hybrid Fusion */}
              {(() => {
                const p = nodePalette(3, '#1D4ED8', '#EFF5FF');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToStage(3)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="576"
                      y="108"
                      width="120"
                      height="92"
                      rx="12"
                      fill={p.fill}
                      stroke={p.stroke}
                      stroke-width={p.strokeWidth}
                    />
                    <rect x="586" y="120" width="58" height="17" rx="5" fill={p.badgeFill} />
                    <text
                      x="615"
                      y="131.5"
                      text-anchor="middle"
                      fill={p.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      4 · TOP-{props.ragConfig().topK}
                    </text>
                    <text x="586" y="158" fill={p.titleFill} font-size="12" font-weight="700">
                      {stages()[3].label}
                    </text>
                    <text x="586" y="177" fill="#575C68" font-size="10">
                      Reranked hits
                    </text>
                  </g>
                );
              })()}

              {/* Node 4: Prompt Assembly */}
              {(() => {
                const p = nodePalette(4, '#0F766E', '#EDF8F6');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToStage(4)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="718"
                      y="108"
                      width="118"
                      height="92"
                      rx="12"
                      fill={p.fill}
                      stroke={p.stroke}
                      stroke-width={p.strokeWidth}
                    />
                    <rect x="728" y="120" width="60" height="17" rx="5" fill={p.badgeFill} />
                    <text
                      x="758"
                      y="131.5"
                      text-anchor="middle"
                      fill={p.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      5 · PROMPT
                    </text>
                    <text x="728" y="158" fill={p.titleFill} font-size="11" font-weight="700">
                      {stages()[4].label}
                    </text>
                    <text
                      x="728"
                      y="177"
                      fill="#575C68"
                      font-size="10"
                      font-family="JetBrains Mono, monospace"
                    >
                      [1] [2] [3]
                    </text>
                  </g>
                );
              })()}

              {/* Node 5: Cited Stream */}
              {(() => {
                const p = nodePalette(5, '#0F766E', '#EDF8F6');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToStage(5)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="856"
                      y="108"
                      width="94"
                      height="92"
                      rx="12"
                      fill={p.fill}
                      stroke={p.stroke}
                      stroke-width={p.strokeWidth}
                    />
                    <rect x="864" y="120" width="58" height="17" rx="5" fill={p.badgeFill} />
                    <text
                      x="893"
                      y="131.5"
                      text-anchor="middle"
                      fill={p.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      6 · OUT
                    </text>
                    <text x="864" y="158" fill={p.titleFill} font-size="11" font-weight="700">
                      {stages()[5].label}
                    </text>
                    <text x="864" y="177" fill="#0F766E" font-size="10">
                      SSE Stream
                    </text>
                  </g>
                );
              })()}
            </svg>
          </Show>
        </div>

        {/* Footer Hint */}
        <div
          class={css({
            px: '4',
            py: '2',
            bg: 'canvas',
            borderTopWidth: '1px',
            borderColor: 'border.subtle',
            fontSize: '11px',
            color: 'ink.muted',
          })}
        >
          {t('anim_click_hint')}
        </div>
      </section>

      {/* Bottom Two-Column Stage Narrative + Live Payload Transformation */}
      <div
        class={css({
          display: 'grid',
          gridTemplateColumns: { base: '1fr', lg: 'minmax(0, 1.05fr) minmax(0, 1fr)' },
          gap: '5',
          alignItems: 'stretch',
        })}
      >
        {/* Left: Stage Explanation */}
        <section
          class={`rag-stage-reveal ${css({
            bg: 'surface.elevated',
            borderRadius: 'xl',
            borderWidth: '1px',
            borderColor: 'border.subtle',
            boxShadow: 'card',
            p: '5',
            display: 'flex',
            flexDirection: 'column',
            gap: '3.5',
            minW: 0,
          })}`}
        >
          <div class={css({ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2' })}>
            <Badge tone={currentStage().tone}>
              {flowMode() === 'agent' ? <Sparkles size={11} /> : <Bot size={11} />}
              {t('anim_step_of')} {currentStage().stepNum} · {currentStage().shortTag}
            </Badge>
            <span class={css({ fontFamily: 'mono', fontSize: '11px', color: 'ink.muted' })}>
              {flowMode() === 'agent' ? 'Vercel AI SDK Tool Loop' : 'Hybrid BM25 + Vector'}
            </span>
          </div>

          <div>
            <h3
              class={css({
                fontSize: 'lg',
                fontWeight: '700',
                color: 'ink.primary',
                letterSpacing: '-0.015em',
                lineHeight: '1.3',
              })}
            >
              {currentStage().headline}
            </h3>
            <p class={css({ fontSize: 'sm', color: 'ink.secondary', mt: '2', lineHeight: '1.65' })}>
              {currentStage().summary}
            </p>
          </div>

          <div
            class={css({
              p: '3.5',
              borderRadius: 'lg',
              bg: 'canvas',
              borderWidth: '1px',
              borderColor: 'border.subtle',
              mt: 'auto',
            })}
          >
            <div
              class={css({
                fontSize: '11px',
                fontWeight: '700',
                color: 'accent.default',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              })}
            >
              {t('anim_why_heading')}
            </div>
            <p class={css({ fontSize: 'xs', color: 'ink.primary', mt: '1', lineHeight: '1.6' })}>
              {currentStage().whyItMatters}
            </p>
          </div>

          <div class={css({ display: 'flex', justifyContent: 'flex-end' })}>
            <Button
              id="anim-try-workbench-btn"
              size="sm"
              variant="outline"
              onClick={props.onJumpToWorkbench}
            >
              {t('anim_try_workbench')}
              <ArrowRight size={13} />
            </Button>
          </div>
        </section>

        {/* Right: Live Data Payload Inspector */}
        <section
          class={css({
            bg: 'surface.elevated',
            borderRadius: 'xl',
            borderWidth: '1px',
            borderColor: 'border.subtle',
            boxShadow: 'card',
            p: '5',
            display: 'flex',
            flexDirection: 'column',
            gap: '3',
            minW: 0,
          })}
        >
          <div class={css({ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2' })}>
            <div class={css({ display: 'flex', alignItems: 'center', gap: '2' })}>
              <Layers size={15} class={css({ color: 'vector.default' })} />
              <h3 class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
                {t('anim_payload_heading')}
              </h3>
            </div>
            <span class={css({ fontFamily: 'mono', fontSize: '11px', color: 'ink.muted' })}>
              {currentStage().payloadTitle}
            </span>
          </div>

          <pre
            class={css({
              flex: 1,
              bg: 'ink.950',
              color: '#F4F3EF',
              p: '4',
              borderRadius: 'lg',
              fontSize: 'xs',
              lineHeight: '1.65',
              fontFamily: 'mono',
              overflowX: 'auto',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              margin: 0,
              minH: '190px',
            })}
          >
            <code>{currentStage().payload}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
