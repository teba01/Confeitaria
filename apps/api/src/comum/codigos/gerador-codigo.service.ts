import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ErroRegraNegocio } from '../erros/erros';
import { ehViolacaoUnicidade } from '../erros/prisma-erros';

/**
 * Prefixos dos códigos gerados automaticamente.
 * ING e PRO: Seção 3 dos requisitos. CLI e FOR: Decisão 4 da arquitetura.
 */
export enum PrefixoCodigo {
  INGREDIENTE = 'ING',
  PRODUTO = 'PRO',
  CLIENTE = 'CLI',
  FORNECEDOR = 'FOR',
}

/** Menor e maior número de 6 dígitos (o maior é exclusivo no randomInt). */
const NUMERO_MINIMO = 100_000;
const NUMERO_MAXIMO_EXCLUSIVO = 1_000_000;

/** Quantas vezes tentar antes de desistir (com 900 mil combinações, colisões são raras). */
export const MAXIMO_TENTATIVAS = 5;

/**
 * Gera códigos aleatórios, não sequenciais e únicos (Seção 3 dos requisitos).
 *
 * Fluxo exigido: gerar → verificar se existe → salvar somente quando for único.
 * Além da verificação prévia, o banco tem UNIQUE no campo `codigo`; se dois
 * usuários gerarem o mesmo código ao mesmo tempo, o segundo INSERT falha e
 * `criarComCodigoUnico` gera outro código e tenta de novo.
 */
@Injectable()
export class GeradorCodigoService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Gera um código candidato, sem verificar o banco.
   * Usa `crypto.randomInt` (aleatoriedade criptográfica), não Math.random.
   *
   * @param prefixo - ING, PRO, CLI ou FOR
   * @returns Código no formato PREFIXO-NNNNNN
   *
   * @example
   * gerarCandidato(PrefixoCodigo.INGREDIENTE) // => 'ING-583742'
   */
  gerarCandidato(prefixo: PrefixoCodigo): string {
    const numero = randomInt(NUMERO_MINIMO, NUMERO_MAXIMO_EXCLUSIVO);
    return `${prefixo}-${numero}`;
  }

  /**
   * Gera um código que ainda não existe no banco.
   *
   * @param prefixo - ING, PRO, CLI ou FOR
   * @returns Código livre no momento da consulta
   * @throws ErroRegraNegocio se não encontrar código livre após MAXIMO_TENTATIVAS
   */
  async gerarCodigoUnico(prefixo: PrefixoCodigo): Promise<string> {
    for (let tentativa = 1; tentativa <= MAXIMO_TENTATIVAS; tentativa++) {
      const candidato = this.gerarCandidato(prefixo);
      if (!(await this.codigoExiste(prefixo, candidato))) {
        return candidato;
      }
    }
    throw new ErroRegraNegocio(
      `Não foi possível gerar um código ${prefixo} único após ${MAXIMO_TENTATIVAS} tentativas.`,
    );
  }

  /**
   * Gera um código único e executa a gravação; se o banco acusar código
   * repetido (dois cadastros simultâneos), gera outro e tenta de novo.
   *
   * @param prefixo - ING, PRO, CLI ou FOR
   * @param criar - Função que grava o registro usando o código recebido
   * @returns O que a função `criar` retornar (normalmente o registro criado)
   * @throws ErroRegraNegocio se todas as tentativas colidirem
   * @throws Qualquer outro erro lançado por `criar`, sem alteração
   *
   * @example
   * await gerador.criarComCodigoUnico(PrefixoCodigo.CLIENTE, (codigo) =>
   *   prisma.cliente.create({ data: { codigo, nome: 'Maria' } }),
   * );
   */
  async criarComCodigoUnico<T>(prefixo: PrefixoCodigo, criar: (codigo: string) => Promise<T>): Promise<T> {
    for (let tentativa = 1; tentativa <= MAXIMO_TENTATIVAS; tentativa++) {
      const codigo = await this.gerarCodigoUnico(prefixo);
      try {
        return await criar(codigo);
      } catch (erro) {
        if (!ehViolacaoUnicidade(erro, 'codigo')) throw erro;
        // Colisão no momento do INSERT: tenta de novo com outro código.
      }
    }
    throw new ErroRegraNegocio(
      `Não foi possível gravar com um código ${prefixo} único após ${MAXIMO_TENTATIVAS} tentativas.`,
    );
  }

  /**
   * Consulta se o código já está em uso na tabela correspondente ao prefixo.
   * @param prefixo - Define em qual tabela procurar
   * @param codigo - Código completo (ex.: 'ING-583742')
   */
  private async codigoExiste(prefixo: PrefixoCodigo, codigo: string): Promise<boolean> {
    const filtro = { where: { codigo } };
    switch (prefixo) {
      case PrefixoCodigo.INGREDIENTE:
        return (await this.prisma.ingrediente.count(filtro)) > 0;
      case PrefixoCodigo.PRODUTO:
        return (await this.prisma.produto.count(filtro)) > 0;
      case PrefixoCodigo.CLIENTE:
        return (await this.prisma.cliente.count(filtro)) > 0;
      case PrefixoCodigo.FORNECEDOR:
        return (await this.prisma.fornecedor.count(filtro)) > 0;
    }
  }
}
