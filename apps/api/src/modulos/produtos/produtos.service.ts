import { Injectable } from '@nestjs/common';
import { Prisma, ProdutoVariacao, StatusCadastro } from '@prisma/client';
import { GeradorCodigoService, PrefixoCodigo } from '../../comum/codigos/gerador-codigo.service';
import { ErroConflito, ErroNaoEncontrado, ErroRegraNegocio, ErroValidacao } from '../../comum/erros/erros';
import { ehViolacaoUnicidade } from '../../comum/erros/prisma-erros';
import { calcularPaginacao, filtroStatus, ResultadoPaginado } from '../../comum/listagem/listagem';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { CategoriasService } from '../categorias/categorias.service';
import {
  AtualizarProdutoDto,
  AtualizarVariacaoDto,
  CriarProdutoDto,
  ListarProdutosDto,
  VariacaoDto,
} from './dto/produto.dto';
import { lerImagem } from './imagem';

/**
 * Relações devolvidas com o produto: categoria, variações (mais barata primeiro)
 * e só a DATA da foto (os bytes vêm por GET /produtos/:id/imagem, com cache).
 */
const RELACOES = {
  categoria: { select: { id: true, nome: true } },
  variacoes: { orderBy: [{ status: 'asc' }, { preco_venda: 'asc' }] },
  imagem: { select: { atualizado_em: true } },
} satisfies Prisma.ProdutoInclude;

/** Produto como devolvido pela API. */
export type ProdutoCompleto = Prisma.ProdutoGetPayload<{ include: typeof RELACOES }>;

/**
 * Cadastro de produtos vendidos e suas variações (Seções 8 e 9).
 *
 * Regras:
 * - Código PRO-xxxxxx gerado automaticamente;
 * - Preço fica na variação; todo produto tem ao menos uma (Decisão 3);
 * - Nome da variação é único dentro do produto ("1 kg" não pode repetir);
 * - Um produto ativo precisa ter ao menos uma variação ativa;
 * - Nada é excluído: produtos e variações são inativados, para preservar
 *   orçamentos e pedidos antigos.
 */
@Injectable()
export class ProdutosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gerador: GeradorCodigoService,
    private readonly categorias: CategoriasService,
  ) {}

  /** Lista produtos com busca (nome, código), filtro por categoria e paginação. */
  async listar(parametros: ListarProdutosDto): Promise<ResultadoPaginado<ProdutoCompleto>> {
    const { pagina, limite, skip, take } = calcularPaginacao(parametros);
    const contem = parametros.busca ? { contains: parametros.busca, mode: Prisma.QueryMode.insensitive } : undefined;
    const where: Prisma.ProdutoWhereInput = {
      ...filtroStatus(parametros.inativos),
      ...(parametros.idCategoria ? { id_categoria: parametros.idCategoria } : {}),
      ...(contem ? { OR: [{ nome: contem }, { codigo: contem }] } : {}),
    };

    const [itens, total] = await this.prisma.$transaction([
      this.prisma.produto.findMany({ where, include: RELACOES, orderBy: { nome: 'asc' }, skip, take }),
      this.prisma.produto.count({ where }),
    ]);
    return { itens, total, pagina, limite };
  }

  /**
   * Busca um produto com suas variações.
   * @throws ErroNaoEncontrado se não existir
   */
  async buscarPorId(id: string): Promise<ProdutoCompleto> {
    const produto = await this.prisma.produto.findUnique({ where: { id }, include: RELACOES });
    if (!produto) throw new ErroNaoEncontrado('Produto não encontrado.');
    return produto;
  }

  /**
   * Cadastra um produto e suas variações numa única gravação.
   *
   * @throws ErroValidacao se houver variações com o mesmo nome
   * @throws ErroNaoEncontrado / ErroRegraNegocio se a categoria não existir ou estiver inativa
   */
  async criar(dados: CriarProdutoDto): Promise<ProdutoCompleto> {
    garantirNomesDistintos(dados.variacoes);
    await this.categorias.exigirAtiva('produto', dados.idCategoria);

    return this.gerador.criarComCodigoUnico(PrefixoCodigo.PRODUTO, (codigo) =>
      this.prisma.produto.create({
        data: {
          codigo,
          nome: dados.nome,
          id_categoria: dados.idCategoria,
          descricao: dados.descricao,
          unidade_venda: dados.unidadeVenda,
          variacoes: { create: dados.variacoes.map((v) => ({ nome: v.nome, preco_venda: v.precoVenda })) },
        },
        include: RELACOES,
      }),
    );
  }

  /**
   * Altera os dados do produto (não as variações). O código nunca muda.
   *
   * @throws ErroNaoEncontrado se o produto não existir
   * @throws ErroRegraNegocio ao reativar um produto sem nenhuma variação ativa
   */
  async atualizar(id: string, dados: AtualizarProdutoDto): Promise<ProdutoCompleto> {
    const atual = await this.buscarPorId(id);

    if (dados.idCategoria && dados.idCategoria !== atual.id_categoria) {
      await this.categorias.exigirAtiva('produto', dados.idCategoria);
    }

    const reativando = dados.status === StatusCadastro.ATIVO && atual.status === StatusCadastro.INATIVO;
    if (reativando && !atual.variacoes.some((v) => v.status === StatusCadastro.ATIVO)) {
      throw new ErroRegraNegocio('Reative ao menos uma variação antes de reativar o produto.');
    }

    return this.prisma.produto.update({
      where: { id },
      data: {
        nome: dados.nome,
        id_categoria: dados.idCategoria,
        descricao: dados.descricao,
        unidade_venda: dados.unidadeVenda,
        status: dados.status,
      },
      include: RELACOES,
    });
  }

  /**
   * Adiciona uma variação a um produto existente.
   * @throws ErroNaoEncontrado se o produto não existir
   * @throws ErroConflito se o produto já tiver uma variação com esse nome
   */
  async adicionarVariacao(idProduto: string, dados: VariacaoDto): Promise<ProdutoVariacao> {
    await this.buscarPorId(idProduto);
    try {
      return await this.prisma.produtoVariacao.create({
        data: { id_produto: idProduto, nome: dados.nome, preco_venda: dados.precoVenda },
      });
    } catch (erro) {
      if (ehViolacaoUnicidade(erro)) throw new ErroConflito(`O produto já tem a variação "${dados.nome}".`);
      throw erro;
    }
  }

  /**
   * Altera nome, preço ou status de uma variação.
   *
   * O preço novo vale para os próximos orçamentos; orçamentos e pedidos já
   * feitos guardam o preço do momento e não mudam.
   *
   * @throws ErroNaoEncontrado se a variação não pertencer ao produto
   * @throws ErroRegraNegocio ao inativar a última variação ativa de um produto ativo
   * @throws ErroConflito se o novo nome já existir no produto
   */
  /**
   * Guarda (ou troca) a foto do produto.
   * @param dataUrl - Foto em "data:image/...;base64,..." (JPG, PNG ou WebP, até 1,5 MB)
   * @throws ErroNaoEncontrado se o produto não existir
   * @throws ErroValidacao se o arquivo não for uma foto válida
   */
  async salvarImagem(id: string, dataUrl: string): Promise<ProdutoCompleto> {
    await this.buscarPorId(id);
    const { tipo, conteudo } = lerImagem(dataUrl);
    await this.prisma.produtoImagem.upsert({
      where: { id_produto: id },
      create: { id_produto: id, tipo, conteudo, tamanho: conteudo.length },
      update: { tipo, conteudo, tamanho: conteudo.length },
    });
    return this.buscarPorId(id);
  }

  /**
   * Bytes da foto, para exibir.
   * @throws ErroNaoEncontrado se o produto não tiver foto
   */
  async buscarImagem(id: string): Promise<{ tipo: string; conteudo: Uint8Array }> {
    const imagem = await this.prisma.produtoImagem.findUnique({ where: { id_produto: id }, select: { tipo: true, conteudo: true } });
    if (!imagem) throw new ErroNaoEncontrado('Este produto não tem foto.');
    return imagem;
  }

  /** Remove a foto do produto (se não tiver, não faz nada). */
  async removerImagem(id: string): Promise<void> {
    await this.prisma.produtoImagem.deleteMany({ where: { id_produto: id } });
  }

  async atualizarVariacao(idProduto: string, idVariacao: string, dados: AtualizarVariacaoDto): Promise<ProdutoVariacao> {
    const produto = await this.buscarPorId(idProduto);
    const variacao = produto.variacoes.find((v) => v.id === idVariacao);
    if (!variacao) throw new ErroNaoEncontrado('Variação não encontrada neste produto.');

    const inativando = dados.status === StatusCadastro.INATIVO && variacao.status === StatusCadastro.ATIVO;
    if (inativando && produto.status === StatusCadastro.ATIVO) {
      const outrasAtivas = produto.variacoes.filter((v) => v.id !== idVariacao && v.status === StatusCadastro.ATIVO);
      if (outrasAtivas.length === 0) {
        throw new ErroRegraNegocio(
          'Esta é a única variação ativa do produto. Cadastre outra ou inative o produto inteiro.',
        );
      }
    }

    try {
      return await this.prisma.produtoVariacao.update({
        where: { id: idVariacao },
        data: { nome: dados.nome, preco_venda: dados.precoVenda, status: dados.status },
      });
    } catch (erro) {
      if (ehViolacaoUnicidade(erro)) throw new ErroConflito(`O produto já tem a variação "${dados.nome}".`);
      throw erro;
    }
  }
}

/**
 * Recusa variações repetidas no mesmo cadastro, sem diferenciar maiúsculas.
 * @throws ErroValidacao listando o nome repetido
 */
export function garantirNomesDistintos(variacoes: VariacaoDto[]): void {
  const vistos = new Set<string>();
  for (const variacao of variacoes) {
    const chave = variacao.nome.toLowerCase();
    if (vistos.has(chave)) throw new ErroValidacao(`A variação "${variacao.nome}" aparece mais de uma vez.`);
    vistos.add(chave);
  }
}
