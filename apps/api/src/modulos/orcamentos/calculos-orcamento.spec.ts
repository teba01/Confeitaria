import { StatusOrcamento, TipoDesconto } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { ErroRegraNegocio } from '../../comum/erros/erros';
import { calcularDesconto, calcularItem, calcularTotais, formatarNumero, situacaoDoOrcamento } from './calculos-orcamento';

describe('calcularItem', () => {
  it('soma preço × quantidade e as personalizações (uma vez por item)', () => {
    const r = calcularItem(120, 1, [15, 10]);
    expect(r.valorPersonalizacoes.toNumber()).toBe(25);
    expect(r.totalItem.toNumber()).toBe(145);
  });

  it('item sem personalização', () => {
    expect(calcularItem(3.5, 50, []).totalItem.toNumber()).toBe(175);
  });

  it('não erra centavos (0,10 × 3)', () => {
    expect(calcularItem('0.10', 3, []).totalItem.toString()).toBe('0.3');
  });
});

describe('calcularDesconto', () => {
  it('percentual sobre o subtotal', () => {
    expect(calcularDesconto(320, TipoDesconto.PERCENTUAL, 10).toNumber()).toBe(32);
  });
  it('valor fixo', () => {
    expect(calcularDesconto(320, TipoDesconto.VALOR, 20).toNumber()).toBe(20);
  });
  it('sem tipo ou zero = sem desconto', () => {
    expect(calcularDesconto(320, null, 10).toNumber()).toBe(0);
    expect(calcularDesconto(320, TipoDesconto.VALOR, 0).toNumber()).toBe(0);
  });
  it('recusa mais de 100%', () => {
    expect(() => calcularDesconto(320, TipoDesconto.PERCENTUAL, 101)).toThrow(ErroRegraNegocio);
  });
  it('recusa desconto maior que os produtos', () => {
    expect(() => calcularDesconto(100, TipoDesconto.VALOR, 100.01)).toThrow(ErroRegraNegocio);
  });
});

describe('calcularTotais', () => {
  it('total = subtotal − desconto + entrega', () => {
    const r = calcularTotais([145, 175], TipoDesconto.PERCENTUAL, 10, 20);
    expect(r.subtotal.toNumber()).toBe(320);
    expect(r.desconto.toNumber()).toBe(32);
    expect(r.total.toNumber()).toBe(308);
  });
  it('a entrega não entra na base do desconto', () => {
    expect(calcularTotais([100], TipoDesconto.PERCENTUAL, 50, 30).total.toNumber()).toBe(80);
  });
});

describe('situacaoDoOrcamento', () => {
  const agora = new Date('2026-12-18T12:00:00Z');
  it('aguardando dentro da validade', () => {
    expect(situacaoDoOrcamento(StatusOrcamento.AGUARDANDO_APROVACAO, new Date('2026-12-18T12:01:00Z'), agora)).toBe('AGUARDANDO_APROVACAO');
  });
  it('vence sozinho quando a data/hora passa', () => {
    expect(situacaoDoOrcamento(StatusOrcamento.AGUARDANDO_APROVACAO, new Date('2026-12-18T12:00:00Z'), agora)).toBe('VENCIDO');
  });
  it('aprovado e cancelado não vencem', () => {
    const passado = new Date('2026-01-01T00:00:00Z');
    expect(situacaoDoOrcamento(StatusOrcamento.APROVADO, passado, agora)).toBe('APROVADO');
    expect(situacaoDoOrcamento(StatusOrcamento.CANCELADO, passado, agora)).toBe('CANCELADO');
  });
});

describe('formatarNumero', () => {
  it('ORC-000125 e PED-000087', () => {
    expect(formatarNumero('ORC', 125)).toBe('ORC-000125');
    expect(formatarNumero('PED', 87n)).toBe('PED-000087');
    expect(formatarNumero('ORC', 1234567)).toBe('ORC-1234567');
  });
});
