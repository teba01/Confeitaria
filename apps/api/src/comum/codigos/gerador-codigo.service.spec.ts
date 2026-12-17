import { describe, expect, it, vi } from 'vitest';
import { ErroRegraNegocio } from '../erros/erros';
import type { PrismaService } from '../prisma/prisma.service';
import { GeradorCodigoService, MAXIMO_TENTATIVAS, PrefixoCodigo } from './gerador-codigo.service';

/**
 * Testes da Seção 3 dos requisitos — Código aleatório.
 * O banco é simulado: cada tabela tem só o método `count`.
 */

/** Cria um Prisma falso em que `count` devolve os valores informados, em ordem. */
function criarPrismaFalso(contagens: number[] = []) {
  const count = vi.fn();
  contagens.forEach((valor) => count.mockResolvedValueOnce(valor));
  count.mockResolvedValue(0);
  const tabela = { count };
  return {
    prisma: { ingrediente: tabela, produto: tabela, cliente: tabela, fornecedor: tabela } as unknown as PrismaService,
    count,
  };
}

/** Simula o erro que o Prisma lança quando o UNIQUE do código é violado. */
function erroCodigoDuplicado() {
  return Object.assign(new Error('Unique constraint failed'), { code: 'P2002', meta: { target: ['codigo'] } });
}

describe('GeradorCodigoService', () => {
  describe('gerarCandidato', () => {
    it.each([
      [PrefixoCodigo.INGREDIENTE, /^ING-\d{6}$/],
      [PrefixoCodigo.PRODUTO, /^PRO-\d{6}$/],
      [PrefixoCodigo.CLIENTE, /^CLI-\d{6}$/],
      [PrefixoCodigo.FORNECEDOR, /^FOR-\d{6}$/],
    ])('gera código com prefixo %s e 6 dígitos', (prefixo, formato) => {
      const { prisma } = criarPrismaFalso();
      const gerador = new GeradorCodigoService(prisma);
      expect(gerador.gerarCandidato(prefixo)).toMatch(formato);
    });

    it('nunca gera número com zero à esquerda (sempre entre 100000 e 999999)', () => {
      const gerador = new GeradorCodigoService(criarPrismaFalso().prisma);
      for (let i = 0; i < 2_000; i++) {
        const numero = Number(gerador.gerarCandidato(PrefixoCodigo.PRODUTO).slice(4));
        expect(numero).toBeGreaterThanOrEqual(100_000);
        expect(numero).toBeLessThanOrEqual(999_999);
      }
    });

    it('é aleatório e não sequencial', () => {
      const gerador = new GeradorCodigoService(criarPrismaFalso().prisma);
      const numeros = Array.from({ length: 200 }, () => Number(gerador.gerarCandidato(PrefixoCodigo.INGREDIENTE).slice(4)));

      // Praticamente todos diferentes entre si.
      expect(new Set(numeros).size).toBeGreaterThan(195);

      // Não segue a ordem crescente de um contador.
      const crescentesConsecutivos = numeros.slice(1).filter((n, i) => n === numeros[i] + 1).length;
      expect(crescentesConsecutivos).toBeLessThan(3);
    });
  });

  describe('gerarCodigoUnico', () => {
    it('devolve o primeiro código que não existe no banco', async () => {
      const { prisma, count } = criarPrismaFalso([0]);
      const codigo = await new GeradorCodigoService(prisma).gerarCodigoUnico(PrefixoCodigo.INGREDIENTE);
      expect(codigo).toMatch(/^ING-\d{6}$/);
      expect(count).toHaveBeenCalledTimes(1);
      expect(count).toHaveBeenCalledWith({ where: { codigo } });
    });

    it('gera outro código quando o primeiro já existe', async () => {
      const { prisma, count } = criarPrismaFalso([1, 1, 0]);
      await new GeradorCodigoService(prisma).gerarCodigoUnico(PrefixoCodigo.PRODUTO);
      expect(count).toHaveBeenCalledTimes(3);
    });

    it('desiste com erro claro depois do limite de tentativas', async () => {
      const { prisma } = criarPrismaFalso(Array(MAXIMO_TENTATIVAS).fill(1));
      await expect(new GeradorCodigoService(prisma).gerarCodigoUnico(PrefixoCodigo.CLIENTE)).rejects.toThrow(
        ErroRegraNegocio,
      );
    });
  });

  describe('criarComCodigoUnico', () => {
    it('grava com o código gerado', async () => {
      const gerador = new GeradorCodigoService(criarPrismaFalso().prisma);
      const criar = vi.fn(async (codigo: string) => ({ id: '1', codigo }));

      const resultado = await gerador.criarComCodigoUnico(PrefixoCodigo.FORNECEDOR, criar);

      expect(criar).toHaveBeenCalledTimes(1);
      expect(resultado.codigo).toMatch(/^FOR-\d{6}$/);
    });

    it('tenta de novo com outro código se o banco acusar código duplicado (cadastro simultâneo)', async () => {
      const gerador = new GeradorCodigoService(criarPrismaFalso().prisma);
      const criar = vi
        .fn<(codigo: string) => Promise<{ codigo: string }>>()
        .mockRejectedValueOnce(erroCodigoDuplicado())
        .mockImplementationOnce(async (codigo: string) => ({ codigo }));

      const resultado = await gerador.criarComCodigoUnico(PrefixoCodigo.INGREDIENTE, criar);

      expect(criar).toHaveBeenCalledTimes(2);
      expect(resultado.codigo).toMatch(/^ING-\d{6}$/);
    });

    it('não engole outros erros: repassa sem tentar de novo', async () => {
      const gerador = new GeradorCodigoService(criarPrismaFalso().prisma);
      const falha = new Error('Banco fora do ar');
      const criar = vi.fn().mockRejectedValue(falha);

      await expect(gerador.criarComCodigoUnico(PrefixoCodigo.PRODUTO, criar)).rejects.toBe(falha);
      expect(criar).toHaveBeenCalledTimes(1);
    });

    it('falha com erro claro se todas as gravações colidirem', async () => {
      const gerador = new GeradorCodigoService(criarPrismaFalso().prisma);
      const criar = vi.fn().mockRejectedValue(erroCodigoDuplicado());

      await expect(gerador.criarComCodigoUnico(PrefixoCodigo.CLIENTE, criar)).rejects.toThrow(ErroRegraNegocio);
      expect(criar).toHaveBeenCalledTimes(MAXIMO_TENTATIVAS);
    });
  });
});
