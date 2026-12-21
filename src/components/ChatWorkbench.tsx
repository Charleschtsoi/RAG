import { createSignal, For, Show } from 'solid-js';
import {
  Send,
  RotateCcw,
  Sparkles,
  Bot,
  FileText,
  Wrench,
  Activity,
  CornerDownLeft,
} from 'lucide-solid';
import { css } from 'styled-system/css';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { SegmentedControl, CollapsiblePanel } from './ui/ArkControls';
import { currentLocale, t } from '../lib/i18n';
import type { HybridRagIndex, RagConfig, RetrievedChunk } from '../engine/rag';
import {
  runAssistantPipeline,
  type AgentToolStep,
  type AssistantMode,
  type RunTelemetry,
  type RuntimeSettings,
} from '../engine/agentRunner';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: AssistantMode;
  retrieved?: RetrievedChunk[];
  toolSteps?: AgentToolStep[];
  telemetry?: RunTelemetry;
  error?: string;
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <For each={parts}>
      {(part) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return <strong class={css({ fontWeight: '700', color: 'ink.primary' })}>{part.slice(2, -2)}</strong>;
        }
        return <>{part}</>;
      }}
    </For>
  );
}

function renderFormattedText(content: string) {
  // Safe block formatter for code fences and inline bold without innerHTML
  const segments = content.split(/(```[\s\S]*?```)/g);
  return (
    <div class={css({ display: 'flex', flexDirection: 'column', gap: '2.5', minW: 0, maxW: 'full' })}>
      <For each={segments.filter((s) => s.length > 0)}>
        {(seg) => {
          if (seg.startsWith('```') && seg.endsWith('```')) {
            const inner = seg.replace(/^```[a-zA-Z0-9-]*\n?/, '').replace(/\n?```$/, '');
            return (
              <pre
                class={css({
                  bg: 'ink.950',
                  color: '#F4F3EF',
                  p: '3',
                  borderRadius: 'lg',
                  fontSize: 'xs',
                  overflowX: 'auto',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  maxW: 'full',
                  lineHeight: '1.55',
                  fontFamily: 'mono',
                })}
              >
                <code>{inner}</code>
              </pre>
            );
          }
          return (
            <div
              class={css({
                whiteSpace: 'pre-wrap',
                fontSize: 'sm',
                lineHeight: '1.65',
                color: 'ink.primary',
                overflowWrap: 'anywhere',
              })}
            >
              {renderInlineBold(seg.trim())}
            </div>
          );
        }}
      </For>
    </div>
  );
}

export function ChatWorkbench(props: {
  index: () => HybridRagIndex;
  ragConfig: () => RagConfig;
  runtimeSettings: () => RuntimeSettings;
  compactEmbed?: boolean;
}) {
  const [mode, setMode] = createSignal<AssistantMode>('agent');
  const [messages, setMessages] = createSignal<ChatMessage[]>([]);
  const [input, setInput] = createSignal('');
  const [isRunning, setIsRunning] = createSignal(false);
  const [activeMessageId, setActiveMessageId] = createSignal<string | null>(null);
  const [liveRetrieved, setLiveRetrieved] = createSignal<RetrievedChunk[]>([]);
  const [liveToolSteps, setLiveToolSteps] = createSignal<AgentToolStep[]>([]);
  const [liveTelemetry, setLiveTelemetry] = createSignal<RunTelemetry | null>(null);

  let scrollContainer: HTMLDivElement | undefined;

  const inspectedMessage = () => {
    const id = activeMessageId();
    if (id) {
      return messages().find((m) => m.id === id && m.role === 'assistant') ?? null;
    }
    const list = messages();
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].role === 'assistant') return list[i];
    }
    return null;
  };

  const inspectedChunks = () => {
    if (isRunning()) return liveRetrieved();
    return inspectedMessage()?.retrieved ?? liveRetrieved();
  };

  const inspectedTools = () => {
    if (isRunning()) return liveToolSteps();
    return inspectedMessage()?.toolSteps ?? liveToolSteps();
  };

  const inspectedTelemetry = () => {
    if (isRunning()) return liveTelemetry();
    return inspectedMessage()?.telemetry ?? liveTelemetry();
  };

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    });
  };

  const sendQuery = async (rawText?: string) => {
    const query = (rawText ?? input()).trim();
    if (!query || isRunning()) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: query,
    };

    const assistantId = `a-${Date.now() + 1}`;
    const placeholderMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      mode: mode(),
      retrieved: [],
      toolSteps: [],
    };

    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setInput('');
    setIsRunning(true);
    setActiveMessageId(assistantId);
    setLiveRetrieved([]);
    setLiveToolSteps([]);
    setLiveTelemetry(null);
    scrollToBottom();

    try {
      const result = await runAssistantPipeline({
        query,
        mode: mode(),
        locale: currentLocale(),
        index: props.index(),
        ragConfig: props.ragConfig(),
        settings: props.runtimeSettings(),
        callbacks: {
          onRetrieved: (chunks) => {
            setLiveRetrieved(chunks);
          },
          onToolStep: (step) => {
            setLiveToolSteps((prev) => [...prev, step]);
          },
          onToken: (partial) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: partial } : m))
            );
            scrollToBottom();
          },
        },
      });

      setLiveTelemetry(result.telemetry);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: result.text,
                retrieved: result.retrieved,
                toolSteps: result.toolSteps,
                telemetry: result.telemetry,
              }
            : m
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: `Execution error: ${msg}. Verify your API key/CORS or switch back to Local Engine in Runtime Settings.`,
                error: msg,
              }
            : m
        )
      );
    } finally {
      setIsRunning(false);
      scrollToBottom();
    }
  };

  const resetChat = () => {
    setMessages([]);
    setActiveMessageId(null);
    setLiveRetrieved([]);
    setLiveToolSteps([]);
    setLiveTelemetry(null);
  };

  const samplePrompts = () => [
    t('chat_sample_1'),
    t('chat_sample_2'),
    t('chat_sample_3'),
    t('chat_sample_4'),
  ];

  return (
    <div
      class={css({
        display: 'grid',
        gridTemplateColumns: props.compactEmbed
          ? '1fr'
          : { base: '1fr', lg: 'minmax(0, 1.45fr) minmax(320px, 0.95fr)' },
        gap: '5',
        alignItems: 'start',
      })}
    >
      {/* Left: Chat & Agent Conversation Surface */}
      <section
        aria-label="Conversation workbench"
        class={css({
          bg: 'surface.elevated',
          borderRadius: 'xl',
          borderWidth: '1px',
          borderColor: 'border.subtle',
          boxShadow: 'card',
          display: 'flex',
          flexDirection: 'column',
          minW: 0,
          minH: '480px',
          height: props.compactEmbed
            ? 'calc(100vh - 24px)'
            : { base: '580px', lg: 'min(620px, calc(100vh - 172px))' },
          overflow: 'hidden',
        })}
      >
        {/* Mode Bar */}
        <div
          class={css({
            px: '4',
            py: '3',
            borderBottomWidth: '1px',
            borderColor: 'border.subtle',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '3',
            bg: 'canvas',
          })}
        >
          <div class={css({ display: 'flex', alignItems: 'center', gap: '3', flexWrap: 'wrap' })}>
            <SegmentedControl
              id="assistant-mode-switch"
              ariaLabel="Assistant mode"
              value={mode()}
              onChange={setMode}
              options={[
                { value: 'rag', label: t('mode_rag') },
                { value: 'agent', label: t('mode_agent') },
              ]}
            />
            <span class={css({ fontSize: 'xs', color: 'ink.secondary', display: { base: 'none', md: 'inline' } })}>
              {mode() === 'rag' ? t('mode_rag_desc') : t('mode_agent_desc')}
            </span>
          </div>

          <Show when={messages().length > 0}>
            <Button
              id="chat-reset-btn"
              variant="ghost"
              size="sm"
              onClick={resetChat}
              disabled={isRunning()}
            >
              <RotateCcw size={13} />
              {t('chat_clear')}
            </Button>
          </Show>
        </div>

        {/* Message Stream */}
        <div
          ref={scrollContainer}
          class={css({
            flex: 1,
            overflowY: 'auto',
            px: { base: '4', md: '5' },
            py: '5',
            display: 'flex',
            flexDirection: 'column',
            gap: '4',
          })}
        >
          <Show
            when={messages().length > 0}
            fallback={
              <div
                class={css({
                  my: 'auto',
                  maxW: '560px',
                  mx: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4',
                  py: '4',
                })}
              >
                <div>
                  <h2
                    class={css({
                      fontSize: 'xl',
                      fontWeight: '700',
                      color: 'ink.primary',
                      letterSpacing: '-0.02em',
                      lineHeight: '1.25',
                    })}
                  >
                    {t('chat_welcome_title')}
                  </h2>
                  <p class={css({ fontSize: 'sm', color: 'ink.secondary', mt: '2', lineHeight: '1.6' })}>
                    {t('chat_welcome_body')}
                  </p>
                </div>

                <div
                  class={css({
                    display: 'grid',
                    gridTemplateColumns: { base: '1fr', sm: '1fr 1fr' },
                    gap: '2.5',
                  })}
                >
                  <For each={samplePrompts()}>
                    {(prompt, i) => (
                      <button
                        id={`sample-prompt-${i() + 1}`}
                        type="button"
                        onClick={() => sendQuery(prompt)}
                        class={css({
                          textAlign: 'left',
                          p: '3',
                          borderRadius: 'lg',
                          borderWidth: '1px',
                          borderColor: 'border.subtle',
                          bg: 'canvas',
                          color: 'ink.primary',
                          fontSize: 'xs',
                          lineHeight: '1.5',
                          cursor: 'pointer',
                          transition: 'all 150ms ease',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '2',
                          _hover: {
                            bg: 'surface.subtle',
                            borderColor: 'border.default',
                            transform: 'translateY(-1px)',
                          },
                        })}
                      >
                        <span>{prompt}</span>
                        <span
                          class={css({
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '1',
                            fontSize: '11px',
                            fontWeight: '600',
                            color: 'accent.default',
                          })}
                        >
                          <CornerDownLeft size={11} />
                          {mode() === 'agent' ? t('mode_agent') : t('mode_rag')}
                        </span>
                      </button>
                    )}
                  </For>
                </div>
              </div>
            }
          >
            <For each={messages()}>
              {(msg) => (
                <div
                  onClick={() => {
                    if (msg.role === 'assistant') setActiveMessageId(msg.id);
                  }}
                  class={css({
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
                    gap: '1.5',
                    cursor: msg.role === 'assistant' ? 'pointer' : 'default',
                  })}
                >
                  <div
                    class={css({
                      maxW: msg.role === 'user' ? '82%' : '100%',
                      width: msg.role === 'assistant' ? 'full' : 'auto',
                      px: '4',
                      py: '3.5',
                      borderRadius: 'xl',
                      bg: msg.role === 'user' ? 'ink.950' : 'canvas',
                      color: msg.role === 'user' ? 'white' : 'ink.primary',
                      borderWidth: '1px',
                      borderColor:
                        msg.role === 'assistant' && activeMessageId() === msg.id
                          ? 'accent.border'
                          : msg.role === 'user'
                            ? 'ink.950'
                            : 'border.subtle',
                    })}
                  >
                    <Show when={msg.role === 'assistant'}>
                      <div
                        class={css({
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '2',
                          mb: '2.5',
                        })}
                      >
                        <div class={css({ display: 'flex', alignItems: 'center', gap: '2' })}>
                          <Badge tone={msg.mode === 'agent' ? 'agent' : 'accent'}>
                            {msg.mode === 'agent' ? <Sparkles size={11} /> : <Bot size={11} />}
                            {msg.mode === 'agent' ? t('mode_agent') : t('mode_rag')}
                          </Badge>
                          <Show when={msg.telemetry}>
                            {(tel) => (
                              <span
                                class={css({
                                  fontFamily: 'mono',
                                  fontSize: '11px',
                                  color: 'ink.muted',
                                })}
                              >
                                {tel().latencyMs}ms · {tel().chunksUsed} chunks
                                {tel().toolCalls > 0 ? ` · ${tel().toolCalls} tools` : ''}
                              </span>
                            )}
                          </Show>
                        </div>
                      </div>
                    </Show>

                    <Show
                      when={msg.content.length > 0}
                      fallback={
                        <div
                          class={css({
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '2',
                            fontSize: 'xs',
                            color: 'ink.muted',
                          })}
                        >
                          <span
                            style={{
                              width: '7px',
                              height: '7px',
                              'border-radius': '9999px',
                              background: '#0F766E',
                              animation: 'pulseDot 1.1s infinite ease-in-out',
                            }}
                          />
                          {t('chat_thinking')}
                        </div>
                      }
                    >
                      {msg.role === 'user' ? (
                        <div class={css({ fontSize: 'sm', lineHeight: '1.55' })}>{msg.content}</div>
                      ) : (
                        renderFormattedText(msg.content)
                      )}
                    </Show>
                  </div>
                </div>
              )}
            </For>
          </Show>
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuery();
          }}
          class={css({
            p: '3.5',
            borderTopWidth: '1px',
            borderColor: 'border.subtle',
            bg: 'surface.elevated',
            display: 'flex',
            gap: '2.5',
            alignItems: 'center',
          })}
        >
          <input
            id="chat-query-input"
            type="text"
            value={input()}
            onInput={(e) => setInput(e.currentTarget.value)}
            placeholder={t('chat_input_placeholder')}
            disabled={isRunning()}
            class={css({
              flex: 1,
              h: '10',
              px: '3.5',
              borderRadius: 'lg',
              borderWidth: '1px',
              borderColor: 'border.default',
              bg: 'canvas',
              fontSize: 'sm',
              color: 'ink.primary',
              outline: 'none',
              _focus: {
                borderColor: 'accent.default',
                bg: 'surface.elevated',
              },
            })}
          />
          <Button
            id="chat-send-btn"
            type="submit"
            size="lg"
            disabled={isRunning() || input().trim().length === 0}
          >
            <Send size={14} />
            {t('chat_send')}
          </Button>
        </form>
      </section>

      {/* Right: Execution Inspector (hidden in compact iframe embed) */}
      <Show when={!props.compactEmbed}>
        <aside
          aria-label="Execution inspector"
          class={css({
            bg: 'surface.elevated',
            borderRadius: 'xl',
            borderWidth: '1px',
            borderColor: 'border.subtle',
            boxShadow: 'card',
            display: 'flex',
            flexDirection: 'column',
            minW: 0,
            minH: '480px',
            height: { base: 'auto', lg: 'min(620px, calc(100vh - 172px))' },
            overflow: 'hidden',
          })}
        >
          <div
            class={css({
              px: '4',
              py: '3.5',
              borderBottomWidth: '1px',
              borderColor: 'border.subtle',
              bg: 'canvas',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            })}
          >
            <div class={css({ display: 'flex', alignItems: 'center', gap: '2' })}>
              <Activity size={15} class={css({ color: 'accent.default' })} />
              <h2 class={css({ fontSize: 'sm', fontWeight: '700', color: 'ink.primary' })}>
                {t('inspector_title')}
              </h2>
            </div>
            <Badge tone="neutral">
              Top-{props.ragConfig().topK} · α={props.ragConfig().alpha.toFixed(2)}
            </Badge>
          </div>

          <div
            class={css({
              flex: 1,
              overflowY: 'auto',
              p: '4',
              display: 'flex',
              flexDirection: 'column',
              gap: '4',
            })}
          >
            <Show
              when={inspectedChunks().length > 0 || inspectedTools().length > 0}
              fallback={
                <div
                  class={css({
                    my: 'auto',
                    textAlign: 'center',
                    py: '12',
                    px: '4',
                    color: 'ink.muted',
                    fontSize: 'xs',
                    lineHeight: '1.6',
                  })}
                >
                  {t('inspector_empty')}
                </div>
              }
            >
              {/* Telemetry Strip */}
              <Show when={inspectedTelemetry()}>
                {(tel) => (
                  <div
                    class={css({
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, 1fr)',
                      gap: '2',
                    })}
                  >
                    <div
                      class={css({
                        p: '2.5',
                        borderRadius: 'lg',
                        bg: 'canvas',
                        borderWidth: '1px',
                        borderColor: 'border.subtle',
                      })}
                    >
                      <div class={css({ fontSize: '11px', color: 'ink.muted' })}>
                        {t('inspector_latency')}
                      </div>
                      <div class={css({ fontFamily: 'mono', fontSize: 'sm', fontWeight: '700', mt: '0.5' })}>
                        {tel().latencyMs} ms
                      </div>
                    </div>
                    <div
                      class={css({
                        p: '2.5',
                        borderRadius: 'lg',
                        bg: 'canvas',
                        borderWidth: '1px',
                        borderColor: 'border.subtle',
                      })}
                    >
                      <div class={css({ fontSize: '11px', color: 'ink.muted' })}>
                        {t('inspector_tokens_est')}
                      </div>
                      <div class={css({ fontFamily: 'mono', fontSize: 'sm', fontWeight: '700', mt: '0.5' })}>
                        ~{tel().estimatedContextTokens} tok
                      </div>
                    </div>
                  </div>
                )}
              </Show>

              {/* Agent Tool Trace */}
              <Show when={inspectedTools().length > 0}>
                <div class={css({ display: 'flex', flexDirection: 'column', gap: '2' })}>
                  <div
                    class={css({
                      display: 'flex',
                      alignItems: 'center',
                      gap: '1.5',
                      fontSize: 'xs',
                      fontWeight: '700',
                      color: 'agent.text',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    })}
                  >
                    <Wrench size={12} />
                    {t('inspector_tools_heading')} ({inspectedTools().length})
                  </div>

                  <For each={inspectedTools()}>
                    {(step) => (
                      <CollapsiblePanel
                        title={step.toolName}
                        meta={`${step.durationMs}ms`}
                        defaultOpen={true}
                      >
                        <div class={css({ display: 'flex', flexDirection: 'column', gap: '2' })}>
                          <div class={css({ fontSize: 'xs', color: 'ink.secondary' })}>
                            {step.summary}
                          </div>
                          <div
                            class={css({
                              fontFamily: 'mono',
                              fontSize: '11px',
                              bg: 'canvas',
                              p: '2',
                              borderRadius: 'md',
                              color: 'ink.primary',
                              overflowX: 'auto',
                            })}
                          >
                            {step.resultPreview}
                          </div>
                        </div>
                      </CollapsiblePanel>
                    )}
                  </For>
                </div>
              </Show>

              {/* Retrieved Chunks */}
              <div class={css({ display: 'flex', flexDirection: 'column', gap: '2.5' })}>
                <div
                  class={css({
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1.5',
                    fontSize: 'xs',
                    fontWeight: '700',
                    color: 'vector.text',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  })}
                >
                  <FileText size={12} />
                  {t('inspector_retrieval_heading')} ({inspectedChunks().length})
                </div>

                <For each={inspectedChunks()}>
                  {(hit, idx) => (
                    <div
                      class={css({
                        p: '3',
                        borderRadius: 'lg',
                        borderWidth: '1px',
                        borderColor: 'border.subtle',
                        bg: 'canvas',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2',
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
                        <span class={css({ fontSize: 'xs', fontWeight: '700', color: 'ink.primary' })}>
                          [{idx() + 1}] {hit.chunk.docTitle}
                        </span>
                        <Badge tone="vector">{(hit.hybridScore * 100).toFixed(0)}%</Badge>
                      </div>

                      <div
                        class={css({
                          display: 'flex',
                          gap: '3',
                          fontFamily: 'mono',
                          fontSize: '11px',
                          color: 'ink.muted',
                        })}
                      >
                        <span>{hit.chunk.id}</span>
                        <span>
                          {t('inspector_score_vector')}: {(hit.vectorScore * 100).toFixed(0)}%
                        </span>
                        <span>
                          {t('inspector_score_bm25')}: {(hit.bm25Score * 100).toFixed(0)}%
                        </span>
                      </div>

                      <p
                        class={css({
                          fontSize: 'xs',
                          color: 'ink.secondary',
                          lineHeight: '1.55',
                          lineClamp: 3,
                        })}
                      >
                        {hit.chunk.text}
                      </p>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </aside>
      </Show>
    </div>
  );
}
