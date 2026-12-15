import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/admin/',
  plugins: [vue()],
  server: {
    port: 5174,
    proxy: {
      '/api/admin': {
        target: 'http://127.0.0.1:3003',
        rewrite: (path) => path.replace(/^\/api\/admin/, ''),
      },
    },
  },
});
