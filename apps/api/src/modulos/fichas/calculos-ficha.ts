import { Prisma } from '@prisma/client';

/**
 * Custo do produto pela ficha técnica (Seções 10 e 11 dos requisitos).
 *
 * Funções puras, testadas em calculos-ficha.spec.ts. A Fase 5 usa
 * `consumoParaPedido` para baixar o estoque na produção.
 */

type Valor = Prisma.Decimal | number | string;
const D = (valor: Valor) => new Prisma.Decimal(valor);

export interface ItemParaCusto {
  quantidade: Valor; // na unidade de consumo do ingrediente (g, ml, un…)
  custoMedio: Valor; // custo médio atual por unidade de consumo
}

/**
 * Custo da receita e de cada unidade produzida.
 *
 * Fórmulas:
 *   CUSTO_INGREDIENTES = SOMA(CUSTO_MÉDIO × QUANTIDADE)
 *   CUSTO_RECEITA      = CUSTO_INGREDIENTES + CUSTOS DIRETOS (embalagem, caixa, topper…)
 *   CUSTO_UNITÁRIO     = CUSTO_RECEITA ÷ RENDIMENTO
 *
 * @example
 * // Receita de brigadeiro que rende 50 docinhos:
 * // 395 g de leite condensado a R$ 0,02/g + 30 g de chocolate a R$ 0,05/g + R$ 5 de forminhas
 * calcularCustoFicha([{ quantidade: 395, custoMedio: 0.02 }, { quantidade: 30, custoMedio: 0.05 }], [5], 50)
 * // => ingredientes 9,40; diretos 5,00; receita 14,40; unitário 0,288
 */
export function calcularCustoFicha(itens: ItemParaCusto[], custosDiretos: Valor[], rendimento: Valor) {
  const custoIngredientes = itens.reduce<Prisma.Decimal>((soma, i) => soma.add(D(i.custoMedio).mul(i.quantidade)), D(0));
  const custoDireto = custosDiretos.reduce<Prisma.Decimal>((soma, v) => soma.add(v), D(0));
  const custoReceita = custoIngredientes.add(custoDireto);
  return {
    custoIngredientes: custoIngredientes.toDecimalPlaces(4),
    custoDireto: custoDireto.toDecimalPlaces(2),
    custoReceita: custoReceita.toDecimalPlaces(4),
    custoUnitario: custoReceita.div(rendimento).toDecimalPlaces(4),
  };
}

/**
 * Lucro e margem de uma unidade vendida pelo preço de tabela.
 *
 * Fórmulas (Seção 31): LUCRO = PREÇO − CUSTO;  MARGEM = LUCRO ÷ PREÇO × 100
 * Margem é null quando o preço é zero (não dá para dividir).
 *
 * @example calcularMargem(2.4, 0.288) // => lucro 2,112; margem 88%
 */
export function calcularMargem(preco: Valor, custoUnitario: Valor) {
  const lucro = D(preco).sub(custoUnitario);
  const margem = D(preco).isZero() ? null : lucro.div(preco).mul(100).toDecimalPlaces(1).toNumber();
  return { lucro: lucro.toDecimalPlaces(2), margem };
}

/**
 * Quanto de cada ingrediente uma quantidade vendida consome (usado na Fase 5).
 *
 * Fórmula: CONSUMO = QUANTIDADE_NA_FICHA × QUANTIDADE_VENDIDA ÷ RENDIMENTO
 *
 * @example
 * // Ficha: 1 bolo leva 4 ovos (rendimento 1). Pedido de 2 bolos => 8 ovos (exemplo da Seção 26).
 * consumoParaPedido(4, 2, 1) // => 8
 */
export function consumoParaPedido(quantidadeNaFicha: Valor, quantidadeVendida: Valor, rendimento: Valor) {
  return D(quantidadeNaFicha).mul(quantidadeVendida).div(rendimento).toDecimalPlaces(4);
}
