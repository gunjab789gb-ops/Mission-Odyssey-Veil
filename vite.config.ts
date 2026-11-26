import { defineConfig } from 'vite';
import { wgslVitePlugin } from 'vgpu/client';

export default defineConfig({
  plugins: [wgslVitePlugin()],
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 800 },
  test: { include: ['src/**/*.test.ts'] },
} as never);
