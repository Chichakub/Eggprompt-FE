// Development-only verification page; all requests go to the real local backend.
import { defineConfig, mergeConfig } from 'vite';
import project from '../../vite.config.js';
export default mergeConfig(project, defineConfig({
  server: {
    host: '127.0.0.1', port: 4176, strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:8094', rewrite: path => path.replace(/^\/api/, '') } },
  },
}));
