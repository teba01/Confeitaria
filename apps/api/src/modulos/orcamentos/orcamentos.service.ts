import { Injectable } from '@nestjs/common';
import { Prisma, StatusCadastro, StatusOrcamento } from '@prisma/client';
import { ErroNaoEncontrado, ErroRegraNegocio } from '../../comum/erros/erros';
import { calcularPaginacao } from '../../comum/listagem/listagem';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { OPCOES_TRANSACAO, Transacao } from '../estoque/movimentacao.service';
import { PedidosService } from '../pedidos/pedidos.service';
import { calcularItem, calcularTotais, formatarNumero, situacaoDoOrcamento } from './calculos-orcamento';
import {
  CancelarOrcamentoDto,
  CriarOrcamentoDto,
  ItemOrcamentoDto,
  ListarOrcamentosDto,
  ReutilizarOrcamentoDto,
} from './dto/orcamento.dto';

/** O que é carregado junto com o orçamento para a tela de detalhe e o PDF. */
const DETALHE = {
  cliente: true,
  usuario: { select: { nome: true } },
  itens: {
    orderBy: { criado_em: 'asc' },
    include: {
      variacao: { select: { id: true, nome: true, status: true, produto: { select: { id: true, codigo: true, nome: true, unidade_venda: true, status: true, imagem: { select: { atualizado_em: true } } } } } },
      personalizacoes: { orderBy: { criado_em: 'asc' } },
    },
  },
  auditoria: { include: { usuario: { select: { nome: true } } } },
  pedido: { select: { id: true, numero: true, status: true } },
  orcamento_origem: { select: { id: true, numero: true } },
  reutilizacoes: { select: { id: true, numero: true }, orderBy: { criado_em: 'asc' } },
} satisfies Prisma.OrcamentoInclude;

type OrcamentoDetalhe = Prisma.OrcamentoGetPayload<{ include: typeof DETALHE }>;

/** Condições comuns que vão do pedido de criação para as colunas do orçamento. */
type Condicoes = Pick<
  CriarOrcamentoDto,
  'descontoTipo' | 'descontoValor' | 'entregaData' | 'entregaHorario' | 'entregaEndereco' | 'entregaValor' | 'entregaObservacoes' | 'formaPagamento' | 'observacoes'
>;

/**
 * Orçamentos (Seções 13 a 21 e 33 dos requisitos).
 *
 * Regras principais:
 * - O preço de cada item vem do cadastro da variação no momento do orçamento
 *   e fica gravado; mudar o preço do produto depois não altera orçamentos já feitos;
 * - Criar orçamento NÃO mexe no estoque (Seção 13);
 * - VENCIDO é calculado pela data/hora de validade (Seção 14), nunca gravado;
 * - Só orçamento válido é aprovado; a aprovação cria o pedido PED-xxxxxx (Seção 15);
 * - Cancelar grava auditoria imutável e não apaga nada (Seções 16 e 17);
 * - Vencido pode ser reutilizado com os preços de hoje (Seções 18 e 19).
 */
@Injectable()
export class OrcamentosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pedidos: PedidosService,
  ) {}

  /**
   * Lista orçamentos por situação, mais recentes primeiro.
   * A busca procura no número e no nome do cliente.
   */
  async listar(parametros: ListarOrcamentosDto) {
    const { pagina, limite, skip, take } = calcularPaginacao(parametros);
    const agora = new Date();
    const where: Prisma.OrcamentoWhereInput = {
      ...this.filtroSituacao(parametros.situacao ?? 'ATIVOS', agora),
      ...(parametros.idCliente && { id_cliente: parametros.idCliente }),
      ...(parametros.busca && {
        OR: [
          { numero: { contains: parametros.busca, mode: 'insensitive' } },
          { cliente: { nome: { contains: parametros.busca, mode: 'insensitive' } } },
        ],
      }),
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.orcamento.findMany({
        where,
        orderBy: { data_criacao: 'desc' },
        skip,
        take,
        include: {
          cliente: { select: { id: true, nome: true, whatsapp: true, telefone: true } },
          pedido: { select: { id: true, numero: true } },
          _count: { select: { itens: true } },
        },
      }),
      this.prisma.orcamento.count({ where }),
    ]);
    return {
      itens: itens.map((o) => ({ ...o, situacao: situacaoDoOrcamento(o.status, o.data_validade, agora) })),
      total,
      pagina,
      limite,
    };
  }

  /**
   * Busca um orçamento completo (itens, personalizações, cliente, auditoria).
   * @throws ErroNaoEncontrado se não existir
   */
  async buscarPorId(id: string) {
    const orcamento = await this.prisma.orcamento.findUnique({ where: { id }, include: DETALHE });
    if (!orcamento) throw new ErroNaoEncontrado('Orçamento não encontrado.');
    return this.comCalculos(orcamento);
  }

  /**
   * Cria um orçamento com número ORC-xxxxxx (Seção 13).
   * @throws ErroRegraNegocio se o cliente ou algum produto estiver inativo, ou o desconto for inválido
   */
  async criar(dados: CriarOrcamentoDto, idUsuario: string) {
    const id = await this.prisma.$transaction(async (tx) => {
      await this.exigirClienteAtivo(tx, dados.idCliente);
      const montado = await this.montarItens(tx, dados.itens);
      const numero = await this.proximoNumero(tx, 'ORC');
      const criado = await tx.orcamento.create({
        data: {
          numero,
          id_cliente: dados.idCliente,
          id_usuario: idUsuario,
          data_validade: dados.dataValidade,
          ...this.colunasCondicoes(dados, montado.totaisItens),
          itens: { create: montado.itens },
        },
      });
      return criado.id;
    }, OPCOES_TRANSACAO);
    return this.buscarPorId(id);
  }

  /**
   * Altera um orçamento que ainda aguarda aprovação e está dentro da validade.
   * Os itens são substituídos e os preços relidos do cadastro.
   * @throws ErroRegraNegocio se já foi aprovado, cancelado ou venceu
   */
  async atualizar(id: string, dados: CriarOrcamentoDto) {
    await this.prisma.$transaction(async (tx) => {
      const atual = await this.travar(tx, id);
      this.exigirAguardandoValido(atual, 'alterado');
      await this.exigirClienteAtivo(tx, dados.idCliente);
      const montado = await this.montarItens(tx, dados.itens);

      const idsItens = (await tx.orcamentoItem.findMany({ where: { id_orcamento: id }, select: { id: true } })).map((i) => i.id);
      await tx.orcamentoItemPersonalizacao.deleteMany({ where: { id_item: { in: idsItens } } });
      await tx.orcamentoItem.deleteMany({ where: { id_orcamento: id } });

      await tx.orcamento.update({
        where: { id },
        data: {
          id_cliente: dados.idCliente,
          data_validade: dados.dataValidade,
          ...this.colunasCondicoes(dados, montado.totaisItens),
          itens: { create: montado.itens },
        },
      });
    }, OPCOES_TRANSACAO);
    return this.buscarPorId(id);
  }

  /**
   * Aprova o orçamento e cria o pedido (Seção 15: ORC-000125 → PED-000087).
   *
   * O pedido copia itens, personalizações, desconto, entrega e totais.
   * A aprovação NÃO baixa estoque: a baixa acontece quando a produção começa (Seção 26).
   *
   * @throws ErroRegraNegocio se o orçamento não estiver aguardando ou já tiver vencido
   */
  async aprovar(id: string, idUsuario: string) {
    const pedido = await this.prisma.$transaction(async (tx) => {
      const orcamento = await this.travar(tx, id);
      this.exigirAguardandoValido(orcamento, 'aprovado');

      const itens = await tx.orcamentoItem.findMany({
        where: { id_orcamento: id },
        include: { personalizacoes: true },
        orderBy: { criado_em: 'asc' },
      });
      const numero = await this.proximoNumero(tx, 'PED');
      const criado = await tx.pedido.create({
        data: {
          numero,
          id_orcamento: id,
          id_cliente: orcamento.id_cliente,
          subtotal: orcamento.subtotal,
          desconto_tipo: orcamento.desconto_tipo,
          desconto_valor: orcamento.desconto_valor,
          entrega_data: orcamento.entrega_data,
          entrega_horario: orcamento.entrega_horario,
          entrega_endereco: orcamento.entrega_endereco,
          entrega_valor: orcamento.entrega_valor,
          entrega_observacoes: orcamento.entrega_observacoes,
          total: orcamento.total,
          observacoes: orcamento.observacoes,
          itens: {
            create: itens.map((item) => ({
              id_variacao: item.id_variacao,
              quantidade: item.quantidade,
              preco_unitario: item.preco_unitario,
              valor_personalizacoes: item.valor_personalizacoes,
              total_item: item.total_item,
              personalizacoes: {
                create: item.personalizacoes.map((p) => ({ tipo: p.tipo, descricao: p.descricao, valor_adicional: p.valor_adicional })),
              },
            })),
          },
        },
        select: { id: true, numero: true },
      });
      await tx.orcamento.update({ where: { id }, data: { status: StatusOrcamento.APROVADO } });
      await this.pedidos.registrarCriacao(tx, criado.id, idUsuario, orcamento.numero);
      return criado;
    }, OPCOES_TRANSACAO);
    return { pedido, orcamento: await this.buscarPorId(id) };
  }

  /**
   * Cancela um orçamento que aguarda aprovação (Seções 16 e 17).
   * Grava a auditoria (protegida por trigger contra alteração e exclusão).
   * @throws ErroRegraNegocio se já foi aprovado, cancelado ou venceu
   */
  async cancelar(id: string, dados: CancelarOrcamentoDto, idUsuario: string) {
    await this.prisma.$transaction(async (tx) => {
      const orcamento = await this.travar(tx, id);
      this.exigirAguardandoValido(orcamento, 'cancelado');
      await tx.orcamento.update({ where: { id }, data: { status: StatusOrcamento.CANCELADO } });
      await tx.auditoriaCancelamentoOrcamento.create({
        data: {
          id_orcamento: id,
          numero_orcamento: orcamento.numero,
          id_cliente: orcamento.id_cliente,
          id_usuario: idUsuario,
          motivo_cancelamento: dados.motivo,
          valor_total: orcamento.total,
          data_criacao_orcamento: orcamento.data_criacao,
          data_validade: orcamento.data_validade,
        },
      });
    }, OPCOES_TRANSACAO);
    return this.buscarPorId(id);
  }

  /**
   * Reutiliza um orçamento vencido (Seções 18 e 19).
   *
   * Cria um orçamento novo (novo número, nova data, nova validade) só com os
   * itens escolhidos, com os PREÇOS DE HOJE — nada de copiar os valores antigos.
   * Personalizações, desconto, endereço e valor da entrega são reaproveitados;
   * data e horário da entrega ficam em branco (a data antiga já passou).
   * O orçamento antigo continua no histórico, ligado ao novo.
   *
   * @throws ErroRegraNegocio se o orçamento não estiver vencido ou algum produto foi inativado
   */
  async reutilizar(id: string, dados: ReutilizarOrcamentoDto, idUsuario: string) {
    const novoId = await this.prisma.$transaction(async (tx) => {
      const antigo = await this.travar(tx, id);
      if (situacaoDoOrcamento(antigo.status, antigo.data_validade) !== 'VENCIDO') {
        throw new ErroRegraNegocio('Só um orçamento vencido pode ser reutilizado.');
      }
      const itensAntigos = await tx.orcamentoItem.findMany({
        where: { id_orcamento: id, id: { in: dados.idsItens } },
        include: { personalizacoes: true },
        orderBy: { criado_em: 'asc' },
      });
      if (itensAntigos.length !== new Set(dados.idsItens).size) {
        throw new ErroRegraNegocio('Algum item escolhido não pertence a este orçamento.');
      }
      await this.exigirClienteAtivo(tx, antigo.id_cliente);

      const montado = await this.montarItens(
        tx,
        itensAntigos.map((item) => ({
          idVariacao: item.id_variacao,
          quantidade: item.quantidade.toNumber(),
          personalizacoes: item.personalizacoes.map((p) => ({ tipo: p.tipo, descricao: p.descricao, valorAdicional: p.valor_adicional.toNumber() })),
        })),
      );
      const numero = await this.proximoNumero(tx, 'ORC');
      const criado = await tx.orcamento.create({
        data: {
          numero,
          id_cliente: antigo.id_cliente,
          id_usuario: idUsuario,
          id_orcamento_origem: id,
          data_validade: dados.dataValidade,
          ...this.colunasCondicoes(
            {
              descontoTipo: antigo.desconto_tipo ?? undefined,
              descontoValor: antigo.desconto_valor.toNumber(),
              entregaEndereco: antigo.entrega_endereco ?? undefined,
              entregaValor: antigo.entrega_valor.toNumber(),
              entregaObservacoes: antigo.entrega_observacoes ?? undefined,
              formaPagamento: antigo.forma_pagamento ?? undefined,
              observacoes: antigo.observacoes ?? undefined,
            },
            montado.totaisItens,
          ),
          itens: { create: montado.itens },
        },
      });
      return criado.id;
    }, OPCOES_TRANSACAO);
    return this.buscarPorId(novoId);
  }

  // ---------------------------------------------------------------------------
  // Apoio
  // ---------------------------------------------------------------------------

  /**
   * Busca as variações, confere se estão ativas e calcula cada item com o
   * preço ATUAL do cadastro.
   * @throws ErroRegraNegocio se algum produto/variação não existir ou estiver inativo
   */
  private async montarItens(tx: Transacao, itens: ItemOrcamentoDto[]) {
    const ids = [...new Set(itens.map((i) => i.idVariacao))];
    const variacoes = await tx.produtoVariacao.findMany({ where: { id: { in: ids } }, include: { produto: true } });
    const porId = new Map(variacoes.map((v) => [v.id, v]));

    const montados = itens.map((item) => {
      const variacao = porId.get(item.idVariacao);
      if (!variacao) throw new ErroRegraNegocio('Um dos produtos escolhidos não existe mais.');
      const nome = `${variacao.produto.nome} (${variacao.nome})`;
      if (variacao.produto.status !== StatusCadastro.ATIVO || variacao.status !== StatusCadastro.ATIVO) {
        throw new ErroRegraNegocio(`${nome} está inativo e não pode entrar no orçamento.`);
      }
      const personalizacoes = (item.personalizacoes ?? []).map((p) => ({ tipo: p.tipo, descricao: p.descricao, valor_adicional: p.valorAdicional ?? 0 }));
      const calculo = calcularItem(variacao.preco_venda, item.quantidade, personalizacoes.map((p) => p.valor_adicional));
      return {
        id_variacao: variacao.id,
        quantidade: item.quantidade,
        preco_unitario: variacao.preco_venda,
        valor_personalizacoes: calculo.valorPersonalizacoes,
        total_item: calculo.totalItem,
        personalizacoes: { create: personalizacoes },
      };
    });
    return { itens: montados, totaisItens: montados.map((i) => i.total_item) };
  }

  /** Converte desconto, entrega e observações para as colunas, já com subtotal e total. */
  private colunasCondicoes(dados: Condicoes, totaisItens: Prisma.Decimal[]) {
    const descontoValor = dados.descontoTipo ? (dados.descontoValor ?? 0) : 0;
    const totais = calcularTotais(totaisItens, dados.descontoTipo, descontoValor, dados.entregaValor ?? 0);
    return {
      subtotal: totais.subtotal,
      desconto_tipo: descontoValor > 0 ? dados.descontoTipo : null,
      desconto_valor: descontoValor,
      entrega_data: dados.entregaData ? new Date(`${dados.entregaData}T00:00:00Z`) : null,
      entrega_horario: dados.entregaHorario ?? null,
      entrega_endereco: dados.entregaEndereco || null,
      entrega_valor: dados.entregaValor ?? 0,
      entrega_observacoes: dados.entregaObservacoes || null,
      total: totais.total,
      forma_pagamento: dados.formaPagamento ?? null,
      observacoes: dados.observacoes || null,
    };
  }

  /** Acrescenta a situação (com VENCIDO) e o valor do desconto em reais. */
  private comCalculos(orcamento: OrcamentoDetalhe) {
    const desconto = orcamento.subtotal.sub(orcamento.total).add(orcamento.entrega_valor);
    return { ...orcamento, situacao: situacaoDoOrcamento(orcamento.status, orcamento.data_validade), desconto_calculado: desconto };
  }

  /** Filtro de situação, com VENCIDO calculado pela validade. */
  private filtroSituacao(situacao: string, agora: Date): Prisma.OrcamentoWhereInput {
    const aguardando = StatusOrcamento.AGUARDANDO_APROVACAO;
    switch (situacao) {
      case 'ATIVOS':
        return { status: aguardando, data_validade: { gt: agora } };
      case 'VENCIDOS':
        return { status: aguardando, data_validade: { lte: agora } };
      case 'APROVADOS':
        return { status: StatusOrcamento.APROVADO };
      case 'CANCELADOS':
        return { status: StatusOrcamento.CANCELADO };
      default:
        return {};
    }
  }

  /**
   * Trava a linha do orçamento até o fim da transação (SELECT ... FOR UPDATE),
   * para dois cliques simultâneos não aprovarem/cancelarem duas vezes.
   * @throws ErroNaoEncontrado se não existir
   */
  private async travar(tx: Transacao, id: string) {
    await tx.$queryRaw`SELECT id FROM orcamento WHERE id = ${id}::uuid FOR UPDATE`;
    const orcamento = await tx.orcamento.findUnique({ where: { id } });
    if (!orcamento) throw new ErroNaoEncontrado('Orçamento não encontrado.');
    return orcamento;
  }

  /** @throws ErroRegraNegocio se o orçamento não estiver aguardando e dentro da validade */
  private exigirAguardandoValido(orcamento: { numero: string; status: StatusOrcamento; data_validade: Date }, acao: string) {
    const situacao = situacaoDoOrcamento(orcamento.status, orcamento.data_validade);
    if (situacao === 'AGUARDANDO_APROVACAO') return;
    const motivo = {
      VENCIDO: 'está vencido. Use "Reutilizar" para criar um novo com os preços de hoje',
      APROVADO: 'já foi aprovado e virou pedido',
      CANCELADO: 'foi cancelado',
    }[situacao];
    throw new ErroRegraNegocio(`O orçamento ${orcamento.numero} não pode ser ${acao}: ${motivo}.`);
  }

  /** @throws ErroRegraNegocio se o cliente não existir ou estiver inativo */
  private async exigirClienteAtivo(tx: Transacao, idCliente: string) {
    const cliente = await tx.cliente.findUnique({ where: { id: idCliente }, select: { status: true, nome: true } });
    if (!cliente) throw new ErroRegraNegocio('Cliente não encontrado.');
    if (cliente.status !== StatusCadastro.ATIVO) throw new ErroRegraNegocio(`O cliente ${cliente.nome} está inativo.`);
  }

  /** Próximo número da sequência do banco (sem repetição, mesmo com acessos simultâneos). */
  private async proximoNumero(tx: Transacao, prefixo: 'ORC' | 'PED') {
    const sequencia = prefixo === 'ORC' ? 'seq_numero_orcamento' : 'seq_numero_pedido';
    const [linha] = await tx.$queryRawUnsafe<{ n: bigint }[]>(`SELECT nextval('${sequencia}') AS n`);
    return formatarNumero(prefixo, linha.n);
  }
}
