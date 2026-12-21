import { describe, expect, it } from 'bun:test';
import { DEFAULT_DOCUMENTS } from '../src/engine/knowledgeBase';
import { chunkDocument, DEFAULT_RAG_CONFIG, HybridRagIndex, tokenize } from '../src/engine/rag';
import {
  buildEmbedSnippet,
  estimateMonthlyCost,
  runAssistantPipeline,
} from '../src/engine/agentRunner';
import { runLangChainRealCase } from '../src/engine/langchainCase';

describe('Hybrid RAG Engine', () => {
  it('tokenizes both English technical terms and Traditional Chinese CJK bigrams', () => {
    const tokens = tokenize('Hybrid BM25 混合檢索 Shadow DOM 網頁嵌入');
    expect(tokens).toContain('hybrid');
    expect(tokens).toContain('bm25');
    expect(tokens).toContain('混合');
    expect(tokens).toContain('檢索');
    expect(tokens).toContain('網頁');
  });

  it('chunks documents within configured bounds with overlap', () => {
    const doc = DEFAULT_DOCUMENTS[0];
    const chunks = chunkDocument(doc, 320, 60);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].docId).toBe(doc.id);
    expect(chunks[1].startOffset).toBeLessThan(chunks[0].endOffset);
  });

  it('ranks webpage embedding docs first for Shadow DOM widget queries (EN & zh-HK)', () => {
    const index = new HybridRagIndex(
      DEFAULT_DOCUMENTS,
      DEFAULT_RAG_CONFIG.chunkSize,
      DEFAULT_RAG_CONFIG.chunkOverlap
    );
    const enHits = index.search('Shadow DOM Web Component iframe embed webpage', 3, 0.62);
    expect(enHits.length).toBeGreaterThan(0);
    expect(enHits[0].chunk.docId).toBe('doc-webpage-embed');

    const zhHits = index.search('如何把網頁嵌入現有網站 iframe Shadow DOM', 3, 0.62);
    expect(zhHits.length).toBeGreaterThan(0);
    expect(zhHits[0].chunk.docId).toBe('doc-webpage-embed');

    const lgHits = index.search('How do LangChain LCEL and LangGraph StateGraph work?', 3, 0.62);
    expect(lgHits.length).toBeGreaterThan(0);
    expect(lgHits[0].chunk.docId).toBe('doc-langchain-langgraph');
  });
});

describe('Agent Tools & Pipeline', () => {
  it('computes realistic monthly cost estimates and embed snippets', () => {
    const cost = estimateMonthlyCost(25_000);
    expect(cost.monthlyQueries).toBe(25_000);
    expect(cost.totalUsd).toBeGreaterThan(0);

    const widgetSnippet = buildEmbedSnippet({
      method: 'widget',
      position: 'bottom-right',
      mode: 'agent',
      locale: 'zh-HK',
    });
    expect(widgetSnippet).toContain('<rag-assistant-widget');
    expect(widgetSnippet).toContain('locale="zh-HK"');

    const iframeSnippet = buildEmbedSnippet({
      method: 'iframe',
      position: 'bottom-right',
      mode: 'rag',
      locale: 'en',
    });
    expect(iframeSnippet).toContain('<iframe');
    expect(iframeSnippet).toContain('embed=1');
  });

  it('executes multi-step local agent pipeline with tool traces', async () => {
    const index = new HybridRagIndex(
      DEFAULT_DOCUMENTS,
      DEFAULT_RAG_CONFIG.chunkSize,
      DEFAULT_RAG_CONFIG.chunkOverlap
    );
    const res = await runAssistantPipeline({
      query: 'Compare hybrid search, estimate monthly cost for 25k queries, and generate embed snippet',
      mode: 'agent',
      locale: 'en',
      index,
      ragConfig: DEFAULT_RAG_CONFIG,
      settings: { provider: 'local', apiKey: '', model: 'rag-studio-local-v1' },
    });

    expect(res.retrieved.length).toBeGreaterThan(0);
    expect(res.toolSteps.length).toBeGreaterThanOrEqual(3);
    expect(res.toolSteps.map((s) => s.toolName)).toContain('search_knowledge_base');
    expect(res.toolSteps.map((s) => s.toolName)).toContain('estimate_deployment_cost');
    expect(res.toolSteps.map((s) => s.toolName)).toContain('generate_embed_snippet');
    expect(res.text).toContain('25,000');
  });
});

describe('LangChain Real Case Classifier & Confidence Gate', () => {
  it('classifies in-domain deployment queries with HIGH confidence and citations', () => {
    const index = new HybridRagIndex(
      DEFAULT_DOCUMENTS,
      DEFAULT_RAG_CONFIG.chunkSize,
      DEFAULT_RAG_CONFIG.chunkOverlap
    );
    const res = runLangChainRealCase({
      query: 'How do we embed this RAG chatbot on our company webpage without CSS conflicts?',
      locale: 'en',
      index,
      ragConfig: DEFAULT_RAG_CONFIG,
    });

    expect(res.classification.categoryId).toBe('deployment');
    expect(res.confidence.level).toBe('high');
    expect(res.confidence.overallScore).toBeGreaterThanOrEqual(68);
    expect(res.structuredOutput.citations.length).toBeGreaterThan(0);
  });

  it('flags out-of-domain queries as LOW confidence and blocks hallucination', () => {
    const index = new HybridRagIndex(
      DEFAULT_DOCUMENTS,
      DEFAULT_RAG_CONFIG.chunkSize,
      DEFAULT_RAG_CONFIG.chunkOverlap
    );
    const res = runLangChainRealCase({
      query: 'What is the weather forecast in Tokyo tomorrow and can you book a flight ticket?',
      locale: 'en',
      index,
      ragConfig: DEFAULT_RAG_CONFIG,
    });

    expect(res.classification.categoryId).toBe('out_of_domain');
    expect(res.confidence.level).toBe('low');
    expect(res.confidence.overallScore).toBeLessThan(40);
    expect(res.structuredOutput.citations.length).toBe(0);
  });
});

describe('Vercel Serverless /api/chat Handler', () => {
  it('handles OPTIONS preflight and POST local fallback cleanly', async () => {
    const { OPTIONS, POST } = await import('../api/chat');
    const preflight = await OPTIONS();
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe('*');

    const req = new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'How to embed Shadow DOM widget?', locale: 'en' }),
    });
    const resp = await POST(req);
    expect(resp.status).toBe(200);
    const data = (await resp.json()) as { runtime: string; confidenceLevel: string; citations: unknown[] };
    expect(data.runtime).toBe('local-fallback');
    expect(data.confidenceLevel).toBe('high');
    expect(data.citations.length).toBeGreaterThan(0);
  });
});


