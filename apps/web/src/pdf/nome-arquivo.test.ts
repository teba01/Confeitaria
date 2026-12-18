import { describe, expect, it } from 'vitest';
import { nomeArquivoPdf } from './pdf-orcamento';

describe('nomeArquivoPdf', () => {
  it('nome do cliente + número', () => {
    expect(nomeArquivoPdf('Joana Prado', 'ORC-000041')).toBe('Joana Prado - ORC-000041.pdf');
  });
  it('mantém acentos e tira caracteres proibidos em nome de arquivo', () => {
    expect(nomeArquivoPdf('Conceição / Buffet "Doce"', 'ORC-000002')).toBe('Conceição Buffet Doce - ORC-000002.pdf');
  });
  it('sem nome, fica só o número', () => {
    expect(nomeArquivoPdf('  ', 'ORC-000003')).toBe('ORC-000003.pdf');
  });
});
