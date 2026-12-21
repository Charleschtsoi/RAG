# Webpage Deployment & Production Rollout Plan

This document outlines how to deploy **RAG Studio** (built with **Bun + SolidJS + Ark UI + PandaCSS + Paraglide + Vercel AI SDK**) onto a webpage—both as a **standalone showcase site** and as a **drop-in embeddable widget** on an existing company webpage—and how to graduate from the zero-config browser demo to a full production RAG & Agent platform.

---

## 1. Two Build Artifacts from One Codebase

| Artifact | Command | Output | Best For |
| --- | --- | --- | --- |
| **Standalone Web App** | `bun run build` | `dist/` | Documentation portal, interactive stakeholder showcase, or `<iframe>` embed (`/?embed=1&locale=zh-HK`) |
| **Embeddable Web Component** | `bun run build:widget` | `dist-widget/rag-widget.js` & `rag-widget.iife.js` | Drop-in floating assistant on any existing webpage (WordPress, Webflow, Sanity, Next.js, Astro, static HTML) with Shadow DOM CSS isolation |

Build both together:
```bash
bun run build:all
```

---

## 2. How to Deploy onto an Existing Webpage

### Option A — Shadow DOM Web Component (`<script>` drop-in)
Best when you want a floating launcher button + drawer on an existing webpage without CSS collisions.

1. Host `dist-widget/rag-widget.js` on your CDN (Cloudflare Pages, S3 + CloudFront, Vercel, or Google Cloud Storage/CDN).
2. Add two tags to your host webpage HTML (or tag manager / CMS layout):

```html
<script type="module" src="https://your-cdn.example.com/widget/rag-widget.js"></script>
<rag-assistant-widget
  mode="agent"
  locale="zh-HK"
  position="bottom-right"
  api-endpoint="https://api.example.com/api/chat"
></rag-assistant-widget>
```

**Why Shadow DOM works well here:**
- Host styles (Bootstrap, Tailwind, WordPress themes) never bleed into the widget.
- SolidJS compiles to fine-grained DOM updates with no Virtual DOM overhead.
- Paraglide tree-shakes unused i18n keys at compile time.

### Option B — Isolated `<iframe>` Embed
Best for strict Content Security Policy (CSP), third-party portals, or inline documentation panels.

```html
<iframe
  src="https://rag-studio.example.com/?embed=1&mode=agent&locale=zh-HK"
  title="RAG Assistant"
  loading="lazy"
  style="width:100%;max-width:440px;height:640px;border:1px solid #dbd6c9;border-radius:16px;"
></iframe>
```

---

## 3. Deploying Directly to Vercel (Recommended)

This repository is pre-configured with [`vercel.json`](./vercel.json) so a single Vercel deployment publishes **all three targets automatically**:
- **Standalone Web App**: `https://<your-project>.vercel.app/`
- **Isolated `<iframe>` Embed**: `https://<your-project>.vercel.app/?embed=1&locale=zh-HK`
- **CORS-enabled Shadow DOM Widget**: `https://<your-project>.vercel.app/widget/rag-widget.js` (and `rag-widget.iife.js`)
- **Optional Serverless RAG API**: `POST https://<your-project>.vercel.app/api/chat` (runs with built-in local RAG by default; streams live Gemini or OpenAI via Vercel AI SDK as soon as you set `GOOGLE_GENERATIVE_AI_API_KEY` or `OPENAI_API_KEY` in Vercel Project Settings → Environment Variables)

### Option 1 — Deploy via Vercel Dashboard (GitHub Import)
1. Push this repository to GitHub (`Charleschtsoi/RAG`).
2. Open [vercel.com/new](https://vercel.com/new) and import `Charleschtsoi/RAG`.
3. Vercel reads `vercel.json` automatically:
   - **Install Command**: `bun install`
   - **Build Command**: `bun run build:vercel`
   - **Output Directory**: `dist`
4. *(Optional)* Add `GOOGLE_GENERATIVE_AI_API_KEY` or `OPENAI_API_KEY` under **Environment Variables** to enable live LLM streaming on `/api/chat`.
5. Click **Deploy**.

### Option 2 — Deploy via Vercel CLI
```bash
bun install -g vercel
vercel login
vercel --prod
```

### Other Standalone Hosting Options

| Platform | Deploy Command | Notes |
| --- | --- | --- |
| **Vercel** *(Pre-configured)* | `vercel --prod` (uses `vercel.json`) | Publishes SPA + `/widget/rag-widget.js` + `/api/chat` in one deploy |
| **Cloudflare Pages** | `bun run build:vercel && npx wrangler pages deploy dist` | Global edge CDN; pair with Cloudflare Workers for `/api/chat` |
| **Google Cloud Run** | `gcloud run deploy rag-studio --source .` | Ideal when upgrading to a Bun HTTP API + Cloud SQL `pgvector` / Firestore |
| **GitHub Pages** | Deploy `dist/` via GitHub Actions | Zero-cost static demo hosting |

---

## 4. Upgrading from Demo Mode to Production RAG + Agents

Right now the demo runs completely client-side (zero backend required) and optionally calls OpenAI / Gemini directly from the browser via Vercel AI SDK when a developer enters a key in Runtime Settings. **For public production traffic, never expose provider API keys in the browser.**

### Target Production Topology

```text
Existing Webpage (<rag-assistant-widget> or <iframe>)
        │  HTTPS + Origin / Referer check + Rate Limit
        ▼
Bun API Gateway (`Bun.serve()` / Cloud Run / Cloudflare Worker)
  ├── POST /api/chat      -> Vercel AI SDK `streamText()` + Zod tools (`stopWhen: stepCountIs(5)`)
  ├── POST /api/ingest    -> Authenticated webhook (Sanity CMS / GitHub Docs / PDF upload)
  └── GET  /api/health    -> Observability & telemetry
        │
        ├── Hybrid Vector Store (PostgreSQL pgvector + tsvector BM25, Qdrant, or Upstash Vector)
        └── LLM & Embedding Providers (Gemini 2.5 Flash / OpenAI GPT-4o-mini / Claude)
```

### Checklist Before Public Launch
- **Security**: Move LLM API keys to server environment variables; restrict CORS `Access-Control-Allow-Origin` to your webpage domains; add per-IP sliding-window rate limits.
- **Ingestion Automation**: Trigger `/api/ingest` from CMS webhooks (e.g., Sanity GROQ / GitHub push) so knowledge stays fresh automatically.
- **Evaluation & Observability**: Log retrieved chunk IDs, hybrid scores, latency, and tool call traces to catch retrieval misses and prompt injections.
- **Caching**: Cache common FAQ answers at the edge or in Redis/Upstash to cut LLM spend by 30–60%.
