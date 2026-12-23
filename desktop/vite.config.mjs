import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      onwarn(warning, warn) {
        if (warning.code !== 'MODULE_LEVEL_DIRECTIVE' || !warning.id?.includes('@radix-ui')) warn(warning)
      },
    },
    target: 'chrome140',
    assetsInlineLimit: 1024,
  },
})
