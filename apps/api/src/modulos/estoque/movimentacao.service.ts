import { Injectable } from '@nestjs/common';
import { OrigemMovimentacao, Prisma, StatusCadastro, TipoMovimentacao } from '@prisma/client';
import { ErroNaoEncontrado, ErroRegraNegocio, ErroValidacao } from '../../comum/erros/erros';
import { CASAS_QUANTIDADE, novoCustoMedio } from './calculos';

/**
 * Opções das transações de estoque: o banco (Neon) fica em outra rede, então
 * damos até 15 s em vez dos 5 s padrão do Prisma antes de desistir.
 */
export const OPCOES_TRANSACAO = { timeout: 15_000, maxWait: 10_000 };

/** Transação do Prisma (as operações de estoque sempre rodam dentro de uma). */
export type Transacao = Prisma.TransactionClient;

/**
 * Trava a linha do ingrediente até o fim da transação (SELECT ... FOR UPDATE).
 *
 * IMPORTANTE: chame ANTES de gravar qualquer registro ligado ao ingrediente
 * (compra, perda...). Gravar primeiro faz o banco pegar uma trava parcial
 * na linha do ingrediente (por causa da chave estrangeira); duas transações
 * simultâneas ficariam esperando uma pela outra (deadlock). Travar primeiro
 * faz a segunda simplesmente esperar a primeira terminar.
 */
export async function travarIngrediente(tx: Transacao, idIngrediente: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM ingrediente WHERE id = ${idIngrediente}::uuid FOR UPDATE`;
}

/** Dados de uma movimentação de estoque. */
export interface NovaMovimentacao {
  idIngrediente: string;
  tipo: TipoMovimentacao;
  /** Positiva para entradas, negativa para saídas. Na unidade de consumo. */
  quantidade: Prisma.Decimal;
  /** Custo unitário da ENTRADA (compras). Saídas usam o custo médio atual. */
  custoUnitarioEntrada?: Prisma.Decimal;
  origemTipo: OrigemMovimentacao;
  origemId?: string;
  idUsuario: string;
  data?: Date;
  observacoes?: string;
}

/** Resultado da movimentação, com o saldo e o custo depois dela. */
export interface ResultadoMovimentacao {
  idMovimentacao: string;
  saldoAnterior: Prisma.Decimal;
  saldoApos: Prisma.Decimal;
  custoMedioAntes: Prisma.Decimal;
  custoMedioApos: Prisma.Decimal;
  /** Custo unitário gravado na movimentação (base do custo congelado dos pedidos). */
  custoUnitario: Prisma.Decimal;
  /** true quando o saldo ficou abaixo do estoque mínimo (para alertas). */
  abaixoDoMinimo: boolean;
  /** true quando o saldo ficou negativo (permitido, com alerta — Decisão 5). */
  saldoNegativo: boolean;
}

/**
 * Coração do estoque (Seção 6 dos requisitos): TODA alteração de saldo
 * passa por aqui.
 *
 * Garantias:
 * - A linha do ingrediente é travada (SELECT ... FOR UPDATE) durante a
 *   transação: duas compras ou baixas ao mesmo tempo não se atropelam.
 * - Saldo e custo médio do ingrediente e o registro da movimentação são
 *   gravados juntos: ou tudo acontece, ou nada.
 * - Entradas com custo recalculam o custo médio ponderado (Decisão 1);
 *   saídas não mudam o custo médio e gravam o custo do momento.
 */
@Injectable()
export class MovimentacaoService {
  /**
   * Registra uma movimentação dentro de uma transação já aberta.
   *
   * @param tx - Transação do Prisma (prisma.$transaction(async (tx) => ...))
   * @param dados - Ingrediente, tipo, quantidade e origem
   * @throws ErroNaoEncontrado se o ingrediente não existir
   * @throws ErroRegraNegocio se o ingrediente estiver inativo
   * @throws ErroValidacao se a quantidade for zero
   */
  async registrar(tx: Transacao, dados: NovaMovimentacao): Promise<ResultadoMovimentacao> {
    if (dados.quantidade.isZero()) throw new ErroValidacao('A quantidade não pode ser zero.');

    // Trava a linha do ingrediente até o fim da transação (repetir a trava na mesma transação não custa nada).
    await travarIngrediente(tx, dados.idIngrediente);
    const ingrediente = await tx.ingrediente.findUnique({ where: { id: dados.idIngrediente } });
    if (!ingrediente) throw new ErroNaoEncontrado('Ingrediente não encontrado.');
    if (ingrediente.status !== StatusCadastro.ATIVO) {
      throw new ErroRegraNegocio(`O ingrediente "${ingrediente.nome}" está inativo.`);
    }

    const saldoAnterior = ingrediente.saldo_atual;
    const saldoApos = saldoAnterior.add(dados.quantidade).toDecimalPlaces(CASAS_QUANTIDADE);
    const custoMedioAntes = ingrediente.custo_medio_atual;

    const ehEntradaComCusto = dados.quantidade.gt(0) && dados.custoUnitarioEntrada !== undefined;
    const custoMedioApos = ehEntradaComCusto
      ? novoCustoMedio(saldoAnterior, custoMedioAntes, dados.quantidade, dados.custoUnitarioEntrada!)
      : custoMedioAntes;
    const custoUnitario = ehEntradaComCusto ? dados.custoUnitarioEntrada! : custoMedioAntes;

    await tx.ingrediente.update({
      where: { id: ingrediente.id },
      data: { saldo_atual: saldoApos, custo_medio_atual: custoMedioApos },
    });

    const movimentacao = await tx.movimentacaoEstoque.create({
      data: {
        id_ingrediente: ingrediente.id,
        tipo: dados.tipo,
        quantidade: dados.quantidade,
        custo_unitario: custoUnitario,
        saldo_apos: saldoApos,
        origem_tipo: dados.origemTipo,
        origem_id: dados.origemId,
        data: dados.data ?? new Date(),
        observacoes: dados.observacoes,
        id_usuario: dados.idUsuario,
      },
    });

    return {
      idMovimentacao: movimentacao.id,
      saldoAnterior,
      saldoApos,
      custoMedioAntes,
      custoMedioApos,
      custoUnitario,
      abaixoDoMinimo: saldoApos.lt(ingrediente.estoque_minimo),
      saldoNegativo: saldoApos.lt(0),
    };
  }
}
