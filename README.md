# RAG Studio — Interactive RAG, Chatbot & Agent Showcase

An interactive demonstration platform built with **Bun + SolidJS + Ark UI + PandaCSS + Paraglide (`en` / `zh-HK`) + Vercel AI SDK** that showcases how to build a Retrieval-Augmented Generation (RAG) chatbot and multi-step AI agent—and deploy it onto any webpage.

## Highlights

- **Chat & Agent Workbench**: Toggle between single-pass **RAG Chatbot** mode and multi-step **Agentic Loop** mode. Inspect live retrieved chunks, Hybrid / Vector / BM25 scores, latency telemetry, and agent tool traces (`search_knowledge_base`, `compare_retrieval_configs`, `estimate_deployment_cost`, `generate_embed_snippet`).
- **Zero-Config Local Engine + Live Vercel AI SDK**: Works immediately in the browser with no API keys required, or plug in an OpenAI / Google Gemini key in memory to stream live responses and Zod tool calls via `ai` (`streamText`, `tool`, `stepCountIs`).
- **How It Works Animation**: Interactive 6-stage animated SVG showcase for both **Hybrid RAG** and **Agentic Loop** (`Plan → Act → Observe`) with play/pause/step controls and live data transformations.
- **LangChain & LangGraph Explainer**: Interactive **LangChain Real Case Simulator** (test any question to see detected question type, calibrated `HIGH / MEDIUM / LOW` confidence breakdown, and dynamic LCEL stages) alongside a cyclic **LangGraph `StateGraph`** Corrective RAG visualizer.
- **Knowledge Pipeline & Chunking Lab**: Tune chunk size, overlap, Top-K, and BM25 vs. vector weighting (`alpha`) with Ark UI Sliders, add custom Markdown/text documents, and watch search rankings update in real time.
- **Bilingual Paraglide i18n**: Compile-time tree-shaken translations for English (`en`) and Traditional Chinese (`zh-HK`) with instant signal-driven switching.
- **Embeddable Shadow DOM Widget + Vercel-Ready Deployment**: Pre-configured via [`vercel.json`](./vercel.json) to publish the standalone SPA (`/`), `<iframe>` embed (`/?embed=1`), CORS-enabled `<rag-assistant-widget>` bundle (`/widget/rag-widget.js`), and optional `/api/chat` serverless function in one deploy.

## Quick Start

```bash
bun install
bun run dev
```

### Build for Vercel (Standalone App + `/widget/rag-widget.js`)

```bash
bun run build:vercel
```

### Deploy to Vercel

1. Import `Charleschtsoi/RAG` in [vercel.com/new](https://vercel.com/new) (reads `vercel.json` automatically), **or** run `vercel --prod`.
2. *(Optional)* Add `GOOGLE_GENERATIVE_AI_API_KEY` or `OPENAI_API_KEY` in Vercel Environment Variables to enable live server-side streaming on `/api/chat`.

### Run Tests & Typecheck

```bash
bun test
bun run typecheck
```

See [`DEPLOYMENT_PLAN.md`](./DEPLOYMENT_PLAN.md) for full webpage embedding instructions (`<script>` Web Component vs. `<iframe>`), Vercel setup, and the production Vector DB rollout path.
