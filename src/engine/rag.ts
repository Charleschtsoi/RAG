import type { KnowledgeDoc } from './knowledgeBase';

export interface RagConfig {
  chunkSize: number;
  chunkOverlap: number;
  topK: number;
  /** Weight of TF-IDF cosine vector score vs BM25 lexical score (0..1) */
  alpha: number;
}

export interface TextChunk {
  id: string;
  docId: string;
  docTitle: string;
  category: KnowledgeDoc['category'];
  chunkIndex: number;
  startOffset: number;
  endOffset: number;
  text: string;
  tokens: string[];
}

export interface RetrievedChunk {
  chunk: TextChunk;
  hybridScore: number;
  vectorScore: number;
  bm25Score: number;
  matchedTerms: string[];
}

export const DEFAULT_RAG_CONFIG: RagConfig = {
  chunkSize: 420,
  chunkOverlap: 70,
  topK: 4,
  alpha: 0.62,
};

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'are',
  'was',
  'were',
  'will',
  'can',
  'how',
  'what',
  'when',
  'where',
  'which',
  'into',
  'your',
  'our',
  'about',
  'have',
  'has',
  'not',
  'but',
  'use',
  'using',
  'should',
  'would',
  'could',
  'into',
  'onto',
  'than',
  'then',
  'also',
  'more',
  '的',
  '了',
  '在',
  '是',
  '和',
  '與',
  '及',
  '或',
  '我們',
  '這個',
  '如何',
  '什麼',
]);

/**
 * Bilingual tokenizer supporting Latin words/numbers and CJK unigrams + bigrams
 * so English and Traditional Chinese (zh-HK) queries retrieve accurately.
 */
export function tokenize(text: string): string[] {
  const normalized = text.toLowerCase();
  const tokens: string[] = [];

  // Latin words and technical identifiers (e.g., bm25, pgvector, zh-hk, 25k)
  const latinMatches = normalized.match(/[a-z0-9][a-z0-9._-]{1,}/g) ?? [];
  for (const word of latinMatches) {
    const clean = word.replace(/^[._-]+|[._-]+$/g, '');
    if (clean.length >= 2 && !STOP_WORDS.has(clean)) {
      tokens.push(clean);
    }
  }

  // CJK characters: emit both unigrams and overlapping bigrams for phrase recall
  const cjkRuns = normalized.match(/[\u4e00-\u9fff]+/g) ?? [];
  for (const run of cjkRuns) {
    for (let i = 0; i < run.length; i++) {
      const ch = run[i];
      if (!STOP_WORDS.has(ch)) {
        tokens.push(ch);
      }
      if (i + 1 < run.length) {
        const bigram = run.slice(i, i + 2);
        if (!STOP_WORDS.has(bigram)) {
          tokens.push(bigram);
        }
      }
    }
  }

  return tokens;
}

/**
 * Recursive paragraph/sentence-aware text chunker with configurable overlap.
 */
export function chunkDocument(
  doc: KnowledgeDoc,
  chunkSize: number,
  chunkOverlap: number
): TextChunk[] {
  const safeSize = Math.max(120, Math.min(1400, Math.round(chunkSize)));
  const safeOverlap = Math.max(0, Math.min(Math.floor(safeSize * 0.45), Math.round(chunkOverlap)));
  const text = doc.content.trim();
  if (!text) return [];

  const chunks: TextChunk[] = [];
  let cursor = 0;
  let idx = 0;

  while (cursor < text.length) {
    let end = Math.min(text.length, cursor + safeSize);

    if (end < text.length) {
      // Prefer paragraph break, then sentence break, then whitespace
      const slice = text.slice(cursor, end);
      const paraBreak = slice.lastIndexOf('\n\n');
      const sentenceBreak = Math.max(
        slice.lastIndexOf('. '),
        slice.lastIndexOf('。'),
        slice.lastIndexOf('\n')
      );
      const spaceBreak = slice.lastIndexOf(' ');

      if (paraBreak > safeSize * 0.45) {
        end = cursor + paraBreak + 2;
      } else if (sentenceBreak > safeSize * 0.5) {
        end = cursor + sentenceBreak + 1;
      } else if (spaceBreak > safeSize * 0.6) {
        end = cursor + spaceBreak + 1;
      }
    }

    const body = text.slice(cursor, end).trim();
    if (body.length > 0) {
      chunks.push({
        id: `${doc.id}#c${idx + 1}`,
        docId: doc.id,
        docTitle: doc.title,
        category: doc.category,
        chunkIndex: idx,
        startOffset: cursor,
        endOffset: end,
        text: body,
        tokens: tokenize(`${doc.title} ${doc.category} ${body}`),
      });
      idx += 1;
    }

    if (end >= text.length) break;
    const nextCursor = end - safeOverlap;
    cursor = nextCursor > cursor ? nextCursor : end;
  }

  return chunks;
}

export class HybridRagIndex {
  readonly chunks: TextChunk[];
  private readonly df = new Map<string, number>();
  private readonly idf = new Map<string, number>();
  private readonly chunkTermFreqs: Map<string, number>[] = [];
  private readonly chunkVectors: Map<string, number>[] = [];
  private readonly chunkNorms: number[] = [];
  private readonly avgDocLen: number;

  constructor(docs: KnowledgeDoc[], chunkSize: number, chunkOverlap: number) {
    this.chunks = docs.flatMap((doc) => chunkDocument(doc, chunkSize, chunkOverlap));
    const n = Math.max(1, this.chunks.length);
    let totalLen = 0;

    for (const chunk of this.chunks) {
      totalLen += chunk.tokens.length;
      const tf = new Map<string, number>();
      for (const tok of chunk.tokens) {
        tf.set(tok, (tf.get(tok) ?? 0) + 1);
      }
      this.chunkTermFreqs.push(tf);
      for (const term of tf.keys()) {
        this.df.set(term, (this.df.get(term) ?? 0) + 1);
      }
    }

    this.avgDocLen = totalLen / n;

    for (const [term, freq] of this.df.entries()) {
      // Smooth IDF usable for both TF-IDF cosine and BM25
      this.idf.set(term, Math.log(1 + (n - freq + 0.5) / (freq + 0.5)));
    }

    // Precompute sparse TF-IDF vectors and L2 norms
    for (let i = 0; i < this.chunks.length; i++) {
      const tf = this.chunkTermFreqs[i];
      const vec = new Map<string, number>();
      let normSq = 0;
      for (const [term, count] of tf.entries()) {
        const w = (1 + Math.log(count)) * (this.idf.get(term) ?? 0);
        vec.set(term, w);
        normSq += w * w;
      }
      this.chunkVectors.push(vec);
      this.chunkNorms.push(Math.sqrt(normSq) || 1);
    }
  }

  search(query: string, topK: number, alpha: number): RetrievedChunk[] {
    const qTokens = tokenize(query);
    if (qTokens.length === 0 || this.chunks.length === 0) return [];

    const qTf = new Map<string, number>();
    for (const tok of qTokens) {
      qTf.set(tok, (qTf.get(tok) ?? 0) + 1);
    }

    const qVec = new Map<string, number>();
    let qNormSq = 0;
    for (const [term, count] of qTf.entries()) {
      const idf = this.idf.get(term) ?? 0;
      if (idf > 0) {
        const w = (1 + Math.log(count)) * idf;
        qVec.set(term, w);
        qNormSq += w * w;
      }
    }
    const qNorm = Math.sqrt(qNormSq) || 1;

    const k1 = 1.5;
    const b = 0.75;
    const rawResults: Array<{
      index: number;
      vectorScore: number;
      rawBm25: number;
      matchedTerms: string[];
    }> = [];

    let maxBm25 = 0;

    for (let i = 0; i < this.chunks.length; i++) {
      const tf = this.chunkTermFreqs[i];
      const vec = this.chunkVectors[i];
      const docLen = this.chunks[i].tokens.length || 1;
      let dot = 0;
      let bm25 = 0;
      const matched: string[] = [];

      for (const [term, qWeight] of qVec.entries()) {
        const cWeight = vec.get(term);
        if (cWeight !== undefined) {
          dot += qWeight * cWeight;
          matched.push(term);
        }
        const f = tf.get(term) ?? 0;
        if (f > 0) {
          const idf = this.idf.get(term) ?? 0;
          bm25 += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * docLen) / this.avgDocLen)));
        }
      }

      if (bm25 > maxBm25) maxBm25 = bm25;
      const vectorScore = dot / (qNorm * this.chunkNorms[i]);

      if (vectorScore > 0 || bm25 > 0) {
        rawResults.push({
          index: i,
          vectorScore,
          rawBm25: bm25,
          matchedTerms: matched.slice(0, 6),
        });
      }
    }

    const safeAlpha = Math.max(0, Math.min(1, alpha));
    const scored: RetrievedChunk[] = rawResults.map((r) => {
      const normBm25 = maxBm25 > 0 ? r.rawBm25 / maxBm25 : 0;
      const hybridScore = safeAlpha * r.vectorScore + (1 - safeAlpha) * normBm25;
      return {
        chunk: this.chunks[r.index],
        hybridScore,
        vectorScore: r.vectorScore,
        bm25Score: normBm25,
        matchedTerms: r.matchedTerms,
      };
    });

    scored.sort((a, b) => b.hybridScore - a.hybridScore);
    return scored.slice(0, Math.max(1, topK));
  }
}
