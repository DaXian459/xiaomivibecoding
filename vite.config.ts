import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';

// Convert Vite's ESM script/link tags to classic defer tags so dist/index.html
// launches cleanly both via file:// double-click and any static HTTP sub-path.
function staticFileLaunchPlugin(): Plugin {
  return {
    name: 'static-file-launch',
    enforce: 'post',
    transformIndexHtml(html) {
      let scriptTag = '';
      const cleaned = html
        .replace(/\s+crossorigin(?:="[^"]*")?/g, '')
        .replace(/<script\s+type="module"\s+src="([^"]+)"\s*><\/script>/g, (_m, src: string) => {
          scriptTag = `<script defer src="${src}"></script>`;
          return '';
        });
      if (!scriptTag) return cleaned;
      return cleaned.replace('</body>', `  ${scriptTag}\n</body>`);
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [vue(), staticFileLaunchPlugin()],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  define: {
    __AQUARIUM_RELEASE__: JSON.stringify(mode === 'release'),
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    assetsInlineLimit: 4096,
    emptyOutDir: true,
    modulePreload: false,
    rollupOptions: {
      output: {
        format: 'iife',
      },
    },
  },
  worker: {
    format: 'iife',
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
}));
