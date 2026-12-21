import { createMemo, createSignal, For, Show } from 'solid-js';
import { render } from 'solid-js/web';
import { DEFAULT_DOCUMENTS } from '../engine/knowledgeBase';
import { DEFAULT_RAG_CONFIG, HybridRagIndex } from '../engine/rag';
import { runLocalAssistantPipeline, type AssistantMode } from '../engine/agentRunner';
import type { AppLocale } from '../lib/i18n';

const WIDGET_STYLES = `
:host {
  all: initial;
  font-family: 'Plus Jakarta Sans', 'Noto Sans TC', -apple-system, BlinkMacSystemFont, sans-serif;
  color: #141518;
}
* {
  box-sizing: border-box;
}
.rw-anchor {
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.rw-fixed { position: fixed; bottom: 20px; z-index: 9999; }
.rw-contained { position: absolute; bottom: 14px; z-index: 5; }
.rw-right { right: 16px; align-items: flex-end; }
.rw-left { left: 16px; align-items: flex-start; }

.rw-launcher {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 0 16px;
  border-radius: 9999px;
  border: 1px solid #0C5F59;
  background: #0F766E;
  color: #FFFFFF;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 8px 20px rgba(15, 118, 110, 0.25);
  transition: transform 150ms ease, background 150ms ease;
}
.rw-launcher:hover {
  background: #0C5F59;
  transform: translateY(-1px);
}
.rw-panel {
  width: 340px;
  max-width: calc(100vw - 32px);
  height: 430px;
  background: #FFFFFF;
  border: 1px solid #DBD6C9;
  border-radius: 16px;
  box-shadow: 0 16px 40px rgba(20, 21, 24, 0.16);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.rw-contained .rw-panel {
  width: 320px;
  max-width: calc(100% - 12px);
  height: 365px;
}
.rw-header {
  padding: 12px 14px;
  background: #FAF9F6;
  border-bottom: 1px solid #EBE7DE;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.rw-title {
  font-size: 13px;
  font-weight: 700;
  color: #141518;
  margin: 0;
}
.rw-sub {
  font-size: 11px;
  color: #727885;
  margin: 2px 0 0;
}
.rw-close {
  border: none;
  background: transparent;
  color: #575C68;
  font-size: 16px;
  cursor: pointer;
  width: 28px;
  height: 28px;
  border-radius: 8px;
}
.rw-close:hover { background: #EBE7DE; color: #141518; }
.rw-stream {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: #FFFFFF;
}
.rw-msg {
  padding: 9px 11px;
  border-radius: 12px;
  font-size: 12.5px;
  line-height: 1.5;
  white-space: pre-wrap;
}
.rw-msg-user {
  align-self: flex-end;
  max-width: 84%;
  background: #141518;
  color: #FFFFFF;
}
.rw-msg-bot {
  align-self: flex-start;
  max-width: 96%;
  background: #FAF9F6;
  border: 1px solid #EBE7DE;
  color: #141518;
}
.rw-meta {
  font-family: ui-monospace, monospace;
  font-size: 10px;
  color: #0F766E;
  margin-bottom: 4px;
  font-weight: 600;
}
.rw-form {
  padding: 10px;
  border-top: 1px solid #EBE7DE;
  display: flex;
  gap: 8px;
  background: #FAF9F6;
}
.rw-input {
  flex: 1;
  height: 36px;
  border: 1px solid #DBD6C9;
  border-radius: 10px;
  padding: 0 10px;
  font-size: 12.5px;
  background: #FFFFFF;
  color: #141518;
  outline: none;
}
.rw-input:focus { border-color: #0F766E; }
.rw-send {
  height: 36px;
  padding: 0 12px;
  border-radius: 10px;
  border: none;
  background: #0F766E;
  color: #FFFFFF;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.rw-send:disabled { opacity: 0.5; cursor: not-allowed; }
.rw-chip {
  text-align: left;
  border: 1px solid #EBE7DE;
  background: #FAF9F6;
  color: #1E2025;
  border-radius: 10px;
  padding: 8px 10px;
  font-size: 12px;
  cursor: pointer;
}
.rw-chip:hover { background: #F0EEE8; border-color: #DBD6C9; }
`;

interface WidgetMessage {
  role: 'user' | 'assistant';
  text: string;
  meta?: string;
}

function WidgetApp(props: {
  mode: () => AssistantMode;
  locale: () => AppLocale;
  position: () => 'bottom-right' | 'bottom-left';
  contained: () => boolean;
}) {
  const [open, setOpen] = createSignal(false);
  const [input, setInput] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const [messages, setMessages] = createSignal<WidgetMessage[]>([]);

  const index = createMemo(
    () =>
      new HybridRagIndex(
        DEFAULT_DOCUMENTS,
        DEFAULT_RAG_CONFIG.chunkSize,
        DEFAULT_RAG_CONFIG.chunkOverlap
      )
  );

  const isZh = () => props.locale() === 'zh-HK';

  const send = async (raw?: string) => {
    const q = (raw ?? input()).trim();
    if (!q || busy()) return;
    setMessages((prev) => [...prev, { role: 'user', text: q }, { role: 'assistant', text: '...' }]);
    setInput('');
    setBusy(true);
    try {
      const res = await runLocalAssistantPipeline({
        query: q,
        mode: props.mode(),
        locale: props.locale(),
        index: index(),
        ragConfig: DEFAULT_RAG_CONFIG,
        callbacks: {
          onToken: (partial) => {
            setMessages((prev) => {
              const copy = [...prev];
              copy[copy.length - 1] = { role: 'assistant', text: partial };
              return copy;
            });
          },
        },
      });
      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = {
          role: 'assistant',
          text: res.text,
          meta: `${res.telemetry.mode.toUpperCase()} · ${res.telemetry.chunksUsed} chunks · ${res.telemetry.latencyMs}ms`,
        };
        return copy;
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      class={`rw-anchor ${props.contained() ? 'rw-contained' : 'rw-fixed'} ${
        props.position() === 'bottom-left' ? 'rw-left' : 'rw-right'
      }`}
    >
      <Show when={open()}>
        <div class="rw-panel" role="dialog" aria-label="Embedded RAG Assistant">
          <div class="rw-header">
            <div>
              <p class="rw-title">{isZh() ? '嵌入式 RAG 助理' : 'Embedded RAG Assistant'}</p>
              <p class="rw-sub">
                {props.mode().toUpperCase()} · Shadow DOM · {props.locale()}
              </p>
            </div>
            <button
              type="button"
              class="rw-close"
              aria-label="Close widget"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>

          <div class="rw-stream">
            <Show
              when={messages().length > 0}
              fallback={
                <>
                  <div class="rw-msg rw-msg-bot">
                    {isZh()
                      ? '你好！這是獨立封裝於 Shadow DOM 內的 SolidJS RAG 元件，可直接嵌入任何網站。'
                      : 'Hi! This is an isolated Shadow DOM SolidJS widget running hybrid RAG + Agents.'}
                  </div>
                  <button
                    type="button"
                    class="rw-chip"
                    onClick={() =>
                      send(
                        isZh()
                          ? '如何把這個元件嵌入既有網頁？'
                          : 'How does Shadow DOM embedding avoid CSS conflicts?'
                      )
                    }
                  >
                    {isZh()
                      ? '→ 如何把這個元件嵌入既有網頁？'
                      : '→ How does Shadow DOM embedding avoid CSS conflicts?'}
                  </button>
                  <button
                    type="button"
                    class="rw-chip"
                    onClick={() =>
                      send(
                        isZh()
                          ? '估算每月 25k 次查詢的成本'
                          : 'Estimate monthly cost for 25k queries'
                      )
                    }
                  >
                    {isZh()
                      ? '→ 估算每月 25k 次查詢的成本'
                      : '→ Estimate monthly cost for 25k queries'}
                  </button>
                </>
              }
            >
              <For each={messages()}>
                {(m) => (
                  <div class={`rw-msg ${m.role === 'user' ? 'rw-msg-user' : 'rw-msg-bot'}`}>
                    <Show when={m.meta}>
                      <div class="rw-meta">{m.meta}</div>
                    </Show>
                    {m.text}
                  </div>
                )}
              </For>
            </Show>
          </div>

          <form
            class="rw-form"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              class="rw-input"
              type="text"
              value={input()}
              onInput={(e) => setInput(e.currentTarget.value)}
              placeholder={isZh() ? '輸入問題...' : 'Ask a question...'}
              disabled={busy()}
            />
            <button class="rw-send" type="submit" disabled={busy() || !input().trim()}>
              {isZh() ? '發送' : 'Send'}
            </button>
          </form>
        </div>
      </Show>

      <button
        type="button"
        class="rw-launcher"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open()}
      >
        <span>●</span>
        <span>{isZh() ? '開啟 RAG 助理' : 'Ask RAG Assistant'}</span>
      </button>
    </div>
  );
}

class RagAssistantWidgetElement extends HTMLElement {
  static observedAttributes = ['mode', 'locale', 'position', 'contained'];
  private dispose: (() => void) | null = null;
  private setModeSignal?: (m: AssistantMode) => void;
  private setLocaleSignal?: (l: AppLocale) => void;
  private setPosSignal?: (p: 'bottom-right' | 'bottom-left') => void;
  private setContainedSignal?: (c: boolean) => void;

  connectedCallback() {
    if (this.dispose) return;
    const shadow = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    shadow.innerHTML = '';

    const styleEl = document.createElement('style');
    styleEl.textContent = WIDGET_STYLES;
    shadow.appendChild(styleEl);

    const mount = document.createElement('div');
    shadow.appendChild(mount);

    const [mode, setMode] = createSignal<AssistantMode>(
      this.getAttribute('mode') === 'rag' ? 'rag' : 'agent'
    );
    const [locale, setLocale] = createSignal<AppLocale>(
      this.getAttribute('locale') === 'zh-HK' ? 'zh-HK' : 'en'
    );
    const [position, setPosition] = createSignal<'bottom-right' | 'bottom-left'>(
      this.getAttribute('position') === 'bottom-left' ? 'bottom-left' : 'bottom-right'
    );
    const [contained, setContained] = createSignal<boolean>(
      this.getAttribute('contained') === 'true'
    );

    this.setModeSignal = setMode;
    this.setLocaleSignal = setLocale;
    this.setPosSignal = setPosition;
    this.setContainedSignal = setContained;

    this.dispose = render(
      () => (
        <WidgetApp
          mode={mode}
          locale={locale}
          position={position}
          contained={contained}
        />
      ),
      mount
    );
  }

  attributeChangedCallback(name: string, _oldVal: string | null, newVal: string | null) {
    if (name === 'mode' && this.setModeSignal) {
      this.setModeSignal(newVal === 'rag' ? 'rag' : 'agent');
    } else if (name === 'locale' && this.setLocaleSignal) {
      this.setLocaleSignal(newVal === 'zh-HK' ? 'zh-HK' : 'en');
    } else if (name === 'position' && this.setPosSignal) {
      this.setPosSignal(newVal === 'bottom-left' ? 'bottom-left' : 'bottom-right');
    } else if (name === 'contained' && this.setContainedSignal) {
      this.setContainedSignal(newVal === 'true');
    }
  }

  disconnectedCallback() {
    this.dispose?.();
    this.dispose = null;
  }
}

export function registerRagAssistantWidget() {
  if (typeof window !== 'undefined' && !customElements.get('rag-assistant-widget')) {
    customElements.define('rag-assistant-widget', RagAssistantWidgetElement);
  }
}

// Auto-register when loaded via <script type="module" src="rag-widget.js">
registerRagAssistantWidget();
