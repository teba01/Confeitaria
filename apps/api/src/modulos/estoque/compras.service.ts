import { Injectable } from '@nestjs/common';
import { OrigemMovimentacao, Prisma, StatusCadastro, TipoMovimentacao } from '@prisma/client';
import { ErroNaoEncontrado, ErroRegraNegocio } from '../../comum/erros/erros';
import { calcularCompra } from './calculos';
import { OPCOES_TRANSACAO, travarIngrediente } from './movimentacao.service';
import { calcularPaginacao, ResultadoPaginado } from '../../comum/listagem/listagem';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { ListarPorIngredienteDto, RegistrarCompraDto } from './dto/estoque.dto';
import { MovimentacaoService, ResultadoMovimentacao } from './movimentacao.service';

/** Relações devolvidas com a compra. */
const RELACOES = {
  ingrediente: {
    select: { id: true, codigo: true, nome: true, unidade_compra: { select: { sigla: true } }, unidade_consumo: { select: { sigla: true } } },
  },
  fornecedor: { select: { id: true, codigo: true, nome: true } },
  usuario: { select: { id: true, nome: true } },
} satisfies Prisma.CompraIngredienteInclude;

export type CompraCompleta = Prisma.CompraIngredienteGetPayload<{ include: typeof RELACOES }>;

/** Resposta do registro de compra: a compra e o efeito no estoque. */
export interface ResultadoCompra {
  compra: CompraCompleta;
  estoque: ResultadoMovimentacao;
}

/**
 * Compras de ingredientes (Seções 4 e 5 dos requisitos).
 *
 * Uma compra, numa única transação:
 * 1. grava a compra com quantidade e custo unitário calculados;
 * 2. dá entrada no estoque (movimentação ENTRADA) e recalcula o custo médio;
 * 3. registra o preço no histórico.
 *
 * Compras nunca são editadas nem apagadas (o banco também impede).
 * Um lançamento errado é corrigido com ajuste de inventário.
 */
@Injectable()
export class ComprasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly movimentacoes: MovimentacaoService,
  ) {}

  /**
   * Registra uma compra.
   *
   * @param dados - Ingrediente, embalagens, valor total, fornecedor e data
   * @param idUsuario - Quem registrou
   * @throws ErroNaoEncontrado / ErroRegraNegocio se ingrediente ou fornecedor não existir ou estiver inativo
   *
   * @example
   * // 2 placas (30 ovos cada) por R$ 48 → +60 ovos a R$ 0,80
   * registrar({ idIngrediente, quantidadeEmbalagens: 2, valorTotal: 48 }, idUsuario)
   */
  async registrar(dados: RegistrarCompraDto, idUsuario: string): Promise<ResultadoCompra> {
    const ingrediente = await this.prisma.ingrediente.findUnique({ where: { id: dados.idIngrediente } });
    if (!ingrediente) throw new ErroNaoEncontrado('Ingrediente não encontrado.');

    if (dados.idFornecedor) {
      const fornecedor = await this.prisma.fornecedor.findUnique({ where: { id: dados.idFornecedor } });
      if (!fornecedor) throw new ErroNaoEncontrado('Fornecedor não encontrado.');
      if (fornecedor.status !== StatusCadastro.ATIVO) {
        throw new ErroRegraNegocio(`O fornecedor "${fornecedor.nome}" está inativo.`);
      }
    }

    const { quantidadeConsumo, custoUnitario } = calcularCompra(
      dados.quantidadeEmbalagens,
      ingrediente.quantidade_por_embalagem,
      dados.valorTotal,
    );
    const dataCompra = dados.dataCompra ?? new Date();

    return this.prisma.$transaction(async (tx) => {
      // Trava o ingrediente ANTES de gravar a compra (evita deadlock; ver travarIngrediente).
      await travarIngrediente(tx, ingrediente.id);
      const compra = await tx.compraIngrediente.create({
        data: {
          id_ingrediente: ingrediente.id,
          id_fornecedor: dados.idFornecedor,
          data_compra: dataCompra,
          quantidade_embalagens: dados.quantidadeEmbalagens,
          valor_total: dados.valorTotal,
          quantidade_consumo: quantidadeConsumo,
          custo_unitario: custoUnitario,
          observacoes: dados.observacoes,
          id_usuario: idUsuario,
        },
      });

      const estoque = await this.movimentacoes.registrar(tx, {
        idIngrediente: ingrediente.id,
        tipo: TipoMovimentacao.ENTRADA,
        quantidade: quantidadeConsumo,
        custoUnitarioEntrada: custoUnitario,
        origemTipo: OrigemMovimentacao.COMPRA,
        origemId: compra.id,
        idUsuario,
        data: dataCompra,
      });

      await tx.historicoPreco.create({
        data: {
          id_ingrediente: ingrediente.id,
          id_compra: compra.id,
          data: dataCompra,
          custo_unitario: custoUnitario,
          custo_medio_resultante: estoque.custoMedioApos,
        },
      });

      const completa = await tx.compraIngrediente.findUniqueOrThrow({ where: { id: compra.id }, include: RELACOES });
      return { compra: completa, estoque };
    }, OPCOES_TRANSACAO);
  }

  /** Lista compras, mais recentes primeiro, com filtro por ingrediente ou fornecedor. */
  async listar(parametros: ListarPorIngredienteDto): Promise<ResultadoPaginado<CompraCompleta>> {
    const { pagina, limite, skip, take } = calcularPaginacao(parametros);
    const contem = parametros.busca ? { contains: parametros.busca, mode: Prisma.QueryMode.insensitive } : undefined;
    const where: Prisma.CompraIngredienteWhereInput = {
      ...(parametros.idIngrediente ? { id_ingrediente: parametros.idIngrediente } : {}),
      ...(parametros.idFornecedor ? { id_fornecedor: parametros.idFornecedor } : {}),
      ...(contem ? { OR: [{ ingrediente: { nome: contem } }, { fornecedor: { nome: contem } }, { observacoes: contem }] } : {}),
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.compraIngrediente.findMany({ where, include: RELACOES, orderBy: { data_compra: 'desc' }, skip, take }),
      this.prisma.compraIngrediente.count({ where }),
    ]);
    return { itens, total, pagina, limite };
  }
}
