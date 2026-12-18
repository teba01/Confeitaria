import { Injectable } from '@nestjs/common';
import { Fornecedor, Prisma } from '@prisma/client';
import { GeradorCodigoService, PrefixoCodigo } from '../../comum/codigos/gerador-codigo.service';
import { ErroNaoEncontrado } from '../../comum/erros/erros';
import { calcularPaginacao, filtroStatus, ParametrosListagemDto, ResultadoPaginado } from '../../comum/listagem/listagem';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { AtualizarFornecedorDto, CriarFornecedorDto } from './dto/fornecedor.dto';

/**
 * Cadastro de fornecedores de ingredientes e materiais.
 *
 * - Código FOR-xxxxxx gerado automaticamente (Decisão 4);
 * - Nunca é excluído: é inativado, para preservar o histórico de compras.
 */
@Injectable()
export class FornecedoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gerador: GeradorCodigoService,
  ) {}

  /** Lista fornecedores com busca (nome, código, e-mail) e paginação. */
  async listar(parametros: ParametrosListagemDto): Promise<ResultadoPaginado<Fornecedor>> {
    const { pagina, limite, skip, take } = calcularPaginacao(parametros);
    const contem = parametros.busca ? { contains: parametros.busca, mode: Prisma.QueryMode.insensitive } : undefined;
    const where: Prisma.FornecedorWhereInput = {
      ...filtroStatus(parametros.inativos),
      ...(contem ? { OR: [{ nome: contem }, { codigo: contem }, { email: contem }] } : {}),
    };

    const [itens, total] = await this.prisma.$transaction([
      this.prisma.fornecedor.findMany({ where, orderBy: { nome: 'asc' }, skip, take }),
      this.prisma.fornecedor.count({ where }),
    ]);
    return { itens, total, pagina, limite };
  }

  /**
   * Busca um fornecedor pelo id.
   * @throws ErroNaoEncontrado se não existir
   */
  async buscarPorId(id: string): Promise<Fornecedor> {
    const fornecedor = await this.prisma.fornecedor.findUnique({ where: { id } });
    if (!fornecedor) throw new ErroNaoEncontrado('Fornecedor não encontrado.');
    return fornecedor;
  }

  /** Cadastra um fornecedor com código FOR-xxxxxx único. */
  criar(dados: CriarFornecedorDto): Promise<Fornecedor> {
    return this.gerador.criarComCodigoUnico(PrefixoCodigo.FORNECEDOR, (codigo) =>
      this.prisma.fornecedor.create({ data: { ...dados, codigo } }),
    );
  }

  /**
   * Altera dados ou status do fornecedor. O código nunca muda.
   * @throws ErroNaoEncontrado se não existir
   */
  async atualizar(id: string, dados: AtualizarFornecedorDto): Promise<Fornecedor> {
    await this.buscarPorId(id);
    return this.prisma.fornecedor.update({ where: { id }, data: dados });
  }
}
