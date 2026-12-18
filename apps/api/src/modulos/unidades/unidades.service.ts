import { Injectable } from '@nestjs/common';
import { Prisma, UnidadeMedida } from '@prisma/client';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { ErroValidacao } from '../../comum/erros/erros';

/** Resultado da busca de conversão entre duas unidades. */
export interface ResultadoConversao {
  /** Quantas unidades de destino cabem em 1 unidade de origem. */
  fator: Prisma.Decimal;
}

/**
 * Unidades de medida e conversões (Seção 4 dos requisitos).
 *
 * As unidades são criadas pelo seed; nesta etapa elas são só consultadas.
 */
@Injectable()
export class UnidadesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Lista as unidades, ordenadas por sigla. */
  listar(): Promise<UnidadeMedida[]> {
    return this.prisma.unidadeMedida.findMany({ orderBy: { sigla: 'asc' } });
  }

  /** Lista as conversões configuradas, com as siglas de origem e destino. */
  listarConversoes() {
    return this.prisma.conversaoUnidade.findMany({
      include: {
        unidade_origem: { select: { sigla: true } },
        unidade_destino: { select: { sigla: true } },
      },
    });
  }

  /**
   * Busca uma unidade pela sigla (ex.: 'kg', 'un').
   * @throws ErroValidacao se a sigla não existir, listando as válidas
   */
  async buscarPorSigla(sigla: string): Promise<UnidadeMedida> {
    const unidade = await this.prisma.unidadeMedida.findUnique({ where: { sigla } });
    if (!unidade) {
      const validas = (await this.listar()).map((u) => u.sigla).join(', ');
      throw new ErroValidacao(`Unidade "${sigla}" não existe. Use uma destas: ${validas}.`);
    }
    return unidade;
  }

  /**
   * Descobre quantas unidades de consumo existem em 1 unidade de compra.
   *
   * - Mesma unidade (ex.: un → un): fator 1.
   * - Conversão cadastrada (ex.: kg → g): o fator configurado (1000).
   * - Sem conversão (ex.: cx → un): null — a quantidade depende da embalagem
   *   e precisa ser informada no cadastro do ingrediente.
   *
   * @param idOrigem - Unidade de compra
   * @param idDestino - Unidade de consumo
   */
  async buscarFator(idOrigem: string, idDestino: string): Promise<ResultadoConversao | null> {
    if (idOrigem === idDestino) return { fator: new Prisma.Decimal(1) };
    const conversao = await this.prisma.conversaoUnidade.findUnique({
      where: { id_unidade_origem_id_unidade_destino: { id_unidade_origem: idOrigem, id_unidade_destino: idDestino } },
    });
    return conversao ? { fator: conversao.fator } : null;
  }
}
