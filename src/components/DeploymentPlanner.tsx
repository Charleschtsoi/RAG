import { createEffect, createMemo, createSignal, For, onMount } from 'solid-js';
import { Copy, Check, Globe, Code2, Server, ShieldCheck } from 'lucide-solid';
import { css } from 'styled-system/css';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { SegmentedControl } from './ui/ArkControls';
import { currentLocale, t, type AppLocale } from '../lib/i18n';
import { buildEmbedSnippet, type AssistantMode } from '../engine/agentRunner';
import { registerRagAssistantWidget } from '../widget';

export function DeploymentPlanner() {
  const [method, setMethod] = createSignal<'widget' | 'iframe'>('widget');
  const [position, setPosition] = createSignal<'bottom-right' | 'bottom-left'>('bottom-right');
  const [widgetMode, setWidgetMode] = createSignal<AssistantMode>('agent');
  const [widgetLocale, setWidgetLocale] = createSignal<AppLocale>(currentLocale());
  const [copied, setCopied] = createSignal(false);

  let widgetHostRef: HTMLDivElement | undefined;
  let widgetElement: HTMLElement | null = null;

  onMount(() => {
    registerRagAssistantWidget();
    if (widgetHostRef) {
      widgetElement = document.createElement('rag-assistant-widget');
      widgetElement.setAttribute('contained', 'true');
      widgetElement.setAttribute('mode', widgetMode());
      widgetElement.setAttribute('locale', widgetLocale());
      widgetElement.setAttribute('position', position());
      widgetHostRef.appendChild(widgetElement);
    }
  });

  createEffect(() => {
    if (!widgetElement) return;
    widgetElement.setAttribute('mode', widgetMode());
    widgetElement.setAttribute('locale', widgetLocale());
    widgetElement.setAttribute('position', position());
  });

  const snippet = createMemo(() =>
    buildEmbedSnippet({
      method: method(),
      position: position(),
      mode: widgetMode(),
      locale: widgetLocale(),
      hostOrigin:
        typeof window !== 'undefined' ? window.location.origin : 'https://rag-studio.example.com',
    })
  );

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippet());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const hostingOptions = () => {
    const isZh = currentLocale() === 'zh-HK';
    return [
      {
        name: 'Cloudflare Pages / Workers',
        fit: isZh ? '靜態網站 + 邊緣 API 串流首選' : 'Best for static SPA + edge streaming API',
        deployCmd: 'bun run build:all && npx wrangler pages deploy dist',
        strength: isZh
          ? '全球邊緣快取，免費方案即可承載高流量靜態頁面與 widget JS 分發。'
          : 'Global edge CDN for both dist/ and rag-widget.js with zero cold starts.',
      },
      {
        name: 'Google Cloud Run / Firebase',
        fit: isZh ? '全端 Bun 伺服器 + 企業權限整合' : 'Full-stack Bun server + Cloud/Firebase Auth',
        deployCmd: 'gcloud run deploy rag-studio --source .',
        strength: isZh
          ? '可同時部署前端與 Bun API Gateway，輕鬆銜接 Firestore 或 Cloud SQL pgvector。'
          : 'Runs Bun.serve() container with scale-to-zero and native VPC/pgvector access.',
      },
      {
        name: 'Vercel / Netlify / GitHub Pages',
        fit: isZh ? 'Git Push 自動預覽與文件入口網' : 'Git-native CI previews & static docs portal',
        deployCmd: 'bun run build:all',
        strength: isZh
          ? '零維運靜態部署，適合內嵌於現有行銷官網或產品文件中心。'
          : 'Zero-config CI/CD directly from Charleschtsoi/RAG with instant PR previews.',
      },
    ];
  };

  const rolloutStages = () => {
    const isZh = currentLocale() === 'zh-HK';
    return [
      {
        phase: 'Phase 1',
        title: isZh ? '前端示範與內部驗證（現階段）' : 'Client-Side Showcase & Stakeholder Demo (Now)',
        detail: isZh
          ? '部署 dist/ 靜態網站與 dist-widget/rag-widget.js；免後端即可驗證切塊、混合檢索與智能體互動流程。'
          : 'Ship dist/ and dist-widget/rag-widget.js to validate UX, chunking, Paraglide i18n, and agent tool steps with zero backend cost.',
      },
      {
        phase: 'Phase 2',
        title: isZh ? 'Bun API Gateway + Vercel AI SDK' : 'Bun API Gateway + Vercel AI SDK Streaming',
        detail: isZh
          ? '新增 Bun.serve() POST /api/chat 端點安全保管 LLM API Key，實作 CORS 白名單、速率限制與 SSE 串流。'
          : 'Move provider API keys server-side behind Bun.serve() POST /api/chat using streamText(), CORS allowlists, and per-IP rate limits.',
      },
      {
        phase: 'Phase 3',
        title: isZh ? '持久化向量索引與 CMS Webhook' : 'Persistent Hybrid Vector Store & Auto-Sync',
        detail: isZh
          ? '串接 PostgreSQL pgvector 或 Qdrant，透過 Sanity / GitHub Webhook 在文件更新時自動重新切塊與建立索引。'
          : 'Connect pgvector or Qdrant and trigger automatic chunking + embedding re-index whenever Sanity CMS or GitHub docs change.',
      },
    ];
  };

  return (
    <div class={css({ display: 'flex', flexDirection: 'column', gap: '6' })}>
      {/* Intro */}
      <div>
        <h2
          class={css({
            fontSize: 'xl',
            fontWeight: '700',
            color: 'ink.primary',
            letterSpacing: '-0.02em',
          })}
        >
          {t('deploy_title')}
        </h2>
        <p class={css({ fontSize: 'sm', color: 'ink.secondary', mt: '1', maxW: '720px' })}>
          {t('deploy_subtitle')}
        </p>
      </div>

      {/* Configurator + Live Host Sandbox */}
      <div
        class={css({
          display: 'grid',
          gridTemplateColumns: { base: '1fr', lg: 'minmax(0, 1fr) minmax(0, 1.15fr)' },
          gap: '5',
          alignItems: 'stretch',
        })}
      >
        {/* Left: Embed Controls & Copyable Code */}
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
            minW: 0,
          })}
        >
          <div class={css({ display: 'flex', alignItems: 'center', gap: '2' })}>
            <Code2 size={16} class={css({ color: 'accent.default' })} />
            <h3 class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
              {t('deploy_config_heading')}
            </h3>
          </div>

          <div class={css({ display: 'flex', flexDirection: 'column', gap: '3.5' })}>
            <div class={css({ display: 'flex', flexDirection: 'column', gap: '1.5' })}>
              <span class={css({ fontSize: 'xs', fontWeight: '600', color: 'ink.secondary' })}>
                {t('deploy_method_label')}
              </span>
              <SegmentedControl
                id="deploy-method-switch"
                value={method()}
                onChange={setMethod}
                options={[
                  { value: 'widget', label: t('deploy_method_widget') },
                  { value: 'iframe', label: t('deploy_method_iframe') },
                ]}
              />
            </div>

            <div
              class={css({
                display: 'grid',
                gridTemplateColumns: { base: '1fr', sm: '1fr 1fr' },
                gap: '3',
              })}
            >
              <div class={css({ display: 'flex', flexDirection: 'column', gap: '1.5' })}>
                <span class={css({ fontSize: 'xs', fontWeight: '600', color: 'ink.secondary' })}>
                  {t('deploy_default_mode')}
                </span>
                <SegmentedControl
                  id="deploy-mode-switch"
                  value={widgetMode()}
                  onChange={setWidgetMode}
                  options={[
                    { value: 'rag', label: 'RAG' },
                    { value: 'agent', label: 'Agent' },
                  ]}
                />
              </div>

              <div class={css({ display: 'flex', flexDirection: 'column', gap: '1.5' })}>
                <span class={css({ fontSize: 'xs', fontWeight: '600', color: 'ink.secondary' })}>
                  {t('deploy_default_locale')}
                </span>
                <SegmentedControl
                  id="deploy-locale-switch"
                  value={widgetLocale()}
                  onChange={setWidgetLocale}
                  options={[
                    { value: 'en', label: 'EN' },
                    { value: 'zh-HK', label: '繁體中文' },
                  ]}
                />
              </div>
            </div>

            {method() === 'widget' && (
              <div class={css({ display: 'flex', flexDirection: 'column', gap: '1.5' })}>
                <span class={css({ fontSize: 'xs', fontWeight: '600', color: 'ink.secondary' })}>
                  {t('deploy_position')}
                </span>
                <SegmentedControl
                  id="deploy-pos-switch"
                  value={position()}
                  onChange={setPosition}
                  options={[
                    { value: 'bottom-right', label: t('deploy_pos_right') },
                    { value: 'bottom-left', label: t('deploy_pos_left') },
                  ]}
                />
              </div>
            )}
          </div>

          {/* Code Block */}
          <div class={css({ display: 'flex', flexDirection: 'column', gap: '2', mt: 'auto', minW: 0 })}>
            <div
              class={css({
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              })}
            >
              <span class={css({ fontFamily: 'mono', fontSize: '11px', color: 'ink.muted' })}>
                {method() === 'widget' ? 'index.html · Web Component' : 'index.html · Iframe'}
              </span>
              <Button id="copy-embed-btn" size="sm" variant="subtle" onClick={copySnippet}>
                {copied() ? <Check size={13} /> : <Copy size={13} />}
                {copied() ? t('deploy_copied') : t('deploy_copy_code')}
              </Button>
            </div>
            <pre
              class={css({
                bg: 'ink.950',
                color: '#F4F3EF',
                p: '4',
                borderRadius: 'lg',
                fontSize: 'xs',
                lineHeight: '1.6',
                overflowX: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                maxW: 'full',
                fontFamily: 'mono',
                margin: 0,
              })}
            >
              <code>{snippet()}</code>
            </pre>
          </div>
        </section>

        {/* Right: Simulated Host Webpage with Real Shadow DOM Widget */}
        <section
          class={css({
            bg: 'surface.elevated',
            borderRadius: 'xl',
            borderWidth: '1px',
            borderColor: 'border.subtle',
            boxShadow: 'card',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            minH: '510px',
            minW: 0,
          })}
        >
          {/* Fake Browser Chrome */}
          <div
            class={css({
              px: '4',
              py: '2.5',
              bg: 'surface.subtle',
              borderBottomWidth: '1px',
              borderColor: 'border.subtle',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '3',
            })}
          >
            <div class={css({ display: 'flex', alignItems: 'center', gap: '1.5' })}>
              <span class={css({ w: '2.5', h: '2.5', borderRadius: 'full', bg: 'border.default' })} />
              <span class={css({ w: '2.5', h: '2.5', borderRadius: 'full', bg: 'border.default' })} />
              <span class={css({ w: '2.5', h: '2.5', borderRadius: 'full', bg: 'border.default' })} />
            </div>
            <div
              class={css({
                flex: 1,
                maxW: '320px',
                px: '3',
                py: '1',
                borderRadius: 'md',
                bg: 'surface.elevated',
                borderWidth: '1px',
                borderColor: 'border.subtle',
                fontFamily: 'mono',
                fontSize: '11px',
                color: 'ink.muted',
                textAlign: 'center',
              })}
            >
              https://your-company-site.com/docs
            </div>
            <Badge tone="accent">Shadow DOM Live</Badge>
          </div>

          {/* Host Webpage Canvas */}
          <div
            ref={widgetHostRef}
            class={css({
              position: 'relative',
              flex: 1,
              p: '6',
              bg: 'canvas',
              display: 'flex',
              flexDirection: 'column',
              gap: '4',
            })}
          >
            <div>
              <span
                class={css({
                  fontFamily: 'mono',
                  fontSize: '11px',
                  fontWeight: '600',
                  color: 'accent.default',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                })}
              >
                {t('deploy_host_preview')}
              </span>
              <h4
                class={css({
                  fontSize: 'lg',
                  fontWeight: '700',
                  color: 'ink.primary',
                  mt: '1',
                })}
              >
                Existing Marketing / Documentation Webpage
              </h4>
              <p class={css({ fontSize: 'xs', color: 'ink.secondary', mt: '1.5', lineHeight: '1.6', maxW: '460px' })}>
                {t('deploy_host_note')}
              </p>
            </div>

            {/* Simulated host page content lines */}
            <div
              class={css({
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '3',
                maxW: '480px',
              })}
            >
              <div
                class={css({
                  p: '3.5',
                  borderRadius: 'lg',
                  bg: 'surface.elevated',
                  borderWidth: '1px',
                  borderColor: 'border.subtle',
                })}
              >
                <div class={css({ fontSize: 'xs', fontWeight: '700', color: 'ink.primary' })}>
                  Zero CSS Leakage
                </div>
                <p class={css({ fontSize: '11px', color: 'ink.muted', mt: '1', lineHeight: '1.5' })}>
                  Host stylesheets (Tailwind, Bootstrap, or legacy CMS CSS) cannot break widget styles.
                </p>
              </div>
              <div
                class={css({
                  p: '3.5',
                  borderRadius: 'lg',
                  bg: 'surface.elevated',
                  borderWidth: '1px',
                  borderColor: 'border.subtle',
                })}
              >
                <div class={css({ fontSize: 'xs', fontWeight: '700', color: 'ink.primary' })}>
                  Single-Tag Upgrade
                </div>
                <p class={css({ fontSize: '11px', color: 'ink.muted', mt: '1', lineHeight: '1.5' })}>
                  Built via <code>bun run build:widget</code> into a single ES/IIFE module.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Hosting Comparison Matrix */}
      <section class={css({ display: 'flex', flexDirection: 'column', gap: '3' })}>
        <div class={css({ display: 'flex', alignItems: 'center', gap: '2' })}>
          <Globe size={16} class={css({ color: 'accent.default' })} />
          <h3 class={css({ fontSize: 'md', fontWeight: '700', color: 'ink.primary' })}>
            {t('deploy_hosting_heading')}
          </h3>
        </div>

        <div
          class={css({
            display: 'grid',
            gridTemplateColumns: { base: '1fr', md: 'repeat(3, 1fr)' },
            gap: '4',
          })}
        >
          <For each={hostingOptions()}>
            {(opt) => (
              <div
                class={css({
                  p: '4',
                  borderRadius: 'xl',
                  bg: 'surface.elevated',
                  borderWidth: '1px',
                  borderColor: 'border.subtle',
                  boxShadow: 'card',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2.5',
                })}
              >
                <div class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
                  {opt.name}
                </div>
                <Badge tone="neutral">{opt.fit}</Badge>
                <p class={css({ fontSize: 'xs', color: 'ink.secondary', lineHeight: '1.6', flex: 1 })}>
                  {opt.strength}
                </p>
                <code
                  class={css({
                    fontFamily: 'mono',
                    fontSize: '11px',
                    bg: 'canvas',
                    px: '2.5',
                    py: '1.5',
                    borderRadius: 'md',
                    borderWidth: '1px',
                    borderColor: 'border.subtle',
                    color: 'ink.primary',
                    overflowX: 'auto',
                  })}
                >
                  {opt.deployCmd}
                </code>
              </div>
            )}
          </For>
        </div>
      </section>

      {/* Prototype to Production Roadmap */}
      <section class={css({ display: 'flex', flexDirection: 'column', gap: '3' })}>
        <div class={css({ display: 'flex', alignItems: 'center', gap: '2' })}>
          <Server size={16} class={css({ color: 'agent.default' })} />
          <h3 class={css({ fontSize: 'md', fontWeight: '700', color: 'ink.primary' })}>
            {t('deploy_arch_heading')}
          </h3>
        </div>

        <div
          class={css({
            display: 'grid',
            gridTemplateColumns: { base: '1fr', md: 'repeat(3, 1fr)' },
            gap: '4',
          })}
        >
          <For each={rolloutStages()}>
            {(stage) => (
              <div
                class={css({
                  p: '4',
                  borderRadius: 'xl',
                  bg: 'surface.elevated',
                  borderWidth: '1px',
                  borderColor: 'border.subtle',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2',
                })}
              >
                <div class={css({ display: 'flex', alignItems: 'center', gap: '2' })}>
                  <ShieldCheck size={14} class={css({ color: 'accent.default' })} />
                  <span
                    class={css({
                      fontFamily: 'mono',
                      fontSize: '11px',
                      fontWeight: '700',
                      color: 'accent.default',
                    })}
                  >
                    {stage.phase}
                  </span>
                </div>
                <div class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
                  {stage.title}
                </div>
                <p class={css({ fontSize: 'xs', color: 'ink.secondary', lineHeight: '1.6' })}>
                  {stage.detail}
                </p>
              </div>
            )}
          </For>
        </div>
      </section>
    </div>
  );
}
