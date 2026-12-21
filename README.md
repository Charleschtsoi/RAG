<div align="center">

# RAG Studio

**An interactive showcase for building, explaining, and deploying a RAG Platform, AI Chatbot & Multi-Step Agent — on any webpage.**

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FCharleschtsoi%2FRAG)
![Bun](https://img.shields.io/badge/Runtime-Bun-141518?style=flat-square)
![SolidJS](https://img.shields.io/badge/UI-SolidJS-1D4ED8?style=flat-square)
![Ark UI](https://img.shields.io/badge/Primitives-Ark_UI-0F766E?style=flat-square)
![PandaCSS](https://img.shields.io/badge/Styling-PandaCSS-B45309?style=flat-square)
![Paraglide](https://img.shields.io/badge/i18n-Paraglide_EN_%7C_zh--HK-0F766E?style=flat-square)
![Vercel AI SDK](https://img.shields.io/badge/AI-Vercel_AI_SDK-141518?style=flat-square)

[Quick Start](#-quick-start) · [What's Inside](#-whats-inside) · [Embed on Any Webpage](#-embed-on-any-webpage) · [Deploy to Vercel](#-deploy-to-vercel) · [Architecture](#-architecture-at-a-glance)

</div>

---

## Why RAG Studio?

Teams evaluating **RAG chatbots**, **AI agents**, **LangChain**, and **LangGraph** often struggle to bridge the gap between slides and a live webpage. **RAG Studio** turns the entire architecture into a hands-on, zero-config workbench you can demo immediately in the browser—and drop onto any existing website as a **~19 kB gzipped Shadow DOM widget**.

- **Zero API keys required to demo** — runs a real bilingual hybrid retrieval engine (`BM25 + TF-IDF Cosine`) and deterministic multi-step agent loop directly in the browser.
- **Upgrade to live LLMs in seconds** — plug in an OpenAI or Google Gemini key in memory (via **Vercel AI SDK** `streamText` + Zod tools) or set server env vars on Vercel for `POST /api/chat`.
- **Two deliverables from one codebase** — compiles both a full interactive SPA (`dist/`) and an isolated `<rag-assistant-widget>` Custom Element (`dist/widget/rag-widget.js`).
- **Built-in Bilingual Support** — compile-time tree-shaken **Paraglide JS** switching seamlessly between **English (`en`)** and **Traditional Chinese (`zh-HK`)**.

---

## What's Inside

| Tab | What You Can Explore Live |
| :--- | :--- |
| **Chat & Agents** (`對話與智能體`) | Switch between single-pass **RAG Chatbot** and multi-step **Agentic Loop**. Watch token streaming alongside an **Execution Inspector** showing latency, context token estimates, Hybrid / Vector / BM25 chunk scores, and collapsible agent tool traces (`search_knowledge_base`, `compare_retrieval_configs`, `estimate_deployment_cost`, `generate_embed_snippet`). |
| **How It Works** (`運作原理動畫`) | Interactive 6-stage animated SVG showcase for both **Hybrid RAG** (parallel Vector Cosine + BM25 branches → Fusion → Grounded Prompt → Cited Stream) and **Agentic Loop** (`Plan → Act → Observe`), with Play/Pause, Step, Speed, clickable nodes, and live payload transformations. |
| **LangChain & LangGraph** (`LangChain 與 LangGraph`) | **1) LangChain Real Case Simulator** — type any in-domain or off-topic question to watch live **Question-Type Classification**, calibrated **Confidence Scoring (`HIGH / MEDIUM / LOW`)**, and a hallucination guardrail flow through the 5-stage LCEL pipe.<br>**2) LangGraph `StateGraph` Visualizer** — step through a cyclic **Corrective RAG (CRAG)** retry loop (`retrieve` → `grade_docs` → `NO → rewrite_query → retrieve` → `YES → generate → checkpoint`) with live mutating `AgentState`, a 3-way comparison matrix (**LangChain vs. LangGraph vs. Vercel AI SDK**), and Bun/TypeScript code blueprints. |
| **Knowledge Pipeline** (`知識庫管線`) | Tune **Chunk Size**, **Chunk Overlap**, **Top-K**, and **Vector vs. BM25 Weight (`alpha`)** with Ark UI sliders, index custom Markdown/text documents on the fly, and inspect live hybrid ranking & matched-term tags. |
| **Deploy on Webpage** (`網頁部署規劃`) | Configure `<script>` Web Component vs. `<iframe>` embeds, copy ready-to-paste snippets, test the real `<rag-assistant-widget>` inside a **Simulated Host Webpage Sandbox**, and review the 3-phase production rollout roadmap. |

---

## Architecture at a Glance

```mermaid
flowchart LR
  User["Host Webpage / Browser"] --> App["RAG Studio SPA (SolidJS + Ark UI + PandaCSS + Paraglide)"]
  User --> Widget["Shadow DOM Widget (<rag-assistant-widget> · 19 kB gz)"]
  App --> Engine["Hybrid RAG Engine (Bilingual Tokenizer + BM25 + TF-IDF Cosine)"]
  Widget --> Engine
  Engine --> Local["Zero-Config Browser Agent & LangChain Case Engine"]
  Engine --> SDK["Live Vercel AI SDK (streamText + Zod Tools · OpenAI / Gemini)"]
  Widget -. optional prod .-> API["Vercel Serverless /api/chat (CORS + Env Keys)"]
```

---

## Quick Start

Requires [Bun](https://bun.sh) `>= 1.2`.

```bash
git clone https://github.com/Charleschtsoi/RAG.git
cd RAG
bun install
bun run dev
```

### Useful Scripts

| Command | Description |
| :--- | :--- |
| `bun run dev` | Start Vite dev server with SolidJS HMR + Paraglide |
| `bun run build:vercel` | Compile Paraglide + PandaCSS, build SPA (`dist/`) + copy widget into `dist/widget/` |
| `bun run build:widget` | Build standalone Shadow DOM widget bundles (`dist-widget/rag-widget.js` & `.iife.js`) |
| `bun test` | Run Bun unit tests (hybrid RAG, CJK bigrams, agent loop, LangChain confidence gate, `/api/chat`) |
| `bun run typecheck` | Compile Paraglide types and run strict `tsc --noEmit` |

---

## Embed on Any Webpage

Once deployed, drop **RAG Studio** onto any existing website (WordPress, Webflow, Sanity, Next.js, Astro, or plain HTML) in two ways:

### Option 1 — Shadow DOM Web Component (Zero CSS Conflicts)

```html
<script type="module" src="https://<your-project>.vercel.app/widget/rag-widget.js"></script>

<rag-assistant-widget
  mode="agent"
  locale="zh-HK"
  position="bottom-right"
  api-endpoint="https://<your-project>.vercel.app/api/chat"
></rag-assistant-widget>
```

### Option 2 — Isolated `<iframe>` Embed

```html
<iframe
  src="https://<your-project>.vercel.app/?embed=1&mode=agent&locale=zh-HK"
  title="RAG Assistant"
  loading="lazy"
  style="width:100%;max-width:440px;height:640px;border:1px solid #dbd6c9;border-radius:16px;"
></iframe>
```

---

## Deploy to Vercel

[`vercel.json`](./vercel.json) is pre-configured to deploy the **SPA**, **`/?embed=1` iframe mode**, **CORS-enabled `/widget/rag-widget.js`**, and **`POST /api/chat`** in a single step:

1. Click **Deploy with Vercel** above (or import `Charleschtsoi/RAG` at [vercel.com/new](https://vercel.com/new)).
2. Vercel automatically runs `bun install` and `bun run build:vercel` (`outputDirectory: "dist"`).
3. *(Optional)* Add `GOOGLE_GENERATIVE_AI_API_KEY` or `OPENAI_API_KEY` under **Project Settings → Environment Variables** (see [`.env.example`](./.env.example)) to switch `/api/chat` from the built-in local RAG engine to live Gemini or OpenAI streaming.

For production vector database rollout (`pgvector`, Qdrant, Upstash Vector), CMS webhook auto-indexing, and security checklists, see [`DEPLOYMENT_PLAN.md`](./DEPLOYMENT_PLAN.md).

---

## Project Structure

```text
.
├── api/
│   └── chat.ts                    # Optional Vercel Serverless Function (CORS + AI SDK streaming)
├── messages/
│   ├── en.json                    # Paraglide English message catalog
│   └── zh-HK.json                 # Paraglide Traditional Chinese (HK) message catalog
├── project.inlang/settings.json   # Inlang Paraglide configuration
├── src/
│   ├── App.tsx                    # Main SolidJS shell + Ark UI Tabs + iframe embed mode
│   ├── components/
│   │   ├── ChatWorkbench.tsx      # Streaming RAG / Agent chat + Execution Inspector
│   │   ├── RagFlowAnimation.tsx   # Animated SVG Hybrid RAG & Agentic Loop diagrams
│   │   ├── LangGraphExplainer.tsx # Live LangChain Real Case Simulator + LangGraph StateGraph
│   │   ├── PipelineLab.tsx        # Chunking & hybrid retrieval parameter tuning lab
│   │   ├── DeploymentPlanner.tsx  # Embed configurator + live Shadow DOM host sandbox
│   │   ├── RuntimeSettingsDialog.tsx
│   │   └── ui/                    # PandaCSS-styled Ark UI primitives
│   ├── engine/
│   │   ├── rag.ts                 # Bilingual tokenizer, recursive chunker, BM25 + TF-IDF Cosine
│   │   ├── knowledgeBase.ts       # Built-in bilingual RAG, Agent, Embed & LangGraph docs
│   │   ├── agentRunner.ts         # Deterministic multi-step agent loop + tool suite
│   │   ├── liveSdkRunner.ts       # Code-split Vercel AI SDK live streaming runner
│   │   └── langchainCase.ts       # Intent classifier + calibrated confidence gate engine
│   └── widget/
│       └── index.tsx              # Isolated Shadow DOM <rag-assistant-widget> Custom Element
├── tests/rag.test.ts              # Bun unit test suite (8 tests / 40 assertions)
├── panda.config.ts                # PandaCSS design tokens, semantic colors & recipes
├── vercel.json                    # Vercel build, CORS headers, iframe CSP & SPA rewrites
└── DEPLOYMENT_PLAN.md             # Webpage embedding & production rollout blueprint
```
