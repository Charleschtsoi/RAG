import { defineConfig, defineRecipe } from '@pandacss/dev';

const buttonRecipe = defineRecipe({
  className: 'ui-button',
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '2',
    fontWeight: '600',
    borderRadius: 'lg',
    cursor: 'pointer',
    transitionProperty: 'background-color, border-color, color, box-shadow, transform',
    transitionDuration: '150ms',
    transitionTimingFunction: 'ease',
    whiteSpace: 'nowrap',
    userSelect: 'none',
    _disabled: {
      opacity: 0.5,
      cursor: 'not-allowed',
      pointerEvents: 'none',
    },
    _focusVisible: {
      outline: '2px solid',
      outlineColor: 'accent.default',
      outlineOffset: '2px',
    },
  },
  variants: {
    variant: {
      solid: {
        bg: 'accent.default',
        color: 'white',
        borderWidth: '1px',
        borderColor: 'accent.default',
        _hover: { bg: 'accent.hover', borderColor: 'accent.hover' },
        _active: { transform: 'translateY(1px)' },
      },
      subtle: {
        bg: 'surface.subtle',
        color: 'ink.primary',
        borderWidth: '1px',
        borderColor: 'border.subtle',
        _hover: { bg: 'surface.hover', borderColor: 'border.default' },
      },
      outline: {
        bg: 'surface.elevated',
        color: 'ink.primary',
        borderWidth: '1px',
        borderColor: 'border.default',
        _hover: { bg: 'surface.subtle' },
      },
      ghost: {
        bg: 'transparent',
        color: 'ink.secondary',
        borderWidth: '1px',
        borderColor: 'transparent',
        _hover: { bg: 'surface.subtle', color: 'ink.primary' },
      },
    },
    size: {
      sm: { h: '8', px: '3', fontSize: 'xs' },
      md: { h: '9', px: '3.5', fontSize: 'sm' },
      lg: { h: '10', px: '4.5', fontSize: 'sm' },
    },
  },
  defaultVariants: {
    variant: 'solid',
    size: 'md',
  },
});

const badgeRecipe = defineRecipe({
  className: 'ui-badge',
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '1.5',
    px: '2',
    py: '0.5',
    borderRadius: 'md',
    fontSize: 'xs',
    fontWeight: '600',
    letterSpacing: '0.01em',
    lineHeight: '1.4',
    borderWidth: '1px',
  },
  variants: {
    tone: {
      neutral: {
        bg: 'surface.subtle',
        color: 'ink.secondary',
        borderColor: 'border.subtle',
      },
      accent: {
        bg: 'accent.soft',
        color: 'accent.text',
        borderColor: 'accent.border',
      },
      agent: {
        bg: 'agent.soft',
        color: 'agent.text',
        borderColor: 'agent.border',
      },
      vector: {
        bg: 'vector.soft',
        color: 'vector.text',
        borderColor: 'vector.border',
      },
    },
  },
  defaultVariants: {
    tone: 'neutral',
  },
});

export default defineConfig({
  presets: ['@pandacss/preset-base', '@pandacss/preset-panda'],
  preflight: true,
  include: ['./src/**/*.{js,jsx,ts,tsx}'],
  exclude: ['./src/paraglide/**'],
  outdir: 'styled-system',
  jsxFramework: 'solid',
  theme: {
    extend: {
      tokens: {
        fonts: {
          sans: {
            value: "'Plus Jakarta Sans', 'Noto Sans TC', -apple-system, BlinkMacSystemFont, sans-serif",
          },
          mono: {
            value: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
          },
        },
        colors: {
          paper: {
            50: { value: '#FAF9F6' },
            100: { value: '#F5F3EE' },
            200: { value: '#EBE7DE' },
            300: { value: '#DBD6C9' },
          },
          ink: {
            950: { value: '#141518' },
            900: { value: '#1E2025' },
            700: { value: '#3F434D' },
            600: { value: '#575C68' },
            500: { value: '#727885' },
          },
          teal: {
            50: { value: '#EDF8F6' },
            200: { value: '#B4DFD8' },
            700: { value: '#0F766E' },
            800: { value: '#0C5F59' },
            900: { value: '#0A4B46' },
          },
          ochre: {
            50: { value: '#FEF7EC' },
            200: { value: '#F5D59E' },
            700: { value: '#B45309' },
            800: { value: '#92400E' },
          },
          cobalt: {
            50: { value: '#EFF5FF' },
            200: { value: '#C2D8FE' },
            700: { value: '#1D4ED8' },
            800: { value: '#1E40AF' },
          },
        },
        shadows: {
          card: {
            value: '0 1px 2px rgba(20, 21, 24, 0.04), 0 4px 12px rgba(20, 21, 24, 0.03)',
          },
          popover: {
            value: '0 8px 24px rgba(20, 21, 24, 0.08), 0 2px 6px rgba(20, 21, 24, 0.04)',
          },
        },
      },
      semanticTokens: {
        colors: {
          canvas: { value: '{colors.paper.50}' },
          surface: {
            elevated: { value: '#FFFFFF' },
            subtle: { value: '{colors.paper.100}' },
            hover: { value: '{colors.paper.200}' },
          },
          border: {
            subtle: { value: '{colors.paper.200}' },
            default: { value: '{colors.paper.300}' },
          },
          ink: {
            primary: { value: '{colors.ink.950}' },
            secondary: { value: '{colors.ink.600}' },
            muted: { value: '{colors.ink.500}' },
          },
          accent: {
            default: { value: '{colors.teal.700}' },
            hover: { value: '{colors.teal.800}' },
            soft: { value: '{colors.teal.50}' },
            border: { value: '{colors.teal.200}' },
            text: { value: '{colors.teal.900}' },
          },
          agent: {
            default: { value: '{colors.ochre.700}' },
            soft: { value: '{colors.ochre.50}' },
            border: { value: '{colors.ochre.200}' },
            text: { value: '{colors.ochre.800}' },
          },
          vector: {
            default: { value: '{colors.cobalt.700}' },
            soft: { value: '{colors.cobalt.50}' },
            border: { value: '{colors.cobalt.200}' },
            text: { value: '{colors.cobalt.800}' },
          },
        },
      },
      recipes: {
        button: buttonRecipe,
        badge: badgeRecipe,
      },
    },
  },
  globalCss: {
    'html, body': {
      bg: 'canvas',
      color: 'ink.primary',
      fontFamily: 'sans',
      lineHeight: '1.5',
      WebkitFontSmoothing: 'antialiased',
      MozOsxFontSmoothing: 'grayscale',
      margin: 0,
      padding: 0,
    },
    'code, pre, kbd': {
      fontFamily: 'mono',
    },
  },
});
