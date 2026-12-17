import { describe, expect, it } from 'vitest';
import { validarAmbiente } from './validar-ambiente';

describe('validarAmbiente', () => {
  const segredoValido = 'x'.repeat(32);

  it('aceita um ambiente completo', () => {
    const ambiente = { DATABASE_URL: 'postgresql://...', JWT_SEGREDO: segredoValido };
    expect(validarAmbiente(ambiente)).toBe(ambiente);
  });

  it('lista todas as variáveis obrigatórias que faltam', () => {
    expect(() => validarAmbiente({})).toThrow('DATABASE_URL, JWT_SEGREDO');
  });

  it('recusa segredo JWT curto demais', () => {
    expect(() => validarAmbiente({ DATABASE_URL: 'x', JWT_SEGREDO: 'curto' })).toThrow('32 caracteres');
  });
});
