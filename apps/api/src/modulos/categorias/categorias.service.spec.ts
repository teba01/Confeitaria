import { StatusCadastro } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { ErroConflito, ErroNaoEncontrado, ErroRegraNegocio } from '../../comum/erros/erros';
import type { PrismaService } from '../../comum/prisma/prisma.service';
import { CategoriasService } from './categorias.service';

/** Testes das regras de categorias. O banco é simulado. */

const ID = 'c0000000-0000-4000-8000-000000000001';
const categoria = (extra: object = {}) => ({
  id: ID,
  nome: 'Laticínios',
  status: StatusCadastro.ATIVO,
  criado_em: new Date(),
  atualizado_em: new Date(),
  ...extra,
});

function criarServico(tabela: Record<string, unknown>, itensAtivos = 0) {
  const contar = vi.fn().mockResolvedValue(itensAtivos);
  const prisma = {
    categoriaIngrediente: tabela,
    categoriaProduto: tabela,
    ingrediente: { count: contar },
    produto: { count: contar },
  } as unknown as PrismaService;
  return { servico: new CategoriasService(prisma), contar };
}

describe('CategoriasService', () => {
  it('cria quando o nome está livre', async () => {
    const create = vi.fn().mockResolvedValue(categoria());
    const { servico } = criarServico({ findFirst: vi.fn().mockResolvedValue(null), create });
    await servico.criar('ingrediente', { nome: 'Laticínios' });
    expect(create).toHaveBeenCalledWith({ data: { nome: 'Laticínios' } });
  });

  it('recusa nome repetido mesmo com maiúsculas diferentes', async () => {
    const findFirst = vi.fn().mockResolvedValue(categoria());
    const { servico } = criarServico({ findFirst, create: vi.fn() });
    await expect(servico.criar('ingrediente', { nome: 'LATICÍNIOS' })).rejects.toThrow(ErroConflito);
    expect(findFirst.mock.calls[0][0].where.nome).toEqual({ equals: 'LATICÍNIOS', mode: 'insensitive' });
  });

  it('não inativa categoria com itens ativos', async () => {
    const { servico } = criarServico({ findUnique: vi.fn().mockResolvedValue(categoria()), update: vi.fn() }, 3);
    await expect(servico.atualizar('produto', ID, { status: StatusCadastro.INATIVO })).rejects.toThrow(
      'há 3 produto(s) ativo(s)',
    );
  });

  it('inativa categoria sem itens ativos', async () => {
    const update = vi.fn().mockResolvedValue(categoria({ status: StatusCadastro.INATIVO }));
    const { servico } = criarServico({ findUnique: vi.fn().mockResolvedValue(categoria()), update }, 0);
    await servico.atualizar('ingrediente', ID, { status: StatusCadastro.INATIVO });
    expect(update).toHaveBeenCalled();
  });

  it('exigirAtiva recusa categoria inativa e inexistente', async () => {
    const inativa = criarServico({ findUnique: vi.fn().mockResolvedValue(categoria({ status: StatusCadastro.INATIVO })) });
    await expect(inativa.servico.exigirAtiva('ingrediente', ID)).rejects.toThrow(ErroRegraNegocio);

    const inexistente = criarServico({ findUnique: vi.fn().mockResolvedValue(null) });
    await expect(inexistente.servico.exigirAtiva('ingrediente', ID)).rejects.toThrow(ErroNaoEncontrado);
  });
});
