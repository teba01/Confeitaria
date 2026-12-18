import { Prisma, StatusCadastro } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { GeradorCodigoService } from '../../comum/codigos/gerador-codigo.service';
import { ErroRegraNegocio, ErroValidacao } from '../../comum/erros/erros';
import type { PrismaService } from '../../comum/prisma/prisma.service';
import type { CategoriasService } from '../categorias/categorias.service';
import type { UnidadesService } from '../unidades/unidades.service';
import { IngredientesService } from './ingredientes.service';

/**
 * Testes da Seção 4 (conversão de unidades) aplicada ao cadastro de
 * ingredientes. Unidades: kg→g tem conversão 1000; placa→un não tem.
 */

const UNIDADES: Record<string, { id: string; sigla: string; nome: string }> = {
  kg: { id: 'u-kg', sigla: 'kg', nome: 'Quilograma' },
  g: { id: 'u-g', sigla: 'g', nome: 'Grama' },
  pl: { id: 'u-pl', sigla: 'pl', nome: 'Placa' },
  un: { id: 'u-un', sigla: 'un', nome: 'Unidade' },
};

function unidadesFalsas(): UnidadesService {
  return {
    buscarPorSigla: vi.fn(async (sigla: string) => {
      if (!UNIDADES[sigla]) throw new ErroValidacao(`Unidade "${sigla}" não existe.`);
      return UNIDADES[sigla];
    }),
    buscarFator: vi.fn(async (origem: string, destino: string) => {
      if (origem === destino) return { fator: new Prisma.Decimal(1) };
      if (origem === 'u-kg' && destino === 'u-g') return { fator: new Prisma.Decimal(1000) };
      return null;
    }),
  } as unknown as UnidadesService;
}

function criarServico(prismaExtra: Record<string, unknown> = {}) {
  const prisma = { ingrediente: { create: vi.fn(async (args) => args), update: vi.fn(async (args) => args) }, ...prismaExtra };
  const gerador = new GeradorCodigoService({ ingrediente: { count: vi.fn().mockResolvedValue(0) } } as unknown as PrismaService);
  const categorias = { exigirAtiva: vi.fn().mockResolvedValue({}) } as unknown as CategoriasService;
  const servico = new IngredientesService(prisma as unknown as PrismaService, gerador, categorias, unidadesFalsas());
  return { servico, prisma, categorias };
}

describe('IngredientesService — conversão de unidades', () => {
  it('kg → g: calcula 1000 sozinho, sem o usuário informar', async () => {
    const { servico } = criarServico();
    const resultado = await servico.resolverEmbalagem('kg', 'g');
    expect(resultado.quantidade_por_embalagem.toNumber()).toBe(1000);
  });

  it('mesma unidade: quantidade 1', async () => {
    const { servico } = criarServico();
    expect((await servico.resolverEmbalagem('un', 'un')).quantidade_por_embalagem.toNumber()).toBe(1);
  });

  it('placa → ovo: usa a quantidade informada (30 ovos)', async () => {
    const { servico } = criarServico();
    expect((await servico.resolverEmbalagem('pl', 'un', 30)).quantidade_por_embalagem.toNumber()).toBe(30);
  });

  it('placa → ovo sem quantidade: pede para informar', async () => {
    const { servico } = criarServico();
    await expect(servico.resolverEmbalagem('pl', 'un')).rejects.toThrow('Informe quantos(as) unidade(s) vêm em 1 placa');
  });

  it('kg → g com quantidade diferente de 1000: recusa', async () => {
    const { servico } = criarServico();
    await expect(servico.resolverEmbalagem('kg', 'g', 500)).rejects.toThrow('1 kg sempre equivale a 1000 g');
  });

  it('unidade inexistente: recusa', async () => {
    const { servico } = criarServico();
    await expect(servico.resolverEmbalagem('tonel', 'g')).rejects.toThrow(ErroValidacao);
  });
});

describe('IngredientesService — cadastro', () => {
  it('cria com código ING aleatório e confere a categoria', async () => {
    const { servico, prisma, categorias } = criarServico();
    await servico.criar({ nome: 'Ovo', idCategoria: 'cat', unidadeCompra: 'pl', unidadeConsumo: 'un', quantidadePorEmbalagem: 30 });

    const dados = (prisma.ingrediente.create as ReturnType<typeof vi.fn>).mock.calls[0][0].data;
    expect(dados.codigo).toMatch(/^ING-\d{6}$/);
    expect(dados.quantidade_por_embalagem.toNumber()).toBe(30);
    expect(dados.estoque_minimo).toBe(0);
    expect(categorias.exigirAtiva).toHaveBeenCalledWith('ingrediente', 'cat');
  });

  it('não deixa mudar a unidade de um ingrediente que já tem movimentação de estoque', async () => {
    const atual = {
      id: 'i1',
      id_categoria: 'cat',
      quantidade_por_embalagem: new Prisma.Decimal(30),
      unidade_compra: UNIDADES.pl,
      unidade_consumo: UNIDADES.un,
      status: StatusCadastro.ATIVO,
    };
    const { servico } = criarServico({
      ingrediente: { findUnique: vi.fn().mockResolvedValue(atual), update: vi.fn() },
      movimentacaoEstoque: { count: vi.fn().mockResolvedValue(4) },
    });
    await expect(servico.atualizar('i1', { quantidadePorEmbalagem: 12 })).rejects.toThrow(ErroRegraNegocio);
  });

  it('permite mudar nome e estoque mínimo mesmo com movimentação', async () => {
    const atual = {
      id: 'i1',
      id_categoria: 'cat',
      quantidade_por_embalagem: new Prisma.Decimal(30),
      unidade_compra: UNIDADES.pl,
      unidade_consumo: UNIDADES.un,
    };
    const update = vi.fn().mockResolvedValue(atual);
    const count = vi.fn().mockResolvedValue(4);
    const { servico } = criarServico({
      ingrediente: { findUnique: vi.fn().mockResolvedValue(atual), update },
      movimentacaoEstoque: { count },
    });
    await servico.atualizar('i1', { nome: 'Ovo vermelho', estoqueMinimo: 24, quantidadePorEmbalagem: 30 });
    expect(count).not.toHaveBeenCalled();
    expect(update.mock.calls[0][0].data).toMatchObject({ nome: 'Ovo vermelho', estoque_minimo: 24 });
  });
});
