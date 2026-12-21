import { For, type JSX } from 'solid-js';
import { Portal } from 'solid-js/web';
import { Dialog } from '@ark-ui/solid/dialog';
import { Slider } from '@ark-ui/solid/slider';
import { SegmentGroup } from '@ark-ui/solid/segment-group';
import { Collapsible } from '@ark-ui/solid/collapsible';
import { X, ChevronDown } from 'lucide-solid';
import { css } from 'styled-system/css';

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>(props: {
  id?: string;
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  ariaLabel?: string;
}) {
  return (
    <SegmentGroup.Root
      id={props.id}
      value={props.value}
      onValueChange={(details) => {
        if (details.value) {
          props.onChange(details.value as T);
        }
      }}
      aria-label={props.ariaLabel}
      class={css({
        display: 'inline-flex',
        position: 'relative',
        alignItems: 'center',
        bg: 'surface.subtle',
        p: '1',
        borderRadius: 'lg',
        borderWidth: '1px',
        borderColor: 'border.subtle',
        gap: '0.5',
      })}
    >
      <For each={props.options}>
        {(opt) => (
          <SegmentGroup.Item
            value={opt.value}
            class={css({
              position: 'relative',
              zIndex: 1,
              px: '2.5',
              py: '1',
              fontSize: 'xs',
              fontWeight: '600',
              color: 'ink.secondary',
              cursor: 'pointer',
              userSelect: 'none',
              borderRadius: 'md',
              borderWidth: '1px',
              borderColor: 'transparent',
              transition: 'background-color 150ms ease, color 150ms ease, border-color 150ms ease',
              '&[data-state=checked]': {
                bg: 'surface.elevated',
                color: 'ink.primary',
                borderColor: 'border.subtle',
                boxShadow: '0 1px 2px rgba(20, 21, 24, 0.08)',
              },
              _hover: {
                color: 'ink.primary',
              },
            })}
          >
            <SegmentGroup.ItemText>{opt.label}</SegmentGroup.ItemText>
            <SegmentGroup.ItemControl />
            <SegmentGroup.ItemHiddenInput />
          </SegmentGroup.Item>
        )}
      </For>
    </SegmentGroup.Root>
  );
}

export function RangeSlider(props: {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  formatValue?: (v: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <Slider.Root
      id={props.id}
      min={props.min}
      max={props.max}
      step={props.step ?? 1}
      value={[props.value]}
      onValueChange={(details) => {
        const next = details.value[0];
        if (typeof next === 'number') {
          props.onChange(next);
        }
      }}
      class={css({ display: 'flex', flexDirection: 'column', gap: '2', width: 'full' })}
    >
      <div
        class={css({
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '2',
        })}
      >
        <Slider.Label class={css({ fontSize: 'xs', fontWeight: '600', color: 'ink.secondary' })}>
          {props.label}
        </Slider.Label>
        <span
          class={css({
            fontFamily: 'mono',
            fontSize: 'xs',
            fontWeight: '600',
            color: 'ink.primary',
            bg: 'surface.subtle',
            px: '2',
            py: '0.5',
            borderRadius: 'md',
            borderWidth: '1px',
            borderColor: 'border.subtle',
          })}
        >
          {props.formatValue ? props.formatValue(props.value) : props.value}
        </span>
      </div>
      <Slider.Control
        class={css({
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          height: '5',
          cursor: 'pointer',
        })}
      >
        <Slider.Track
          class={css({
            bg: 'surface.hover',
            height: '1.5',
            borderRadius: 'full',
            flex: 1,
            overflow: 'hidden',
          })}
        >
          <Slider.Range class={css({ bg: 'accent.default', height: 'full' })} />
        </Slider.Track>
        <Slider.Thumb
          index={0}
          class={css({
            width: '4',
            height: '4',
            borderRadius: 'full',
            bg: 'surface.elevated',
            borderWidth: '2px',
            borderColor: 'accent.default',
            boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
            outline: 'none',
            _focusVisible: {
              boxShadow: '0 0 0 3px rgba(15, 118, 110, 0.25)',
            },
          })}
        >
          <Slider.HiddenInput />
        </Slider.Thumb>
      </Slider.Control>
    </Slider.Root>
  );
}

export function ModalDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: JSX.Element;
}) {
  return (
    <Dialog.Root
      open={props.open}
      onOpenChange={(details) => props.onOpenChange(details.open)}
    >
      <Portal>
        <Dialog.Backdrop
          class={css({
            position: 'fixed',
            inset: 0,
            bg: 'rgba(20, 21, 24, 0.42)',
            backdropFilter: 'blur(3px)',
            zIndex: 50,
          })}
        />
        <Dialog.Positioner
          class={css({
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            p: '4',
            zIndex: 51,
          })}
        >
          <Dialog.Content
            class={css({
              bg: 'surface.elevated',
              borderRadius: 'xl',
              borderWidth: '1px',
              borderColor: 'border.default',
              boxShadow: 'popover',
              width: 'full',
              maxW: '520px',
              p: '6',
              display: 'flex',
              flexDirection: 'column',
              gap: '4',
              maxH: '88vh',
              overflowY: 'auto',
            })}
          >
            <div
              class={css({
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '4',
              })}
            >
              <div>
                <Dialog.Title
                  class={css({ fontSize: 'lg', fontWeight: '700', color: 'ink.primary', letterSpacing: '-0.01em' })}
                >
                  {props.title}
                </Dialog.Title>
                {props.description && (
                  <Dialog.Description
                    class={css({ fontSize: 'sm', color: 'ink.secondary', mt: '1', lineHeight: '1.5' })}
                  >
                    {props.description}
                  </Dialog.Description>
                )}
              </div>
              <Dialog.CloseTrigger
                aria-label="Close dialog"
                class={css({
                  p: '1.5',
                  borderRadius: 'md',
                  color: 'ink.muted',
                  cursor: 'pointer',
                  _hover: { bg: 'surface.subtle', color: 'ink.primary' },
                })}
              >
                <X size={16} />
              </Dialog.CloseTrigger>
            </div>
            {props.children}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

export function CollapsiblePanel(props: {
  title: string;
  meta?: string;
  defaultOpen?: boolean;
  children: JSX.Element;
}) {
  return (
    <Collapsible.Root
      defaultOpen={props.defaultOpen ?? false}
      class={css({
        borderWidth: '1px',
        borderColor: 'border.subtle',
        borderRadius: 'lg',
        bg: 'surface.elevated',
        overflow: 'hidden',
      })}
    >
      <Collapsible.Trigger
        class={css({
          width: 'full',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '2',
          px: '3.5',
          py: '2.5',
          cursor: 'pointer',
          bg: 'surface.subtle',
          textAlign: 'left',
          transition: 'background-color 150ms ease',
          _hover: { bg: 'surface.hover' },
          '&[data-state=open] svg': {
            transform: 'rotate(180deg)',
          },
        })}
      >
        <div class={css({ display: 'flex', alignItems: 'center', gap: '2', minW: 0 })}>
          <span
            class={css({
              fontSize: 'xs',
              fontWeight: '600',
              color: 'ink.primary',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            })}
          >
            {props.title}
          </span>
          {props.meta && (
            <span class={css({ fontFamily: 'mono', fontSize: '11px', color: 'ink.muted' })}>
              {props.meta}
            </span>
          )}
        </div>
        <ChevronDown
          size={14}
          class={css({
            color: 'ink.muted',
            flexShrink: 0,
            transition: 'transform 160ms ease',
          })}
        />
      </Collapsible.Trigger>
      <Collapsible.Content class={css({ p: '3.5', borderTopWidth: '1px', borderColor: 'border.subtle' })}>
        {props.children}
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
