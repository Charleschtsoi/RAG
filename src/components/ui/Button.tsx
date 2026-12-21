import { splitProps, type JSX } from 'solid-js';
import { button, type ButtonVariantProps } from 'styled-system/recipes';
import { cx } from 'styled-system/css';

export type ButtonProps = JSX.ButtonHTMLAttributes<HTMLButtonElement> & ButtonVariantProps;

export function Button(props: ButtonProps) {
  const [local, rest] = splitProps(props, ['variant', 'size', 'class', 'type']);
  return (
    <button
      type={local.type ?? 'button'}
      class={cx(button({ variant: local.variant, size: local.size }), local.class)}
      {...rest}
    />
  );
}
