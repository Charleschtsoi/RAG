import { createEffect, createMemo, createSignal, For, onCleanup, Show } from 'solid-js';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  GitBranch,
  Link2,
  Cpu,
  Layers,
  Code2,
  Copy,
  Check,
  ArrowRight,
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  Send,
} from 'lucide-solid';
import { css } from 'styled-system/css';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { SegmentedControl } from './ui/ArkControls';
import { currentLocale, t } from '../lib/i18n';
import type { HybridRagIndex, RagConfig } from '../engine/rag';
import {
  LANGCHAIN_CASE_PRESETS,
  runLangChainRealCase,
  type ConfidenceLevel,
} from '../engine/langchainCase';

type FrameworkMode = 'langgraph' | 'langchain';
type GraphScenario = 'retry' | 'direct';

interface TraceStep {
  nodeId:
    | 'start'
    | 'retrieve'
    | 'grade'
    | 'rewrite'
    | 'generate'
    | 'checkpoint'
    | 'lcel-0'
    | 'lcel-1'
    | 'lcel-2'
    | 'lcel-3'
    | 'lcel-4';
  edgeId: string;
  badge: string;
  tone: 'neutral' | 'vector' | 'agent' | 'accent';
  title: string;
  description: string;
  conceptLabel: string;
  conceptBody: string;
  stateJson: string;
}

const LCEL_CODE = `import { z } from 'zod';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { RunnableSequence } from '@langchain/core/runnables';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

// Structured output schema capturing Question Type + Confidence Gate
const AnswerSchema = z.object({
  questionType: z.enum(['Deployment', 'Architecture', 'Agents', 'Production', 'OutOfDomain']),
  confidenceScore: z.number().min(0).max(100),
  confidenceLevel: z.enum(['high', 'medium', 'low']),
  citations: z.array(z.string()),
  answer: z.string(),
});

const llm = new ChatGoogleGenerativeAI({ model: 'gemini-2.5-flash' })
  .withStructuredOutput(AnswerSchema);

// Linear LCEL chain: Classify + Retrieve -> Prompt & Confidence Gate -> Structured Output
const ragCaseChain = RunnableSequence.from([
  async (input: { question: string }) => {
    const docs = await hybridRetriever.invoke(input.question);
    const questionType = classifyIntent(input.question, docs);
    const confidence = computeConfidence(docs, questionType);
    return { question: input.question, questionType, confidence, context: formatDocs(docs) };
  },
  ChatPromptTemplate.fromTemplate(
    'Category: {questionType} | Confidence: {confidence}%\\n' +
    'If confidence < 40%, decline safely without guessing.\\n' +
    'Context:\\n{context}\\n\\nUser: {question}'
  ),
  llm,
]);

const structuredResult = await ragCaseChain.invoke({ question });`;

const LANGGRAPH_CODE = `import { Annotation, StateGraph, START, END, MemorySaver } from '@langchain/langgraph';

// 1. Typed shared State with reducers
const AgentState = Annotation.Root({
  query: Annotation<string>(),
  docs: Annotation<string[]>(),
  gradeScore: Annotation<number>(),
  retries: Annotation<number>(),
  answer: Annotation<string>(),
});

// 2. Define nodes + cyclic conditional edge (Corrective RAG)
const graph = new StateGraph(AgentState)
  .addNode('retrieve', retrieveNode)
  .addNode('grade_docs', gradeDocsNode)
  .addNode('rewrite_query', rewriteQueryNode)
  .addNode('generate', generateNode)
  .addEdge(START, 'retrieve')
  .addEdge('retrieve', 'grade_docs')
  .addConditionalEdges('grade_docs', (s) =>
    s.gradeScore >= 0.7 || s.retries >= 2 ? 'generate' : 'rewrite_query'
  )
  .addEdge('rewrite_query', 'retrieve') // <-- Cycle!
  .addEdge('generate', END)
  .compile({ checkpointer: new MemorySaver() });

// 3. Persistent thread execution + resumable checkpoints
const result = await graph.invoke(
  { query: 'embed widget', docs: [], gradeScore: 0, retries: 0, answer: '' },
  { configurable: { thread_id: 'session-42' } }
);`;

export function LangGraphExplainer(props: {
  index: () => HybridRagIndex;
  ragConfig: () => RagConfig;
  onAskInWorkbench: () => void;
}) {
  const [framework, setFramework] = createSignal<FrameworkMode>('langchain');
  const [scenario, setScenario] = createSignal<GraphScenario>('retry');
  const [stepIndex, setStepIndex] = createSignal(0);
  const [isPlaying, setIsPlaying] = createSignal(true);
  const [codeTab, setCodeTab] = createSignal<FrameworkMode>('langchain');
  const [copied, setCopied] = createSignal(false);

  // Live LangChain Real Case state
  const [caseDraft, setCaseDraft] = createSignal(LANGCHAIN_CASE_PRESETS[0].queryEn);
  const [activeCaseQuery, setActiveCaseQuery] = createSignal(LANGCHAIN_CASE_PRESETS[0].queryEn);
  const [activePresetId, setActivePresetId] = createSignal<string | null>(
    LANGCHAIN_CASE_PRESETS[0].id
  );

  const isZh = () => currentLocale() === 'zh-HK';

  // Keep preset text synced when switching EN <-> zh-HK if user selected a preset
  createEffect(() => {
    const pid = activePresetId();
    if (!pid) return;
    const preset = LANGCHAIN_CASE_PRESETS.find((p) => p.id === pid);
    if (!preset) return;
    const nextQ = isZh() ? preset.queryZh : preset.queryEn;
    setCaseDraft(nextQ);
    setActiveCaseQuery(nextQ);
  });

  const liveCase = createMemo(() =>
    runLangChainRealCase({
      query: activeCaseQuery(),
      locale: currentLocale(),
      index: props.index(),
      ragConfig: props.ragConfig(),
    })
  );

  const runCustomCase = (e?: Event) => {
    e?.preventDefault();
    const q = caseDraft().trim();
    if (!q) return;
    setActivePresetId(null);
    setActiveCaseQuery(q);
    setStepIndex(0);
    setIsPlaying(true);
  };

  const selectPreset = (presetId: string) => {
    const preset = LANGCHAIN_CASE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const q = isZh() ? preset.queryZh : preset.queryEn;
    setActivePresetId(preset.id);
    setCaseDraft(q);
    setActiveCaseQuery(q);
    setStepIndex(0);
    setIsPlaying(true);
  };

  const confidenceTone = (level: ConfidenceLevel) =>
    level === 'high' ? 'accent' : level === 'medium' ? 'agent' : 'neutral';

  const confidenceColorHex = (level: ConfidenceLevel) =>
    level === 'high' ? '#0F766E' : level === 'medium' ? '#B45309' : '#B91C1C';

  const confidenceLabel = (level: ConfidenceLevel) =>
    level === 'high' ? t('lg_conf_high') : level === 'medium' ? t('lg_conf_medium') : t('lg_conf_low');

  const steps = createMemo<TraceStep[]>(() => {
    if (framework() === 'langchain') {
      const res = liveCase();
      const cls = res.classification;
      const conf = res.confidence;
      const catLabel = isZh() ? cls.labelZh : cls.labelEn;
      const runnerUp = isZh() ? cls.runnerUpZh : cls.runnerUpEn;
      const topChunk = res.retrieved[0];
      const topScorePct = topChunk ? Math.round(topChunk.hybridScore * 100) : 0;

      const retrievedPreview =
        res.retrieved.length > 0
          ? res.retrieved.slice(0, 3).map((r, i) => ({
              rank: i + 1,
              id: r.chunk.id,
              docTitle: r.chunk.docTitle,
              hybrid: `${Math.round(r.hybridScore * 100)}%`,
              vector: `${Math.round(r.vectorScore * 100)}%`,
              bm25: `${Math.round(r.bm25Score * 100)}%`,
              matchedTerms: r.matchedTerms,
            }))
          : [];

      if (isZh()) {
        return [
          {
            nodeId: 'lcel-0',
            edgeId: 'none',
            badge: 'LCEL 1 · INTENT',
            tone: cls.categoryId === 'out_of_domain' ? 'agent' : 'vector',
            title: `1. 問題分類路由器：辨識為「${catLabel}」`,
            description:
              cls.categoryId === 'out_of_domain'
                ? 'LangChain 第一站先對使用者輸入做意圖與領域分類。此提問未命中任何知識庫領域訊號，系統立即標記為「超出範圍」以準備攔截幻覺。'
                : `收到真實輸入後，分類 Runnable 擷取關鍵特徵詞（${cls.matchedSignals.join('、') || '語意匹配'}），判定最相關類別為「${catLabel}」（意圖信心 ${Math.round(cls.intentConfidence * 100)}%），次高候選為「${runnerUp}」。`,
            conceptLabel: '為什麼 LangChain 要先做問題分類？',
            conceptBody:
              '在進入昂貴的 LLM 之前先辨識問題類型，就能動態挑選專屬 Prompt 模板、過濾對應向量分類，並在無關提問時提早降級處理。',
            stateJson: JSON.stringify(
              {
                userInput: res.query,
                detectedCategory: cls.labelZh,
                categoryId: cls.categoryId,
                intentConfidence: `${Math.round(cls.intentConfidence * 100)}%`,
                matchedSignals: cls.matchedSignals,
                runnerUpCategory: cls.runnerUpZh,
              },
              null,
              2
            ),
          },
          {
            nodeId: 'lcel-1',
            edgeId: 'lcel-e01',
            badge: 'LCEL 2 · RETRIEVE',
            tone: 'vector',
            title: `2. 混合檢索器：命中 ${res.retrieved.length} 個切塊（最高 ${topScorePct}%）`,
            description:
              res.retrieved.length > 0
                ? `Retriever 針對目前線上索引執行 BM25 + 向量餘弦混合檢索，最高分命中「${topChunk.chunk.docTitle}」（${topChunk.chunk.id}，混合分數 ${topScorePct}%）。`
                : '檢索器在目前知識庫中找不到匹配切塊（0 筆命中），將直接把檢索強度 0% 傳遞給下一站的信心度評分閘門。',
            conceptLabel: '檢索分數是回答信心度的核心依據',
            conceptBody:
              '不要只靠 LLM 自己喊「我很確定」——透過真實的向量相似度與 BM25 詞彙覆蓋率，才能客觀衡量知識庫是否真的有答案。',
            stateJson: JSON.stringify(
              {
                retrieverConfig: {
                  topK: props.ragConfig().topK,
                  vectorWeightAlpha: props.ragConfig().alpha,
                },
                chunksRetrieved: res.retrieved.length,
                topMatches: retrievedPreview,
              },
              null,
              2
            ),
          },
          {
            nodeId: 'lcel-2',
            edgeId: 'lcel-e12',
            badge: `LCEL 3 · CONFIDENCE ${conf.overallScore}%`,
            tone: confidenceTone(conf.level),
            title: `3. 信心度閘門與提示詞組裝：${conf.overallScore}%（${confidenceLabel(conf.level)}）`,
            description: `綜合「檢索強度 ${conf.retrievalStrength}% × 0.52 + 意圖契合 ${conf.intentAlignment}% × 0.26 + 證據覆蓋 ${conf.evidenceCoverage}% × 0.22」，得出總信心度 ${conf.overallScore}%，決定執行：${conf.actionZh}。`,
            conceptLabel: '透明可解釋的信心度評分（Confidence Gate）',
            conceptBody:
              '高信心（≥68%）直接引用作答；中信心（40–67%）附帶說明並建議補強；低信心（<40%）觸發安全拒答，避免模型胡謅。',
            stateJson: JSON.stringify(
              {
                confidenceScore: `${conf.overallScore}%`,
                confidenceLevel: conf.level.toUpperCase(),
                formulaBreakdown: {
                  retrievalStrength: `${conf.retrievalStrength}% (52% weight)`,
                  intentAlignment: `${conf.intentAlignment}% (26% weight)`,
                  evidenceCoverage: `${conf.evidenceCoverage}% (22% weight)`,
                },
                recommendedAction: conf.actionZh,
              },
              null,
              2
            ),
          },
          {
            nodeId: 'lcel-3',
            edgeId: 'lcel-e23',
            badge: conf.level === 'low' ? 'LCEL 4 · GUARDRAIL' : 'LCEL 4 · MODEL',
            tone: conf.level === 'low' ? 'agent' : 'accent',
            title:
              conf.level === 'low'
                ? '4. 護欄攔截：信心度過低，跳過自由生成並回傳安全引導'
                : `4. ChatModel 依檢索依據生成（預估 ~${res.estimatedTokens.input} / ${res.estimatedTokens.output} tok）`,
            description:
              conf.level === 'low'
                ? '因為信心度低於 40% 門檻，LCEL 管線不讓 LLM 憑空作答，改回傳明確的領域邊界提示，或轉交 LangGraph 啟用外部工具。'
                : 'ChatPromptTemplate 將分類結果、信心度與前 3 筆切塊注入提示詞，由 ChatModel 串流輸出附編號引用的回答。',
            conceptLabel: '用程式化規則控制模型邊界',
            conceptBody: '把分類與信心門檻放在 Prompt 組裝層，能大幅減少幻覺並節省無效提問的 Token 消耗。',
            stateJson: res.promptPreview,
          },
          {
            nodeId: 'lcel-4',
            edgeId: 'lcel-e34',
            badge: 'LCEL 5 · ZOD OUTPUT',
            tone: confidenceTone(conf.level),
            title: `5. StructuredOutputParser 輸出型別安全 JSON（${res.structuredOutput.citations.length} 筆引用）`,
            description:
              '最後透過 Zod Schema 輸出標準 JSON，讓前端網頁或嵌入式 Widget 能同時渲染「問題分類標籤」、「信心度進度條」、「引用來源」與「最終回覆」。',
            conceptLabel: '可直接驅動 UI 元件的結構化輸出',
            conceptBody:
              '前端不只拿到一段純文字，還能依據 confidenceLevel 顯示「轉接真人客服」按鈕或引用卡片。',
            stateJson: JSON.stringify(res.structuredOutput, null, 2),
          },
        ];
      }

      return [
        {
          nodeId: 'lcel-0',
          edgeId: 'none',
          badge: 'LCEL 1 · INTENT',
          tone: cls.categoryId === 'out_of_domain' ? 'agent' : 'vector',
          title: `1. Intent Classifier: Routed to "${catLabel}"`,
          description:
            cls.categoryId === 'out_of_domain'
              ? 'First, LangChain classifies the real user input against known domain categories. No domain signals matched, so it flags the query as Out of Domain before hitting the LLM.'
              : `From the user's real query, the classifier extracts domain signals (${cls.matchedSignals.join(', ') || 'semantic match'}) and assigns "${catLabel}" (${Math.round(cls.intentConfidence * 100)}% intent fit; runner-up: "${runnerUp}").`,
          conceptLabel: 'Why Classify Question Type First?',
          conceptBody:
            'Knowing the question category up front lets your chain pick specialized prompt templates, apply vector metadata filters, and short-circuit off-topic queries.',
          stateJson: JSON.stringify(
            {
              userInput: res.query,
              detectedCategory: cls.labelEn,
              categoryId: cls.categoryId,
              intentConfidence: `${Math.round(cls.intentConfidence * 100)}%`,
              matchedSignals: cls.matchedSignals,
              runnerUpCategory: cls.runnerUpEn,
            },
            null,
            2
          ),
        },
        {
          nodeId: 'lcel-1',
          edgeId: 'lcel-e01',
          badge: 'LCEL 2 · RETRIEVE',
          tone: 'vector',
          title: `2. Hybrid Retriever: ${res.retrieved.length} Chunks Matched (Top ${topScorePct}%)`,
          description:
            res.retrieved.length > 0
              ? `Runs real hybrid BM25 + vector cosine search against your active index. Top hit: "${topChunk.chunk.docTitle}" (${topChunk.chunk.id}, ${topScorePct}% hybrid score).`
              : 'Zero chunks matched in the active knowledge base (0% retrieval strength), immediately signaling low grounding to the confidence gate.',
          conceptLabel: 'Objective Grounding Signals',
          conceptBody:
            'Never rely solely on an LLM claiming "I am confident"—real cosine similarity and lexical term coverage measure whether evidence actually exists.',
          stateJson: JSON.stringify(
            {
              retrieverConfig: {
                topK: props.ragConfig().topK,
                vectorWeightAlpha: props.ragConfig().alpha,
              },
              chunksRetrieved: res.retrieved.length,
              topMatches: retrievedPreview,
            },
            null,
            2
          ),
        },
        {
          nodeId: 'lcel-2',
          edgeId: 'lcel-e12',
          badge: `LCEL 3 · CONFIDENCE ${conf.overallScore}%`,
          tone: confidenceTone(conf.level),
          title: `3. Confidence Gate & Prompt: ${conf.overallScore}% (${confidenceLabel(conf.level)})`,
          description: `Combines Retrieval Strength (${conf.retrievalStrength}% × 0.52) + Intent Fit (${conf.intentAlignment}% × 0.26) + Evidence Coverage (${conf.evidenceCoverage}% × 0.22) = ${conf.overallScore}%. Routing decision: ${conf.actionEn}.`,
          conceptLabel: 'Transparent Confidence Calibration',
          conceptBody:
            'High (≥68%) answers directly with citations; Medium (40–67%) answers with a caveat or suggests LangGraph query rewrite; Low (<40%) refuses safely to prevent hallucination.',
          stateJson: JSON.stringify(
            {
              confidenceScore: `${conf.overallScore}%`,
              confidenceLevel: conf.level.toUpperCase(),
              formulaBreakdown: {
                retrievalStrength: `${conf.retrievalStrength}% (52% weight)`,
                intentAlignment: `${conf.intentAlignment}% (26% weight)`,
                evidenceCoverage: `${conf.evidenceCoverage}% (22% weight)`,
              },
              recommendedAction: conf.actionEn,
            },
            null,
            2
          ),
        },
        {
          nodeId: 'lcel-3',
          edgeId: 'lcel-e23',
          badge: conf.level === 'low' ? 'LCEL 4 · GUARDRAIL' : 'LCEL 4 · MODEL',
          tone: conf.level === 'low' ? 'agent' : 'accent',
          title:
            conf.level === 'low'
              ? '4. Guardrail Triggered: Low Confidence Skips Ungrounded Generation'
              : `4. ChatModel Synthesizes Grounded Draft (~${res.estimatedTokens.input} in / ${res.estimatedTokens.output} out tok)`,
          description:
            conf.level === 'low'
              ? 'Because overall confidence fell below 40%, the chain blocks speculative LLM output and emits a transparent safe fallback guiding the user back on topic.'
              : 'ChatPromptTemplate binds the detected category, confidence score, and top retrieved chunks so the model streams a strictly grounded response.',
          conceptLabel: 'Deterministic Guardrails Before Generation',
          conceptBody:
            'Gating generation on calibrated retrieval confidence prevents confident-sounding hallucinations and saves wasted LLM tokens.',
          stateJson: res.promptPreview,
        },
        {
          nodeId: 'lcel-4',
          edgeId: 'lcel-e34',
          badge: 'LCEL 5 · ZOD OUTPUT',
          tone: confidenceTone(conf.level),
          title: `5. StructuredOutputParser Emits Typed JSON (${res.structuredOutput.citations.length} citations)`,
          description:
            'Parses the final output into a strict Zod object containing questionType, confidenceScore, confidenceLevel, recommendedAction, citations, and answer.',
          conceptLabel: 'UI-Ready Structured Contract',
          conceptBody:
            'Your SolidJS webpage or widget can render category badges, confidence bars, citation chips, or a "Talk to Human" button based on confidenceLevel.',
          stateJson: JSON.stringify(res.structuredOutput, null, 2),
        },
      ];
    }

    // LangGraph StateGraph (Cyclic Corrective RAG)
    if (scenario() === 'direct') {
      if (isZh()) {
        return [
          {
            nodeId: 'start',
            edgeId: 'none',
            badge: 'GRAPH · START',
            tone: 'neutral',
            title: 'START：初始化具型別的共享 AgentState',
            description:
              'LangGraph 以 StateGraph 為核心。所有節點讀寫同一份具型別的 State 物件，並綁定 thread_id 以便持久化記憶。',
            conceptLabel: 'Typed State + Reducers',
            conceptBody: '每個節點只需回傳「要更新的欄位差集」，LangGraph 會自動依據 Reducer 合併狀態。',
            stateJson: `{\n  "thread_id": "session-42",\n  "query": "Shadow DOM widget embed",\n  "docs": [],\n  "gradeScore": 0,\n  "retries": 0,\n  "checkpoint": "step_0"\n}`,
          },
          {
            nodeId: 'retrieve',
            edgeId: 'lg-e-start-ret',
            badge: 'NODE · RETRIEVE',
            tone: 'vector',
            title: 'retrieve 節點：執行混合檢索並寫入 docs',
            description: '查詢明確命中「網頁嵌入」文件，節點回傳 { docs: [...] } 更新共享狀態。',
            conceptLabel: '節點即純函式（Node = Function）',
            conceptBody: 'LangGraph 節點內部可直接重用 LangChain 的檢索器或任何自訂 TypeScript 函式。',
            stateJson: `{\n  "thread_id": "session-42",\n  "query": "Shadow DOM widget embed",\n  "docs": ["doc-webpage-embed#c1", "doc-webpage-embed#c2"],\n  "gradeScore": 0,\n  "retries": 0\n}`,
          },
          {
            nodeId: 'grade',
            edgeId: 'lg-e-ret-grade',
            badge: 'CONDITIONAL EDGE',
            tone: 'agent',
            title: 'grade_docs 節點 + 條件邊：相關度 0.91 → 直接通過！',
            description:
              '評分節點確認檢索文件高度相關（0.91 ≥ 0.70），條件邊（Conditional Edge）路由選擇上方 YES 路徑前往 generate。',
            conceptLabel: '動態條件路由（Conditional Edges）',
            conceptBody: '由程式邏輯或小型裁判模型決定下一個節點，讓圖能依據即時品質動態分流。',
            stateJson: `{\n  "query": "Shadow DOM widget embed",\n  "docs": ["doc-webpage-embed#c1", "doc-webpage-embed#c2"],\n  "gradeScore": 0.91,\n  "retries": 0,\n  "nextEdge": "YES → generate"\n}`,
          },
          {
            nodeId: 'generate',
            edgeId: 'lg-e-grade-gen',
            badge: 'NODE · GENERATE',
            tone: 'accent',
            title: 'generate 節點：產出附帶引用依據的回答',
            description: '僅在文件品質通過檢查後才呼叫主 LLM 生成回答，避免把低品質切塊塞給模型造成幻覺。',
            conceptLabel: '高品質把關',
            conceptBody: '把「檢索評分」與「生成回答」拆成獨立節點，可針對每個節點單獨設定模型與預算。',
            stateJson: `{\n  "gradeScore": 0.91,\n  "retries": 0,\n  "answer": "使用 <script> 載入 rag-widget.js 並放置 <rag-assistant-widget> 即可隔離樣式 [1]..."\n}`,
          },
          {
            nodeId: 'checkpoint',
            edgeId: 'lg-e-gen-end',
            badge: 'CHECKPOINT · END',
            tone: 'accent',
            title: 'Checkpointer 存檔與 END（支援人工審批暫停）',
            description:
              'Checkpointer 將最終 State 寫入資料庫，支援多輪對話記憶、Time-Travel 重播除錯與 Human-in-the-Loop 審批。',
            conceptLabel: '持久化與 Time-Travel',
            conceptBody: '每走完一個節點都會留下快照；即使伺服器重啟或等待人工核准，仍可從中斷點無縫續跑。',
            stateJson: `{\n  "thread_id": "session-42",\n  "status": "COMPLETED",\n  "retries": 0,\n  "checkpoint": "step_4_saved"\n}`,
          },
        ];
      }

      return [
        {
          nodeId: 'start',
          edgeId: 'none',
          badge: 'GRAPH · START',
          tone: 'neutral',
          title: 'START: Initialize Typed Shared AgentState',
          description:
            'LangGraph centers around a typed StateGraph. Every node reads and returns partial diffs to one shared State bound to a persistent thread_id.',
          conceptLabel: 'Typed State + Reducers',
          conceptBody: 'Nodes return partial updates only; reducers deterministically merge fields like messages or retry counts.',
          stateJson: `{\n  "thread_id": "session-42",\n  "query": "Shadow DOM widget embed",\n  "docs": [],\n  "gradeScore": 0,\n  "retries": 0,\n  "checkpoint": "step_0"\n}`,
        },
        {
          nodeId: 'retrieve',
          edgeId: 'lg-e-start-ret',
          badge: 'NODE · RETRIEVE',
          tone: 'vector',
          title: 'retrieve Node: Fetch Hybrid Chunks into State',
          description: 'A specific query matches the webpage embedding docs cleanly and updates state.docs.',
          conceptLabel: 'Nodes Wrap Any Logic',
          conceptBody: 'Inside a LangGraph node you can call LangChain retrievers, Vercel AI SDK, or plain TypeScript functions.',
          stateJson: `{\n  "thread_id": "session-42",\n  "query": "Shadow DOM widget embed",\n  "docs": ["doc-webpage-embed#c1", "doc-webpage-embed#c2"],\n  "gradeScore": 0,\n  "retries": 0\n}`,
        },
        {
          nodeId: 'grade',
          edgeId: 'lg-e-ret-grade',
          badge: 'CONDITIONAL EDGE',
          tone: 'agent',
          title: 'grade_docs + Conditional Edge: 0.91 → Route Direct!',
          description:
            'The grader verifies high relevance (0.91 >= 0.70), so the conditional edge takes the YES branch straight to generate.',
          conceptLabel: 'Dynamic Conditional Routing',
          conceptBody: 'Routing functions inspect live state at runtime to decide which node runs next.',
          stateJson: `{\n  "query": "Shadow DOM widget embed",\n  "docs": ["doc-webpage-embed#c1", "doc-webpage-embed#c2"],\n  "gradeScore": 0.91,\n  "retries": 0,\n  "nextEdge": "YES → generate"\n}`,
        },
        {
          nodeId: 'generate',
          edgeId: 'lg-e-grade-gen',
          badge: 'NODE · GENERATE',
          tone: 'accent',
          title: 'generate Node: Synthesize Grounded Answer',
          description: 'Only verified high-signal chunks reach the generator LLM, eliminating hallucinations from weak retrieval.',
          conceptLabel: 'Quality-Gated Generation',
          conceptBody: 'Separating grading from generation lets you pair cheap fast grader models with stronger answer models.',
          stateJson: `{\n  "gradeScore": 0.91,\n  "retries": 0,\n  "answer": "Drop in <rag-assistant-widget> via a single <script> tag for zero CSS leakage [1]..."\n}`,
        },
        {
          nodeId: 'checkpoint',
          edgeId: 'lg-e-gen-end',
          badge: 'CHECKPOINT · END',
          tone: 'accent',
          title: 'Checkpointer Persist & END (Resumable Thread)',
          description:
            'The Checkpointer saves the final snapshot per thread_id, enabling multi-turn memory, replay debugging, and human-in-the-loop pause/resume.',
          conceptLabel: 'Persistence & Time-Travel',
          conceptBody: 'Every node transition writes a checkpoint so long-running agents survive restarts or wait for human approval.',
          stateJson: `{\n  "thread_id": "session-42",\n  "status": "COMPLETED",\n  "retries": 0,\n  "checkpoint": "step_4_saved"\n}`,
        },
      ];
    }

    // Retry scenario (7 steps demonstrating the actual cyclic self-correction loop!)
    if (isZh()) {
      return [
        {
          nodeId: 'start',
          edgeId: 'none',
          badge: 'GRAPH · START',
          tone: 'neutral',
          title: 'START：輸入模糊提問（觸發 Corrective RAG 示範）',
          description:
            '使用者只問了一句模糊問題「怎麼放上官網？」。這正是單線性鏈容易檢索失敗、而 LangGraph 循環圖大顯身手的場景。',
          conceptLabel: '為什麼需要循環圖（Cycle）？',
          conceptBody: '線性 DAG 只能一條路走到黑；LangGraph 允許節點檢查結果不理想時「回頭重做」。',
          stateJson: `{\n  "thread_id": "session-42",\n  "query": "怎麼放上官網？",\n  "docs": [],\n  "gradeScore": 0,\n  "retries": 0\n}`,
        },
        {
          nodeId: 'retrieve',
          edgeId: 'lg-e-start-ret',
          badge: 'PASS 1 · RETRIEVE',
          tone: 'vector',
          title: '第 1 次 retrieve：模糊詞彙導致命中相關度偏低',
          description: '檢索器只拿回一篇泛泛的簡介切塊，尚未命中 Shadow DOM 與 iframe 部署關鍵段落。',
          conceptLabel: '初次檢索寫入 State',
          conceptBody: '節點更新 docs 與狀態快照，交棒給下一站的品質裁判節點。',
          stateJson: `{\n  "query": "怎麼放上官網？",\n  "docs": ["doc-i18n-paraglide#c1 (weak match)"],\n  "gradeScore": 0,\n  "retries": 0\n}`,
        },
        {
          nodeId: 'grade',
          edgeId: 'lg-e-ret-grade',
          badge: 'CONDITIONAL · NO',
          tone: 'agent',
          title: 'grade_docs 攔截：分數 0.34 < 0.70 → 走下方修正迴圈！',
          description:
            '評分節點判定目前文件不足以回答問題！條件邊不讓它直接生成胡說八道，而是導向下方的 rewrite_query 節點。',
          conceptLabel: '條件邊攔截幻覺',
          conceptBody: 'addConditionalEdges() 根據 state.gradeScore 動態分流：不相關就走重寫迴圈，相關才放行生成。',
          stateJson: `{\n  "query": "怎麼放上官網？",\n  "gradeScore": 0.34,\n  "retries": 0,\n  "nextEdge": "NO → rewrite_query (Cycle)"\n}`,
        },
        {
          nodeId: 'rewrite',
          edgeId: 'lg-e-grade-rew',
          badge: 'CYCLE · REWRITE',
          tone: 'agent',
          title: 'rewrite_query 節點：自動改寫查詢並遞增 retries = 1',
          description:
            '節點把模糊提問改寫為精準檢索詞「Shadow DOM Web Component iframe 網頁嵌入部署」，並沿著左側回圈邊送回 retrieve！',
          conceptLabel: '自我修正迴圈（Self-Healing Cycle）',
          conceptBody: '透過 retries 計數器設定最大重試上限（retries < 2），兼顧自我修復與防止無窮迴圈。',
          stateJson: `{\n  "query": "Shadow DOM Web Component iframe 網頁嵌入部署",\n  "gradeScore": 0.34,\n  "retries": 1,\n  "nextEdge": "LOOP BACK → retrieve"\n}`,
        },
        {
          nodeId: 'retrieve',
          edgeId: 'lg-e-rew-ret',
          badge: 'PASS 2 · RETRIEVE',
          tone: 'vector',
          title: '第 2 次 retrieve：改寫後精準命中部署藍圖切塊！',
          description: '回到 retrieve 節點重新搜尋，這次精準取回 doc-webpage-embed#c1 與 doc-production-bun#c1。',
          conceptLabel: '循環回到上游節點',
          conceptBody: 'LangGraph 允許 addEdge("rewrite_query", "retrieve")，這是標準 LCEL 線性鏈無法原生表達的核心能力。',
          stateJson: `{\n  "query": "Shadow DOM Web Component iframe 網頁嵌入部署",\n  "docs": ["doc-webpage-embed#c1", "doc-production-bun#c1"],\n  "retries": 1\n}`,
        },
        {
          nodeId: 'grade',
          edgeId: 'lg-e-ret-grade',
          badge: 'CONDITIONAL · YES',
          tone: 'accent',
          title: '第 2 次 grade_docs：分數躍升至 0.89 → 放行前往 generate！',
          description: '品質檢查通過（0.89 ≥ 0.70），條件邊改走上方 YES 路徑，將高相關切塊送入 generate 節點。',
          conceptLabel: '收斂退出迴圈',
          conceptBody: '同一組節點與狀態機在第二次迭代自然收斂，大幅提升真實線上 RAG 命中率。',
          stateJson: `{\n  "docs": ["doc-webpage-embed#c1", "doc-production-bun#c1"],\n  "gradeScore": 0.89,\n  "retries": 1,\n  "nextEdge": "YES → generate"\n}`,
        },
        {
          nodeId: 'checkpoint',
          edgeId: 'lg-e-gen-end',
          badge: 'GENERATE + CHECKPOINT',
          tone: 'accent',
          title: 'generate 產出精準解答並寫入 Checkpointer 完成！',
          description:
            '生成附帶 [1][2] 引用的完整網頁部署建議，並將整個修正歷程（retries: 1）持久化保存於 Checkpointer。',
          conceptLabel: '完整可稽核性 + 人工介入點',
          conceptBody: '若加上 interruptBefore: ["generate"]，團隊甚至能在送出回答或執行寫入動作前進行人工審批！',
          stateJson: `{\n  "thread_id": "session-42",\n  "gradeScore": 0.89,\n  "retries": 1,\n  "status": "COMPLETED_AFTER_SELF_CORRECTION",\n  "checkpoint": "step_6_persisted"\n}`,
        },
      ];
    }

    return [
      {
        nodeId: 'start',
        edgeId: 'none',
        badge: 'GRAPH · START',
        tone: 'neutral',
        title: 'START: Vague Query Enters Corrective RAG Graph',
        description:
          'A user asks an underspecified question: "how to put it live?" Linear chains struggle here—this is where LangGraph cyclic graphs shine.',
        conceptLabel: 'Why Cyclic Graphs Matter',
        conceptBody: 'Linear DAGs run once and hope for the best; LangGraph lets agents inspect quality and loop back to fix bad retrieval.',
        stateJson: `{\n  "thread_id": "session-42",\n  "query": "how to put it live?",\n  "docs": [],\n  "gradeScore": 0,\n  "retries": 0\n}`,
      },
      {
        nodeId: 'retrieve',
        edgeId: 'lg-e-start-ret',
        badge: 'PASS 1 · RETRIEVE',
        tone: 'vector',
        title: 'Pass 1 retrieve: Vague Terms Yield Weak Match',
        description: 'The retriever fetches a weakly matched chunk missing the Shadow DOM and iframe deployment details.',
        conceptLabel: 'Partial State Update',
        conceptBody: 'The retrieve node returns only { docs: [...] }, which LangGraph merges into the shared State.',
        stateJson: `{\n  "query": "how to put it live?",\n  "docs": ["doc-i18n-paraglide#c1 (weak match)"],\n  "gradeScore": 0,\n  "retries": 0\n}`,
      },
      {
        nodeId: 'grade',
        edgeId: 'lg-e-ret-grade',
        badge: 'CONDITIONAL · NO',
        tone: 'agent',
        title: 'grade_docs Intercepts: 0.34 < 0.70 → Loop to Rewrite!',
        description:
          'The grader detects weak grounding (0.34 < 0.70). Instead of hallucinating an answer, the conditional edge routes down to rewrite_query.',
        conceptLabel: 'Conditional Edge Guardrail',
        conceptBody: 'addConditionalEdges() inspects live state.gradeScore at runtime and diverts low-confidence runs.',
        stateJson: `{\n  "query": "how to put it live?",\n  "gradeScore": 0.34,\n  "retries": 0,\n  "nextEdge": "NO → rewrite_query (Cycle)"\n}`,
      },
      {
        nodeId: 'rewrite',
        edgeId: 'lg-e-grade-rew',
        badge: 'CYCLE · REWRITE',
        tone: 'agent',
        title: 'rewrite_query Node: Refine Query & Increment retries = 1',
        description:
          'Expands the vague prompt into "Shadow DOM Web Component iframe webpage deployment" and follows the cycle edge back into retrieve!',
        conceptLabel: 'Bounded Self-Correction Cycle',
        conceptBody: 'Tracking state.retries guarantees safe loop termination (retries < 2) so the graph never spins forever.',
        stateJson: `{\n  "query": "Shadow DOM Web Component iframe webpage deployment",\n  "gradeScore": 0.34,\n  "retries": 1,\n  "nextEdge": "LOOP BACK → retrieve"\n}`,
      },
      {
        nodeId: 'retrieve',
        edgeId: 'lg-e-rew-ret',
        badge: 'PASS 2 · RETRIEVE',
        tone: 'vector',
        title: 'Pass 2 retrieve: Refined Query Hits Exact Deploy Docs!',
        description: 'Execution loops back into retrieve, now pulling doc-webpage-embed#c1 and doc-production-bun#c1 with high relevance.',
        conceptLabel: 'True Graph Cycle',
        conceptBody: 'addEdge("rewrite_query", "retrieve") creates a true stateful cycle—something linear LCEL chains cannot express cleanly.',
        stateJson: `{\n  "query": "Shadow DOM Web Component iframe webpage deployment",\n  "docs": ["doc-webpage-embed#c1", "doc-production-bun#c1"],\n  "retries": 1\n}`,
      },
      {
        nodeId: 'grade',
        edgeId: 'lg-e-ret-grade',
        badge: 'CONDITIONAL · YES',
        tone: 'accent',
        title: 'Pass 2 grade_docs: Score Jumps to 0.89 → Route to Generate!',
        description: 'Relevance now clears the 0.70 bar (0.89), so the conditional edge exits the retry loop and routes forward to generate.',
        conceptLabel: 'Convergent Exit',
        conceptBody: 'The exact same graph nodes converge cleanly on Pass 2 without manual orchestration glue code.',
        stateJson: `{\n  "docs": ["doc-webpage-embed#c1", "doc-production-bun#c1"],\n  "gradeScore": 0.89,\n  "retries": 1,\n  "nextEdge": "YES → generate"\n}`,
      },
      {
        nodeId: 'checkpoint',
        edgeId: 'lg-e-gen-end',
        badge: 'GENERATE + CHECKPOINT',
        tone: 'accent',
        title: 'generate Synthesizes Answer & Checkpointer Persists State',
        description:
          'Outputs the verified Shadow DOM / iframe guide with citations and persists the full trajectory (retries: 1) in the Checkpointer.',
        conceptLabel: 'Auditability & Human-in-the-Loop',
        conceptBody: 'Add interruptBefore: ["generate"] (or before tool mutations) to pause for human sign-off and resume from the exact checkpoint.',
        stateJson: `{\n  "thread_id": "session-42",\n  "gradeScore": 0.89,\n  "retries": 1,\n  "status": "COMPLETED_AFTER_SELF_CORRECTION",\n  "checkpoint": "step_6_persisted"\n}`,
      },
    ];
  });

  const handleFrameworkChange = (next: FrameworkMode) => {
    setFramework(next);
    setCodeTab(next);
    setStepIndex(0);
    setIsPlaying(true);
  };

  const handleScenarioChange = (next: GraphScenario) => {
    setScenario(next);
    setStepIndex(0);
    setIsPlaying(true);
  };

  createEffect(() => {
    if (!isPlaying()) return;
    const total = steps().length;
    const timer = window.setInterval(() => {
      setStepIndex((prev) => (prev + 1) % total);
    }, 2800);
    onCleanup(() => window.clearInterval(timer));
  });

  const activeStep = createMemo(() => steps()[stepIndex()] ?? steps()[0]);

  const jumpToStep = (idx: number) => {
    setStepIndex(idx);
    setIsPlaying(false);
  };

  const jumpToNode = (nodeId: TraceStep['nodeId']) => {
    const idx = steps().findIndex((s) => s.nodeId === nodeId);
    if (idx >= 0) jumpToStep(idx);
  };

  const stepPrev = () => {
    setIsPlaying(false);
    const total = steps().length;
    setStepIndex((prev) => (prev + total - 1) % total);
  };

  const stepNext = () => {
    setIsPlaying(false);
    const total = steps().length;
    setStepIndex((prev) => (prev + 1) % total);
  };

  const replay = () => {
    setStepIndex(0);
    setIsPlaying(true);
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(codeTab() === 'langgraph' ? LANGGRAPH_CODE : LCEL_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const lgNodeStyle = (nodeId: TraceStep['nodeId'], accent: string, soft: string) => {
    const isActive =
      activeStep().nodeId === nodeId ||
      (nodeId === 'generate' && activeStep().nodeId === 'checkpoint' && scenario() === 'retry');
    return {
      fill: isActive ? soft : '#FAF9F6',
      stroke: isActive ? accent : '#DBD6C9',
      strokeWidth: isActive ? 2.5 : 1.35,
      badgeFill: isActive ? accent : '#EBE7DE',
      badgeText: isActive ? '#FFFFFF' : '#575C68',
      titleFill: isActive ? '#141518' : '#3F434D',
    };
  };

  const lgEdge = (edgeId: string, color: string) => {
    const active = activeStep().edgeId === edgeId;
    return {
      stroke: active ? color : '#D6D2C7',
      'stroke-width': active ? 2.6 : 1.5,
      class: active ? 'rag-flow-active-edge' : undefined,
    };
  };

  const comparisonCards = () => {
    if (isZh()) {
      return [
        {
          name: 'LangChain (LCEL)',
          role: '線性組合管線（DAG）',
          tone: 'vector' as const,
          icon: Link2,
          bestFor: '標準單次 RAG、問題意圖分類 + 信心度閘門、文件載入與結構化 JSON 擷取。',
          strength: '統一的 Runnable 介面（.pipe / stream / batch / fallback）與豐富生態系整合器。',
          limitation: '不適合需要動態重試迴圈、多代理交接或長時暫停恢復的複雜狀態流程。',
        },
        {
          name: 'LangGraph (StateGraph)',
          role: '有狀態循環圖（Stateful Cycles）',
          tone: 'agent' as const,
          icon: GitBranch,
          bestFor: 'Corrective RAG 自我修正、多步驟智能體、人工審批（Human-in-the-Loop）、多代理協作。',
          strength: '具型別共享 State、條件邊動態迴圈、Checkpointer 持久化與 Time-Travel 除錯。',
          limitation: '概念比單純管線稍重，簡單單輪問答不一定要動用完整圖狀態機。',
        },
        {
          name: 'Vercel AI SDK',
          role: '輕量 TypeScript 串流與工具迴圈',
          tone: 'accent' as const,
          icon: Cpu,
          bestFor: 'Web 前端（SolidJS / Next.js / Bun API）即時串流聊天、Zod 工具調用與輕量智能體。',
          strength: '體積小、原生 TypeScript 體驗極佳，搭配本示範平台可直接從 Bun / Edge 串流到瀏覽器。',
          limitation: '若需跨天暫停/人工核准的持久工作流引擎，通常會結合 LangGraph 後端服務使用。',
        },
      ];
    }

    return [
      {
        name: 'LangChain (LCEL)',
        role: 'Linear Composable Pipelines (DAG)',
        tone: 'vector' as const,
        icon: Link2,
        bestFor: 'Single-pass RAG, intent routing + confidence gating, document loaders, and structured JSON output.',
        strength: 'Unified Runnable interface (.pipe / .stream / .batch / .withFallbacks) and a massive integration ecosystem.',
        limitation: 'Linear DAGs get awkward when agents need retry loops, dynamic branching, or resumable pauses.',
      },
      {
        name: 'LangGraph (StateGraph)',
        role: 'Stateful Cyclic Agent Graphs',
        tone: 'agent' as const,
        icon: GitBranch,
        bestFor: 'Corrective RAG (self-healing retrieval), multi-agent workflows, durable memory, and human-in-the-loop approvals.',
        strength: 'Typed shared State with reducers, conditional cyclic edges, durable Checkpointers, and time-travel debugging.',
        limitation: 'More upfront graph modeling—overkill if you only need a fixed single-pass prompt chain.',
      },
      {
        name: 'Vercel AI SDK',
        role: 'Lightweight TS Streaming & Tool Loops',
        tone: 'accent' as const,
        icon: Cpu,
        bestFor: 'Web-native apps (SolidJS / Next.js / Bun Edge APIs) needing fast SSE streaming and Zod tool calling.',
        strength: 'Tiny TypeScript-first ergonomics and seamless UI streaming—what powers this frontend demo.',
        limitation: 'For multi-day durable graphs with pause/resume checkpoints, pair a web frontend with a LangGraph backend.',
      },
    ];
  };

  return (
    <div class={css({ display: 'flex', flexDirection: 'column', gap: '6' })}>
      {/* Header + Mode Switch */}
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
            {t('lg_title')}
          </h2>
          <p class={css({ fontSize: 'sm', color: 'ink.secondary', mt: '1', maxW: '740px' })}>
            {t('lg_subtitle')}
          </p>
        </div>

        <SegmentedControl
          id="lg-framework-switch"
          ariaLabel="Select LangChain or LangGraph visualization"
          value={framework()}
          onChange={handleFrameworkChange}
          options={[
            { value: 'langchain', label: t('lg_mode_langchain') },
            { value: 'langgraph', label: t('lg_mode_langgraph') },
          ]}
        />
      </div>

      {/* ================= REAL CASE SIMULATOR (LANGCHAIN MODE) ================= */}
      <Show when={framework() === 'langchain'}>
        <section
          aria-label="Live LangChain real case simulator"
          class={css({
            bg: 'surface.elevated',
            borderRadius: 'xl',
            borderWidth: '1px',
            borderColor: 'border.subtle',
            boxShadow: 'card',
            p: '5',
            display: 'flex',
            flexDirection: 'column',
            gap: '4',
          })}
        >
          <div
            class={css({
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '2',
            })}
          >
            <div class={css({ display: 'flex', alignItems: 'center', gap: '2' })}>
              <Sparkles size={15} class={css({ color: 'vector.default' })} />
              <h3 class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
                {t('lg_case_heading')}
              </h3>
            </div>
            <Badge tone="vector">
              {isZh()
                ? `即時混合索引（${props.index().chunks.length} 個切塊）`
                : `Live Hybrid Index (${props.index().chunks.length} chunks)`}
            </Badge>
          </div>

          {/* Preset Real Case Chips */}
          <div class={css({ display: 'flex', flexWrap: 'wrap', gap: '2' })}>
            <For each={LANGCHAIN_CASE_PRESETS}>
              {(preset) => {
                const selected = () => activePresetId() === preset.id;
                return (
                  <button
                    id={`lc-${preset.id}`}
                    type="button"
                    onClick={() => selectPreset(preset.id)}
                    class={css({
                      px: '3',
                      py: '1.5',
                      borderRadius: 'lg',
                      borderWidth: '1px',
                      borderColor: selected() ? 'vector.default' : 'border.subtle',
                      bg: selected() ? 'vector.soft' : 'canvas',
                      color: selected() ? 'vector.text' : 'ink.secondary',
                      fontSize: 'xs',
                      fontWeight: '600',
                      cursor: 'pointer',
                      transition: 'all 150ms ease',
                      _hover: { borderColor: 'vector.border', color: 'ink.primary' },
                    })}
                  >
                    {isZh() ? preset.labelZh : preset.labelEn}
                  </button>
                );
              }}
            </For>
          </div>

          {/* User Input Form */}
          <form
            onSubmit={runCustomCase}
            class={css({ display: 'flex', gap: '2.5', flexWrap: 'wrap', alignItems: 'center' })}
          >
            <input
              id="lc-case-input"
              type="text"
              value={caseDraft()}
              onInput={(e) => setCaseDraft(e.currentTarget.value)}
              placeholder={t('lg_case_placeholder')}
              class={css({
                flex: 1,
                minW: '260px',
                h: '10',
                px: '3.5',
                borderRadius: 'lg',
                borderWidth: '1px',
                borderColor: 'border.default',
                bg: 'canvas',
                fontSize: 'sm',
                color: 'ink.primary',
                outline: 'none',
                _focus: { borderColor: 'vector.default', bg: 'surface.elevated' },
              })}
            />
            <Button id="lc-case-run-btn" type="submit" size="lg" disabled={!caseDraft().trim()}>
              <Send size={14} />
              {t('lg_case_run')}
            </Button>
          </form>

          {/* Live Classification & Confidence Summary Cards */}
          <div
            class={css({
              display: 'grid',
              gridTemplateColumns: { base: '1fr', md: 'repeat(3, 1fr)' },
              gap: '3.5',
            })}
          >
            {/* Card 1: Detected Question Type */}
            <div
              class={css({
                p: '3.5',
                borderRadius: 'lg',
                bg: 'canvas',
                borderWidth: '1px',
                borderColor: 'border.subtle',
                display: 'flex',
                flexDirection: 'column',
                gap: '2',
              })}
            >
              <div class={css({ fontSize: '11px', fontWeight: '700', color: 'ink.muted', textTransform: 'uppercase', letterSpacing: '0.04em' })}>
                {t('lg_case_qtype')}
              </div>
              <div class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary', lineHeight: '1.35' })}>
                {isZh() ? liveCase().classification.labelZh : liveCase().classification.labelEn}
              </div>
              <div class={css({ display: 'flex', flexWrap: 'wrap', gap: '1.5', mt: 'auto' })}>
                <Show
                  when={liveCase().classification.matchedSignals.length > 0}
                  fallback={
                    <span class={css({ fontFamily: 'mono', fontSize: '11px', color: 'ink.muted' })}>
                      {isZh() ? '無領域關鍵字命中' : 'No domain keyword match'}
                    </span>
                  }
                >
                  <For each={liveCase().classification.matchedSignals}>
                    {(sig) => (
                      <span
                        class={css({
                          fontFamily: 'mono',
                          fontSize: '11px',
                          px: '1.5',
                          py: '0.5',
                          borderRadius: 'sm',
                          bg: 'surface.elevated',
                          borderWidth: '1px',
                          borderColor: 'border.subtle',
                          color: 'ink.secondary',
                        })}
                      >
                        {sig}
                      </span>
                    )}
                  </For>
                </Show>
              </div>
            </div>

            {/* Card 2: Answer Confidence Level & Breakdown */}
            <div
              class={css({
                p: '3.5',
                borderRadius: 'lg',
                bg: 'canvas',
                borderWidth: '1px',
                borderColor: 'border.subtle',
                display: 'flex',
                flexDirection: 'column',
                gap: '2',
              })}
            >
              <div
                class={css({
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '2',
                })}
              >
                <span class={css({ fontSize: '11px', fontWeight: '700', color: 'ink.muted', textTransform: 'uppercase', letterSpacing: '0.04em' })}>
                  {t('lg_case_confidence')}
                </span>
                <Badge tone={confidenceTone(liveCase().confidence.level)}>
                  {liveCase().confidence.overallScore}% · {confidenceLabel(liveCase().confidence.level)}
                </Badge>
              </div>

              {/* Confidence Bar */}
              <div class={css({ h: '2', bg: 'surface.hover', borderRadius: 'full', overflow: 'hidden' })}>
                <div
                  style={{
                    width: `${liveCase().confidence.overallScore}%`,
                    background: confidenceColorHex(liveCase().confidence.level),
                    transition: 'width 300ms ease, background-color 300ms ease',
                  }}
                  class={css({ h: 'full', borderRadius: 'full' })}
                />
              </div>

              <div
                class={css({
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '2',
                  fontFamily: 'mono',
                  fontSize: '11px',
                  color: 'ink.secondary',
                  mt: 'auto',
                })}
              >
                <span>
                  {t('lg_case_retrieval')}: {liveCase().confidence.retrievalStrength}%
                </span>
                <span>
                  {t('lg_case_intent')}: {liveCase().confidence.intentAlignment}%
                </span>
                <span>
                  {t('lg_case_evidence')}: {liveCase().confidence.evidenceCoverage}%
                </span>
              </div>
            </div>

            {/* Card 3: Recommended Routing Action */}
            <div
              class={css({
                p: '3.5',
                borderRadius: 'lg',
                bg: 'canvas',
                borderWidth: '1px',
                borderColor: 'border.subtle',
                display: 'flex',
                flexDirection: 'column',
                gap: '2',
              })}
            >
              <div class={css({ fontSize: '11px', fontWeight: '700', color: 'ink.muted', textTransform: 'uppercase', letterSpacing: '0.04em' })}>
                {t('lg_case_action')}
              </div>
              <div class={css({ display: 'flex', alignItems: 'flex-start', gap: '2' })}>
                {liveCase().confidence.level === 'low' ? (
                  <ShieldAlert size={16} class={css({ color: 'agent.default', flexShrink: 0, mt: '0.5' })} />
                ) : (
                  <ShieldCheck size={16} class={css({ color: 'accent.default', flexShrink: 0, mt: '0.5' })} />
                )}
                <span class={css({ fontSize: 'xs', fontWeight: '700', color: 'ink.primary', lineHeight: '1.45' })}>
                  {isZh() ? liveCase().confidence.actionZh : liveCase().confidence.actionEn}
                </span>
              </div>
              <p
                class={css({
                  fontSize: '11px',
                  color: 'ink.secondary',
                  lineHeight: '1.45',
                  lineClamp: 2,
                  mt: 'auto',
                })}
              >
                {liveCase().structuredOutput.answer}
              </p>
            </div>
          </div>
        </section>
      </Show>

      {/* Interactive Graph / Pipe Animation Card */}
      <section
        aria-label="Interactive LangChain and LangGraph architecture animation"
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
        {/* Transport + Scenario Bar */}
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
              id="lg-play-toggle"
              size="sm"
              variant={isPlaying() ? 'solid' : 'outline'}
              onClick={() => setIsPlaying((v) => !v)}
            >
              {isPlaying() ? <Pause size={13} /> : <Play size={13} />}
              {isPlaying() ? t('anim_pause') : t('anim_play')}
            </Button>
            <Button id="lg-prev-btn" size="sm" variant="subtle" onClick={stepPrev}>
              <SkipBack size={13} />
              {t('anim_prev')}
            </Button>
            <Button id="lg-next-btn" size="sm" variant="subtle" onClick={stepNext}>
              {t('anim_next')}
              <SkipForward size={13} />
            </Button>
            <Button id="lg-replay-btn" size="sm" variant="ghost" onClick={replay}>
              <RotateCcw size={13} />
              {t('anim_replay')}
            </Button>
          </div>

          <div class={css({ display: 'flex', alignItems: 'center', gap: '3', flexWrap: 'wrap' })}>
            <Show when={framework() === 'langgraph'}>
              <SegmentedControl
                id="lg-scenario-switch"
                ariaLabel="LangGraph execution path"
                value={scenario()}
                onChange={handleScenarioChange}
                options={[
                  { value: 'retry', label: t('lg_scenario_retry') },
                  { value: 'direct', label: t('lg_scenario_direct') },
                ]}
              />
            </Show>

            <div class={css({ display: 'flex', alignItems: 'center', gap: '1.5' })}>
              <span class={css({ fontFamily: 'mono', fontSize: '11px', color: 'ink.muted', mr: '1' })}>
                {stepIndex() + 1}/{steps().length}
              </span>
              <For each={steps()}>
                {(st, i) => (
                  <button
                    type="button"
                    aria-label={`Jump to step ${i() + 1}: ${st.title}`}
                    onClick={() => jumpToStep(i())}
                    class={css({
                      h: '2.5',
                      w: stepIndex() === i() ? '6' : '2.5',
                      borderRadius: 'full',
                      border: 'none',
                      cursor: 'pointer',
                      transition: 'all 200ms ease',
                      bg:
                        stepIndex() === i()
                          ? framework() === 'langgraph'
                            ? 'agent.default'
                            : 'vector.default'
                          : stepIndex() > i()
                            ? 'accent.border'
                            : 'border.default',
                    })}
                  />
                )}
              </For>
            </div>
          </div>
        </div>

        {/* SVG Canvas */}
        <div
          class={css({
            px: { base: '2', md: '4' },
            py: '4',
            bg: '#FDFCFA',
            overflowX: 'auto',
          })}
        >
          <Show
            when={framework() === 'langgraph'}
            fallback={
              /* ================= LANGCHAIN LIVE LCEL LINEAR PIPE SVG ================= */
              <svg
                viewBox="0 0 960 220"
                role="img"
                aria-label="Live LangChain LCEL Linear Pipe Architecture"
                class={css({ width: 'full', minW: '720px', height: 'auto', display: 'block' })}
              >
                <defs>
                  <marker
                    id="lc-arrow"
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

                {/* Top LCEL expression banner */}
                <text
                  x="480"
                  y="28"
                  text-anchor="middle"
                  fill="#575C68"
                  font-size="11.5"
                  font-weight="600"
                  font-family="JetBrains Mono, monospace"
                >
                  Live LCEL Pipe: intentRouter.pipe(retriever).pipe(confidenceGate).pipe(chatModel).pipe(zodParser)
                </text>

                {/* Connectors */}
                <path
                  d="M 164 114 L 204 114"
                  fill="none"
                  {...lgEdge('lcel-e01', '#1D4ED8')}
                  marker-end="url(#lc-arrow)"
                />
                <path
                  d="M 356 114 L 396 114"
                  fill="none"
                  {...lgEdge('lcel-e12', '#0F766E')}
                  marker-end="url(#lc-arrow)"
                />
                <path
                  d="M 548 114 L 588 114"
                  fill="none"
                  {...lgEdge('lcel-e23', '#B45309')}
                  marker-end="url(#lc-arrow)"
                />
                <path
                  d="M 740 114 L 780 114"
                  fill="none"
                  {...lgEdge('lcel-e34', '#0F766E')}
                  marker-end="url(#lc-arrow)"
                />

                {/* Pipe symbol badges between nodes */}
                <For each={[184, 376, 568, 760]}>
                  {(x) => (
                    <g>
                      <rect x={x - 10} y="82" width="20" height="18" rx="5" fill="#EBE7DE" />
                      <text
                        x={x}
                        y="94.5"
                        text-anchor="middle"
                        fill="#3F434D"
                        font-size="11"
                        font-weight="700"
                        font-family="JetBrains Mono, monospace"
                      >
                        |
                      </text>
                    </g>
                  )}
                </For>

                {/* Moving Data Packets */}
                <Show when={activeStep().edgeId === 'lcel-e01'}>
                  <circle r="4.5" fill="#1D4ED8">
                    <animateMotion dur="0.75s" repeatCount="indefinite" path="M 164 114 L 204 114" />
                  </circle>
                </Show>
                <Show when={activeStep().edgeId === 'lcel-e12'}>
                  <circle r="4.5" fill="#0F766E">
                    <animateMotion dur="0.75s" repeatCount="indefinite" path="M 356 114 L 396 114" />
                  </circle>
                </Show>
                <Show when={activeStep().edgeId === 'lcel-e23'}>
                  <circle r="4.5" fill="#B45309">
                    <animateMotion dur="0.75s" repeatCount="indefinite" path="M 548 114 L 588 114" />
                  </circle>
                </Show>
                <Show when={activeStep().edgeId === 'lcel-e34'}>
                  <circle r="4.5" fill="#0F766E">
                    <animateMotion dur="0.75s" repeatCount="indefinite" path="M 740 114 L 780 114" />
                  </circle>
                </Show>

                {/* 5 Dynamic Live LCEL Runnable Nodes */}
                {(() => {
                  const res = liveCase();
                  const topScore = res.retrieved[0] ? Math.round(res.retrieved[0].hybridScore * 100) : 0;
                  const shortCat = res.classification.categoryId.replaceAll('_', ' ');
                  const confHex = confidenceColorHex(res.confidence.level);
                  const nodes = [
                    {
                      id: 'lcel-0' as const,
                      x: 14,
                      tag: '1 · INTENT',
                      title: 'IntentRouter',
                      sub: `${shortCat} (${Math.round(res.classification.intentConfidence * 100)}%)`,
                      accent: '#1D4ED8',
                      soft: '#EFF5FF',
                    },
                    {
                      id: 'lcel-1' as const,
                      x: 206,
                      tag: '2 · RETRIEVE',
                      title: 'HybridRetriever',
                      sub: `${res.retrieved.length} hits · top ${topScore}%`,
                      accent: '#1D4ED8',
                      soft: '#EFF5FF',
                    },
                    {
                      id: 'lcel-2' as const,
                      x: 398,
                      tag: '3 · GATE',
                      title: 'ConfidenceGate',
                      sub: `${res.confidence.overallScore}% ${res.confidence.level.toUpperCase()}`,
                      accent: confHex,
                      soft: res.confidence.level === 'high' ? '#EDF8F6' : '#FEF7EC',
                    },
                    {
                      id: 'lcel-3' as const,
                      x: 590,
                      tag: res.confidence.level === 'low' ? '4 · BLOCK' : '4 · LLM',
                      title: res.confidence.level === 'low' ? 'SafeGuardrail' : 'ChatModel',
                      sub:
                        res.confidence.level === 'low'
                          ? 'Skip hallucination'
                          : `~${res.estimatedTokens.input}/${res.estimatedTokens.output} tok`,
                      accent: '#B45309',
                      soft: '#FEF7EC',
                    },
                    {
                      id: 'lcel-4' as const,
                      x: 782,
                      tag: '5 · ZOD',
                      title: 'OutputParser',
                      sub:
                        res.confidence.level === 'low'
                          ? 'Fallback JSON'
                          : `${res.structuredOutput.citations.length} citations`,
                      accent: '#0F766E',
                      soft: '#EDF8F6',
                    },
                  ];

                  return (
                    <For each={nodes}>
                      {(n, idx) => {
                        const p = lgNodeStyle(n.id, n.accent, n.soft);
                        return (
                          <g
                            role="button"
                            tabindex="0"
                            onClick={() => jumpToStep(idx())}
                            style={{ cursor: 'pointer' }}
                          >
                            <rect
                              x={n.x}
                              y="64"
                              width="150"
                              height="100"
                              rx="12"
                              fill={p.fill}
                              stroke={p.stroke}
                              stroke-width={p.strokeWidth}
                            />
                            <rect x={n.x + 12} y="77" width="76" height="18" rx="5" fill={p.badgeFill} />
                            <text
                              x={n.x + 50}
                              y="89.5"
                              text-anchor="middle"
                              fill={p.badgeText}
                              font-size="9"
                              font-weight="700"
                              font-family="JetBrains Mono, monospace"
                            >
                              {n.tag}
                            </text>
                            <text x={n.x + 12} y="120" fill={p.titleFill} font-size="12.5" font-weight="700">
                              {n.title}
                            </text>
                            <text
                              x={n.x + 12}
                              y="141"
                              fill="#575C68"
                              font-size="10"
                              font-family="JetBrains Mono, monospace"
                            >
                              {n.sub}
                            </text>
                          </g>
                        );
                      }}
                    </For>
                  );
                })()}

                <text x="480" y="198" text-anchor="middle" fill="#727885" font-size="11">
                  {isZh()
                    ? '上方輸入任意問題後，點擊任一節點即可檢查該步驟的真實分類、檢索與信心度輸出'
                    : 'Type any question above and click any node to inspect its live classification, retrieval, and confidence payload'}
                </text>
              </svg>
            }
          >
            {/* ================= LANGGRAPH STATEGRAPH CYCLIC SVG ================= */}
            <svg
              viewBox="0 0 960 326"
              role="img"
              aria-label="LangGraph Stateful Cyclic Corrective RAG Graph"
              class={css({ width: 'full', minW: '720px', height: 'auto', display: 'block' })}
            >
              <defs>
                <marker
                  id="lg-arrow-teal"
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
                  id="lg-arrow-cobalt"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#1D4ED8" />
                </marker>
                <marker
                  id="lg-arrow-ochre"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#B45309" />
                </marker>
              </defs>

              {/* Top Banner: Shared State */}
              <rect
                x="230"
                y="10"
                width="500"
                height="28"
                rx="8"
                fill="#F5F3EE"
                stroke="#DBD6C9"
                stroke-width="1"
              />
              <text
                x="480"
                y="28"
                text-anchor="middle"
                fill="#3F434D"
                font-size="11"
                font-weight="600"
                font-family="JetBrains Mono, monospace"
              >
                Shared AgentState: {'{ query, docs, gradeScore, retries, answer }'}
              </text>

              {/* Edges */}
              <path
                d="M 86 112 L 122 112"
                fill="none"
                {...lgEdge('lg-e-start-ret', '#1D4ED8')}
                marker-end="url(#lg-arrow-cobalt)"
              />
              <path
                d="M 272 112 L 314 112"
                fill="none"
                {...lgEdge('lg-e-ret-grade', '#B45309')}
                marker-end="url(#lg-arrow-ochre)"
              />
              <path d="M 464 112 L 498 112" fill="none" stroke="#B45309" stroke-width="1.6" />
              <path
                d="M 562 112 L 606 112"
                fill="none"
                {...lgEdge('lg-e-grade-gen', '#0F766E')}
                marker-end="url(#lg-arrow-teal)"
              />
              <text
                x="582"
                y="100"
                text-anchor="middle"
                fill="#0F766E"
                font-size="10"
                font-weight="700"
                font-family="JetBrains Mono, monospace"
              >
                YES
              </text>
              <path
                d="M 754 112 L 792 112"
                fill="none"
                {...lgEdge('lg-e-gen-end', '#0F766E')}
                marker-end="url(#lg-arrow-teal)"
              />

              {/* CONDITIONAL CYCLE: Decision -> NO -> rewrite_query */}
              <path
                d="M 530 144 L 530 256 L 466 256"
                fill="none"
                {...lgEdge('lg-e-grade-rew', '#B45309')}
                marker-end="url(#lg-arrow-ochre)"
              />
              <text
                x="546"
                y="206"
                fill="#B45309"
                font-size="10"
                font-weight="700"
                font-family="JetBrains Mono, monospace"
              >
                NO (&lt;0.70)
              </text>

              {/* CYCLE BACK: rewrite_query -> retrieve */}
              <path
                d="M 314 256 L 197 256 L 197 160"
                fill="none"
                {...lgEdge('lg-e-rew-ret', '#1D4ED8')}
                marker-end="url(#lg-arrow-cobalt)"
              />
              <text
                x="184"
                y="222"
                text-anchor="end"
                fill="#1D4ED8"
                font-size="10"
                font-weight="700"
                font-family="JetBrains Mono, monospace"
              >
                Cycle (retry)
              </text>

              {/* Moving SVG Packets */}
              <Show when={activeStep().edgeId === 'lg-e-start-ret'}>
                <circle r="4.5" fill="#1D4ED8">
                  <animateMotion dur="0.7s" repeatCount="indefinite" path="M 86 112 L 122 112" />
                </circle>
              </Show>
              <Show when={activeStep().edgeId === 'lg-e-ret-grade'}>
                <circle r="4.5" fill="#B45309">
                  <animateMotion dur="0.75s" repeatCount="indefinite" path="M 272 112 L 314 112" />
                </circle>
              </Show>
              <Show when={activeStep().edgeId === 'lg-e-grade-rew'}>
                <circle r="4.5" fill="#B45309">
                  <animateMotion
                    dur="1.15s"
                    repeatCount="indefinite"
                    path="M 530 144 L 530 256 L 466 256"
                  />
                </circle>
              </Show>
              <Show when={activeStep().edgeId === 'lg-e-rew-ret'}>
                <circle r="4.5" fill="#1D4ED8">
                  <animateMotion
                    dur="1.2s"
                    repeatCount="indefinite"
                    path="M 314 256 L 197 256 L 197 160"
                  />
                </circle>
              </Show>
              <Show when={activeStep().edgeId === 'lg-e-grade-gen'}>
                <circle r="4.5" fill="#0F766E">
                  <animateMotion dur="0.75s" repeatCount="indefinite" path="M 562 112 L 606 112" />
                </circle>
              </Show>
              <Show when={activeStep().edgeId === 'lg-e-gen-end'}>
                <circle r="4.5" fill="#0F766E">
                  <animateMotion dur="0.75s" repeatCount="indefinite" path="M 754 112 L 792 112" />
                </circle>
              </Show>

              {/* START Node */}
              {(() => {
                const p = lgNodeStyle('start', '#141518', '#F5F3EE');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToNode('start')}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="14"
                      y="86"
                      width="72"
                      height="52"
                      rx="26"
                      fill={p.fill}
                      stroke={p.stroke}
                      stroke-width={p.strokeWidth}
                    />
                    <text
                      x="50"
                      y="116"
                      text-anchor="middle"
                      fill={p.titleFill}
                      font-size="11"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      START
                    </text>
                  </g>
                );
              })()}

              {/* retrieve Node */}
              {(() => {
                const p = lgNodeStyle('retrieve', '#1D4ED8', '#EFF5FF');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToNode('retrieve')}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="124"
                      y="66"
                      width="148"
                      height="92"
                      rx="12"
                      fill={p.fill}
                      stroke={p.stroke}
                      stroke-width={p.strokeWidth}
                    />
                    <rect x="136" y="78" width="56" height="17" rx="5" fill={p.badgeFill} />
                    <text
                      x="164"
                      y="89.5"
                      text-anchor="middle"
                      fill={p.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      NODE 1
                    </text>
                    <text x="136" y="118" fill={p.titleFill} font-size="13" font-weight="700">
                      retrieve
                    </text>
                    <text
                      x="136"
                      y="138"
                      fill="#575C68"
                      font-size="10.5"
                      font-family="JetBrains Mono, monospace"
                    >
                      updates docs[]
                    </text>
                  </g>
                );
              })()}

              {/* grade_docs Node */}
              {(() => {
                const p = lgNodeStyle('grade', '#B45309', '#FEF7EC');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToNode('grade')}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="316"
                      y="66"
                      width="148"
                      height="92"
                      rx="12"
                      fill={p.fill}
                      stroke={p.stroke}
                      stroke-width={p.strokeWidth}
                    />
                    <rect x="328" y="78" width="56" height="17" rx="5" fill={p.badgeFill} />
                    <text
                      x="356"
                      y="89.5"
                      text-anchor="middle"
                      fill={p.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      NODE 2
                    </text>
                    <text x="328" y="118" fill={p.titleFill} font-size="13" font-weight="700">
                      grade_docs
                    </text>
                    <text
                      x="328"
                      y="138"
                      fill="#575C68"
                      font-size="10.5"
                      font-family="JetBrains Mono, monospace"
                    >
                      scores relevance
                    </text>
                  </g>
                );
              })()}

              {/* Conditional Decision Diamond */}
              <g>
                <polygon
                  points="530,80 562,112 530,144 498,112"
                  fill={activeStep().nodeId === 'grade' ? '#FEF7EC' : '#FFFFFF'}
                  stroke={activeStep().nodeId === 'grade' ? '#B45309' : '#DBD6C9'}
                  stroke-width={activeStep().nodeId === 'grade' ? 2.2 : 1.4}
                />
                <text
                  x="530"
                  y="115"
                  text-anchor="middle"
                  fill="#3F434D"
                  font-size="9.5"
                  font-weight="700"
                  font-family="JetBrains Mono, monospace"
                >
                  &gt;=0.7?
                </text>
              </g>

              {/* rewrite_query Node */}
              {(() => {
                const p = lgNodeStyle('rewrite', '#B45309', '#FEF7EC');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToNode('rewrite')}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="316"
                      y="214"
                      width="148"
                      height="84"
                      rx="12"
                      fill={p.fill}
                      stroke={p.stroke}
                      stroke-width={p.strokeWidth}
                    />
                    <rect x="328" y="226" width="66" height="17" rx="5" fill={p.badgeFill} />
                    <text
                      x="361"
                      y="237.5"
                      text-anchor="middle"
                      fill={p.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      RETRY NODE
                    </text>
                    <text x="328" y="264" fill={p.titleFill} font-size="12.5" font-weight="700">
                      rewrite_query
                    </text>
                    <text
                      x="328"
                      y="282"
                      fill="#575C68"
                      font-size="10"
                      font-family="JetBrains Mono, monospace"
                    >
                      retries += 1
                    </text>
                  </g>
                );
              })()}

              {/* generate Node */}
              {(() => {
                const p = lgNodeStyle('generate', '#0F766E', '#EDF8F6');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToNode('generate')}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="608"
                      y="66"
                      width="146"
                      height="92"
                      rx="12"
                      fill={p.fill}
                      stroke={p.stroke}
                      stroke-width={p.strokeWidth}
                    />
                    <rect x="620" y="78" width="56" height="17" rx="5" fill={p.badgeFill} />
                    <text
                      x="648"
                      y="89.5"
                      text-anchor="middle"
                      fill={p.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      NODE 3
                    </text>
                    <text x="620" y="118" fill={p.titleFill} font-size="13" font-weight="700">
                      generate
                    </text>
                    <text
                      x="620"
                      y="138"
                      fill="#575C68"
                      font-size="10.5"
                      font-family="JetBrains Mono, monospace"
                    >
                      cited answer
                    </text>
                  </g>
                );
              })()}

              {/* Checkpoint & END Node */}
              {(() => {
                const p = lgNodeStyle('checkpoint', '#0F766E', '#EDF8F6');
                return (
                  <g
                    role="button"
                    tabindex="0"
                    onClick={() => jumpToNode('checkpoint')}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="794"
                      y="66"
                      width="152"
                      height="92"
                      rx="12"
                      fill={p.fill}
                      stroke={p.stroke}
                      stroke-width={p.strokeWidth}
                    />
                    <rect x="806" y="78" width="84" height="17" rx="5" fill={p.badgeFill} />
                    <text
                      x="848"
                      y="89.5"
                      text-anchor="middle"
                      fill={p.badgeText}
                      font-size="9"
                      font-weight="700"
                      font-family="JetBrains Mono, monospace"
                    >
                      CHECKPOINT
                    </text>
                    <text x="806" y="118" fill={p.titleFill} font-size="12.5" font-weight="700">
                      Save &amp; END
                    </text>
                    <text
                      x="806"
                      y="138"
                      fill="#0F766E"
                      font-size="10"
                      font-family="JetBrains Mono, monospace"
                    >
                      thread_id / HITL
                    </text>
                  </g>
                );
              })()}
            </svg>
          </Show>
        </div>
      </section>

      {/* Two-Column Step Explanation + Live State / LCEL Payload Snapshot */}
      <div
        class={css({
          display: 'grid',
          gridTemplateColumns: { base: '1fr', lg: 'minmax(0, 1.08fr) minmax(0, 1fr)' },
          gap: '5',
          alignItems: 'stretch',
        })}
      >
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
            gap: '3.5',
            minW: 0,
          })}
        >
          <div class={css({ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2' })}>
            <Badge tone={activeStep().tone}>{activeStep().badge}</Badge>
            <span class={css({ fontFamily: 'mono', fontSize: '11px', color: 'ink.muted' })}>
              {framework() === 'langgraph' ? '@langchain/langgraph' : '@langchain/core (LCEL)'}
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
              {activeStep().title}
            </h3>
            <p class={css({ fontSize: 'sm', color: 'ink.secondary', mt: '2', lineHeight: '1.65' })}>
              {activeStep().description}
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
                color: framework() === 'langgraph' ? 'agent.default' : 'vector.default',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              })}
            >
              {activeStep().conceptLabel}
            </div>
            <p class={css({ fontSize: 'xs', color: 'ink.primary', mt: '1', lineHeight: '1.6' })}>
              {activeStep().conceptBody}
            </p>
          </div>

          <div class={css({ display: 'flex', justifyContent: 'flex-end' })}>
            <Button id="lg-ask-chat-btn" size="sm" variant="outline" onClick={props.onAskInWorkbench}>
              {t('lg_ask_chat')}
              <ArrowRight size={13} />
            </Button>
          </div>
        </section>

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
              <Layers size={15} class={css({ color: 'accent.default' })} />
              <h3 class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
                {framework() === 'langgraph' ? t('lg_state_heading') : t('lg_lcel_heading')}
              </h3>
            </div>
            <Badge tone="neutral">
              {framework() === 'langgraph' ? 'Annotation.Root' : 'Live LCEL Run'}
            </Badge>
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
              minH: '200px',
            })}
          >
            <code>{activeStep().stateJson}</code>
          </pre>
        </section>
      </div>

      {/* Side-by-Side Comparison Matrix */}
      <section class={css({ display: 'flex', flexDirection: 'column', gap: '3' })}>
        <h3 class={css({ fontSize: 'md', fontWeight: '700', color: 'ink.primary' })}>
          {t('lg_compare_heading')}
        </h3>

        <div
          class={css({
            display: 'grid',
            gridTemplateColumns: { base: '1fr', md: 'repeat(3, 1fr)' },
            gap: '4',
          })}
        >
          <For each={comparisonCards()}>
            {(card) => {
              const Icon = card.icon;
              return (
                <article
                  class={css({
                    p: '4.5',
                    borderRadius: 'xl',
                    bg: 'surface.elevated',
                    borderWidth: '1px',
                    borderColor: 'border.subtle',
                    boxShadow: 'card',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '3',
                  })}
                >
                  <div class={css({ display: 'flex', alignItems: 'center', gap: '2' })}>
                    <Icon size={16} class={css({ color: 'ink.primary' })} />
                    <h4 class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
                      {card.name}
                    </h4>
                  </div>
                  <div>
                    <Badge tone={card.tone}>{card.role}</Badge>
                  </div>
                  <div class={css({ display: 'flex', flexDirection: 'column', gap: '2', fontSize: 'xs', lineHeight: '1.6' })}>
                    <p class={css({ color: 'ink.primary' })}>
                      <strong>{isZh() ? '適用場景：' : 'Best for: '}</strong>
                      {card.bestFor}
                    </p>
                    <p class={css({ color: 'ink.secondary' })}>
                      <strong>{isZh() ? '核心優勢：' : 'Strength: '}</strong>
                      {card.strength}
                    </p>
                    <p class={css({ color: 'ink.muted' })}>
                      <strong>{isZh() ? '取捨考量：' : 'Trade-off: '}</strong>
                      {card.limitation}
                    </p>
                  </div>
                </article>
              );
            }}
          </For>
        </div>
      </section>

      {/* TypeScript Implementation Blueprint */}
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
          gap: '3.5',
        })}
      >
        <div
          class={css({
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '3',
          })}
        >
          <div class={css({ display: 'flex', alignItems: 'center', gap: '2' })}>
            <Code2 size={16} class={css({ color: 'accent.default' })} />
            <h3 class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
              {t('lg_code_heading')}
            </h3>
          </div>

          <div class={css({ display: 'flex', alignItems: 'center', gap: '2', flexWrap: 'wrap' })}>
            <SegmentedControl
              id="lg-code-tab-switch"
              ariaLabel="Blueprint code language"
              value={codeTab()}
              onChange={setCodeTab}
              options={[
                { value: 'langchain', label: 'LangChain LCEL' },
                { value: 'langgraph', label: 'LangGraph StateGraph' },
              ]}
            />
            <Button id="lg-copy-code-btn" size="sm" variant="subtle" onClick={copyCode}>
              {copied() ? <Check size={13} /> : <Copy size={13} />}
              {copied() ? t('deploy_copied') : t('deploy_copy_code')}
            </Button>
          </div>
        </div>

        <pre
          class={css({
            bg: 'ink.950',
            color: '#F4F3EF',
            p: '4',
            borderRadius: 'lg',
            fontSize: 'xs',
            lineHeight: '1.6',
            fontFamily: 'mono',
            overflowX: 'auto',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            margin: 0,
          })}
        >
          <code>{codeTab() === 'langgraph' ? LANGGRAPH_CODE : LCEL_CODE}</code>
        </pre>
      </section>
    </div>
  );
}
