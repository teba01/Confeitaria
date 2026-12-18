import { Prisma } from '@prisma/client';

/**
 * Cálculos de custo e estoque (Seções 4, 5, 6 e 7 dos requisitos + Decisão 1).
 *
 * Funções puras, sem banco, para serem testadas isoladamente.
 * Tudo em Decimal: dinheiro com float erra (0,1 + 0,2 ≠ 0,3).
 */

type Valor = Prisma.Decimal | number | string;
const D = (valor: Valor) => new Prisma.Decimal(valor);

/** Casas decimais de cada tipo de valor (iguais às colunas do banco). */
export const CASAS_CUSTO_UNITARIO = 6;
export const CASAS_QUANTIDADE = 4;
export const CASAS_DINHEIRO = 2;

/**
 * Calcula o que uma compra representa no estoque (Seção 4 — Conversão de unidades).
 *
 * Fórmula: CUSTO_UNITARIO = VALOR_TOTAL_COMPRA / QUANTIDADE_CONSUMO
 *
 * @param embalagens - Quantas unidades de compra (ex.: 2 placas)
 * @param quantidadePorEmbalagem - Quantas unidades de consumo há em cada uma (ex.: 30 ovos)
 * @param valorTotal - Valor pago na compra inteira (ex.: R$ 48,00)
 * @returns quantidade que entra no estoque e custo de cada unidade de consumo
 *
 * @example
 * calcularCompra(2, 30, 48)  // => { quantidadeConsumo: 60, custoUnitario: 0.8 }
 * calcularCompra(1, 6, 24)   // => { quantidadeConsumo: 6,  custoUnitario: 4 }  (exemplo do documento)
 */
export function calcularCompra(embalagens: Valor, quantidadePorEmbalagem: Valor, valorTotal: Valor) {
  const quantidadeConsumo = D(embalagens).mul(quantidadePorEmbalagem).toDecimalPlaces(CASAS_QUANTIDADE);
  const custoUnitario = D(valorTotal).div(quantidadeConsumo).toDecimalPlaces(CASAS_CUSTO_UNITARIO);
  return { quantidadeConsumo, custoUnitario };
}

/**
 * Novo custo médio ponderado depois de uma entrada (Decisão 1 da arquitetura).
 *
 * Fórmula: (saldo × custo médio + quantidade entrada × custo entrada) ÷ (saldo + quantidade entrada)
 *
 * Se o saldo anterior for zero ou negativo (estoque negativo é permitido,
 * Decisão 5), o custo das unidades "devidas" não é conhecido: o custo
 * médio passa a ser o custo desta entrada.
 *
 * @example
 * // 10 ovos a R$ 0,80 + 30 ovos a R$ 1,00 → 40 ovos a R$ 0,95
 * novoCustoMedio(10, 0.8, 30, 1) // => 0.95
 */
export function novoCustoMedio(saldoAtual: Valor, custoMedioAtual: Valor, quantidadeEntrada: Valor, custoEntrada: Valor) {
  const saldo = D(saldoAtual);
  if (saldo.lte(0)) return D(custoEntrada).toDecimalPlaces(CASAS_CUSTO_UNITARIO);
  const valorEstoque = saldo.mul(custoMedioAtual);
  const valorEntrada = D(quantidadeEntrada).mul(custoEntrada);
  return valorEstoque.add(valorEntrada).div(saldo.add(quantidadeEntrada)).toDecimalPlaces(CASAS_CUSTO_UNITARIO);
}

/**
 * Custo em reais de uma quantidade, pelo custo unitário (perdas, consumo).
 * @example custoDaQuantidade(3, 0.8) // => 2.40
 */
export function custoDaQuantidade(quantidade: Valor, custoUnitario: Valor) {
  return D(quantidade).abs().mul(custoUnitario).toDecimalPlaces(CASAS_DINHEIRO);
}

/**
 * Variação percentual entre dois custos (para a evolução de preços).
 * @returns null quando não há custo anterior para comparar
 * @example variacaoPercentual(30, 36) // => 20  (subiu 20%)
 */
export function variacaoPercentual(anterior: Valor | null | undefined, atual: Valor): number | null {
  if (anterior === null || anterior === undefined || D(anterior).isZero()) return null;
  return D(atual).sub(anterior).div(anterior).mul(100).toDecimalPlaces(1).toNumber();
}
