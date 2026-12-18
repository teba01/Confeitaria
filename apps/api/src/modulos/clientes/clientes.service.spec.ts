import { describe, expect, it, vi } from 'vitest';
import { GeradorCodigoService } from '../../comum/codigos/gerador-codigo.service';
import { ErroNaoEncontrado } from '../../comum/erros/erros';
import type { PrismaService } from '../../comum/prisma/prisma.service';
import { FornecedoresService } from '../fornecedores/fornecedores.service';
import { ClientesService } from './clientes.service';

/** Testes de clientes e fornecedores. O banco é simulado. */

function prismaFalso(tabela: Record<string, unknown>) {
  return {
    cliente: tabela,
    fornecedor: tabela,
    $transaction: vi.fn(async (consultas: Promise<unknown>[]) => Promise.all(consultas)),
  } as unknown as PrismaService;
}
const gerador = () =>
  new GeradorCodigoService({
    cliente: { count: vi.fn().mockResolvedValue(0) },
    fornecedor: { count: vi.fn().mockResolvedValue(0) },
  } as unknown as PrismaService);

describe('ClientesService', () => {
  it('cria cliente com código CLI aleatório', async () => {
    const create = vi.fn(async (args) => args.data);
    const servico = new ClientesService(prismaFalso({ create }), gerador());
    const cliente = await servico.criar({ nome: 'Maria', whatsapp: '11987654321' });
    expect(cliente.codigo).toMatch(/^CLI-\d{6}$/);
  });

  it('busca também pelo telefone, ignorando a formatação digitada', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const servico = new ClientesService(prismaFalso({ findMany, count: vi.fn().mockResolvedValue(0) }), gerador());
    await servico.listar({ busca: '(11) 98765' });
    const condicoes = findMany.mock.calls[0][0].where.OR;
    expect(condicoes).toContainEqual({ whatsapp: { contains: '1198765' } });
  });

  it('lista só ativos e pagina', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const servico = new ClientesService(prismaFalso({ findMany, count: vi.fn().mockResolvedValue(73) }), gerador());
    const resultado = await servico.listar({ pagina: 2, limite: 20 });
    expect(findMany.mock.calls[0][0]).toMatchObject({ where: { status: 'ATIVO' }, skip: 20, take: 20 });
    expect(resultado).toMatchObject({ total: 73, pagina: 2, limite: 20 });
  });

  it('avisa quando o cliente não existe', async () => {
    const servico = new ClientesService(prismaFalso({ findUnique: vi.fn().mockResolvedValue(null) }), gerador());
    await expect(servico.atualizar('x', { nome: 'Novo' })).rejects.toThrow(ErroNaoEncontrado);
  });
});

describe('FornecedoresService', () => {
  it('cria fornecedor com código FOR aleatório', async () => {
    const create = vi.fn(async (args) => args.data);
    const servico = new FornecedoresService(prismaFalso({ create }), gerador());
    const fornecedor = await servico.criar({ nome: 'Atacadão Doce' });
    expect(fornecedor.codigo).toMatch(/^FOR-\d{6}$/);
  });
});
