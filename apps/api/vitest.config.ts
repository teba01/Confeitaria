import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/**
 * Configuração dos testes automatizados.
 *
 * O plugin SWC é necessário porque o NestJS usa decorators com metadados
 * (emitDecoratorMetadata), que o esbuild padrão do Vitest não gera.
 */
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
