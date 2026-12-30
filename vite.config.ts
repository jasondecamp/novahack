import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // A fixed port of its own, so it never collides with other local Vite apps.
  server: { port: 5319, strictPort: true },
});
