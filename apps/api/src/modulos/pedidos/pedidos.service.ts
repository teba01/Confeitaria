import { Injectable } from '@nestjs/common';
import {
  OrigemMovimentacao,
  PerfilUsuario,
  Prisma,
  StatusPagamento,
  StatusPedido,
  TipoCustoPedido,
  TipoMovimentacao,
} from '@prisma/client';
import { ErroNaoEncontrado, ErroPermissao, ErroRegraNegocio } from '../../comum/erros/erros';
import { calcularPaginacao } from '../../comum/listagem/listagem';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { UsuarioAutenticado } from '../auth/decorators';
import { MovimentacaoService, OPCOES_TRANSACAO, Transacao, travarIngrediente } from '../estoque/movimentacao.service';
import { consumoParaPedido } from '../fichas/calculos-ficha';
import {
  AtualizarEntregaDto,
  AvancarPedidoDto,
  CancelarPedidoDto,
  ListarPedidosDto,
  RegistrarCustoDto,
  RegistrarPagamentoDto,
  RegistrarTransporteDto,
} from './dto/pedido.dto';
import {
  consumoTotalOrdenado,
  CUSTO_FICHA_PARA_PEDIDO,
  pedidoEmAberto,
  perfilPodeLevarPara,
  PROXIMOS_STATUS,
  resultadoPedido,
  statusPagamento,
  transicaoPermitida,
} from './regras-pedido';

const D = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);

/** Custos gerados automaticamente na produção (não podem ser apagados à mão). */
const ORIGEM_PRODUCAO = 'PRODUCAO';

const NOME_STATUS: Record<StatusPedido, string> = {
  AGUARDANDO_PRODUCAO: 'Aguardando produção',
  EM_PRODUCAO: 'Em produção',
  PRONTO: 'Pronto',
  SAIU_PARA_ENTREGA: 'Saiu para entrega',
  ENTREGUE: 'Entregue',
  FINALIZADO: 'Finalizado',
  CANCELADO: 'Cancelado',
};

const DETALHE = {
  cliente: { select: { id: true, nome: true, whatsapp: true, telefone: true, endereco: true } },
  orcamento: { select: { id: true, numero: true, forma_pagamento: true } },
  itens: {
    orderBy: { criado_em: 'asc' },
    include: {
      variacao: { select: { id: true, nome: true, produto: { select: { id: true, nome: true, unidade_venda: true, imagem: { select: { atualizado_em: true } } } } } },
      personalizacoes: { orderBy: { criado_em: 'asc' } },
    },
  },
  pagamentos: { orderBy: { data_pagamento: 'asc' } },
  transportes: { orderBy: { data: 'asc' } },
  custos: { orderBy: { criado_em: 'asc' } },
  historico: { orderBy: { data: 'asc' }, include: { usuario: { select: { nome: true } } } },
} satisfies Prisma.PedidoInclude;

type PedidoDetalhe = Prisma.PedidoGetPayload<{ include: typeof DETALHE }>;

/**
 * Pedidos (Seções 22 a 32 dos requisitos).
 *
 * Ciclo de vida:
 *   orçamento aprovado → AGUARDANDO_PRODUÇÃO
 *   → EM_PRODUÇÃO   baixa o estoque pela ficha técnica e lança o custo dos ingredientes
 *   → PRONTO → SAIU_PARA_ENTREGA (ou direto ENTREGUE, se o cliente retira) → ENTREGUE
 *   → FINALIZADO    congela custo, lucro e margem (trigger no banco impede mudar depois)
 *   CANCELADO a qualquer momento antes de finalizar; se a produção já tinha começado,
 *   o que foi consumido é registrado como PERDA (Decisão 6).
 *
 * Toda mudança de status fica no histórico do pedido (só inserção).
 */
@Injectable()
export class PedidosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly movimentacoes: MovimentacaoService,
  ) {}

  /**
   * Lista pedidos ordenados por data e horário de entrega (Seção 24);
   * pedidos sem data de entrega ficam no fim.
   */
  async listar(parametros: ListarPedidosDto, usuario: UsuarioAutenticado) {
    const { pagina, limite, skip, take } = calcularPaginacao(parametros);
    const situacao = parametros.situacao ?? 'ABERTOS';
    const where: Prisma.PedidoWhereInput = {
      ...(situacao === 'ABERTOS' && { status: { notIn: [StatusPedido.FINALIZADO, StatusPedido.CANCELADO] } }),
      ...(situacao !== 'ABERTOS' && situacao !== 'TODOS' && { status: situacao }),
      ...((parametros.de || parametros.ate) && {
        entrega_data: {
          ...(parametros.de && { gte: new Date(`${parametros.de}T00:00:00Z`) }),
          ...(parametros.ate && { lte: new Date(`${parametros.ate}T00:00:00Z`) }),
        },
      }),
      ...(parametros.busca && {
        OR: [
          { numero: { contains: parametros.busca, mode: 'insensitive' } },
          { cliente: { nome: { contains: parametros.busca, mode: 'insensitive' } } },
        ],
      }),
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.pedido.findMany({
        where,
        orderBy: [{ entrega_data: { sort: 'asc', nulls: 'last' } }, { entrega_horario: { sort: 'asc', nulls: 'last' } }, { criado_em: 'asc' }],
        skip,
        take,
        include: {
          cliente: { select: { id: true, nome: true, whatsapp: true, telefone: true } },
          itens: { select: { quantidade: true, variacao: { select: { nome: true, produto: { select: { nome: true } } } } }, orderBy: { criado_em: 'asc' } },
        },
      }),
      this.prisma.pedido.count({ where }),
    ]);
    return { itens: itens.map((p) => this.semCustosSeNaoAdmin(p, usuario)), total, pagina, limite };
  }

  /**
   * Pedido completo. Para o administrador, inclui o resultado (custo, lucro,
   * margem): congelado se finalizado, ou a prévia com os custos lançados até agora.
   * @throws ErroNaoEncontrado se não existir
   */
  async buscarPorId(id: string, usuario: UsuarioAutenticado) {
    const pedido = await this.prisma.pedido.findUnique({ where: { id }, include: DETALHE });
    if (!pedido) throw new ErroNaoEncontrado('Pedido não encontrado.');
    const completo = {
      ...pedido,
      proximosStatus: PROXIMOS_STATUS[pedido.status].filter((s) => perfilPodeLevarPara(usuario.perfil, s)),
      valorPago: this.somaPaga(pedido),
      resultado: this.resultado(pedido),
    };
    return this.semCustosSeNaoAdmin(completo, usuario);
  }

  /**
   * Muda o status para o próximo passo do fluxo.
   * - EM_PRODUÇÃO: baixa o estoque pela ficha técnica (Seção 26);
   * - FINALIZADO: congela custo, lucro e margem (Seção 28).
   *
   * @throws ErroPermissao se o perfil não pode levar o pedido para esse status
   * @throws ErroRegraNegocio se o passo não segue o fluxo
   */
  async avancar(id: string, dados: AvancarPedidoDto, usuario: UsuarioAutenticado) {
    if (!perfilPodeLevarPara(usuario.perfil, dados.para)) {
      throw new ErroPermissao(`Seu perfil não pode mudar o pedido para "${NOME_STATUS[dados.para]}".`);
    }
    const avisos = await this.prisma.$transaction(async (tx) => {
      const pedido = await this.travar(tx, id);
      if (!transicaoPermitida(pedido.status, dados.para)) {
        throw new ErroRegraNegocio(`O pedido ${pedido.numero} está "${NOME_STATUS[pedido.status]}" e não pode ir para "${NOME_STATUS[dados.para]}".`);
      }
      let avisosProducao: string[] = [];
      if (dados.para === StatusPedido.EM_PRODUCAO) avisosProducao = await this.iniciarProducao(tx, pedido, usuario.id);
      if (dados.para === StatusPedido.FINALIZADO) await this.finalizar(tx, pedido.id, pedido.total);
      else await tx.pedido.update({ where: { id }, data: { status: dados.para } });
      await this.registrarHistorico(tx, id, pedido.status, dados.para, usuario.id, dados.observacao);
      return avisosProducao;
    }, OPCOES_TRANSACAO);
    return { avisos, pedido: await this.buscarPorId(id, usuario) };
  }

  /**
   * Cancela o pedido (antes de finalizar), com motivo.
   * Se a produção já tinha começado, cada consumo do pedido vira uma PERDA
   * com o custo do momento (Decisão 6). O estoque não volta: o ingrediente já foi usado.
   * @throws ErroRegraNegocio se o pedido já foi finalizado ou cancelado
   */
  async cancelar(id: string, dados: CancelarPedidoDto, usuario: UsuarioAutenticado) {
    const perdas = await this.prisma.$transaction(async (tx) => {
      const pedido = await this.travar(tx, id);
      if (!pedidoEmAberto(pedido.status)) {
        throw new ErroRegraNegocio(`O pedido ${pedido.numero} já está "${NOME_STATUS[pedido.status]}" e não pode ser cancelado.`);
      }
      let registradas = 0;
      if (pedido.data_inicio_producao) {
        const consumos = await tx.movimentacaoEstoque.findMany({
          where: { origem_tipo: OrigemMovimentacao.PEDIDO, origem_id: id, tipo: TipoMovimentacao.CONSUMO },
        });
        for (const mov of consumos) {
          const quantidade = mov.quantidade.abs();
          await tx.perdaEstoque.create({
            data: {
              id_ingrediente: mov.id_ingrediente,
              quantidade,
              motivo: `Pedido ${pedido.numero} cancelado depois de começar a produção: ${dados.motivo}`.slice(0, 300),
              data: new Date(),
              id_usuario: usuario.id,
              custo_perda: quantidade.mul(mov.custo_unitario).toDecimalPlaces(2),
              id_movimentacao: mov.id,
            },
          });
          registradas++;
        }
      }
      await tx.pedido.update({
        where: { id },
        data: { status: StatusPedido.CANCELADO, motivo_cancelamento: dados.motivo, data_cancelamento: new Date() },
      });
      await this.registrarHistorico(tx, id, pedido.status, StatusPedido.CANCELADO, usuario.id, dados.motivo);
      return registradas;
    }, OPCOES_TRANSACAO);
    return { perdasRegistradas: perdas, pedido: await this.buscarPorId(id, usuario) };
  }

  /** Muda data, horário, endereço e observações da entrega (pedido em aberto). */
  async atualizarEntrega(id: string, dados: AtualizarEntregaDto, usuario: UsuarioAutenticado) {
    const pedido = await this.exigirEmAberto(id);
    await this.prisma.pedido.update({
      where: { id: pedido.id },
      data: {
        ...(dados.entregaData !== undefined && { entrega_data: dados.entregaData ? new Date(`${dados.entregaData}T00:00:00Z`) : null }),
        ...(dados.entregaHorario !== undefined && { entrega_horario: dados.entregaHorario || null }),
        ...(dados.entregaEndereco !== undefined && { entrega_endereco: dados.entregaEndereco || null }),
        ...(dados.entregaObservacoes !== undefined && { entrega_observacoes: dados.entregaObservacoes || null }),
        ...(dados.observacoes !== undefined && { observacoes: dados.observacoes || null }),
      },
    });
    return this.buscarPorId(id, usuario);
  }

  /**
   * Registra um pagamento recebido e atualiza a situação (pendente/parcial/pago).
   * @throws ErroRegraNegocio se o pedido foi cancelado ou o valor passa do que falta pagar
   */
  async registrarPagamento(id: string, dados: RegistrarPagamentoDto, usuario: UsuarioAutenticado) {
    await this.prisma.$transaction(async (tx) => {
      const pedido = await this.travar(tx, id);
      if (pedido.status === StatusPedido.CANCELADO) throw new ErroRegraNegocio('Pedido cancelado não recebe pagamento.');
      const pagos = await tx.pagamento.findMany({ where: { id_pedido: id, status: StatusPagamento.PAGO }, select: { valor: true } });
      const jaPago = pagos.reduce((s, p) => s.add(p.valor), D(0));
      const falta = pedido.total.sub(jaPago);
      if (D(dados.valor).gt(falta)) {
        throw new ErroRegraNegocio(
          falta.lte(0) ? 'Este pedido já está todo pago.' : `O valor passa do que falta pagar (R$ ${falta.toFixed(2).replace('.', ',')}).`,
        );
      }
      await tx.pagamento.create({
        data: {
          id_pedido: id,
          forma: dados.forma,
          valor: dados.valor,
          taxa: dados.taxa ?? 0,
          data_pagamento: dados.data ?? new Date(),
          status: StatusPagamento.PAGO,
          observacoes: dados.observacoes || null,
        },
      });
      await tx.pedido.update({ where: { id }, data: { status_pagamento: statusPagamento(pedido.total, [...pagos.map((p) => p.valor), dados.valor]) } });
    }, OPCOES_TRANSACAO);
    return this.buscarPorId(id, usuario);
  }

  /** Estorna um pagamento (devolução): ele deixa de contar como pago. Nada é apagado. */
  async estornarPagamento(id: string, idPagamento: string, usuario: UsuarioAutenticado) {
    await this.prisma.$transaction(async (tx) => {
      const pedido = await this.travar(tx, id);
      const pagamento = await tx.pagamento.findFirst({ where: { id: idPagamento, id_pedido: id } });
      if (!pagamento) throw new ErroNaoEncontrado('Pagamento não encontrado neste pedido.');
      if (pagamento.status !== StatusPagamento.PAGO) throw new ErroRegraNegocio('Este pagamento já foi estornado.');
      await tx.pagamento.update({ where: { id: idPagamento }, data: { status: StatusPagamento.ESTORNADO } });
      const pagos = await tx.pagamento.findMany({ where: { id_pedido: id, status: StatusPagamento.PAGO }, select: { valor: true } });
      await tx.pedido.update({ where: { id }, data: { status_pagamento: statusPagamento(pedido.total, pagos.map((p) => p.valor)) } });
    }, OPCOES_TRANSACAO);
    return this.buscarPorId(id, usuario);
  }

  /** Lança um custo de transporte no pedido (Seção 23). */
  async adicionarTransporte(id: string, dados: RegistrarTransporteDto, usuario: UsuarioAutenticado) {
    await this.exigirEmAberto(id);
    await this.prisma.transporte.create({
      data: { id_pedido: id, tipo: dados.tipo, valor: dados.valor, data: dados.data ?? new Date(), observacoes: dados.observacoes || null },
    });
    return this.buscarPorId(id, usuario);
  }

  /** Remove um transporte lançado por engano (só com o pedido em aberto). */
  async removerTransporte(id: string, idTransporte: string, usuario: UsuarioAutenticado) {
    await this.exigirEmAberto(id);
    const r = await this.prisma.transporte.deleteMany({ where: { id: idTransporte, id_pedido: id } });
    if (r.count === 0) throw new ErroNaoEncontrado('Transporte não encontrado neste pedido.');
    return this.buscarPorId(id, usuario);
  }

  /** Lança outro custo no pedido (Seção 27): embalagem extra, material, outros. */
  async adicionarCusto(id: string, dados: RegistrarCustoDto, usuario: UsuarioAutenticado) {
    await this.exigirEmAberto(id);
    await this.prisma.custoPedido.create({ data: { id_pedido: id, tipo: dados.tipo, descricao: dados.descricao, valor: dados.valor } });
    return this.buscarPorId(id, usuario);
  }

  /**
   * Remove um custo lançado à mão. Os custos que a produção lançou
   * (ingredientes da ficha) não podem ser removidos.
   */
  async removerCusto(id: string, idCusto: string, usuario: UsuarioAutenticado) {
    await this.exigirEmAberto(id);
    const custo = await this.prisma.custoPedido.findFirst({ where: { id: idCusto, id_pedido: id } });
    if (!custo) throw new ErroNaoEncontrado('Custo não encontrado neste pedido.');
    if (custo.origem_tipo === ORIGEM_PRODUCAO) throw new ErroRegraNegocio('Este custo veio da produção (ficha técnica) e não pode ser removido.');
    await this.prisma.custoPedido.delete({ where: { id: idCusto } });
    return this.buscarPorId(id, usuario);
  }

  /** Registra o pedido recém-criado na aprovação do orçamento (chamado pelo módulo de orçamentos). */
  async registrarCriacao(tx: Transacao, idPedido: string, idUsuario: string, numeroOrcamento: string) {
    await this.registrarHistorico(tx, idPedido, null, StatusPedido.AGUARDANDO_PRODUCAO, idUsuario, `Orçamento ${numeroOrcamento} aprovado`);
  }

  // ---------------------------------------------------------------------------
  // Produção e finalização
  // ---------------------------------------------------------------------------

  /**
   * Começa a produção (Seção 26): para cada item, lê a ficha técnica ativa,
   * calcula o consumo (quantidade na ficha × quantidade pedida ÷ rendimento),
   * baixa o estoque e lança os custos do pedido (ingredientes + custos diretos da ficha).
   *
   * Item sem ficha técnica não baixa estoque nem gera custo: a produção segue,
   * com aviso, para não travar a confeitaria enquanto as fichas são cadastradas.
   *
   * @returns avisos para mostrar (itens sem ficha, estoque negativo ou abaixo do mínimo)
   */
  private async iniciarProducao(tx: Transacao, pedido: { id: string; numero: string }, idUsuario: string): Promise<string[]> {
    const itens = await tx.pedidoItem.findMany({
      where: { id_pedido: pedido.id },
      include: {
        variacao: {
          select: {
            nome: true,
            produto: { select: { nome: true } },
            fichas: { where: { ativa: true }, include: { itens: true, custos: true } },
          },
        },
      },
    });

    const avisos: string[] = [];
    const consumos: { idItem: string; idIngrediente: string; quantidade: Prisma.Decimal }[] = [];
    for (const item of itens) {
      const ficha = item.variacao.fichas[0];
      if (!ficha) {
        avisos.push(`${item.variacao.produto.nome} · ${item.variacao.nome} não tem ficha técnica: o estoque não foi baixado e o custo dos ingredientes não entra no pedido.`);
        continue;
      }
      for (const fi of ficha.itens) {
        consumos.push({ idItem: item.id, idIngrediente: fi.id_ingrediente, quantidade: consumoParaPedido(fi.quantidade, item.quantidade, ficha.rendimento) });
      }
    }

    // Trava todos os ingredientes em ordem fixa antes de mexer (evita deadlock entre produções).
    const porIngrediente = consumoTotalOrdenado(consumos);
    for (const c of porIngrediente) await travarIngrediente(tx, c.idIngrediente);

    const custoUnitario = new Map<string, Prisma.Decimal>();
    for (const c of porIngrediente) {
      const r = await this.movimentacoes.registrar(tx, {
        idIngrediente: c.idIngrediente,
        tipo: TipoMovimentacao.CONSUMO,
        quantidade: c.quantidade.neg(),
        origemTipo: OrigemMovimentacao.PEDIDO,
        origemId: pedido.id,
        idUsuario,
        observacoes: `Produção do pedido ${pedido.numero}`,
      });
      custoUnitario.set(c.idIngrediente, r.custoUnitario);
      if (r.saldoNegativo || r.abaixoDoMinimo) {
        const ing = await tx.ingrediente.findUnique({ where: { id: c.idIngrediente }, select: { nome: true } });
        avisos.push(r.saldoNegativo ? `${ing?.nome}: o estoque ficou negativo. Registre a compra.` : `${ing?.nome}: abaixo do estoque mínimo.`);
      }
    }

    // Custos do pedido, item a item, e custo unitário do item (base da comparação de lucro).
    for (const item of itens) {
      const ficha = item.variacao.fichas[0];
      if (!ficha) continue;
      const nome = `${item.variacao.produto.nome} · ${item.variacao.nome} × ${item.quantidade.toString()}`;
      const custoIngredientes = consumos
        .filter((c) => c.idItem === item.id)
        .reduce((s, c) => s.add(c.quantidade.mul(custoUnitario.get(c.idIngrediente) ?? 0)), D(0))
        .toDecimalPlaces(2);
      const lancamentos: Prisma.CustoPedidoCreateManyInput[] = [
        { id_pedido: pedido.id, tipo: TipoCustoPedido.INGREDIENTES, descricao: `Ingredientes — ${nome}`, valor: custoIngredientes, origem_tipo: ORIGEM_PRODUCAO, origem_id: item.id },
      ];
      let custoDireto = D(0);
      for (const c of ficha.custos) {
        const valor = c.valor.mul(item.quantidade).div(ficha.rendimento).toDecimalPlaces(2);
        custoDireto = custoDireto.add(valor);
        lancamentos.push({ id_pedido: pedido.id, tipo: CUSTO_FICHA_PARA_PEDIDO[c.tipo], descricao: `${c.descricao} — ${nome}`, valor, origem_tipo: ORIGEM_PRODUCAO, origem_id: item.id });
      }
      await tx.custoPedido.createMany({ data: lancamentos });
      await tx.pedidoItem.update({
        where: { id: item.id },
        data: { custo_unitario_congelado: custoIngredientes.add(custoDireto).div(item.quantidade).toDecimalPlaces(6) },
      });
    }

    await tx.pedido.update({ where: { id: pedido.id }, data: { data_inicio_producao: new Date() } });
    return avisos;
  }

  /**
   * Finaliza e congela o resultado (Seções 28 a 30):
   * CUSTO = custos lançados (produção, embalagem, outros) + transportes + taxas dos pagamentos.
   * Depois disso, o trigger do banco impede mudar custo, lucro, margem, valores e status.
   */
  private async finalizar(tx: Transacao, id: string, total: Prisma.Decimal) {
    const [custos, transportes, pagamentos] = await Promise.all([
      tx.custoPedido.findMany({ where: { id_pedido: id }, select: { valor: true } }),
      tx.transporte.findMany({ where: { id_pedido: id }, select: { valor: true } }),
      tx.pagamento.findMany({ where: { id_pedido: id, status: StatusPagamento.PAGO }, select: { taxa: true } }),
    ]);
    const r = resultadoPedido(total, [...custos.map((c) => c.valor), ...transportes.map((t) => t.valor), ...pagamentos.map((p) => p.taxa)]);
    await tx.pedido.update({
      where: { id },
      data: {
        status: StatusPedido.FINALIZADO,
        data_finalizacao: new Date(),
        custo_total_congelado: r.custo,
        lucro_congelado: r.lucro,
        margem_congelada: r.margem,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Apoio
  // ---------------------------------------------------------------------------

  /** Resultado do pedido: congelado (finalizado) ou prévia com o que foi lançado até agora. */
  private resultado(p: PedidoDetalhe) {
    if (p.data_finalizacao) {
      return { congelado: true, custo: p.custo_total_congelado, lucro: p.lucro_congelado, margem: p.margem_congelada?.toNumber() ?? null };
    }
    const taxas = p.pagamentos.filter((x) => x.status === StatusPagamento.PAGO).map((x) => x.taxa);
    const r = resultadoPedido(p.total, [...p.custos.map((c) => c.valor), ...p.transportes.map((t) => t.valor), ...taxas]);
    return { congelado: false, custo: r.custo, lucro: r.lucro, margem: r.margem?.toNumber() ?? null };
  }

  private somaPaga(p: { pagamentos: { status: StatusPagamento; valor: Prisma.Decimal }[] }) {
    return p.pagamentos.filter((x) => x.status === StatusPagamento.PAGO).reduce((s, x) => s.add(x.valor), D(0));
  }

  /** Quem não é administrador não vê custos, lucro nem margem. */
  private semCustosSeNaoAdmin<T extends object>(pedido: T, usuario: UsuarioAutenticado): T {
    if (usuario.perfil === PerfilUsuario.ADMINISTRADOR) return pedido;
    const copia = { ...pedido } as Record<string, unknown>;
    for (const campo of ['custos', 'transportes', 'resultado', 'custo_total_congelado', 'lucro_congelado', 'margem_congelada']) delete copia[campo];
    if (Array.isArray(copia.itens)) copia.itens = (copia.itens as Record<string, unknown>[]).map(({ custo_unitario_congelado: _, ...resto }) => resto);
    if (Array.isArray(copia.pagamentos)) copia.pagamentos = (copia.pagamentos as Record<string, unknown>[]).map(({ taxa: _, ...resto }) => resto);
    return copia as T;
  }

  /** Trava a linha do pedido até o fim da transação (dois cliques não fazem a mesma coisa duas vezes). */
  private async travar(tx: Transacao, id: string) {
    await tx.$queryRaw`SELECT id FROM pedido WHERE id = ${id}::uuid FOR UPDATE`;
    const pedido = await tx.pedido.findUnique({ where: { id } });
    if (!pedido) throw new ErroNaoEncontrado('Pedido não encontrado.');
    return pedido;
  }

  /** @throws ErroRegraNegocio se o pedido já foi finalizado ou cancelado */
  private async exigirEmAberto(id: string) {
    const pedido = await this.prisma.pedido.findUnique({ where: { id }, select: { id: true, numero: true, status: true } });
    if (!pedido) throw new ErroNaoEncontrado('Pedido não encontrado.');
    if (!pedidoEmAberto(pedido.status)) {
      throw new ErroRegraNegocio(`O pedido ${pedido.numero} está "${NOME_STATUS[pedido.status]}" e não pode mais ser alterado.`);
    }
    return pedido;
  }

  private async registrarHistorico(tx: Transacao, idPedido: string, de: StatusPedido | null, para: StatusPedido, idUsuario: string, observacao?: string) {
    await tx.pedidoHistorico.create({ data: { id_pedido: idPedido, status_de: de, status_para: para, id_usuario: idUsuario, observacao: observacao || null } });
  }
}
