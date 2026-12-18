import { Prisma, StatusPedido } from '@prisma/client';
import { resultadoPedido } from '../pedidos/regras-pedido';

/**
 * Relatório de vendas e lucro (Seções 29 e 30, aplicadas ao período).
 * Função pura, testada em calculos-relatorio.spec.ts.
 */

const D = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);

/** O mínimo de um pedido de que o relatório precisa. */
export interface PedidoParaRelatorio {
  status: StatusPedido;
  total: Prisma.Decimal;
  data_finalizacao: Date | null;
  /** Sem início de produção ainda não há custo lançado: o pedido fica fora do lucro. */
  data_inicio_producao: Date | null;
  custo_total_congelado: Prisma.Decimal | null;
  lucro_congelado: Prisma.Decimal | null;
  custos: { tipo: string; valor: Prisma.Decimal }[];
  transportes: { valor: Prisma.Decimal }[];
  pagamentos: { status: string; valor: Prisma.Decimal; taxa: Prisma.Decimal }[];
}

/**
 * Resultado de um pedido: o congelado (finalizado) ou a prévia com os custos lançados até agora.
 * Custos detalhados por tipo para o quadro "de onde vem o custo".
 */
export function resultadoDoPedido(p: PedidoParaRelatorio) {
  const pagos = p.pagamentos.filter((x) => x.status === 'PAGO');
  const porTipo: Record<string, Prisma.Decimal> = {};
  const somar = (tipo: string, valor: Prisma.Decimal) => (porTipo[tipo] = (porTipo[tipo] ?? D(0)).add(valor));
  p.custos.forEach((c) => somar(c.tipo, c.valor));
  p.transportes.forEach((t) => somar('TRANSPORTE', t.valor));
  pagos.forEach((x) => x.taxa.gt(0) && somar('TAXA_PAGAMENTO', x.taxa));

  const recebido = pagos.reduce((s, x) => s.add(x.valor), D(0));
  if (!p.data_inicio_producao) {
    return { congelado: false, semCusto: true, custo: null, lucro: null, recebido, porTipo };
  }
  if (p.data_finalizacao && p.custo_total_congelado && p.lucro_congelado) {
    return { congelado: true, semCusto: false, custo: p.custo_total_congelado, lucro: p.lucro_congelado, recebido, porTipo };
  }
  const r = resultadoPedido(p.total, Object.values(porTipo));
  return { congelado: false, semCusto: false, custo: r.custo, lucro: r.lucro, recebido, porTipo };
}

/**
 * Soma os pedidos do período. Cancelados ficam fora do faturamento e do lucro
 * (são contados à parte). Pedidos que ainda não entraram em produção não têm
 * custo lançado: entram no faturamento, mas ficam fora do custo e do lucro
 * (senão o lucro deles seria a venda inteira).
 *
 *   FATURAMENTO = soma dos totais dos pedidos não cancelados
 *   LUCRO       = soma dos lucros (congelados ou previstos) dos pedidos com custo
 *   MARGEM      = LUCRO ÷ FATURAMENTO DOS PEDIDOS COM CUSTO × 100
 *   TICKET      = FATURAMENTO ÷ número de pedidos
 */
export function totaisDoPeriodo(pedidos: PedidoParaRelatorio[]) {
  const validos = pedidos.filter((p) => p.status !== StatusPedido.CANCELADO);
  let faturamento = D(0);
  let custo = D(0);
  let lucro = D(0);
  let recebido = D(0);
  let finalizados = 0;
  let semCusto = 0;
  let faturamentoComCusto = D(0);
  const custosPorTipo: Record<string, Prisma.Decimal> = {};
  for (const p of validos) {
    const r = resultadoDoPedido(p);
    faturamento = faturamento.add(p.total);
    recebido = recebido.add(r.recebido);
    if (r.semCusto || !r.custo || !r.lucro) {
      semCusto++;
      continue;
    }
    faturamentoComCusto = faturamentoComCusto.add(p.total);
    custo = custo.add(r.custo);
    lucro = lucro.add(r.lucro);
    if (r.congelado) finalizados++;
    for (const [tipo, valor] of Object.entries(r.porTipo)) custosPorTipo[tipo] = (custosPorTipo[tipo] ?? D(0)).add(valor);
  }
  return {
    pedidos: validos.length,
    finalizados,
    emAndamento: validos.length - finalizados,
    cancelados: pedidos.length - validos.length,
    semCusto,
    faturamento: faturamento.toDecimalPlaces(2),
    recebido: recebido.toDecimalPlaces(2),
    aReceber: faturamento.sub(recebido).toDecimalPlaces(2),
    custo: custo.toDecimalPlaces(2),
    lucro: lucro.toDecimalPlaces(2),
    margem: faturamentoComCusto.isZero() ? null : lucro.div(faturamentoComCusto).mul(100).toDecimalPlaces(1).toNumber(),
    ticketMedio: validos.length ? faturamento.div(validos.length).toDecimalPlaces(2) : D(0),
    custosPorTipo: Object.fromEntries(Object.entries(custosPorTipo).map(([k, v]) => [k, v.toDecimalPlaces(2)])),
  };
}
