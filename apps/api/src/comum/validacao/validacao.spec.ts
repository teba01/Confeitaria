import { describe, expect, it } from 'vitest';
import { calcularPaginacao, filtroStatus, LIMITE_MAXIMO } from '../listagem/listagem';
import { aparar, minusculo, paraBooleano, somenteDigitos } from './transformacoes';

/** Testes das transformações de entrada e da paginação. */
describe('transformações', () => {
  it('aparar remove espaços e transforma texto vazio em "não informado"', () => {
    expect(aparar({ value: '  Maria  ' })).toBe('Maria');
    expect(aparar({ value: '   ' })).toBeUndefined();
    expect(aparar({ value: 10 })).toBe(10);
  });

  it('minusculo normaliza e-mails', () => {
    expect(minusculo({ value: ' Ana@Email.COM ' })).toBe('ana@email.com');
  });

  it('somenteDigitos aceita telefone com qualquer formatação', () => {
    expect(somenteDigitos({ value: '(11) 98765-4321' })).toBe('11987654321');
    expect(somenteDigitos({ value: '---' })).toBeUndefined();
  });

  it('paraBooleano entende "true" e "false" da URL', () => {
    expect(paraBooleano({ value: 'true' })).toBe(true);
    expect(paraBooleano({ value: 'false' })).toBe(false);
    expect(paraBooleano({ value: 'talvez' })).toBe('talvez');
  });
});

describe('paginação', () => {
  it('usa página 1 e 50 itens por padrão', () => {
    expect(calcularPaginacao({})).toEqual({ pagina: 1, limite: 50, skip: 0, take: 50 });
  });

  it('calcula quantos itens pular', () => {
    expect(calcularPaginacao({ pagina: 3, limite: 20 })).toEqual({ pagina: 3, limite: 20, skip: 40, take: 20 });
  });

  it('nunca passa do limite máximo', () => {
    expect(calcularPaginacao({ limite: 5_000 }).take).toBe(LIMITE_MAXIMO);
  });

  it('mostra só ativos, a não ser que peça os inativos', () => {
    expect(filtroStatus()).toEqual({ status: 'ATIVO' });
    expect(filtroStatus(true)).toEqual({});
  });
});
