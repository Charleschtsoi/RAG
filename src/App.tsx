import { createMemo, createSignal, onMount, Show } from 'solid-js';
import { Tabs } from '@ark-ui/solid/tabs';
import {
  MessageSquare,
  Workflow,
  GitBranch,
  Database,
  Rocket,
  SlidersHorizontal,
  Languages,
} from 'lucide-solid';
import { css } from 'styled-system/css';
import { Button } from './components/ui/Button';
import { Badge } from './components/ui/Badge';
import { ChatWorkbench } from './components/ChatWorkbench';
import { RagFlowAnimation } from './components/RagFlowAnimation';
import { LangGraphExplainer } from './components/LangGraphExplainer';
import { PipelineLab } from './components/PipelineLab';
import { DeploymentPlanner } from './components/DeploymentPlanner';
import { RuntimeSettingsDialog } from './components/RuntimeSettingsDialog';
import { DEFAULT_DOCUMENTS, type KnowledgeDoc } from './engine/knowledgeBase';
import { DEFAULT_RAG_CONFIG, HybridRagIndex, type RagConfig } from './engine/rag';
import type { RuntimeSettings } from './engine/agentRunner';
import { currentLocale, switchLocale, t } from './lib/i18n';

export function App() {
  const [activeTab, setActiveTab] = createSignal('workbench');
  const [docs, setDocs] = createSignal<KnowledgeDoc[]>(DEFAULT_DOCUMENTS);
  const [ragConfig, setRagConfig] = createSignal<RagConfig>(DEFAULT_RAG_CONFIG);
  const [settingsOpen, setSettingsOpen] = createSignal(false);
  const [embedMode, setEmbedMode] = createSignal(false);
  const [runtimeSettings, setRuntimeSettings] = createSignal<RuntimeSettings>({
    provider: 'local',
    apiKey: '',
    model: 'rag-studio-local-v1',
  });

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('embed') === '1') {
      setEmbedMode(true);
    }
    const loc = params.get('locale');
    if (loc === 'zh-HK' || loc === 'en') {
      switchLocale(loc);
    }
  });

  const index = createMemo(() => {
    const cfg = ragConfig();
    return new HybridRagIndex(docs(), cfg.chunkSize, cfg.chunkOverlap);
  });

  const handleAddDoc = (doc: KnowledgeDoc) => {
    setDocs((prev) => [doc, ...prev]);
  };

  const handleRemoveDoc = (id: string) => {
    setDocs((prev) => prev.filter((d) => d.id !== id));
  };

  const toggleLocale = () => {
    switchLocale(currentLocale() === 'en' ? 'zh-HK' : 'en');
  };

  const isLiveSdk = () =>
    runtimeSettings().provider !== 'local' && runtimeSettings().apiKey.trim().length > 0;

  return (
    <Show
      when={!embedMode()}
      fallback={
        <main class={css({ p: '3', bg: 'canvas', minH: '100vh' })}>
          <ChatWorkbench
            index={index}
            ragConfig={ragConfig}
            runtimeSettings={runtimeSettings}
            compactEmbed={true}
          />
        </main>
      }
    >
      <div
        class={css({
          minH: '100vh',
          bg: 'canvas',
          color: 'ink.primary',
          display: 'flex',
          flexDirection: 'column',
        })}
      >
        {/* Top Navigation Shell */}
        <header
          class={css({
            position: 'sticky',
            top: 0,
            zIndex: 20,
            bg: 'rgba(250, 249, 246, 0.9)',
            backdropFilter: 'blur(8px)',
            borderBottomWidth: '1px',
            borderColor: 'border.subtle',
          })}
        >
          <div
            class={css({
              maxW: '1320px',
              mx: 'auto',
              px: { base: '4', md: '6' },
              py: '3.5',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '3',
            })}
          >
            {/* Brand Title */}
            <div class={css({ display: 'flex', alignItems: 'center', gap: '3' })}>
              <div
                aria-hidden="true"
                class={css({
                  w: '9',
                  h: '9',
                  borderRadius: 'lg',
                  bg: 'accent.default',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: 'mono',
                  fontWeight: '700',
                  fontSize: 'sm',
                  flexShrink: 0,
                })}
              >
                RS
              </div>
              <div>
                <h1
                  class={css({
                    fontSize: 'md',
                    fontWeight: '700',
                    letterSpacing: '-0.02em',
                    lineHeight: '1.2',
                  })}
                >
                  {t('app_name')}
                </h1>
                <p class={css({ fontSize: 'xs', color: 'ink.secondary', lineHeight: '1.3' })}>
                  {t('app_tagline')}
                </p>
              </div>
            </div>

            {/* Right Controls */}
            <div class={css({ display: 'flex', alignItems: 'center', gap: '2', flexWrap: 'wrap' })}>
              <Button
                id="runtime-settings-btn"
                variant="outline"
                size="sm"
                onClick={() => setSettingsOpen(true)}
              >
                <SlidersHorizontal size={13} />
                {isLiveSdk() ? t('runtime_live') : t('runtime_local')}
              </Button>

              <Button
                id="locale-toggle-btn"
                variant="subtle"
                size="sm"
                onClick={toggleLocale}
                aria-label={t('locale_switch_label')}
              >
                <Languages size={13} />
                {currentLocale() === 'en' ? '繁體中文 (HK)' : 'English'}
              </Button>
            </div>
          </div>
        </header>

        {/* Main Workspace Tabs (Ark UI Tabs) */}
        <main
          class={css({
            flex: 1,
            width: 'full',
            maxW: '1320px',
            mx: 'auto',
            px: { base: '4', md: '6' },
            py: '5',
          })}
        >
          <Tabs.Root
            value={activeTab()}
            onValueChange={(details) => setActiveTab(details.value)}
            class={css({ display: 'flex', flexDirection: 'column', gap: '5' })}
          >
            <div
              class={css({
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '3',
                borderBottomWidth: '1px',
                borderColor: 'border.subtle',
                pb: '3',
              })}
            >
              <Tabs.List
                class={css({
                  display: 'inline-flex',
                  flexWrap: 'wrap',
                  gap: '1.5',
                  bg: 'surface.subtle',
                  p: '1',
                  borderRadius: 'xl',
                  borderWidth: '1px',
                  borderColor: 'border.subtle',
                })}
              >
                <Tabs.Trigger
                  id="tab-workbench"
                  value="workbench"
                  class={css({
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2',
                    px: '3.5',
                    py: '2',
                    borderRadius: 'lg',
                    fontSize: 'xs',
                    fontWeight: '600',
                    color: 'ink.secondary',
                    cursor: 'pointer',
                    transition: 'all 150ms ease',
                    '&[data-selected]': {
                      bg: 'surface.elevated',
                      color: 'ink.primary',
                      boxShadow: '0 1px 2px rgba(20, 21, 24, 0.08)',
                    },
                    _hover: { color: 'ink.primary' },
                  })}
                >
                  <MessageSquare size={14} />
                  {t('nav_workbench')}
                </Tabs.Trigger>

                <Tabs.Trigger
                  id="tab-animation"
                  value="animation"
                  class={css({
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2',
                    px: '3.5',
                    py: '2',
                    borderRadius: 'lg',
                    fontSize: 'xs',
                    fontWeight: '600',
                    color: 'ink.secondary',
                    cursor: 'pointer',
                    transition: 'all 150ms ease',
                    '&[data-selected]': {
                      bg: 'surface.elevated',
                      color: 'ink.primary',
                      boxShadow: '0 1px 2px rgba(20, 21, 24, 0.08)',
                    },
                    _hover: { color: 'ink.primary' },
                  })}
                >
                  <Workflow size={14} />
                  {t('nav_animation')}
                </Tabs.Trigger>

                <Tabs.Trigger
                  id="tab-langgraph"
                  value="langgraph"
                  class={css({
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2',
                    px: '3.5',
                    py: '2',
                    borderRadius: 'lg',
                    fontSize: 'xs',
                    fontWeight: '600',
                    color: 'ink.secondary',
                    cursor: 'pointer',
                    transition: 'all 150ms ease',
                    '&[data-selected]': {
                      bg: 'surface.elevated',
                      color: 'ink.primary',
                      boxShadow: '0 1px 2px rgba(20, 21, 24, 0.08)',
                    },
                    _hover: { color: 'ink.primary' },
                  })}
                >
                  <GitBranch size={14} />
                  {t('nav_langgraph')}
                </Tabs.Trigger>

                <Tabs.Trigger
                  id="tab-pipeline"
                  value="pipeline"
                  class={css({
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2',
                    px: '3.5',
                    py: '2',
                    borderRadius: 'lg',
                    fontSize: 'xs',
                    fontWeight: '600',
                    color: 'ink.secondary',
                    cursor: 'pointer',
                    transition: 'all 150ms ease',
                    '&[data-selected]': {
                      bg: 'surface.elevated',
                      color: 'ink.primary',
                      boxShadow: '0 1px 2px rgba(20, 21, 24, 0.08)',
                    },
                    _hover: { color: 'ink.primary' },
                  })}
                >
                  <Database size={14} />
                  {t('nav_pipeline')}
                </Tabs.Trigger>

                <Tabs.Trigger
                  id="tab-deploy"
                  value="deploy"
                  class={css({
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2',
                    px: '3.5',
                    py: '2',
                    borderRadius: 'lg',
                    fontSize: 'xs',
                    fontWeight: '600',
                    color: 'ink.secondary',
                    cursor: 'pointer',
                    transition: 'all 150ms ease',
                    '&[data-selected]': {
                      bg: 'surface.elevated',
                      color: 'ink.primary',
                      boxShadow: '0 1px 2px rgba(20, 21, 24, 0.08)',
                    },
                    _hover: { color: 'ink.primary' },
                  })}
                >
                  <Rocket size={14} />
                  {t('nav_deploy')}
                </Tabs.Trigger>
              </Tabs.List>

              <Badge tone="neutral">{t('stack_badge')}</Badge>
            </div>

            <Tabs.Content value="workbench">
              <ChatWorkbench
                index={index}
                ragConfig={ragConfig}
                runtimeSettings={runtimeSettings}
              />
            </Tabs.Content>

            <Tabs.Content value="animation">
              <RagFlowAnimation
                index={index}
                ragConfig={ragConfig}
                onJumpToWorkbench={() => setActiveTab('workbench')}
              />
            </Tabs.Content>

            <Tabs.Content value="langgraph">
              <LangGraphExplainer
                index={index}
                ragConfig={ragConfig}
                onAskInWorkbench={() => setActiveTab('workbench')}
              />
            </Tabs.Content>

            <Tabs.Content value="pipeline">
              <PipelineLab
                docs={docs}
                onAddDoc={handleAddDoc}
                onRemoveDoc={handleRemoveDoc}
                ragConfig={ragConfig}
                onUpdateConfig={setRagConfig}
                index={index}
              />
            </Tabs.Content>

            <Tabs.Content value="deploy">
              <DeploymentPlanner />
            </Tabs.Content>
          </Tabs.Root>
        </main>

        {/* Runtime Modal */}
        <RuntimeSettingsDialog
          open={settingsOpen()}
          onOpenChange={setSettingsOpen}
          settings={runtimeSettings()}
          onSave={setRuntimeSettings}
        />
      </div>
    </Show>
  );
}

export default App;
