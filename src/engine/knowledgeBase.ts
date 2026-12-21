export interface KnowledgeDoc {
  id: string;
  title: string;
  category: 'Architecture' | 'Agents' | 'Deployment' | 'Production' | 'i18n' | 'Custom';
  updatedAt: string;
  content: string;
}

export const DEFAULT_DOCUMENTS: KnowledgeDoc[] = [
  {
    id: 'doc-rag-architecture',
    title: 'RAG Pipeline Architecture & Hybrid Retrieval',
    category: 'Architecture',
    updatedAt: '2026-12-20',
    content: `Retrieval-Augmented Generation (RAG) grounds LLM responses in verified domain documents rather than relying on static model weights. A resilient RAG pipeline runs in four stages: ingestion, chunking, hybrid retrieval, and citation-grounded synthesis.

Chunking Strategy: Recursive paragraph and heading-aware splitting preserves semantic coherence. For technical documentation and product FAQs, a chunk size of 350 to 550 characters (roughly 90–140 tokens) with 50 to 90 characters of overlap prevents key definitions or formulas from being sliced across boundaries. Smaller chunks improve precision; larger chunks preserve surrounding context.

Hybrid Search vs Pure Vector Search: Pure dense vector search excels at paraphrased and conceptual queries, but often misses exact identifiers such as API keys, error codes, SKU numbers, or framework names like PandaCSS and Paraglide. BM25 lexical scoring captures exact keyword frequency and inverse document frequency. Combining normalized vector cosine similarity with BM25 using a hybrid weight alpha around 0.60–0.70 consistently outperforms either method alone.

混合檢索與切塊建議：針對技術文件與產品常見問題，建議使用 350 至 550 字元的切塊大小並保留 60 至 90 字元重疊。純向量檢索擅長語意理解，但容易漏掉專有名詞與錯誤代碼；結合 BM25 關鍵字檢索與向量餘弦相似度的混合檢索（向量權重約 0.65）能顯著提升準確率與引用可靠性。`,
  },
  {
    id: 'doc-agent-workflows',
    title: 'From RAG Chatbots to Multi-Step AI Agents',
    category: 'Agents',
    updatedAt: '2026-12-20',
    content: `A standard RAG chatbot performs a single retrieval pass before generating an answer. An AI Agent upgrades this into an iterative plan-act-observe loop using structured tool calling, powered by Vercel AI SDK streamText with tool() definitions and bounded stopWhen: stepCountIs(5) guards.

Core Agent Capabilities:
1. Query Decomposition & Follow-up Search: When a user asks a compound question (e.g., compare search strategies, estimate monthly cost, and output embed code), the agent invokes search_knowledge_base, inspects confidence scores, and runs targeted follow-up tools.
2. Deterministic Calculators & Action Tools: Never ask an LLM to eyeball pricing or generate broken boilerplate. Pair RAG retrieval with typed Zod tools such as estimate_deployment_cost and generate_embed_snippet.
3. Observability & Guardrails: Every tool step logs input arguments, latency, and retrieved chunk IDs so teams can audit why an agent produced a specific answer or action.

智能體多步驟流程：透過 Vercel AI SDK 的 streamText 與 Zod 型別工具定義，智能體可先檢索知識庫，再自動調用成本試算工具與網頁嵌入程式碼產生器，並透過步數上限與執行追蹤確保可控性與可稽核性。`,
  },
  {
    id: 'doc-webpage-embed',
    title: 'Deploying & Embedding on Existing Webpages',
    category: 'Deployment',
    updatedAt: '2026-12-20',
    content: `There are three primary ways to deploy a SolidJS + PandaCSS RAG platform onto an existing company webpage or CMS (WordPress, Webflow, Sanity, Next.js, or Astro):

Option A — Shadow DOM Web Component (<script> drop-in): Bundle the widget with Vite library mode into a single rag-widget.js file and register <rag-assistant-widget>. Because styles live inside an isolated ShadowRoot, host page CSS never leaks into the chatbot and PandaCSS utility classes never collide with the host site. Ideal for floating chat launchers and contextual help drawers.

Option B — Isolated <iframe> Embed: Host the standalone SolidJS app on a CDN or edge subdomain (e.g. assistant.example.com) and embed it with <iframe src="https://assistant.example.com?embed=1&locale=zh-HK">. Provides full JavaScript and cookie origin isolation, strict CSP boundaries, and instant zero-redeploy updates across every webpage that embeds it.

Option C — Standalone Documentation Portal: Deploy the full Vite static build (dist/) to Cloudflare Pages, Vercel, Netlify, GitHub Pages, or Google Cloud Run, sharing the exact same SolidJS components and Paraglide locale bundle.

網頁嵌入方案：現有網站可選擇兩種方式導入——(1) 單一 <script> 載入 Shadow DOM Web Component（<rag-assistant-widget>），完全隔離宿主網頁樣式衝突且整合最輕量；(2) 使用 <iframe> 嵌入託管於獨立子網域的應用程式，獲得最高安全性與跨站集中更新能力。`,
  },
  {
    id: 'doc-production-bun',
    title: 'Production Rollout with Bun, Edge APIs & Vector Stores',
    category: 'Production',
    updatedAt: '2026-12-20',
    content: `Moving from a client-side demo to production requires protecting API keys, scaling document indexing, and adding observability while keeping the exact same SolidJS frontend.

Recommended Production Architecture:
- Runtime & API Layer: Run a Bun.serve() API gateway or Edge Worker exposing POST /api/chat (streaming Vercel AI SDK UI message stream) and POST /api/ingest (authenticated webhook for CMS / Sanity / GitHub docs).
- Vector & Hybrid Store: Replace the in-memory browser index with PostgreSQL + pgvector (with tsvector BM25 hybrid SQL queries), Qdrant, or Upstash Vector for serverless pay-per-query workloads.
- Security & Cost Control: Never ship provider API keys to public browsers. Enforce server-side origin checks (CORS + allowed Referer), per-IP rate limiting, prompt-injection filtering, and semantic response caching for frequent FAQ queries.
- Estimated Cost Profile: For 25,000 queries/month (~1,800 input tokens + 350 output tokens per turn using fast models like Gemini 2.5 Flash or GPT-4o-mini), LLM inference costs roughly $10–$22/month, embeddings <$1/month, and serverless hosting/vector storage $0–$25/month.

正式環境升級路徑：上線時只需將前端連接至 Bun API 伺服器或 Edge Worker，把金鑰安全保管於後端，知識庫改接 PostgreSQL pgvector 或 Qdrant 執行混合檢索，並加入 CORS 白名單、速率限制與語意快取。以每月 25,000 次查詢估算，總成本約為每月 15 至 45 美元。`,
  },
  {
    id: 'doc-i18n-paraglide',
    title: 'Multilingual UI & Cross-Lingual RAG with Paraglide',
    category: 'i18n',
    updatedAt: '2026-12-20',
    content: `Paraglide JS (@inlang/paraglide-js) compiles JSON translation catalogs (messages/en.json and messages/zh-HK.json) into tree-shakeable TypeScript functions at build time. Unused message keys are eliminated from both the standalone app and the embeddable widget bundle, keeping widget payload small.

For SolidJS, wrapping Paraglide runtime calls in a fine-grained signal allows instant zero-reload language switching across all Ark UI dialogs, tabs, sliders, and widget overlays. For cross-lingual RAG retrieval in production, pair multilingual embedding models (such as text-embedding-3-small or Gemini text-embedding-004) with bilingual tokenizers and inject the active Paraglide locale into the system prompt so answers match the user's interface language automatically.

Paraglide 多語系架構：編譯期產生可 tree-shaking 的函式，大幅減少嵌入元件體積；搭配 SolidJS 響應式 Signal 可在不重新載入頁面的情況下即時切換英文與繁體中文（zh-HK），並將目前語系注入系統提示詞讓模型自動以相同語言回覆。`,
  },
  {
    id: 'doc-langchain-langgraph',
    title: 'How LangChain & LangGraph Work Together',
    category: 'Agents',
    updatedAt: '2026-12-21',
    content: `LangChain and LangGraph are complementary layers in the LangChain ecosystem rather than competitors.

How LangChain Works (LCEL & Composable Chains): LangChain standardizes document loaders, text splitters, vector store retrievers, prompt templates, chat models, and output parsers under one Runnable interface. Using LangChain Expression Language (LCEL), teams compose deterministic Directed Acyclic Graph (DAG) pipelines via .pipe() (or | in Python): Retriever -> ChatPromptTemplate -> ChatModel -> OutputParser. Every step inherits built-in streaming, batching, retries, and LangSmith tracing. Ideal for predictable single-pass RAG and structured extraction.

How LangGraph Works (Stateful Cyclic Graphs): Real-world AI agents need loops, conditional branching, memory across turns, and human-in-the-loop approvals—things a linear chain cannot express cleanly. LangGraph models workflows as a StateGraph where every node receives and returns partial updates to a typed shared State (using reducers such as message append). Conditional edges route dynamically: for example, in Corrective RAG (CRAG), a grade_documents node checks retrieval relevance; if relevant, it routes to generate; if irrelevant, it routes to rewrite_query and loops back to retrieve. Built-in Checkpointers persist graph state per thread_id so workflows can pause for human approval (interrupt) and resume later without losing progress.

LangChain 與 LangGraph 運作原理：LangChain 專注於標準化元件與線性 DAG 管線（透過 LCEL 將檢索器、提示詞模板、LLM 與解析器串接起來，適合單次 RAG 與結構化擷取）；LangGraph 則在其上提供「有狀態循環圖（StateGraph）」，所有節點共享具型別的 State 並透過條件邊（Conditional Edges）實現自我修正迴圈（如 Corrective RAG 發現檢索不相關時自動改寫問題重查）、Checkpointer 狀態持久化與人工審批（Human-in-the-Loop）暫停恢復機制。`,
  },
];
