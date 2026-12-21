import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [solid()],
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./src', import.meta.url)),
      'styled-system': fileURLToPath(new URL('./styled-system', import.meta.url)),
    },
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    target: 'es2022',
    outDir: 'dist-widget',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: fileURLToPath(new URL('./src/widget/index.tsx', import.meta.url)),
      name: 'RagAssistantWidget',
      formats: ['es', 'iife'],
      fileName: (format) => (format === 'iife' ? 'rag-widget.iife.js' : 'rag-widget.js'),
    },
    rollupOptions: {
      output: {
        codeSplitting: false,
      },
    },
  },
});
