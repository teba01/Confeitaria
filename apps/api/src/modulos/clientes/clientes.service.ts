import { Injectable } from '@nestjs/common';
import { Cliente, Prisma } from '@prisma/client';
import { GeradorCodigoService, PrefixoCodigo } from '../../comum/codigos/gerador-codigo.service';
import { ErroNaoEncontrado } from '../../comum/erros/erros';
import { calcularPaginacao, filtroStatus, ParametrosListagemDto, ResultadoPaginado } from '../../comum/listagem/listagem';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { AtualizarClienteDto, CriarClienteDto } from './dto/cliente.dto';

/**
 * Cadastro de clientes (Seção 12 dos requisitos).
 *
 * - Código CLI-xxxxxx gerado automaticamente (Decisão 4);
 * - Nunca é excluído: é inativado (status INATIVO), para preservar o
 *   histórico de orçamentos e pedidos.
 */
@Injectable()
export class ClientesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gerador: GeradorCodigoService,
  ) {}

  /**
   * Lista clientes com busca e paginação, ordenados por nome.
   * A busca procura no nome, código, e-mail, telefone e WhatsApp.
   */
  async listar(parametros: ParametrosListagemDto): Promise<ResultadoPaginado<Cliente>> {
    const { pagina, limite, skip, take } = calcularPaginacao(parametros);
    const where: Prisma.ClienteWhereInput = { ...filtroStatus(parametros.inativos), ...this.filtroBusca(parametros.busca) };

    const [itens, total] = await this.prisma.$transaction([
      this.prisma.cliente.findMany({ where, orderBy: { nome: 'asc' }, skip, take }),
      this.prisma.cliente.count({ where }),
    ]);
    return { itens, total, pagina, limite };
  }

  /**
   * Busca um cliente pelo id.
   * @throws ErroNaoEncontrado se não existir
   */
  async buscarPorId(id: string): Promise<Cliente> {
    const cliente = await this.prisma.cliente.findUnique({ where: { id } });
    if (!cliente) throw new ErroNaoEncontrado('Cliente não encontrado.');
    return cliente;
  }

  /** Cadastra um cliente com código CLI-xxxxxx único. */
  criar(dados: CriarClienteDto): Promise<Cliente> {
    return this.gerador.criarComCodigoUnico(PrefixoCodigo.CLIENTE, (codigo) =>
      this.prisma.cliente.create({ data: { ...dados, codigo } }),
    );
  }

  /**
   * Altera dados ou status do cliente. O código nunca muda.
   * @throws ErroNaoEncontrado se não existir
   */
  async atualizar(id: string, dados: AtualizarClienteDto): Promise<Cliente> {
    await this.buscarPorId(id);
    return this.prisma.cliente.update({ where: { id }, data: dados });
  }

  /**
   * Monta o filtro de busca. Se o texto tiver dígitos, procura também
   * nos telefones (ignorando a formatação digitada).
   */
  private filtroBusca(busca?: string): Prisma.ClienteWhereInput {
    if (!busca) return {};
    const contem = { contains: busca, mode: Prisma.QueryMode.insensitive };
    const condicoes: Prisma.ClienteWhereInput[] = [{ nome: contem }, { codigo: contem }, { email: contem }];
    const digitos = busca.replace(/\D/g, '');
    if (digitos.length >= 4) {
      condicoes.push({ telefone: { contains: digitos } }, { whatsapp: { contains: digitos } });
    }
    return { OR: condicoes };
  }
}
