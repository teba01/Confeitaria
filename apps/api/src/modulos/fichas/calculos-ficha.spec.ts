import { describe, expect, it } from 'vitest';
import { calcularCustoFicha, calcularMargem, consumoParaPedido } from './calculos-ficha';

describe('calcularCustoFicha', () => {
  it('soma ingredientes × custo médio e os custos diretos, e divide pelo rendimento', () => {
    const r = calcularCustoFicha(
      [
        { quantidade: 395, custoMedio: 0.02 },
        { quantidade: 30, custoMedio: 0.05 },
      ],
      [5],
      50,
    );
    expect(r.custoIngredientes.toNumber()).toBe(9.4);
    expect(r.custoDireto.toNumber()).toBe(5);
    expect(r.custoReceita.toNumber()).toBe(14.4);
    expect(r.custoUnitario.toNumber()).toBe(0.288);
  });

  it('exemplo da Seção 10: bolo de chocolate 1 kg (rendimento 1)', () => {
    const r = calcularCustoFicha(
      [
        { quantidade: 4, custoMedio: 0.8 }, // ovos
        { quantidade: 300, custoMedio: 0.006 }, // farinha (g)
        { quantidade: 250, custoMedio: 0.005 }, // açúcar (g)
        { quantidade: 100, custoMedio: 0.04 }, // chocolate (g)
        { quantidade: 1, custoMedio: 7.5 }, // leite condensado (un)
      ],
      [8, 3.5], // caixa + topper
      1,
    );
    expect(r.custoIngredientes.toNumber()).toBe(17.75);
    expect(r.custoUnitario.toNumber()).toBe(29.25);
  });

  it('ingrediente ainda sem compra (custo 0) não quebra a conta', () => {
    expect(calcularCustoFicha([{ quantidade: 10, custoMedio: 0 }], [], 1).custoUnitario.toNumber()).toBe(0);
  });

  it('não perde precisão com custos de frações de centavo', () => {
    const r = calcularCustoFicha([{ quantidade: 18, custoMedio: '0.033333' }], [], 1);
    expect(r.custoUnitario.toString()).toBe('0.6');
  });
});

describe('calcularMargem', () => {
  it('lucro e margem pelo preço de venda', () => {
    const r = calcularMargem(2.4, 0.288);
    expect(r.lucro.toNumber()).toBe(2.11);
    expect(r.margem).toBe(88);
  });
  it('margem negativa quando o custo passa do preço', () => {
    expect(calcularMargem(10, 12.5).margem).toBe(-25);
  });
  it('preço zero: margem indefinida', () => {
    expect(calcularMargem(0, 1).margem).toBeNull();
  });
});

describe('consumoParaPedido', () => {
  it('exemplo da Seção 26: 2 bolos de 4 ovos = 8 ovos', () => {
    expect(consumoParaPedido(4, 2, 1).toNumber()).toBe(8);
  });
  it('respeita o rendimento: receita de 50 docinhos com 395 g, pedido de 20', () => {
    expect(consumoParaPedido(395, 20, 50).toNumber()).toBe(158);
  });
});
