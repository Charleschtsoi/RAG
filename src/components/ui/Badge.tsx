import { splitProps, type JSX } from 'solid-js';
import { badge, type BadgeVariantProps } from 'styled-system/recipes';
import { cx } from 'styled-system/css';

export type BadgeProps = JSX.HTMLAttributes<HTMLSpanElement> & BadgeVariantProps;

export function Badge(props: BadgeProps) {
  const [local, rest] = splitProps(props, ['tone', 'class']);
  return <span class={cx(badge({ tone: local.tone }), local.class)} {...rest} />;
}
