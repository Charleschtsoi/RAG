import { HybridRagIndex, tokenize, type RagConfig, type RetrievedChunk } from './rag';
import type { AppLocale } from '../lib/i18n';

export type QuestionCategoryId =
  | 'deployment'
  | 'architecture'
  | 'agents'
  | 'production'
  | 'i18n'
  | 'custom'
  | 'out_of_domain';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface IntentClassification {
  categoryId: QuestionCategoryId;
  labelEn: string;
  labelZh: string;
  intentConfidence: number; // 0..1
  matchedSignals: string[];
  runnerUpEn: string;
  runnerUpZh: string;
}

export interface ConfidenceBreakdown {
  overallScore: number; // 0..100
  level: ConfidenceLevel;
  retrievalStrength: number; // 0..100
  intentAlignment: number; // 0..100
  evidenceCoverage: number; // 0..100
  actionEn: string;
  actionZh: string;
}

export interface LangChainCaseResult {
  query: string;
  locale: AppLocale;
  classification: IntentClassification;
  retrieved: RetrievedChunk[];
  confidence: ConfidenceBreakdown;
  promptPreview: string;
  modelDraft: string;
  structuredOutput: {
    questionType: string;
    confidenceScore: number;
    confidenceLevel: ConfidenceLevel;
    recommendedAction: string;
    citations: Array<{ id: string; title: string; score: number }>;
    answer: string;
  };
  estimatedTokens: { input: number; output: number };
}

interface CategoryRule {
  id: Exclude<QuestionCategoryId, 'out_of_domain' | 'custom'>;
  docCategory: 'Deployment' | 'Architecture' | 'Agents' | 'Production' | 'i18n';
  labelEn: string;
  labelZh: string;
  keywords: string[];
}

const CATEGORY_RULES: CategoryRule[] = [
  {
    id: 'deployment',
    docCategory: 'Deployment',
    labelEn: 'Webpage Deployment & Embed',
    labelZh: '網頁部署與嵌入',
    keywords: [
      'embed',
      'webpage',
      'website',
      'widget',
      'shadow',
      'dom',
      'iframe',
      'script',
      'css',
      'cms',
      'wordpress',
      'deploy',
      '嵌入',
      '網頁',
      '網站',
      '官網',
      '元件',
      '部署',
      '樣式',
    ],
  },
  {
    id: 'architecture',
    docCategory: 'Architecture',
    labelEn: 'RAG Architecture & Chunking',
    labelZh: 'RAG 架構與切塊檢索',
    keywords: [
      'rag',
      'chunk',
      'chunking',
      'overlap',
      'bm25',
      'vector',
      'cosine',
      'hybrid',
      'retrieval',
      'rerank',
      'alpha',
      'top-k',
      '切塊',
      '重疊',
      '混合',
      '檢索',
      '向量',
      '餘弦',
      '架構',
    ],
  },
  {
    id: 'agents',
    docCategory: 'Agents',
    labelEn: 'AI Agents, LangChain & LangGraph',
    labelZh: '智能體、LangChain 與 LangGraph',
    keywords: [
      'agent',
      'agents',
      'tool',
      'tools',
      'langchain',
      'langgraph',
      'lcel',
      'stategraph',
      'cycle',
      'retry',
      'checkpoint',
      'loop',
      'zod',
      'streamtext',
      '智能體',
      '代理',
      '工具',
      '迴圈',
      '循環',
      '狀態',
      '審批',
    ],
  },
  {
    id: 'production',
    docCategory: 'Production',
    labelEn: 'Production Scaling, Bun & Cost',
    labelZh: '正式環境擴展與成本',
    keywords: [
      'production',
      'bun',
      'backend',
      'server',
      'pgvector',
      'qdrant',
      'upstash',
      'cost',
      'price',
      'budget',
      'pricing',
      'queries',
      '25k',
      'security',
      'cors',
      'rate',
      'cache',
      '正式',
      '後端',
      '成本',
      '費用',
      '預算',
      '安全',
      '快取',
      '查詢',
    ],
  },
  {
    id: 'i18n',
    docCategory: 'i18n',
    labelEn: 'Multilingual & Paraglide i18n',
    labelZh: '多語系與 Paraglide 國際化',
    keywords: [
      'paraglide',
      'i18n',
      'locale',
      'language',
      'multilingual',
      'translation',
      'chinese',
      'zh-hk',
      'english',
      '多語系',
      '語言',
      '翻譯',
      '中文',
      '繁體',
    ],
  },
];

export interface RealCasePreset {
  id: string;
  labelEn: string;
  labelZh: string;
  queryEn: string;
  queryZh: string;
  expectedHintEn: string;
  expectedHintZh: string;
}

export const LANGCHAIN_CASE_PRESETS: RealCasePreset[] = [
  {
    id: 'preset-embed',
    labelEn: 'Embed Widget (High)',
    labelZh: '嵌入官網（高信心）',
    queryEn: 'How do we embed this RAG chatbot on our company webpage without CSS conflicts?',
    queryZh: '我們該如何將這個 RAG 聊天機械人嵌入現有官方網站且不影響原本 CSS 樣式？',
    expectedHintEn: 'Deployment · High confidence',
    expectedHintZh: '網頁部署 · 高信心',
  },
  {
    id: 'preset-chunking',
    labelEn: 'Hybrid Chunking (High)',
    labelZh: '切塊與混合檢索（高信心）',
    queryEn: 'What chunk size, overlap, and hybrid BM25 vs vector weight should we configure?',
    queryZh: '技術文件建議設定多大的切塊大小、重疊字元與 BM25 混合檢索權重？',
    expectedHintEn: 'Architecture · High confidence',
    expectedHintZh: 'RAG 架構 · 高信心',
  },
  {
    id: 'preset-cost',
    labelEn: 'Production Cost (Med/High)',
    labelZh: '正式環境成本（中高信心）',
    queryEn: 'How much does a Bun production RAG backend with pgvector cost for 25k monthly queries?',
    queryZh: '升級到 Bun 後端與 pgvector 正式環境，每月 25,000 次查詢的成本大概是多少？',
    expectedHintEn: 'Production · Cost & scaling',
    expectedHintZh: '正式上線 · 成本與擴展',
  },
  {
    id: 'preset-offtopic',
    labelEn: 'Out-of-Scope (Low)',
    labelZh: '超出範圍提問（低信心攔截）',
    queryEn: 'What is the weather forecast in Tokyo tomorrow and can you book a flight ticket?',
    queryZh: '請問明天東京的天氣預報如何？可以順便幫我預訂機票嗎？',
    expectedHintEn: 'Out of domain · Safe fallback',
    expectedHintZh: '超出範圍 · 安全拒絕幻覺',
  },
];

function matchesKeyword(kw: string, lowerQuery: string, qTokens: Set<string>): boolean {
  // CJK keywords match via substring; Latin keywords match whole tokens to avoid false substrings
  if (/[\u4e00-\u9fff]/.test(kw)) {
    return lowerQuery.includes(kw);
  }
  return qTokens.has(kw);
}

function classifyIntent(
  query: string,
  retrieved: RetrievedChunk[]
): IntentClassification {
  const lower = query.toLowerCase();
  const qTokens = new Set(tokenize(query));

  const scored = CATEGORY_RULES.map((rule) => {
    const matched: string[] = [];
    for (const kw of rule.keywords) {
      if (matchesKeyword(kw, lower, qTokens)) {
        matched.push(kw);
      }
    }

    // Incorporate vector-grounded evidence from top retrieved chunks
    let docBoost = 0;
    for (let i = 0; i < Math.min(2, retrieved.length); i++) {
      if (retrieved[i].chunk.category === rule.docCategory && retrieved[i].vectorScore >= 0.12) {
        docBoost += i === 0 ? retrieved[i].vectorScore * 1.6 : retrieved[i].vectorScore * 0.8;
      }
    }

    const score = matched.length * 1.15 + docBoost;
    return { rule, score, matched: Array.from(new Set(matched)).slice(0, 5) };
  }).sort((a, b) => b.score - a.score);

  const top = scored[0];
  const runner = scored[1];
  const topVector = retrieved[0]?.vectorScore ?? 0;
  const topMatchedTerms = retrieved[0]?.matchedTerms.length ?? 0;

  // Check if user added a custom doc that won retrieval strongly
  if (
    retrieved[0]?.chunk.category === 'Custom' &&
    topVector >= 0.15 &&
    topMatchedTerms >= 2 &&
    top.matched.length === 0
  ) {
    return {
      categoryId: 'custom',
      labelEn: 'Custom Knowledge Document',
      labelZh: '自訂知識庫文件',
      intentConfidence: Math.min(0.95, 0.58 + topVector * 0.65),
      matchedSignals: retrieved[0].matchedTerms.slice(0, 4),
      runnerUpEn: top.rule.labelEn,
      runnerUpZh: top.rule.labelZh,
    };
  }

  // Out-of-domain guard: zero domain keyword signals AND weak vector/term evidence
  if (top.matched.length === 0 && (topVector < 0.14 || topMatchedTerms < 2)) {
    return {
      categoryId: 'out_of_domain',
      labelEn: 'Out of Domain / Unrelated',
      labelZh: '超出知識庫範圍／無關提問',
      intentConfidence: 0.14,
      matchedSignals: [],
      runnerUpEn: top.rule.labelEn,
      runnerUpZh: top.rule.labelZh,
    };
  }

  const margin = Math.max(0, top.score - (runner?.score ?? 0));
  const rawConf = Math.min(
    0.98,
    0.48 +
      Math.min(0.3, top.matched.length * 0.1) +
      Math.min(0.16, margin * 0.08) +
      Math.min(0.15, topVector * 0.45)
  );

  return {
    categoryId: top.rule.id,
    labelEn: top.rule.labelEn,
    labelZh: top.rule.labelZh,
    intentConfidence: Number(rawConf.toFixed(2)),
    matchedSignals:
      top.matched.length > 0 ? top.matched : (retrieved[0]?.matchedTerms.slice(0, 4) ?? []),
    runnerUpEn: runner?.rule.labelEn ?? 'General',
    runnerUpZh: runner?.rule.labelZh ?? '一般問題',
  };
}

export function runLangChainRealCase(params: {
  query: string;
  locale: AppLocale;
  index: HybridRagIndex;
  ragConfig: RagConfig;
}): LangChainCaseResult {
  const { query, locale, index, ragConfig } = params;
  const trimmed = query.trim();
  const isZh = locale === 'zh-HK';

  const retrieved = index.search(trimmed, ragConfig.topK, ragConfig.alpha);
  const classification = classifyIntent(trimmed, retrieved);

  const top1 = retrieved[0]?.hybridScore ?? 0;
  const top1Vec = retrieved[0]?.vectorScore ?? 0;
  const top2 = retrieved[1]?.hybridScore ?? 0;
  const matchedTermCount = retrieved[0]?.matchedTerms.length ?? 0;
  const queryTokenCount = Math.max(1, tokenize(trimmed).length);

  // Calibrated 0..100 confidence components anchored by real vector cosine & term overlap
  const retrievalStrength =
    retrieved.length === 0 ||
    classification.categoryId === 'out_of_domain' ||
    (top1Vec < 0.1 && matchedTermCount < 2)
      ? Math.min(22, Math.round(top1Vec * 100))
      : Math.min(
          100,
          Math.round(
            Math.min(1, top1 / 0.56) * 56 +
              Math.min(1, top1Vec / 0.34) * 28 +
              Math.min(1, top2 / 0.46) * 16
          )
        );

  const intentAlignment =
    classification.categoryId === 'out_of_domain'
      ? 12
      : Math.min(100, Math.round(classification.intentConfidence * 100));

  const evidenceCoverage =
    retrieved.length === 0
      ? 0
      : Math.min(
          100,
          Math.round(
            Math.min(1, matchedTermCount / Math.min(4, queryTokenCount)) * 70 +
              (retrieved.length >= 2 ? 30 : 12)
          )
        );

  const overallScore =
    classification.categoryId === 'out_of_domain'
      ? Math.min(28, Math.round(retrievalStrength * 0.5 + intentAlignment * 0.5))
      : Math.min(
          98,
          Math.round(retrievalStrength * 0.52 + intentAlignment * 0.26 + evidenceCoverage * 0.22)
        );

  const level: ConfidenceLevel =
    overallScore >= 68 ? 'high' : overallScore >= 40 ? 'medium' : 'low';

  const actionEn =
    level === 'high'
      ? 'Answer Directly with Citations'
      : level === 'medium'
        ? 'Answer with Caveat / Suggest LangGraph Rewrite'
        : 'Block Hallucination → Safe Fallback / Escalate';

  const actionZh =
    level === 'high'
      ? '直接生成附引用回答'
      : level === 'medium'
        ? '附帶說明作答／建議轉交 LangGraph 重寫查詢'
        : '攔截幻覺 → 安全拒答或轉接人工';

  const confidence: ConfidenceBreakdown = {
    overallScore,
    level,
    retrievalStrength,
    intentAlignment,
    evidenceCoverage,
    actionEn,
    actionZh,
  };

  const contextLines = retrieved
    .slice(0, 3)
    .map(
      (r, idx) =>
        `[${idx + 1}] (${r.chunk.id} | hybrid=${Math.round(r.hybridScore * 100)}%) ${r.chunk.text.slice(0, 145).trim()}...`
    )
    .join('\n');

  const promptPreview = isZh
    ? `SYSTEM: 你是 RAG Studio 助理。問題分類：${classification.labelZh}。若信心分數低於 40% 請明確告知超出知識庫範圍，切勿編造。\nCONTEXT:\n${contextLines || '(無相關檢索切塊)'}\nUSER: ${trimmed}`
    : `SYSTEM: You are RAG Studio Assistant. Routed category: ${classification.labelEn}. If confidence < 40%, decline politely instead of guessing.\nCONTEXT:\n${contextLines || '(no relevant chunks retrieved)'}\nUSER: ${trimmed}`;

  let answer: string;
  if (level === 'low') {
    answer = isZh
      ? `此問題經分類為「${classification.labelZh}」（信心度 ${overallScore}%），目前知識庫中沒有足夠依據可安全回答。建議改問與 RAG 架構、切塊檢索、網頁嵌入、Bun 正式部署或 LangChain/LangGraph 相關的問題，或在 LangGraph 模式啟用網路搜尋／人工轉接。`
      : `This query was classified as "${classification.labelEn}" (${overallScore}% confidence). Your indexed knowledge base does not contain sufficient evidence to answer safely, so the guardrail blocked generation to prevent hallucination. Try asking about RAG chunking, webpage embedding, Bun production rollout, or LangChain/LangGraph.`;
  } else {
    const excerpts = retrieved
      .slice(0, 2)
      .map((r, i) => {
        const snippet = r.chunk.text.length > 180 ? `${r.chunk.text.slice(0, 180).trim()}...` : r.chunk.text;
        return `[${i + 1}] ${r.chunk.docTitle}: ${snippet}`;
      })
      .join(' ');
    answer = isZh
      ? `【分類：${classification.labelZh}｜信心度 ${overallScore}%】依據檢索命中的知識切塊：${excerpts}`
      : `[Category: ${classification.labelEn} | Confidence ${overallScore}%] Grounded in retrieved sources: ${excerpts}`;
  }

  const citations =
    level === 'low'
      ? []
      : retrieved.slice(0, 3).map((r) => ({
          id: r.chunk.id,
          title: r.chunk.docTitle,
          score: Number(r.hybridScore.toFixed(2)),
        }));

  const estimatedTokens = {
    input: Math.max(48, Math.round(promptPreview.length / 3.6)),
    output: Math.max(32, Math.round(answer.length / 3.4)),
  };

  return {
    query: trimmed,
    locale,
    classification,
    retrieved,
    confidence,
    promptPreview,
    modelDraft: answer,
    structuredOutput: {
      questionType: isZh ? classification.labelZh : classification.labelEn,
      confidenceScore: overallScore,
      confidenceLevel: level,
      recommendedAction: isZh ? actionZh : actionEn,
      citations,
      answer,
    },
    estimatedTokens,
  };
}
