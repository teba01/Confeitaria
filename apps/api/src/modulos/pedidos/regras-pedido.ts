import { PerfilUsuario, Prisma, StatusPagamento, StatusPedido, TipoCustoFicha, TipoCustoPedido } from '@prisma/client';

/**
 * Regras do pedido (Seções 24 a 32 dos requisitos). Funções puras,
 * testadas em regras-pedido.spec.ts.
 */

type Valor = Prisma.Decimal | number | string;
const D = (valor: Valor) => new Prisma.Decimal(valor);

/**
 * Próximos passos permitidos a partir de cada status (Seção 25).
 *
 * O fluxo é o do pedido original, com um atalho: PRONTO → ENTREGUE,
 * para quando o cliente RETIRA na confeitaria (não há "saiu para entrega").
 * Não há volta: depois que a produção começa, o estoque já foi baixado.
 * CANCELADO é tratado à parte (cancelar), não por aqui.
 */
export const PROXIMOS_STATUS: Record<StatusPedido, StatusPedido[]> = {
  AGUARDANDO_PRODUCAO: [StatusPedido.EM_PRODUCAO],
  EM_PRODUCAO: [StatusPedido.PRONTO],
  PRONTO: [StatusPedido.SAIU_PARA_ENTREGA, StatusPedido.ENTREGUE],
  SAIU_PARA_ENTREGA: [StatusPedido.ENTREGUE],
  ENTREGUE: [StatusPedido.FINALIZADO],
  FINALIZADO: [],
  CANCELADO: [],
};

/** A mudança de `de` para `para` segue o fluxo? */
export function transicaoPermitida(de: StatusPedido, para: StatusPedido): boolean {
  return PROXIMOS_STATUS[de].includes(para);
}

/**
 * Quem pode levar o pedido para cada status:
 * - PRODUÇÃO: começar a produzir e marcar pronto;
 * - ENTREGA: saiu para entrega e entregue;
 * - ADMINISTRADOR: tudo, inclusive finalizar (que congela custo e lucro).
 */
export function perfilPodeLevarPara(perfil: PerfilUsuario, para: StatusPedido): boolean {
  if (perfil === PerfilUsuario.ADMINISTRADOR) return true;
  if (perfil === PerfilUsuario.PRODUCAO) return para === StatusPedido.EM_PRODUCAO || para === StatusPedido.PRONTO;
  if (perfil === PerfilUsuario.ENTREGA) return para === StatusPedido.SAIU_PARA_ENTREGA || para === StatusPedido.ENTREGUE;
  return false;
}

/** Pedido ainda pode receber cancelamento, custos, transporte e mudanças de entrega? */
export function pedidoEmAberto(status: StatusPedido): boolean {
  return status !== StatusPedido.FINALIZADO && status !== StatusPedido.CANCELADO;
}

/**
 * Situação do pagamento pelo que já foi pago (Seção 32).
 * Estornos não contam como pago.
 *
 * @example statusPagamento(200, [50]) // => PARCIALMENTE_PAGO
 */
export function statusPagamento(total: Valor, valoresPagos: Valor[]): StatusPagamento {
  const pago = valoresPagos.reduce<Prisma.Decimal>((s, v) => s.add(v), D(0));
  if (pago.isZero()) return StatusPagamento.PENDENTE;
  return pago.gte(total) ? StatusPagamento.PAGO : StatusPagamento.PARCIALMENTE_PAGO;
}

/**
 * Lucro e margem do pedido (Seções 29 e 30).
 *
 *   LUCRO  = VALOR DA VENDA − CUSTOS
 *   MARGEM = LUCRO ÷ VALOR DA VENDA × 100
 *
 * @example
 * // Exemplo da Seção 29: venda 200; ingredientes 70, embalagem 10, Uber 20
 * resultadoPedido(200, [70, 10, 20]) // => custo 100, lucro 100, margem 50
 */
export function resultadoPedido(valorVenda: Valor, custos: Valor[]) {
  const custo = custos.reduce<Prisma.Decimal>((s, v) => s.add(v), D(0)).toDecimalPlaces(2);
  const lucro = D(valorVenda).sub(custo).toDecimalPlaces(2);
  const margem = D(valorVenda).isZero() ? null : lucro.div(valorVenda).mul(100).toDecimalPlaces(2);
  return { custo, lucro, margem };
}

/** Em qual categoria de custo do pedido entra cada custo direto da ficha técnica. */
export const CUSTO_FICHA_PARA_PEDIDO: Record<TipoCustoFicha, TipoCustoPedido> = {
  EMBALAGEM: TipoCustoPedido.EMBALAGEM,
  CAIXA: TipoCustoPedido.EMBALAGEM,
  TOPPER: TipoCustoPedido.MATERIAL,
  DECORACAO: TipoCustoPedido.MATERIAL,
  OUTROS: TipoCustoPedido.OUTROS,
};

/**
 * Soma o consumo de cada ingrediente de todos os itens do pedido e devolve
 * em ordem de id — a mesma ordem para todos os pedidos evita que duas
 * produções ao mesmo tempo travem uma à outra (deadlock).
 */
export function consumoTotalOrdenado(consumos: { idIngrediente: string; quantidade: Prisma.Decimal }[]) {
  const soma = new Map<string, Prisma.Decimal>();
  for (const c of consumos) soma.set(c.idIngrediente, (soma.get(c.idIngrediente) ?? D(0)).add(c.quantidade));
  return [...soma.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([idIngrediente, quantidade]) => ({ idIngrediente, quantidade }));
}
