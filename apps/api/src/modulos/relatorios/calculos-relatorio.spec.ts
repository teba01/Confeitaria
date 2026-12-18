import { Prisma, StatusPedido } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { PedidoParaRelatorio, totaisDoPeriodo } from './calculos-relatorio';

const D = (v: number) => new Prisma.Decimal(v);
const pedido = (p: Partial<PedidoParaRelatorio>): PedidoParaRelatorio => ({
  status: StatusPedido.ENTREGUE,
  total: D(0),
  data_finalizacao: null,
  data_inicio_producao: new Date(),
  custo_total_congelado: null,
  lucro_congelado: null,
  custos: [],
  transportes: [],
  pagamentos: [],
  ...p,
});

describe('totaisDoPeriodo', () => {
  it('soma pedidos finalizados (congelados) e em andamento (prévia), sem os cancelados', () => {
    const t = totaisDoPeriodo([
      // Exemplo da Seção 29, já finalizado: venda 200, custos 100, lucro 100
      pedido({ status: StatusPedido.FINALIZADO, total: D(200), data_finalizacao: new Date(), custo_total_congelado: D(100), lucro_congelado: D(100), custos: [{ tipo: 'INGREDIENTES', valor: D(70) }, { tipo: 'EMBALAGEM', valor: D(10) }], transportes: [{ valor: D(20) }], pagamentos: [{ status: 'PAGO', valor: D(200), taxa: D(0) }] }),
      // Em andamento: venda 100, ingredientes 30, pago 50 com taxa 2
      pedido({ total: D(100), custos: [{ tipo: 'INGREDIENTES', valor: D(30) }], pagamentos: [{ status: 'PAGO', valor: D(50), taxa: D(2) }, { status: 'ESTORNADO', valor: D(10), taxa: D(1) }] }),
      // Cancelado: fora das somas
      pedido({ status: StatusPedido.CANCELADO, total: D(999) }),
      // Ainda não entrou em produção: entra no faturamento, fica fora do lucro
      pedido({ status: StatusPedido.AGUARDANDO_PRODUCAO, total: D(80), data_inicio_producao: null }),
    ]);
    expect(t.pedidos).toBe(3);
    expect(t.semCusto).toBe(1);
    expect(t.finalizados).toBe(1);
    expect(t.cancelados).toBe(1);
    expect(t.faturamento.toNumber()).toBe(380);
    expect(t.custo.toNumber()).toBe(132); // 100 + 30 + taxa 2
    expect(t.lucro.toNumber()).toBe(168);
    expect(t.margem).toBe(56);
    expect(t.recebido.toNumber()).toBe(250);
    expect(t.aReceber.toNumber()).toBe(130);
    expect(t.ticketMedio.toNumber()).toBe(126.67);
    expect(Object.fromEntries(Object.entries(t.custosPorTipo).map(([k, v]) => [k, v.toNumber()]))).toEqual({
      INGREDIENTES: 100,
      EMBALAGEM: 10,
      TRANSPORTE: 20,
      TAXA_PAGAMENTO: 2,
    });
  });

  it('período sem pedidos', () => {
    const t = totaisDoPeriodo([]);
    expect(t.faturamento.toNumber()).toBe(0);
    expect(t.margem).toBeNull();
    expect(t.ticketMedio.toNumber()).toBe(0);
  });
});
