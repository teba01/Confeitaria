import { Prisma, StatusOrcamento, TipoDesconto } from '@prisma/client';
import { ErroRegraNegocio } from '../../comum/erros/erros';

/**
 * Cálculos de valores do orçamento (Seções 13, 20, 21 e 22 dos requisitos).
 *
 * Funções puras, sem banco, testadas em calculos-orcamento.spec.ts.
 * O pedido usa as mesmas regras, porque copia os valores do orçamento.
 */

type Valor = Prisma.Decimal | number | string;
const D = (valor: Valor) => new Prisma.Decimal(valor);
const DINHEIRO = 2;

/**
 * Total de um item (Seção 20 + Decisão 7).
 *
 * Fórmula: TOTAL_ITEM = PREÇO_UNITÁRIO × QUANTIDADE + SOMA DAS PERSONALIZAÇÕES
 *
 * A personalização é cobrada uma vez por item (ex.: um topper de R$ 15
 * num bolo), e não multiplicada pela quantidade.
 *
 * @example
 * calcularItem(120, 1, [15, 10])  // bolo R$ 120 + topper 15 + vela 10 => total 145
 * calcularItem(3.5, 50, [])       // 50 brigadeiros a R$ 3,50 => total 175
 */
export function calcularItem(precoUnitario: Valor, quantidade: Valor, valoresPersonalizacoes: Valor[]) {
  const valorPersonalizacoes = valoresPersonalizacoes.reduce<Prisma.Decimal>((soma, v) => soma.add(v), D(0));
  const totalItem = D(precoUnitario).mul(quantidade).add(valorPersonalizacoes).toDecimalPlaces(DINHEIRO);
  return { valorPersonalizacoes: valorPersonalizacoes.toDecimalPlaces(DINHEIRO), totalItem };
}

/**
 * Valor do desconto em reais (Seção 21).
 *
 * - PERCENTUAL: `valor` é a porcentagem (10 = 10% do subtotal), de 0 a 100;
 * - VALOR: `valor` é o desconto em reais, até o subtotal.
 *
 * @throws ErroRegraNegocio se o desconto passar do permitido
 */
export function calcularDesconto(subtotal: Valor, tipo: TipoDesconto | null | undefined, valor: Valor) {
  if (!tipo || D(valor).isZero()) return D(0);
  if (tipo === TipoDesconto.PERCENTUAL) {
    if (D(valor).gt(100)) throw new ErroRegraNegocio('O desconto não pode passar de 100%.');
    return D(subtotal).mul(valor).div(100).toDecimalPlaces(DINHEIRO);
  }
  if (D(valor).gt(subtotal)) throw new ErroRegraNegocio('O desconto não pode ser maior que o valor dos produtos.');
  return D(valor).toDecimalPlaces(DINHEIRO);
}

/**
 * Totais do orçamento.
 *
 * Fórmula: TOTAL = SUBTOTAL (soma dos itens) − DESCONTO + VALOR DA ENTREGA
 *
 * @example
 * calcularTotais([145, 175], 'PERCENTUAL', 10, 20)
 * // subtotal 320, desconto 32, total 308
 */
export function calcularTotais(totaisItens: Valor[], tipoDesconto: TipoDesconto | null | undefined, valorDesconto: Valor, valorEntrega: Valor) {
  const subtotal = totaisItens.reduce<Prisma.Decimal>((soma, v) => soma.add(v), D(0)).toDecimalPlaces(DINHEIRO);
  const desconto = calcularDesconto(subtotal, tipoDesconto, valorDesconto);
  const total = subtotal.sub(desconto).add(valorEntrega).toDecimalPlaces(DINHEIRO);
  return { subtotal, desconto, total };
}

/** Situação mostrada ao usuário: o banco guarda 3 status; VENCIDO é calculado (Seção 14). */
export type SituacaoOrcamento = 'AGUARDANDO_APROVACAO' | 'VENCIDO' | 'APROVADO' | 'CANCELADO';

/**
 * Situação do orçamento agora (Seção 14 — validade automática).
 *
 * Não existe "marcar como vencido": um orçamento aguardando cuja
 * data/hora de validade já passou é VENCIDO automaticamente.
 */
export function situacaoDoOrcamento(status: StatusOrcamento, dataValidade: Date, agora = new Date()): SituacaoOrcamento {
  if (status === StatusOrcamento.AGUARDANDO_APROVACAO && dataValidade.getTime() <= agora.getTime()) return 'VENCIDO';
  return status;
}

/** Formata o número sequencial: 125 → "ORC-000125"; 87 → "PED-000087" (Seção 15). */
export function formatarNumero(prefixo: 'ORC' | 'PED', sequencia: bigint | number): string {
  return `${prefixo}-${String(sequencia).padStart(6, '0')}`;
}
