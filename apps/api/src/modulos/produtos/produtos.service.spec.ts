import { StatusCadastro } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { GeradorCodigoService } from '../../comum/codigos/gerador-codigo.service';
import { ErroConflito, ErroNaoEncontrado, ErroRegraNegocio, ErroValidacao } from '../../comum/erros/erros';
import type { PrismaService } from '../../comum/prisma/prisma.service';
import type { CategoriasService } from '../categorias/categorias.service';
import { garantirNomesDistintos, ProdutosService } from './produtos.service';

/** Testes das Seções 8 e 9 (produtos e variações). O banco é simulado. */

const variacao = (id: string, status: StatusCadastro = StatusCadastro.ATIVO) => ({ id, nome: id, status });
const produto = (variacoes: ReturnType<typeof variacao>[], status: StatusCadastro = StatusCadastro.ATIVO) => ({
  id: 'p1',
  id_categoria: 'cat',
  status,
  variacoes,
});

function criarServico(tabelas: Record<string, unknown>) {
  const prisma = tabelas as unknown as PrismaService;
  const gerador = new GeradorCodigoService({ produto: { count: vi.fn().mockResolvedValue(0) } } as unknown as PrismaService);
  const categorias = { exigirAtiva: vi.fn().mockResolvedValue({}) } as unknown as CategoriasService;
  return new ProdutosService(prisma, gerador, categorias);
}

describe('ProdutosService', () => {
  it('cria produto com código PRO e as três variações de preço', async () => {
    const create = vi.fn(async (args) => args);
    const servico = criarServico({ produto: { create } });
    await servico.criar({
      nome: 'Bolo de chocolate',
      idCategoria: 'cat',
      unidadeVenda: 'unidade',
      variacoes: [
        { nome: '1 kg', precoVenda: 90 },
        { nome: '2 kg', precoVenda: 150 },
        { nome: '3 kg', precoVenda: 210 },
      ],
    });
    const dados = create.mock.calls[0][0].data;
    expect(dados.codigo).toMatch(/^PRO-\d{6}$/);
    expect(dados.variacoes.create).toEqual([
      { nome: '1 kg', preco_venda: 90 },
      { nome: '2 kg', preco_venda: 150 },
      { nome: '3 kg', preco_venda: 210 },
    ]);
  });

  it('recusa variações repetidas no mesmo cadastro', () => {
    expect(() =>
      garantirNomesDistintos([
        { nome: '1 kg', precoVenda: 90 },
        { nome: '1 KG', precoVenda: 95 },
      ]),
    ).toThrow(ErroValidacao);
  });

  it('não inativa a única variação ativa de um produto ativo', async () => {
    const servico = criarServico({
      produto: { findUnique: vi.fn().mockResolvedValue(produto([variacao('v1'), variacao('v2', StatusCadastro.INATIVO)])) },
      produtoVariacao: { update: vi.fn() },
    });
    await expect(servico.atualizarVariacao('p1', 'v1', { status: StatusCadastro.INATIVO })).rejects.toThrow(
      ErroRegraNegocio,
    );
  });

  it('inativa uma variação quando sobra outra ativa', async () => {
    const update = vi.fn().mockResolvedValue({});
    const servico = criarServico({
      produto: { findUnique: vi.fn().mockResolvedValue(produto([variacao('v1'), variacao('v2')])) },
      produtoVariacao: { update },
    });
    await servico.atualizarVariacao('p1', 'v1', { status: StatusCadastro.INATIVO });
    expect(update).toHaveBeenCalled();
  });

  it('não altera variação de outro produto', async () => {
    const servico = criarServico({
      produto: { findUnique: vi.fn().mockResolvedValue(produto([variacao('v1')])) },
      produtoVariacao: { update: vi.fn() },
    });
    await expect(servico.atualizarVariacao('p1', 'v-de-outro', { precoVenda: 10 })).rejects.toThrow(ErroNaoEncontrado);
  });

  it('não reativa produto sem variação ativa', async () => {
    const servico = criarServico({
      produto: {
        findUnique: vi.fn().mockResolvedValue(produto([variacao('v1', StatusCadastro.INATIVO)], StatusCadastro.INATIVO)),
        update: vi.fn(),
      },
    });
    await expect(servico.atualizar('p1', { status: StatusCadastro.ATIVO })).rejects.toThrow(ErroRegraNegocio);
  });

  it('avisa quando a variação nova repete um nome', async () => {
    const servico = criarServico({
      produto: { findUnique: vi.fn().mockResolvedValue(produto([variacao('1 kg')])) },
      produtoVariacao: { create: vi.fn().mockRejectedValue({ code: 'P2002', meta: { target: ['id_produto', 'nome'] }, message: '' }) },
    });
    await expect(servico.adicionarVariacao('p1', { nome: '1 kg', precoVenda: 90 })).rejects.toThrow(ErroConflito);
  });
});
