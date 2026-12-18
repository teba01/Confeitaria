import { Injectable } from '@nestjs/common';
import { OrigemMovimentacao, Prisma, StatusCadastro, TipoMovimentacao } from '@prisma/client';
import { ErroNaoEncontrado, ErroRegraNegocio } from '../../comum/erros/erros';
import { calcularPaginacao } from '../../comum/listagem/listagem';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { custoDaQuantidade, variacaoPercentual } from './calculos';
import {
  ListarMovimentacoesDto,
  ListarPorIngredienteDto,
  RegistrarAjusteDto,
  RegistrarPerdaDto,
  ResumoEstoqueDto,
} from './dto/estoque.dto';
import { MovimentacaoService, OPCOES_TRANSACAO, ResultadoMovimentacao, travarIngrediente } from './movimentacao.service';

/** Uma linha do resumo do estoque. */
export interface ItemResumoEstoque {
  id: string;
  codigo: string;
  nome: string;
  categoria: string;
  unidade: string;
  saldo: string;
  estoqueMinimo: string;
  custoMedio: string;
  valorEmEstoque: string;
  abaixoDoMinimo: boolean;
  negativo: boolean;
}

/** Ponto da evolução de preço de um ingrediente. */
export interface PontoHistoricoPreco {
  data: Date;
  custoUnitario: string;
  custoMedioResultante: string;
  variacaoPercentual: number | null;
  fornecedor: string | null;
  quantidade: string;
  valorTotal: string;
}

/**
 * Consultas do estoque, perdas (Seção 7) e ajustes de inventário.
 */
@Injectable()
export class EstoqueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly movimentacoes: MovimentacaoService,
  ) {}

  /**
   * Resumo do estoque: saldo, custo médio e valor parado de cada ingrediente
   * ativo, com quem está abaixo do mínimo (Seção 35 — alertas).
   */
  async resumo(parametros: ResumoEstoqueDto) {
    const contem = parametros.busca ? { contains: parametros.busca, mode: Prisma.QueryMode.insensitive } : undefined;
    const ingredientes = await this.prisma.ingrediente.findMany({
      where: { status: StatusCadastro.ATIVO, ...(contem ? { OR: [{ nome: contem }, { codigo: contem }] } : {}) },
      include: { categoria: { select: { nome: true } }, unidade_consumo: { select: { sigla: true } } },
      orderBy: { nome: 'asc' },
    });

    const itens: ItemResumoEstoque[] = ingredientes.map((i) => ({
      id: i.id,
      codigo: i.codigo,
      nome: i.nome,
      categoria: i.categoria.nome,
      unidade: i.unidade_consumo.sigla,
      saldo: i.saldo_atual.toString(),
      estoqueMinimo: i.estoque_minimo.toString(),
      custoMedio: i.custo_medio_atual.toString(),
      valorEmEstoque: i.saldo_atual.gt(0) ? i.saldo_atual.mul(i.custo_medio_atual).toDecimalPlaces(2).toString() : '0',
      abaixoDoMinimo: i.saldo_atual.lt(i.estoque_minimo),
      negativo: i.saldo_atual.lt(0),
    }));

    const filtrados = parametros.abaixoDoMinimo ? itens.filter((i) => i.abaixoDoMinimo) : itens;
    const valorTotal = itens.reduce((soma, i) => soma.add(i.valorEmEstoque), new Prisma.Decimal(0));

    return {
      itens: filtrados,
      totais: {
        ingredientes: itens.length,
        abaixoDoMinimo: itens.filter((i) => i.abaixoDoMinimo).length,
        negativos: itens.filter((i) => i.negativo).length,
        valorEmEstoque: valorTotal.toDecimalPlaces(2).toString(),
      },
    };
  }

  /**
   * Evolução do preço de um ingrediente (Seção 5): todas as compras,
   * da mais antiga para a mais recente, com a variação sobre a anterior.
   *
   * @throws ErroNaoEncontrado se o ingrediente não existir
   */
  async historicoPrecos(idIngrediente: string) {
    const ingrediente = await this.prisma.ingrediente.findUnique({
      where: { id: idIngrediente },
      include: { unidade_consumo: { select: { sigla: true } } },
    });
    if (!ingrediente) throw new ErroNaoEncontrado('Ingrediente não encontrado.');

    const historico = await this.prisma.historicoPreco.findMany({
      where: { id_ingrediente: idIngrediente },
      include: { compra: { include: { fornecedor: { select: { nome: true } } } } },
      orderBy: { data: 'asc' },
    });

    const pontos: PontoHistoricoPreco[] = historico.map((h, i) => ({
      data: h.data,
      custoUnitario: h.custo_unitario.toString(),
      custoMedioResultante: h.custo_medio_resultante.toString(),
      variacaoPercentual: variacaoPercentual(i > 0 ? historico[i - 1].custo_unitario : null, h.custo_unitario),
      fornecedor: h.compra.fornecedor?.nome ?? null,
      quantidade: h.compra.quantidade_consumo.toString(),
      valorTotal: h.compra.valor_total.toString(),
    }));

    return {
      ingrediente: { id: ingrediente.id, nome: ingrediente.nome, unidade: ingrediente.unidade_consumo.sigla },
      custoMedioAtual: ingrediente.custo_medio_atual.toString(),
      variacaoTotal: pontos.length > 1 ? variacaoPercentual(pontos[0].custoUnitario, pontos[pontos.length - 1].custoUnitario) : null,
      pontos,
    };
  }

  /** Lista movimentações, mais recentes primeiro (Seção 6: data, quantidade, item e origem). */
  async listarMovimentacoes(parametros: ListarMovimentacoesDto) {
    const { pagina, limite, skip, take } = calcularPaginacao(parametros);
    const where: Prisma.MovimentacaoEstoqueWhereInput = {
      ...(parametros.idIngrediente ? { id_ingrediente: parametros.idIngrediente } : {}),
      ...(parametros.tipo ? { tipo: parametros.tipo } : {}),
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.movimentacaoEstoque.findMany({
        where,
        include: {
          ingrediente: { select: { id: true, nome: true, unidade_consumo: { select: { sigla: true } } } },
          usuario: { select: { nome: true } },
        },
        orderBy: [{ data: 'desc' }, { criado_em: 'desc' }],
        skip,
        take,
      }),
      this.prisma.movimentacaoEstoque.count({ where }),
    ]);
    return { itens, total, pagina, limite };
  }

  /**
   * Registra uma perda (Seção 7): baixa o estoque e grava o custo da perda
   * pelo custo médio do momento.
   *
   * @throws ErroNaoEncontrado / ErroRegraNegocio se o ingrediente não existir ou estiver inativo
   */
  async registrarPerda(dados: RegistrarPerdaDto, idUsuario: string) {
    const data = dados.data ?? new Date();
    return this.prisma.$transaction(async (tx) => {
      await travarIngrediente(tx, dados.idIngrediente);
      const quantidade = new Prisma.Decimal(dados.quantidade);
      const movimentacao = await this.movimentacoes.registrar(tx, {
        idIngrediente: dados.idIngrediente,
        tipo: TipoMovimentacao.PERDA,
        quantidade: quantidade.neg(),
        origemTipo: OrigemMovimentacao.PERDA,
        idUsuario,
        data,
        observacoes: dados.motivo,
      });
      const perda = await tx.perdaEstoque.create({
        data: {
          id_ingrediente: dados.idIngrediente,
          quantidade,
          motivo: dados.motivo,
          data,
          id_usuario: idUsuario,
          custo_perda: custoDaQuantidade(quantidade, movimentacao.custoUnitario),
          id_movimentacao: movimentacao.idMovimentacao,
        },
      });
      return { perda, estoque: movimentacao };
    }, OPCOES_TRANSACAO);
  }

  /** Lista perdas, mais recentes primeiro, com o custo de cada uma. */
  async listarPerdas(parametros: ListarPorIngredienteDto) {
    const { pagina, limite, skip, take } = calcularPaginacao(parametros);
    const where: Prisma.PerdaEstoqueWhereInput = parametros.idIngrediente ? { id_ingrediente: parametros.idIngrediente } : {};
    const [itens, total, soma] = await this.prisma.$transaction([
      this.prisma.perdaEstoque.findMany({
        where,
        include: {
          ingrediente: { select: { nome: true, unidade_consumo: { select: { sigla: true } } } },
          usuario: { select: { nome: true } },
        },
        orderBy: { data: 'desc' },
        skip,
        take,
      }),
      this.prisma.perdaEstoque.count({ where }),
      this.prisma.perdaEstoque.aggregate({ where, _sum: { custo_perda: true } }),
    ]);
    return { itens, total, pagina, limite, custoTotal: (soma._sum.custo_perda ?? new Prisma.Decimal(0)).toString() };
  }

  /**
   * Ajuste de inventário: lança a diferença entre a contagem real e o saldo
   * do sistema. A movimentação AJUSTE guarda o motivo e quem ajustou.
   *
   * @throws ErroRegraNegocio se a contagem for igual ao saldo (nada a ajustar)
   */
  async registrarAjuste(dados: RegistrarAjusteDto, idUsuario: string): Promise<ResultadoMovimentacao> {
    return this.prisma.$transaction(async (tx) => {
      // Lê o saldo já travado, dentro da transação, para a diferença ser exata.
      await travarIngrediente(tx, dados.idIngrediente);
      const ingrediente = await tx.ingrediente.findUnique({ where: { id: dados.idIngrediente } });
      if (!ingrediente) throw new ErroNaoEncontrado('Ingrediente não encontrado.');

      const diferenca = new Prisma.Decimal(dados.saldoContado).sub(ingrediente.saldo_atual);
      if (diferenca.isZero()) throw new ErroRegraNegocio('A contagem é igual ao saldo do sistema: não há o que ajustar.');

      return this.movimentacoes.registrar(tx, {
        idIngrediente: ingrediente.id,
        tipo: TipoMovimentacao.AJUSTE,
        quantidade: diferenca,
        origemTipo: OrigemMovimentacao.AJUSTE,
        idUsuario,
        observacoes: `${dados.motivo} (sistema: ${ingrediente.saldo_atual.toString()}, contado: ${dados.saldoContado})`,
      });
    }, OPCOES_TRANSACAO);
  }
}

