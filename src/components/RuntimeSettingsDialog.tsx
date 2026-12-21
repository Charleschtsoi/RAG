import { createSignal, Show } from 'solid-js';
import { css } from 'styled-system/css';
import { ModalDialog } from './ui/ArkControls';
import { Button } from './ui/Button';
import { t } from '../lib/i18n';
import type { RuntimeProvider, RuntimeSettings } from '../engine/agentRunner';

const DEFAULT_MODELS: Record<RuntimeProvider, string> = {
  local: 'rag-studio-local-v1',
  openai: 'gpt-4o-mini',
  google: 'gemini-2.5-flash',
};

export function RuntimeSettingsDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: RuntimeSettings;
  onSave: (next: RuntimeSettings) => void;
}) {
  const [provider, setProvider] = createSignal<RuntimeProvider>(props.settings.provider);
  const [apiKey, setApiKey] = createSignal(props.settings.apiKey);
  const [model, setModel] = createSignal(props.settings.model);

  const handleProviderChange = (next: RuntimeProvider) => {
    setProvider(next);
    setModel(DEFAULT_MODELS[next]);
  };

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    props.onSave({
      provider: provider(),
      apiKey: apiKey().trim(),
      model: model().trim() || DEFAULT_MODELS[provider()],
    });
    props.onOpenChange(false);
  };

  return (
    <ModalDialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={t('settings_title')}
      description={t('settings_subtitle')}
    >
      <form onSubmit={handleSubmit} class={css({ display: 'flex', flexDirection: 'column', gap: '4' })}>
        <div class={css({ display: 'flex', flexDirection: 'column', gap: '1.5' })}>
          <label for="runtime-provider-select" class={css({ fontSize: 'xs', fontWeight: '600', color: 'ink.secondary' })}>
            {t('settings_provider')}
          </label>
          <select
            id="runtime-provider-select"
            value={provider()}
            onChange={(e) => handleProviderChange(e.currentTarget.value as RuntimeProvider)}
            class={css({
              h: '10',
              px: '3',
              borderRadius: 'lg',
              borderWidth: '1px',
              borderColor: 'border.default',
              bg: 'canvas',
              fontSize: 'sm',
            })}
          >
            <option value="local">{t('settings_provider_local')}</option>
            <option value="openai">{t('settings_provider_openai')}</option>
            <option value="google">{t('settings_provider_google')}</option>
          </select>
        </div>

        <Show when={provider() !== 'local'}>
          <div class={css({ display: 'flex', flexDirection: 'column', gap: '1.5' })}>
            <label for="runtime-api-key" class={css({ fontSize: 'xs', fontWeight: '600', color: 'ink.secondary' })}>
              {t('settings_api_key')}
            </label>
            <input
              id="runtime-api-key"
              type="password"
              autocomplete="off"
              value={apiKey()}
              onInput={(e) => setApiKey(e.currentTarget.value)}
              placeholder={t('settings_api_key_placeholder')}
              class={css({
                h: '10',
                px: '3',
                borderRadius: 'lg',
                borderWidth: '1px',
                borderColor: 'border.default',
                bg: 'canvas',
                fontSize: 'sm',
                fontFamily: 'mono',
              })}
            />
          </div>

          <div class={css({ display: 'flex', flexDirection: 'column', gap: '1.5' })}>
            <label for="runtime-model-id" class={css({ fontSize: 'xs', fontWeight: '600', color: 'ink.secondary' })}>
              {t('settings_model')}
            </label>
            <input
              id="runtime-model-id"
              type="text"
              value={model()}
              onInput={(e) => setModel(e.currentTarget.value)}
              class={css({
                h: '10',
                px: '3',
                borderRadius: 'lg',
                borderWidth: '1px',
                borderColor: 'border.default',
                bg: 'canvas',
                fontSize: 'sm',
                fontFamily: 'mono',
              })}
            />
          </div>
        </Show>

        <div class={css({ display: 'flex', justifyContent: 'flex-end', gap: '2', pt: '2' })}>
          <Button variant="ghost" onClick={() => props.onOpenChange(false)}>
            {t('settings_close')}
          </Button>
          <Button id="runtime-save-btn" type="submit">
            {t('settings_save')}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
