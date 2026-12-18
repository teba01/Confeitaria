import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ErroValidacao } from '../../comum/erros/erros';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { resultadoDoPedido, totaisDoPeriodo } from './calculos-relatorio';

/** Limite de pedidos por relatório (o plano gratuito tem pouca memória). */
const MAXIMO_PEDIDOS = 2000;

/**
 * Relatório de vendas e lucro por período.
 *
 * O dia de referência de cada pedido é a DATA DE ENTREGA (quando a venda
 * acontece de fato); pedidos sem data de entrega entram pela data de criação.
 * Finalizados usam o resultado congelado; os demais, a prévia com os custos
 * lançados até agora (marcados como "prévia").
 */
@Injectable()
export class RelatoriosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * @param de - 'AAAA-MM-DD' (inclusive)
   * @param ate - 'AAAA-MM-DD' (inclusive)
   * @throws ErroValidacao se o período for invertido ou maior que 1 ano
   */
  async vendas(de: string, ate: string) {
    const inicio = new Date(`${de}T00:00:00Z`);
    const fim = new Date(`${ate}T00:00:00Z`);
    if (fim < inicio) throw new ErroValidacao('A data final deve ser depois da inicial.');
    if (fim.getTime() - inicio.getTime() > 366 * 86_400_000) throw new ErroValidacao('Escolha um período de até 1 ano.');

    // Pedidos sem data de entrega: pela data de criação, no fuso de Brasília (-03:00).
    const criadoDe = new Date(`${de}T00:00:00-03:00`);
    const criadoAte = new Date(new Date(`${ate}T00:00:00-03:00`).getTime() + 86_400_000);
    const where: Prisma.PedidoWhereInput = {
      OR: [
        { entrega_data: { gte: inicio, lte: fim } },
        { entrega_data: null, criado_em: { gte: criadoDe, lt: criadoAte } },
      ],
    };

    const pedidos = await this.prisma.pedido.findMany({
      where,
      take: MAXIMO_PEDIDOS,
      orderBy: [{ entrega_data: { sort: 'asc', nulls: 'last' } }, { entrega_horario: { sort: 'asc', nulls: 'last' } }],
      include: {
        cliente: { select: { nome: true } },
        custos: { select: { tipo: true, valor: true } },
        transportes: { select: { valor: true } },
        pagamentos: { select: { status: true, valor: true, taxa: true } },
      },
    });

    return {
      periodo: { de, ate },
      totais: totaisDoPeriodo(pedidos),
      pedidos: pedidos.map((p) => {
        const r = resultadoDoPedido(p);
        return {
          id: p.id,
          numero: p.numero,
          data: (p.entrega_data ?? p.criado_em).toISOString(),
          cliente: p.cliente.nome,
          status: p.status,
          statusPagamento: p.status_pagamento,
          total: p.total,
          recebido: r.recebido,
          custo: r.custo,
          lucro: r.lucro,
          margem: !r.lucro || p.total.isZero() ? null : r.lucro.div(p.total).mul(100).toDecimalPlaces(1).toNumber(),
          congelado: r.congelado,
        };
      }),
      limiteAtingido: pedidos.length === MAXIMO_PEDIDOS,
    };
  }
}
