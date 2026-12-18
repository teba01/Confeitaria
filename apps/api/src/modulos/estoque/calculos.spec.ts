import { describe, expect, it } from 'vitest';
import { calcularCompra, custoDaQuantidade, novoCustoMedio, variacaoPercentual } from './calculos';

/** Testes das fórmulas de custo (Seções 4, 5 e 7 dos requisitos + Decisão 1). */
describe('calcularCompra', () => {
  it('exemplo do documento: 1 placa com 6 ovos por R$ 24 → R$ 4,00 por ovo', () => {
    const r = calcularCompra(1, 6, 24);
    expect(r.quantidadeConsumo.toNumber()).toBe(6);
    expect(r.custoUnitario.toNumber()).toBe(4);
  });

  it('2 placas de 30 ovos por R$ 48 → 60 ovos a R$ 0,80', () => {
    const r = calcularCompra(2, 30, 48);
    expect(r.quantidadeConsumo.toNumber()).toBe(60);
    expect(r.custoUnitario.toNumber()).toBe(0.8);
  });

  it('chocolate: 2 kg (1000 g cada) por R$ 72 → R$ 0,036 por grama, sem erro de arredondamento', () => {
    const r = calcularCompra(2, 1000, 72);
    expect(r.quantidadeConsumo.toNumber()).toBe(2000);
    expect(r.custoUnitario.toString()).toBe('0.036');
  });

  it('mantém 6 casas no custo unitário de divisões inexatas', () => {
    expect(calcularCompra(1, 3, 10).custoUnitario.toString()).toBe('3.333333');
  });
});

describe('novoCustoMedio (custo médio ponderado)', () => {
  it('10 ovos a R$ 0,80 + 30 a R$ 1,00 → R$ 0,95', () => {
    expect(novoCustoMedio(10, 0.8, 30, 1).toNumber()).toBe(0.95);
  });

  it('sem estoque, o custo médio é o da própria compra', () => {
    expect(novoCustoMedio(0, 0, 60, 0.8).toNumber()).toBe(0.8);
  });

  it('com estoque negativo, também assume o custo da compra', () => {
    expect(novoCustoMedio(-5, 0.7, 30, 1).toNumber()).toBe(1);
  });

  it('exemplo do histórico do chocolate: R$ 30, R$ 36 e R$ 42 o kg em compras iguais → média R$ 36', () => {
    const porGrama = (kg: number) => kg / 1000;
    let custo = novoCustoMedio(0, 0, 1000, porGrama(30));
    custo = novoCustoMedio(1000, custo, 1000, porGrama(36));
    custo = novoCustoMedio(2000, custo, 1000, porGrama(42));
    expect(custo.toNumber()).toBe(0.036);
  });
});

describe('custoDaQuantidade', () => {
  it('3 ovos perdidos a R$ 0,80 custam R$ 2,40', () => {
    expect(custoDaQuantidade(3, 0.8).toNumber()).toBe(2.4);
  });

  it('usa o valor absoluto (saídas vêm negativas)', () => {
    expect(custoDaQuantidade(-250, 0.036).toNumber()).toBe(9);
  });
});

describe('variacaoPercentual', () => {
  it('de R$ 30 para R$ 36 → +20%', () => {
    expect(variacaoPercentual(30, 36)).toBe(20);
  });

  it('queda de preço fica negativa', () => {
    expect(variacaoPercentual(40, 30)).toBe(-25);
  });

  it('sem preço anterior não há variação', () => {
    expect(variacaoPercentual(null, 30)).toBeNull();
  });
});
