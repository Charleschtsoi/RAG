import { createMemo, createSignal, For, Show } from 'solid-js';
import { Plus, Trash2, Search, Layers } from 'lucide-solid';
import { css } from 'styled-system/css';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { RangeSlider, ModalDialog } from './ui/ArkControls';
import { t } from '../lib/i18n';
import type { KnowledgeDoc } from '../engine/knowledgeBase';
import type { HybridRagIndex, RagConfig } from '../engine/rag';

export function PipelineLab(props: {
  docs: () => KnowledgeDoc[];
  onAddDoc: (doc: KnowledgeDoc) => void;
  onRemoveDoc: (id: string) => void;
  ragConfig: () => RagConfig;
  onUpdateConfig: (next: RagConfig) => void;
  index: () => HybridRagIndex;
}) {
  const [testQuery, setTestQuery] = createSignal(
    'hybrid search chunk size vs Shadow DOM widget embed'
  );
  const [addModalOpen, setAddModalOpen] = createSignal(false);
  const [newTitle, setNewTitle] = createSignal('');
  const [newCategory, setNewCategory] = createSignal<KnowledgeDoc['category']>('Custom');
  const [newContent, setNewContent] = createSignal('');

  const avgChunkLen = createMemo(() => {
    const chunks = props.index().chunks;
    if (chunks.length === 0) return 0;
    return Math.round(chunks.reduce((sum, c) => sum + c.text.length, 0) / chunks.length);
  });

  const liveHits = createMemo(() => {
    const q = testQuery().trim();
    if (!q) return [];
    const cfg = props.ragConfig();
    return props.index().search(q, cfg.topK, cfg.alpha);
  });

  const handleCreateDoc = (e: Event) => {
    e.preventDefault();
    const title = newTitle().trim();
    const content = newContent().trim();
    if (!title || !content) return;
    props.onAddDoc({
      id: `doc-custom-${Date.now().toString(36)}`,
      title,
      category: newCategory(),
      updatedAt: new Date().toISOString().slice(0, 10),
      content,
    });
    setNewTitle('');
    setNewContent('');
    setAddModalOpen(false);
  };

  return (
    <div class={css({ display: 'flex', flexDirection: 'column', gap: '5' })}>
      {/* Header + Stats */}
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
            {t('pipeline_title')}
          </h2>
          <p class={css({ fontSize: 'sm', color: 'ink.secondary', mt: '1', maxW: '680px' })}>
            {t('pipeline_subtitle')}
          </p>
        </div>

        <div class={css({ display: 'flex', gap: '2.5', flexWrap: 'wrap' })}>
          <div
            class={css({
              px: '3.5',
              py: '2',
              bg: 'surface.elevated',
              borderRadius: 'lg',
              borderWidth: '1px',
              borderColor: 'border.subtle',
            })}
          >
            <div class={css({ fontSize: '11px', color: 'ink.muted' })}>{t('pipeline_total_docs')}</div>
            <div class={css({ fontFamily: 'mono', fontSize: 'md', fontWeight: '700' })}>
              {props.docs().length}
            </div>
          </div>
          <div
            class={css({
              px: '3.5',
              py: '2',
              bg: 'surface.elevated',
              borderRadius: 'lg',
              borderWidth: '1px',
              borderColor: 'border.subtle',
            })}
          >
            <div class={css({ fontSize: '11px', color: 'ink.muted' })}>
              {t('pipeline_total_chunks')}
            </div>
            <div class={css({ fontFamily: 'mono', fontSize: 'md', fontWeight: '700', color: 'accent.default' })}>
              {props.index().chunks.length}
            </div>
          </div>
          <div
            class={css({
              px: '3.5',
              py: '2',
              bg: 'surface.elevated',
              borderRadius: 'lg',
              borderWidth: '1px',
              borderColor: 'border.subtle',
            })}
          >
            <div class={css({ fontSize: '11px', color: 'ink.muted' })}>{t('pipeline_avg_chunk')}</div>
            <div class={css({ fontFamily: 'mono', fontSize: 'md', fontWeight: '700' })}>
              {avgChunkLen()} ch
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Lab */}
      <div
        class={css({
          display: 'grid',
          gridTemplateColumns: { base: '1fr', lg: '360px minmax(0, 1fr)' },
          gap: '5',
          alignItems: 'start',
        })}
      >
        {/* Left: Controls + Document Registry */}
        <div class={css({ display: 'flex', flexDirection: 'column', gap: '4' })}>
          {/* Sliders Card */}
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
              gap: '4',
            })}
          >
            <div class={css({ display: 'flex', alignItems: 'center', gap: '2' })}>
              <Layers size={15} class={css({ color: 'accent.default' })} />
              <h3 class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
                {t('pipeline_params_heading')}
              </h3>
            </div>

            <RangeSlider
              id="slider-chunk-size"
              label={t('pipeline_chunk_size')}
              min={200}
              max={900}
              step={20}
              value={props.ragConfig().chunkSize}
              onChange={(v) => props.onUpdateConfig({ ...props.ragConfig(), chunkSize: v })}
            />

            <RangeSlider
              id="slider-chunk-overlap"
              label={t('pipeline_chunk_overlap')}
              min={0}
              max={180}
              step={10}
              value={props.ragConfig().chunkOverlap}
              onChange={(v) => props.onUpdateConfig({ ...props.ragConfig(), chunkOverlap: v })}
            />

            <RangeSlider
              id="slider-top-k"
              label={t('pipeline_top_k')}
              min={1}
              max={8}
              step={1}
              value={props.ragConfig().topK}
              onChange={(v) => props.onUpdateConfig({ ...props.ragConfig(), topK: v })}
            />

            <RangeSlider
              id="slider-alpha"
              label={t('pipeline_alpha')}
              min={0}
              max={100}
              step={2}
              value={Math.round(props.ragConfig().alpha * 100)}
              formatValue={(v) => `${v}% Vec / ${100 - v}% BM25`}
              onChange={(v) => props.onUpdateConfig({ ...props.ragConfig(), alpha: v / 100 })}
            />
          </section>

          {/* Indexed Documents */}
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
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '2',
              })}
            >
              <h3 class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
                {t('pipeline_docs_heading')}
              </h3>
              <Button id="pipeline-add-doc-btn" size="sm" variant="subtle" onClick={() => setAddModalOpen(true)}>
                <Plus size={13} />
                {t('pipeline_add_doc')}
              </Button>
            </div>

            <div class={css({ display: 'flex', flexDirection: 'column', gap: '2' })}>
              <For each={props.docs()}>
                {(doc) => {
                  const chunkCount = () =>
                    props.index().chunks.filter((c) => c.docId === doc.id).length;
                  return (
                    <div
                      class={css({
                        p: '3',
                        borderRadius: 'lg',
                        bg: 'canvas',
                        borderWidth: '1px',
                        borderColor: 'border.subtle',
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: '2',
                      })}
                    >
                      <div class={css({ minW: 0 })}>
                        <div
                          class={css({
                            fontSize: 'xs',
                            fontWeight: '700',
                            color: 'ink.primary',
                            lineHeight: '1.4',
                          })}
                        >
                          {doc.title}
                        </div>
                        <div class={css({ display: 'flex', alignItems: 'center', gap: '2', mt: '1.5' })}>
                          <Badge tone={doc.category === 'Custom' ? 'agent' : 'neutral'}>
                            {doc.category}
                          </Badge>
                          <span class={css({ fontFamily: 'mono', fontSize: '11px', color: 'ink.muted' })}>
                            {chunkCount()} chunks · {doc.content.length} ch
                          </span>
                        </div>
                      </div>

                      <Show when={doc.category === 'Custom'}>
                        <button
                          type="button"
                          aria-label={`Remove ${doc.title}`}
                          onClick={() => props.onRemoveDoc(doc.id)}
                          class={css({
                            p: '1.5',
                            borderRadius: 'md',
                            color: 'ink.muted',
                            cursor: 'pointer',
                            _hover: { bg: 'surface.hover', color: 'ink.primary' },
                          })}
                        >
                          <Trash2 size={13} />
                        </button>
                      </Show>
                    </div>
                  );
                }}
              </For>
            </div>
          </section>
        </div>

        {/* Right: Live Hybrid Retrieval Tester */}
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
            gap: '4',
          })}
        >
          <div class={css({ display: 'flex', flexDirection: 'column', gap: '2' })}>
            <label
              for="pipeline-test-query-input"
              class={css({
                display: 'flex',
                alignItems: 'center',
                gap: '2',
                fontSize: 'sm',
                fontWeight: '700',
                color: 'ink.primary',
              })}
            >
              <Search size={15} class={css({ color: 'vector.default' })} />
              {t('pipeline_test_query')}
            </label>
            <input
              id="pipeline-test-query-input"
              type="text"
              value={testQuery()}
              onInput={(e) => setTestQuery(e.currentTarget.value)}
              placeholder={t('pipeline_test_placeholder')}
              class={css({
                w: 'full',
                h: '10',
                px: '3.5',
                borderRadius: 'lg',
                borderWidth: '1px',
                borderColor: 'border.default',
                bg: 'canvas',
                fontSize: 'sm',
                outline: 'none',
                _focus: { borderColor: 'accent.default', bg: 'surface.elevated' },
              })}
            />
          </div>

          <div class={css({ display: 'flex', flexDirection: 'column', gap: '3' })}>
            <For each={liveHits()}>
              {(hit, idx) => (
                <article
                  class={css({
                    p: '4',
                    borderRadius: 'lg',
                    borderWidth: '1px',
                    borderColor: 'border.subtle',
                    bg: 'canvas',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2.5',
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
                      <span
                        class={css({
                          fontFamily: 'mono',
                          fontSize: 'xs',
                          fontWeight: '700',
                          color: 'accent.default',
                        })}
                      >
                        #{idx() + 1}
                      </span>
                      <span class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
                        {hit.chunk.docTitle}
                      </span>
                      <span class={css({ fontFamily: 'mono', fontSize: '11px', color: 'ink.muted' })}>
                        {hit.chunk.id}
                      </span>
                    </div>
                    <Badge tone="accent">
                      {t('inspector_score_hybrid')}: {(hit.hybridScore * 100).toFixed(1)}%
                    </Badge>
                  </div>

                  {/* Score Bars */}
                  <div
                    class={css({
                      display: 'grid',
                      gridTemplateColumns: { base: '1fr', sm: '1fr 1fr' },
                      gap: '3',
                    })}
                  >
                    <div>
                      <div
                        class={css({
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '11px',
                          fontFamily: 'mono',
                          color: 'ink.secondary',
                          mb: '1',
                        })}
                      >
                        <span>{t('inspector_score_vector')}</span>
                        <span>{(hit.vectorScore * 100).toFixed(1)}%</span>
                      </div>
                      <div class={css({ h: '1.5', bg: 'surface.hover', borderRadius: 'full', overflow: 'hidden' })}>
                        <div
                          style={{ width: `${Math.min(100, Math.round(hit.vectorScore * 100))}%` }}
                          class={css({ h: 'full', bg: 'vector.default' })}
                        />
                      </div>
                    </div>

                    <div>
                      <div
                        class={css({
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '11px',
                          fontFamily: 'mono',
                          color: 'ink.secondary',
                          mb: '1',
                        })}
                      >
                        <span>{t('inspector_score_bm25')}</span>
                        <span>{(hit.bm25Score * 100).toFixed(1)}%</span>
                      </div>
                      <div class={css({ h: '1.5', bg: 'surface.hover', borderRadius: 'full', overflow: 'hidden' })}>
                        <div
                          style={{ width: `${Math.min(100, Math.round(hit.bm25Score * 100))}%` }}
                          class={css({ h: 'full', bg: 'accent.default' })}
                        />
                      </div>
                    </div>
                  </div>

                  <p class={css({ fontSize: 'xs', color: 'ink.secondary', lineHeight: '1.6' })}>
                    {hit.chunk.text}
                  </p>

                  <Show when={hit.matchedTerms.length > 0}>
                    <div class={css({ display: 'flex', flexWrap: 'wrap', gap: '1.5' })}>
                      <For each={hit.matchedTerms}>
                        {(term) => (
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
                            {term}
                          </span>
                        )}
                      </For>
                    </div>
                  </Show>
                </article>
              )}
            </For>
          </div>
        </section>
      </div>

      {/* Add Document Modal */}
      <ModalDialog
        open={addModalOpen()}
        onOpenChange={setAddModalOpen}
        title={t('pipeline_add_doc')}
      >
        <form onSubmit={handleCreateDoc} class={css({ display: 'flex', flexDirection: 'column', gap: '3.5' })}>
          <div class={css({ display: 'flex', flexDirection: 'column', gap: '1.5' })}>
            <label for="new-doc-title" class={css({ fontSize: 'xs', fontWeight: '600', color: 'ink.secondary' })}>
              {t('pipeline_doc_title')}
            </label>
            <input
              id="new-doc-title"
              type="text"
              required
              value={newTitle()}
              onInput={(e) => setNewTitle(e.currentTarget.value)}
              placeholder="e.g. Company Pricing & SLA Policy"
              class={css({
                h: '9',
                px: '3',
                borderRadius: 'lg',
                borderWidth: '1px',
                borderColor: 'border.default',
                bg: 'canvas',
                fontSize: 'sm',
              })}
            />
          </div>

          <div class={css({ display: 'flex', flexDirection: 'column', gap: '1.5' })}>
            <label for="new-doc-category" class={css({ fontSize: 'xs', fontWeight: '600', color: 'ink.secondary' })}>
              {t('pipeline_doc_category')}
            </label>
            <select
              id="new-doc-category"
              value={newCategory()}
              onChange={(e) => setNewCategory(e.currentTarget.value as KnowledgeDoc['category'])}
              class={css({
                h: '9',
                px: '3',
                borderRadius: 'lg',
                borderWidth: '1px',
                borderColor: 'border.default',
                bg: 'canvas',
                fontSize: 'sm',
              })}
            >
              <option value="Custom">Custom</option>
              <option value="Architecture">Architecture</option>
              <option value="Agents">Agents</option>
              <option value="Deployment">Deployment</option>
              <option value="Production">Production</option>
            </select>
          </div>

          <div class={css({ display: 'flex', flexDirection: 'column', gap: '1.5' })}>
            <label for="new-doc-content" class={css({ fontSize: 'xs', fontWeight: '600', color: 'ink.secondary' })}>
              {t('pipeline_doc_content')}
            </label>
            <textarea
              id="new-doc-content"
              rows={6}
              required
              value={newContent()}
              onInput={(e) => setNewContent(e.currentTarget.value)}
              placeholder="Paste product docs, FAQ entries, or policies..."
              class={css({
                p: '3',
                borderRadius: 'lg',
                borderWidth: '1px',
                borderColor: 'border.default',
                bg: 'canvas',
                fontSize: 'sm',
                resize: 'vertical',
              })}
            />
          </div>

          <div class={css({ display: 'flex', justifyContent: 'flex-end', gap: '2', pt: '2' })}>
            <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
              {t('pipeline_doc_cancel')}
            </Button>
            <Button id="save-new-doc-btn" type="submit">
              {t('pipeline_doc_save')}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
