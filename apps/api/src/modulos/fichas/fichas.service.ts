import { Injectable } from '@nestjs/common';
import { Prisma, StatusCadastro } from '@prisma/client';
import { ErroNaoEncontrado, ErroRegraNegocio } from '../../comum/erros/erros';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { OPCOES_TRANSACAO } from '../estoque/movimentacao.service';
import { calcularCustoFicha, calcularMargem } from './calculos-ficha';
import { SalvarFichaDto, VisaoCustosDto } from './dto/ficha.dto';

/** O que vem junto com a ficha: ingredientes (com custo médio atual) e custos diretos. */
const DETALHE_FICHA = {
  itens: {
    orderBy: { criado_em: 'asc' },
    include: {
      ingrediente: {
        select: { id: true, codigo: true, nome: true, status: true, custo_medio_atual: true, unidade_consumo: { select: { sigla: true } } },
      },
    },
  },
  custos: { orderBy: { criado_em: 'asc' } },
} satisfies Prisma.FichaTecnicaInclude;

type FichaDetalhe = Prisma.FichaTecnicaGetPayload<{ include: typeof DETALHE_FICHA }>;

/**
 * Ficha técnica e custo do produto (Seções 10 e 11 dos requisitos).
 *
 * Regras:
 * - cada variação (tamanho/sabor) tem no máximo UMA ficha ativa (índice no banco);
 * - salvar cria uma versão nova e desativa a anterior, que fica no histórico;
 * - o custo é sempre calculado com o custo médio ATUAL dos ingredientes,
 *   então uma compra mais cara muda o custo do produto na hora;
 * - o pedido (Fase 5) congela o custo quando for finalizado.
 */
@Injectable()
export class FichasService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ficha ativa de uma variação, com custo e margem calculados agora.
   * @returns `ficha: null` se a variação ainda não tiver ficha
   * @throws ErroNaoEncontrado se a variação não existir
   */
  async buscarDaVariacao(idVariacao: string) {
    const variacao = await this.prisma.produtoVariacao.findUnique({
      where: { id: idVariacao },
      select: { id: true, nome: true, preco_venda: true, status: true, produto: { select: { id: true, codigo: true, nome: true, unidade_venda: true } } },
    });
    if (!variacao) throw new ErroNaoEncontrado('Tamanho/sabor do produto não encontrado.');
    const ficha = await this.prisma.fichaTecnica.findFirst({ where: { id_variacao: idVariacao, ativa: true }, include: DETALHE_FICHA });
    return { variacao, ficha: ficha ? this.comCalculo(ficha, variacao.preco_venda) : null };
  }

  /**
   * Salva a ficha como nova versão (a anterior fica no histórico, inativa).
   *
   * @throws ErroNaoEncontrado se a variação não existir
   * @throws ErroRegraNegocio se um ingrediente se repetir, não existir ou estiver inativo,
   *   ou se a ficha não tiver nem ingrediente nem custo
   */
  async salvar(idVariacao: string, dados: SalvarFichaDto) {
    const custos = dados.custos ?? [];
    if (dados.itens.length === 0 && custos.length === 0) {
      throw new ErroRegraNegocio('Inclua pelo menos um ingrediente ou custo na ficha.');
    }
    const ids = dados.itens.map((i) => i.idIngrediente);
    if (new Set(ids).size !== ids.length) {
      throw new ErroRegraNegocio('Um ingrediente aparece duas vezes na ficha. Some as quantidades numa linha só.');
    }

    await this.prisma.$transaction(async (tx) => {
      // Trava a variação: dois salvamentos ao mesmo tempo não criam duas fichas ativas.
      const [linha] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM produto_variacao WHERE id = ${idVariacao}::uuid FOR UPDATE`;
      if (!linha) throw new ErroNaoEncontrado('Tamanho/sabor do produto não encontrado.');

      const ingredientes = await tx.ingrediente.findMany({ where: { id: { in: ids } }, select: { id: true, nome: true, status: true } });
      if (ingredientes.length !== ids.length) throw new ErroRegraNegocio('Um dos ingredientes escolhidos não existe mais.');
      const inativo = ingredientes.find((i) => i.status !== StatusCadastro.ATIVO);
      if (inativo) throw new ErroRegraNegocio(`O ingrediente ${inativo.nome} está inativo e não pode entrar na ficha.`);

      await tx.fichaTecnica.updateMany({ where: { id_variacao: idVariacao, ativa: true }, data: { ativa: false } });
      await tx.fichaTecnica.create({
        data: {
          id_variacao: idVariacao,
          rendimento: dados.rendimento,
          observacoes: dados.observacoes || null,
          itens: { create: dados.itens.map((i) => ({ id_ingrediente: i.idIngrediente, quantidade: i.quantidade })) },
          custos: { create: custos.map((c) => ({ tipo: c.tipo, descricao: c.descricao, valor: c.valor })) },
        },
      });
    }, OPCOES_TRANSACAO);
    return this.buscarDaVariacao(idVariacao);
  }

  /**
   * Versões da ficha da variação, da mais nova para a mais antiga,
   * com o custo de cada uma calculado pelos preços de HOJE (para comparar receitas).
   */
  async versoes(idVariacao: string) {
    const variacao = await this.prisma.produtoVariacao.findUnique({ where: { id: idVariacao }, select: { preco_venda: true } });
    if (!variacao) throw new ErroNaoEncontrado('Tamanho/sabor do produto não encontrado.');
    const fichas = await this.prisma.fichaTecnica.findMany({ where: { id_variacao: idVariacao }, include: DETALHE_FICHA, orderBy: { criado_em: 'desc' } });
    return fichas.map((f) => this.comCalculo(f, variacao.preco_venda));
  }

  /**
   * Visão de custos e margens: todas as variações ativas de produtos ativos,
   * com custo unitário, lucro e margem pelo preço de tabela.
   * Variações sem ficha aparecem com custo null, para saber o que falta cadastrar.
   */
  async visaoCustos(filtros: VisaoCustosDto) {
    const variacoes = await this.prisma.produtoVariacao.findMany({
      where: {
        status: StatusCadastro.ATIVO,
        produto: {
          status: StatusCadastro.ATIVO,
          ...(filtros.idCategoria && { id_categoria: filtros.idCategoria }),
          ...(filtros.busca && { nome: { contains: filtros.busca, mode: 'insensitive' } }),
        },
      },
      orderBy: [{ produto: { nome: 'asc' } }, { preco_venda: 'asc' }],
      select: {
        id: true,
        nome: true,
        preco_venda: true,
        produto: { select: { id: true, codigo: true, nome: true, categoria: { select: { nome: true } }, imagem: { select: { atualizado_em: true } } } },
        fichas: { where: { ativa: true }, include: DETALHE_FICHA },
      },
    });

    const linhas = variacoes.map((v) => {
      const ficha = v.fichas[0];
      const calculo = ficha ? this.comCalculo(ficha, v.preco_venda) : null;
      return {
        idVariacao: v.id,
        variacao: v.nome,
        produto: v.produto,
        preco: v.preco_venda,
        temFicha: Boolean(ficha),
        custoUnitario: calculo?.calculo.custoUnitario ?? null,
        lucro: calculo?.calculo.lucro ?? null,
        margem: calculo?.calculo.margem ?? null,
        avisos: calculo?.avisos ?? [],
      };
    });
    const comFicha = linhas.filter((l) => l.temFicha);
    return {
      linhas,
      totais: {
        variacoes: linhas.length,
        semFicha: linhas.length - comFicha.length,
        margemMedia: comFicha.length
          ? Math.round((comFicha.reduce((s, l) => s + (l.margem ?? 0), 0) / comFicha.length) * 10) / 10
          : null,
      },
    };
  }

  /**
   * Acrescenta à ficha: custo de cada ingrediente, custo da receita, custo
   * unitário, lucro e margem — e avisos de ingrediente sem custo ou inativo.
   */
  private comCalculo(ficha: FichaDetalhe, preco: Prisma.Decimal) {
    const custo = calcularCustoFicha(
      ficha.itens.map((i) => ({ quantidade: i.quantidade, custoMedio: i.ingrediente.custo_medio_atual })),
      ficha.custos.map((c) => c.valor),
      ficha.rendimento,
    );
    const avisos: string[] = [];
    for (const i of ficha.itens) {
      if (i.ingrediente.custo_medio_atual.isZero()) avisos.push(`${i.ingrediente.nome} ainda não tem custo: registre uma compra.`);
      if (i.ingrediente.status !== StatusCadastro.ATIVO) avisos.push(`${i.ingrediente.nome} está inativo.`);
    }
    return {
      ...ficha,
      itens: ficha.itens.map((i) => ({ ...i, custo: i.ingrediente.custo_medio_atual.mul(i.quantidade).toDecimalPlaces(4) })),
      calculo: { ...custo, ...calcularMargem(preco, custo.custoUnitario) },
      avisos,
    };
  }
}
