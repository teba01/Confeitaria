import { Injectable } from '@nestjs/common';
import { StatusCadastro } from '@prisma/client';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { ErroConflito, ErroNaoEncontrado, ErroRegraNegocio } from '../../comum/erros/erros';
import { ehViolacaoUnicidade } from '../../comum/erros/prisma-erros';
import { filtroStatus } from '../../comum/listagem/listagem';
import { AtualizarCategoriaDto, CriarCategoriaDto } from './dto/categoria.dto';

/** Os dois tipos de categoria do sistema (tabelas separadas, Seção 37). */
export type TipoCategoria = 'ingrediente' | 'produto';

/** Formato de uma categoria (igual nas duas tabelas). */
export interface Categoria {
  id: string;
  nome: string;
  status: StatusCadastro;
  criado_em: Date;
  atualizado_em: Date;
}

/** Operações do Prisma usadas aqui, comuns às duas tabelas de categoria. */
interface TabelaCategoria {
  findMany(args: object): Promise<Categoria[]>;
  findUnique(args: object): Promise<Categoria | null>;
  findFirst(args: object): Promise<Categoria | null>;
  create(args: object): Promise<Categoria>;
  update(args: object): Promise<Categoria>;
}

/** Nome do tipo, usado nas mensagens ao usuário. */
const ROTULO: Record<TipoCategoria, string> = {
  ingrediente: 'categoria de ingrediente',
  produto: 'categoria de produto',
};

/**
 * Cadastro de categorias de ingrediente e de produto.
 *
 * Regras:
 * - Nome único dentro do tipo, sem diferenciar maiúsculas de minúsculas
 *   ("Laticínios" e "laticínios" são a mesma categoria);
 * - Nunca é excluída: é inativada;
 * - Não pode ser inativada enquanto houver itens ativos nela.
 */
@Injectable()
export class CategoriasService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lista as categorias do tipo, ordenadas por nome.
   * @param tipo - 'ingrediente' ou 'produto'
   * @param incluirInativas - Se true, traz também as inativas
   */
  listar(tipo: TipoCategoria, incluirInativas = false): Promise<Categoria[]> {
    return this.tabela(tipo).findMany({ where: filtroStatus(incluirInativas), orderBy: { nome: 'asc' } });
  }

  /**
   * Busca uma categoria pelo id.
   * @throws ErroNaoEncontrado se não existir
   */
  async buscarPorId(tipo: TipoCategoria, id: string): Promise<Categoria> {
    const categoria = await this.tabela(tipo).findUnique({ where: { id } });
    if (!categoria) throw new ErroNaoEncontrado(`${capitalizar(ROTULO[tipo])} não encontrada.`);
    return categoria;
  }

  /**
   * Garante que a categoria existe e está ativa. Usado ao cadastrar
   * ingredientes e produtos.
   * @throws ErroNaoEncontrado se não existir
   * @throws ErroRegraNegocio se estiver inativa
   */
  async exigirAtiva(tipo: TipoCategoria, id: string): Promise<Categoria> {
    const categoria = await this.buscarPorId(tipo, id);
    if (categoria.status !== StatusCadastro.ATIVO) {
      throw new ErroRegraNegocio(`A ${ROTULO[tipo]} "${categoria.nome}" está inativa.`);
    }
    return categoria;
  }

  /**
   * Cria uma categoria.
   * @throws ErroConflito se já existir uma com o mesmo nome
   */
  async criar(tipo: TipoCategoria, dados: CriarCategoriaDto): Promise<Categoria> {
    await this.garantirNomeLivre(tipo, dados.nome);
    try {
      return await this.tabela(tipo).create({ data: { nome: dados.nome } });
    } catch (erro) {
      if (ehViolacaoUnicidade(erro, 'nome')) throw this.erroNomeRepetido(tipo, dados.nome);
      throw erro;
    }
  }

  /**
   * Altera o nome ou o status de uma categoria.
   * @throws ErroNaoEncontrado se não existir
   * @throws ErroConflito se o novo nome já existir
   * @throws ErroRegraNegocio ao inativar uma categoria com itens ativos
   */
  async atualizar(tipo: TipoCategoria, id: string, dados: AtualizarCategoriaDto): Promise<Categoria> {
    const atual = await this.buscarPorId(tipo, id);

    if (dados.nome && dados.nome.toLowerCase() !== atual.nome.toLowerCase()) {
      await this.garantirNomeLivre(tipo, dados.nome, id);
    }

    if (dados.status === StatusCadastro.INATIVO && atual.status === StatusCadastro.ATIVO) {
      const emUso = await this.contarItensAtivos(tipo, id);
      if (emUso > 0) {
        throw new ErroRegraNegocio(
          `Não é possível inativar: há ${emUso} ${tipo === 'ingrediente' ? 'ingrediente(s)' : 'produto(s)'} ativo(s) nesta categoria.`,
        );
      }
    }

    try {
      return await this.tabela(tipo).update({ where: { id }, data: dados });
    } catch (erro) {
      if (ehViolacaoUnicidade(erro, 'nome')) throw this.erroNomeRepetido(tipo, dados.nome ?? '');
      throw erro;
    }
  }

  /** Devolve a tabela do Prisma correspondente ao tipo. */
  private tabela(tipo: TipoCategoria): TabelaCategoria {
    return (tipo === 'ingrediente'
      ? this.prisma.categoriaIngrediente
      : this.prisma.categoriaProduto) as unknown as TabelaCategoria;
  }

  /** Conta ingredientes ou produtos ativos ligados à categoria. */
  private contarItensAtivos(tipo: TipoCategoria, idCategoria: string): Promise<number> {
    const filtro = { where: { id_categoria: idCategoria, status: StatusCadastro.ATIVO } };
    return tipo === 'ingrediente' ? this.prisma.ingrediente.count(filtro) : this.prisma.produto.count(filtro);
  }

  /**
   * Recusa nome já usado por outra categoria do mesmo tipo (sem diferenciar maiúsculas).
   * @param idIgnorado - Na alteração, a própria categoria
   */
  private async garantirNomeLivre(tipo: TipoCategoria, nome: string, idIgnorado?: string): Promise<void> {
    const existente = await this.tabela(tipo).findFirst({
      where: { nome: { equals: nome, mode: 'insensitive' }, ...(idIgnorado ? { NOT: { id: idIgnorado } } : {}) },
    });
    if (existente) throw this.erroNomeRepetido(tipo, existente.nome);
  }

  private erroNomeRepetido(tipo: TipoCategoria, nome: string): ErroConflito {
    return new ErroConflito(`Já existe a ${ROTULO[tipo]} "${nome}".`);
  }
}

/** Primeira letra maiúscula. */
function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
