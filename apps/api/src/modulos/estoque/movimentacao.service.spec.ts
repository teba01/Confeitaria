import { OrigemMovimentacao, Prisma, StatusCadastro, TipoMovimentacao } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { ErroRegraNegocio, ErroValidacao } from '../../comum/erros/erros';
import { MovimentacaoService, Transacao } from './movimentacao.service';

/** Testes do núcleo do estoque (Seção 6). A transação do banco é simulada. */

const D = (v: number) => new Prisma.Decimal(v);

function transacaoFalsa(ingrediente: { saldo: number; custo: number; minimo?: number; status?: StatusCadastro }) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    ingrediente: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'i1',
        nome: 'Ovo',
        status: ingrediente.status ?? StatusCadastro.ATIVO,
        saldo_atual: D(ingrediente.saldo),
        custo_medio_atual: D(ingrediente.custo),
        estoque_minimo: D(ingrediente.minimo ?? 0),
      }),
      update: vi.fn().mockResolvedValue({}),
    },
    movimentacaoEstoque: { create: vi.fn().mockResolvedValue({ id: 'm1' }) },
  };
  return { tx, comoTransacao: tx as unknown as Transacao };
}

const base = { idIngrediente: 'i1', origemTipo: OrigemMovimentacao.COMPRA, idUsuario: 'u1' };

describe('MovimentacaoService', () => {
  const servico = new MovimentacaoService();

  it('trava a linha do ingrediente antes de mexer no saldo', async () => {
    const { tx, comoTransacao } = transacaoFalsa({ saldo: 0, custo: 0 });
    await servico.registrar(comoTransacao, { ...base, tipo: TipoMovimentacao.ENTRADA, quantidade: D(60), custoUnitarioEntrada: D(0.8) });
    const sql = tx.$queryRaw.mock.calls[0][0].join('?');
    expect(sql).toContain('FOR UPDATE');
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(tx.ingrediente.update.mock.invocationCallOrder[0]);
  });

  it('compra: soma ao saldo e recalcula o custo médio ponderado', async () => {
    const { tx, comoTransacao } = transacaoFalsa({ saldo: 10, custo: 0.8 });
    const r = await servico.registrar(comoTransacao, { ...base, tipo: TipoMovimentacao.ENTRADA, quantidade: D(30), custoUnitarioEntrada: D(1) });
    expect(r.saldoApos.toNumber()).toBe(40);
    expect(r.custoMedioApos.toNumber()).toBe(0.95);
    expect(tx.ingrediente.update.mock.calls[0][0].data.custo_medio_atual.toNumber()).toBe(0.95);
    expect(tx.movimentacaoEstoque.create.mock.calls[0][0].data).toMatchObject({ tipo: 'ENTRADA', origem_tipo: 'COMPRA' });
  });

  it('exemplo do documento: 12 ovos, consumo de 3 → saldo 9, custo médio igual', async () => {
    const { tx, comoTransacao } = transacaoFalsa({ saldo: 12, custo: 2 });
    const r = await servico.registrar(comoTransacao, { ...base, tipo: TipoMovimentacao.CONSUMO, quantidade: D(-3), origemTipo: OrigemMovimentacao.PEDIDO });
    expect(r.saldoApos.toNumber()).toBe(9);
    expect(r.custoMedioApos.toNumber()).toBe(2);
    expect(r.custoUnitario.toNumber()).toBe(2);
    expect(tx.movimentacaoEstoque.create.mock.calls[0][0].data.saldo_apos.toNumber()).toBe(9);
  });

  it('permite estoque negativo e avisa (Decisão 5)', async () => {
    const { comoTransacao } = transacaoFalsa({ saldo: 2, custo: 1, minimo: 12 });
    const r = await servico.registrar(comoTransacao, { ...base, tipo: TipoMovimentacao.CONSUMO, quantidade: D(-5) });
    expect(r.saldoApos.toNumber()).toBe(-3);
    expect(r.saldoNegativo).toBe(true);
    expect(r.abaixoDoMinimo).toBe(true);
  });

  it('recusa quantidade zero', async () => {
    const { comoTransacao } = transacaoFalsa({ saldo: 1, custo: 1 });
    await expect(servico.registrar(comoTransacao, { ...base, tipo: TipoMovimentacao.AJUSTE, quantidade: D(0) })).rejects.toThrow(ErroValidacao);
  });

  it('recusa movimentar ingrediente inativo', async () => {
    const { comoTransacao } = transacaoFalsa({ saldo: 1, custo: 1, status: StatusCadastro.INATIVO });
    await expect(servico.registrar(comoTransacao, { ...base, tipo: TipoMovimentacao.ENTRADA, quantidade: D(1), custoUnitarioEntrada: D(1) })).rejects.toThrow(
      ErroRegraNegocio,
    );
  });
});
