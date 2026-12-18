import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * Configuração do Vite (servidor de desenvolvimento e build) e dos testes.
 *
 * A API é lida de VITE_API_URL (ver .env.example). Em desenvolvimento, o
 * padrão é a API local em http://localhost:3000.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
