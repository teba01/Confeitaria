import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { GeradorCodigoService, PrefixoCodigo } from '../../comum/codigos/gerador-codigo.service';
import { ErroNaoEncontrado, ErroRegraNegocio, ErroValidacao } from '../../comum/erros/erros';
import { calcularPaginacao, filtroStatus, ResultadoPaginado } from '../../comum/listagem/listagem';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { CategoriasService } from '../categorias/categorias.service';
import { UnidadesService } from '../unidades/unidades.service';
import { AtualizarIngredienteDto, CriarIngredienteDto, ListarIngredientesDto } from './dto/ingrediente.dto';

/** Relações devolvidas junto com o ingrediente: nome da categoria e siglas das unidades. */
const RELACOES = {
  categoria: { select: { id: true, nome: true } },
  unidade_compra: { select: { id: true, sigla: true, nome: true } },
  unidade_consumo: { select: { id: true, sigla: true, nome: true } },
} satisfies Prisma.IngredienteInclude;

/** Ingrediente como devolvido pela API. */
export type IngredienteCompleto = Prisma.IngredienteGetPayload<{ include: typeof RELACOES }>;

/** Unidades e quantidade por embalagem já resolvidas e validadas. */
interface EmbalagemResolvida {
  id_unidade_compra: string;
  id_unidade_consumo: string;
  quantidade_por_embalagem: Prisma.Decimal;
}

/**
 * Cadastro de ingredientes e materiais (Seções 2, 3 e 4 dos requisitos).
 *
 * Regras:
 * - Código ING-xxxxxx gerado automaticamente;
 * - Unidade de compra pode ser diferente da de consumo. A quantidade por
 *   embalagem é calculada sozinha quando existe conversão (kg → g = 1000);
 *   quando não existe (placa → ovo), o usuário informa;
 * - Saldo e custo médio não são editáveis aqui: mudam só por compras,
 *   consumo, perdas e ajustes (Fase 2);
 * - Unidades e embalagem não podem mudar depois que houver movimentação de
 *   estoque, porque o saldo e o custo estão na unidade de consumo atual.
 */
@Injectable()
export class IngredientesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gerador: GeradorCodigoService,
    private readonly categorias: CategoriasService,
    private readonly unidades: UnidadesService,
  ) {}

  /** Lista ingredientes com busca (nome, código), filtro por categoria e paginação. */
  async listar(parametros: ListarIngredientesDto): Promise<ResultadoPaginado<IngredienteCompleto>> {
    const { pagina, limite, skip, take } = calcularPaginacao(parametros);
    const contem = parametros.busca ? { contains: parametros.busca, mode: Prisma.QueryMode.insensitive } : undefined;
    const where: Prisma.IngredienteWhereInput = {
      ...filtroStatus(parametros.inativos),
      ...(parametros.idCategoria ? { id_categoria: parametros.idCategoria } : {}),
      ...(contem ? { OR: [{ nome: contem }, { codigo: contem }] } : {}),
    };

    const [itens, total] = await this.prisma.$transaction([
      this.prisma.ingrediente.findMany({ where, include: RELACOES, orderBy: { nome: 'asc' }, skip, take }),
      this.prisma.ingrediente.count({ where }),
    ]);
    return { itens, total, pagina, limite };
  }

  /**
   * Busca um ingrediente pelo id.
   * @throws ErroNaoEncontrado se não existir
   */
  async buscarPorId(id: string): Promise<IngredienteCompleto> {
    const ingrediente = await this.prisma.ingrediente.findUnique({ where: { id }, include: RELACOES });
    if (!ingrediente) throw new ErroNaoEncontrado('Ingrediente não encontrado.');
    return ingrediente;
  }

  /**
   * Cadastra um ingrediente com código ING-xxxxxx único.
   *
   * @throws ErroNaoEncontrado / ErroRegraNegocio se a categoria não existir ou estiver inativa
   * @throws ErroValidacao se a unidade não existir ou faltar a quantidade por embalagem
   */
  async criar(dados: CriarIngredienteDto): Promise<IngredienteCompleto> {
    await this.categorias.exigirAtiva('ingrediente', dados.idCategoria);
    const embalagem = await this.resolverEmbalagem(dados.unidadeCompra, dados.unidadeConsumo, dados.quantidadePorEmbalagem);

    return this.gerador.criarComCodigoUnico(PrefixoCodigo.INGREDIENTE, (codigo) =>
      this.prisma.ingrediente.create({
        data: {
          codigo,
          nome: dados.nome,
          id_categoria: dados.idCategoria,
          estoque_minimo: dados.estoqueMinimo ?? 0,
          ...embalagem,
        },
        include: RELACOES,
      }),
    );
  }

  /**
   * Altera um ingrediente. O código, o saldo e o custo nunca mudam por aqui.
   *
   * @throws ErroNaoEncontrado se o ingrediente não existir
   * @throws ErroRegraNegocio ao mudar unidades ou embalagem de ingrediente com movimentação
   */
  async atualizar(id: string, dados: AtualizarIngredienteDto): Promise<IngredienteCompleto> {
    const atual = await this.buscarPorId(id);

    if (dados.idCategoria && dados.idCategoria !== atual.id_categoria) {
      await this.categorias.exigirAtiva('ingrediente', dados.idCategoria);
    }

    const mudaEmbalagem =
      (dados.unidadeCompra !== undefined && dados.unidadeCompra !== atual.unidade_compra.sigla) ||
      (dados.unidadeConsumo !== undefined && dados.unidadeConsumo !== atual.unidade_consumo.sigla) ||
      (dados.quantidadePorEmbalagem !== undefined && !atual.quantidade_por_embalagem.equals(dados.quantidadePorEmbalagem));

    let embalagem: EmbalagemResolvida | undefined;
    if (mudaEmbalagem) {
      const movimentacoes = await this.prisma.movimentacaoEstoque.count({ where: { id_ingrediente: id } });
      if (movimentacoes > 0) {
        throw new ErroRegraNegocio(
          'Este ingrediente já tem movimentação de estoque: unidades e quantidade por embalagem não podem mudar. ' +
            'Inative-o e cadastre um novo.',
        );
      }
      const mudaUnidade = dados.unidadeCompra !== undefined || dados.unidadeConsumo !== undefined;
      embalagem = await this.resolverEmbalagem(
        dados.unidadeCompra ?? atual.unidade_compra.sigla,
        dados.unidadeConsumo ?? atual.unidade_consumo.sigla,
        // Se só as unidades mudaram, a quantidade antiga não vale mais: recalcula ou exige.
        dados.quantidadePorEmbalagem ?? (mudaUnidade ? undefined : atual.quantidade_por_embalagem.toNumber()),
      );
    }

    return this.prisma.ingrediente.update({
      where: { id },
      data: {
        nome: dados.nome,
        id_categoria: dados.idCategoria,
        estoque_minimo: dados.estoqueMinimo,
        status: dados.status,
        ...embalagem,
      },
      include: RELACOES,
    });
  }

  /**
   * Resolve as unidades e a quantidade por embalagem (Seção 4 — Conversão de unidades).
   *
   * - Com conversão fixa (kg → g, mesma unidade): usa o fator; se o usuário
   *   informar outro valor, recusa (1 kg sempre tem 1000 g).
   * - Sem conversão (placa → ovo, caixa → unidade): exige a quantidade.
   *
   * @param siglaCompra - Unidade em que é comprado
   * @param siglaConsumo - Unidade em que é usado e estocado
   * @param quantidadeInformada - Quantidade digitada pelo usuário, se houver
   * @throws ErroValidacao se a unidade não existir, faltar a quantidade ou ela contradizer a conversão
   *
   * @example
   * resolverEmbalagem('kg', 'g')       // quantidade 1000, calculada
   * resolverEmbalagem('pl', 'un', 30)  // quantidade 30, informada
   * resolverEmbalagem('pl', 'un')      // erro: informe quantos ovos vêm em 1 placa
   */
  async resolverEmbalagem(
    siglaCompra: string,
    siglaConsumo: string,
    quantidadeInformada?: number,
  ): Promise<EmbalagemResolvida> {
    const compra = await this.unidades.buscarPorSigla(siglaCompra);
    const consumo = await this.unidades.buscarPorSigla(siglaConsumo);
    const conversao = await this.unidades.buscarFator(compra.id, consumo.id);

    let quantidade: Prisma.Decimal;
    if (conversao) {
      if (quantidadeInformada !== undefined && !conversao.fator.equals(quantidadeInformada)) {
        throw new ErroValidacao(
          `1 ${compra.sigla} sempre equivale a ${conversao.fator.toString()} ${consumo.sigla}. ` +
            'Deixe a quantidade por embalagem vazia ou escolha outra unidade de compra (ex.: pct).',
        );
      }
      quantidade = conversao.fator;
    } else {
      if (quantidadeInformada === undefined) {
        throw new ErroValidacao(
          `Informe quantos(as) ${consumo.nome.toLowerCase()}(s) vêm em 1 ${compra.nome.toLowerCase()} (quantidadePorEmbalagem).`,
        );
      }
      quantidade = new Prisma.Decimal(quantidadeInformada);
    }

    return { id_unidade_compra: compra.id, id_unidade_consumo: consumo.id, quantidade_por_embalagem: quantidade };
  }
}
