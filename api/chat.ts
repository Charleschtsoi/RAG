import { streamText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { DEFAULT_DOCUMENTS } from '../src/engine/knowledgeBase';
import { DEFAULT_RAG_CONFIG, HybridRagIndex } from '../src/engine/rag';
import { runLangChainRealCase } from '../src/engine/langchainCase';

const index = new HybridRagIndex(
  DEFAULT_DOCUMENTS,
  DEFAULT_RAG_CONFIG.chunkSize,
  DEFAULT_RAG_CONFIG.chunkOverlap
);

function corsHeaders() {
  const origin = process.env.ALLOWED_ORIGIN || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      query?: string;
      locale?: 'en' | 'zh-HK';
      topK?: number;
      alpha?: number;
    };

    const query = (body.query ?? '').trim();
    if (!query) {
      return Response.json(
        { error: 'Missing required "query" field.' },
        { status: 400, headers: corsHeaders() }
      );
    }

    const locale = body.locale === 'zh-HK' ? 'zh-HK' : 'en';
    const topK = typeof body.topK === 'number' ? Math.max(1, Math.min(8, body.topK)) : DEFAULT_RAG_CONFIG.topK;
    const alpha =
      typeof body.alpha === 'number' ? Math.max(0, Math.min(1, body.alpha)) : DEFAULT_RAG_CONFIG.alpha;

    const googleKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    // If no server-side LLM API key is configured yet in Vercel Env Vars,
    // return a grounded deterministic RAG + classification JSON payload cleanly.
    if (!googleKey && !openaiKey) {
      const localResult = runLangChainRealCase({
        query,
        locale,
        index,
        ragConfig: { ...DEFAULT_RAG_CONFIG, topK, alpha },
      });
      return Response.json(
        {
          runtime: 'local-fallback',
          ...localResult.structuredOutput,
          confidenceBreakdown: localResult.confidence,
        },
        { status: 200, headers: corsHeaders() }
      );
    }

    const hits = index.search(query, topK, alpha);
    const contextBlock = hits
      .map((h, i) => `[${i + 1}] (${h.chunk.id} — ${h.chunk.docTitle}): ${h.chunk.text}`)
      .join('\n\n');

    const model = googleKey
      ? createGoogleGenerativeAI({ apiKey: googleKey })('gemini-2.5-flash')
      : createOpenAI({ apiKey: openaiKey! })('gpt-4o-mini');

    const system =
      locale === 'zh-HK'
        ? `你是 RAG Studio 官方助理。請嚴格依據以下檢索內容以繁體中文（香港）回答並標註 [1]、[2] 引用來源；若內容不足請明確說明。\n\n檢索上下文：\n${contextBlock}`
        : `You are RAG Studio Assistant. Answer concisely in English grounded strictly in the retrieved context below with [1], [2] citations. If evidence is insufficient, say so clearly.\n\nRetrieved Context:\n${contextBlock}`;

    const result = streamText({
      model,
      system,
      prompt: query,
    });

    return result.toTextStreamResponse({
      headers: {
        ...corsHeaders(),
        'X-RAG-Chunks': String(hits.length),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return Response.json({ error: message }, { status: 500, headers: corsHeaders() });
  }
}
