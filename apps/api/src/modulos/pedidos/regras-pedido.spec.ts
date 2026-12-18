import { PerfilUsuario, Prisma, StatusPedido as S } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { consumoTotalOrdenado, pedidoEmAberto, perfilPodeLevarPara, resultadoPedido, statusPagamento, transicaoPermitida } from './regras-pedido';

describe('transicaoPermitida (Seção 25)', () => {
  it('segue o fluxo um passo por vez', () => {
    expect(transicaoPermitida(S.AGUARDANDO_PRODUCAO, S.EM_PRODUCAO)).toBe(true);
    expect(transicaoPermitida(S.EM_PRODUCAO, S.PRONTO)).toBe(true);
    expect(transicaoPermitida(S.PRONTO, S.SAIU_PARA_ENTREGA)).toBe(true);
    expect(transicaoPermitida(S.SAIU_PARA_ENTREGA, S.ENTREGUE)).toBe(true);
    expect(transicaoPermitida(S.ENTREGUE, S.FINALIZADO)).toBe(true);
  });
  it('permite retirada no local: PRONTO → ENTREGUE', () => {
    expect(transicaoPermitida(S.PRONTO, S.ENTREGUE)).toBe(true);
  });
  it('não pula etapas nem volta', () => {
    expect(transicaoPermitida(S.AGUARDANDO_PRODUCAO, S.PRONTO)).toBe(false);
    expect(transicaoPermitida(S.PRONTO, S.EM_PRODUCAO)).toBe(false);
    expect(transicaoPermitida(S.FINALIZADO, S.ENTREGUE)).toBe(false);
    expect(transicaoPermitida(S.CANCELADO, S.EM_PRODUCAO)).toBe(false);
  });
});

describe('perfilPodeLevarPara', () => {
  it('produção produz; entrega entrega; só o administrador finaliza', () => {
    expect(perfilPodeLevarPara(PerfilUsuario.PRODUCAO, S.EM_PRODUCAO)).toBe(true);
    expect(perfilPodeLevarPara(PerfilUsuario.PRODUCAO, S.SAIU_PARA_ENTREGA)).toBe(false);
    expect(perfilPodeLevarPara(PerfilUsuario.ENTREGA, S.ENTREGUE)).toBe(true);
    expect(perfilPodeLevarPara(PerfilUsuario.ENTREGA, S.EM_PRODUCAO)).toBe(false);
    expect(perfilPodeLevarPara(PerfilUsuario.PRODUCAO, S.FINALIZADO)).toBe(false);
    expect(perfilPodeLevarPara(PerfilUsuario.ADMINISTRADOR, S.FINALIZADO)).toBe(true);
  });
});

describe('pedidoEmAberto', () => {
  it('finalizado e cancelado estão fechados', () => {
    expect(pedidoEmAberto(S.ENTREGUE)).toBe(true);
    expect(pedidoEmAberto(S.FINALIZADO)).toBe(false);
    expect(pedidoEmAberto(S.CANCELADO)).toBe(false);
  });
});

describe('statusPagamento (Seção 32)', () => {
  it('pendente, parcial e pago', () => {
    expect(statusPagamento(200, [])).toBe('PENDENTE');
    expect(statusPagamento(200, [50])).toBe('PARCIALMENTE_PAGO');
    expect(statusPagamento(200, [100, 100])).toBe('PAGO');
    expect(statusPagamento('340.40', ['170.20', '170.20'])).toBe('PAGO');
  });
});

describe('resultadoPedido (Seções 29 e 30)', () => {
  it('exemplo da Seção 29: venda 200 − (70 + 10 + 20) = lucro 100, margem 50%', () => {
    const r = resultadoPedido(200, [70, 10, 20]);
    expect(r.custo.toNumber()).toBe(100);
    expect(r.lucro.toNumber()).toBe(100);
    expect(r.margem?.toNumber()).toBe(50);
  });
  it('prejuízo dá margem negativa', () => {
    expect(resultadoPedido(100, [120]).margem?.toNumber()).toBe(-20);
  });
});

describe('consumoTotalOrdenado', () => {
  it('soma o mesmo ingrediente de itens diferentes e ordena por id', () => {
    const D = (v: number) => new Prisma.Decimal(v);
    const r = consumoTotalOrdenado([
      { idIngrediente: 'b', quantidade: D(8) },
      { idIngrediente: 'a', quantidade: D(100) },
      { idIngrediente: 'b', quantidade: D(4) },
    ]);
    expect(r.map((x) => [x.idIngrediente, x.quantidade.toNumber()])).toEqual([['a', 100], ['b', 12]]);
  });
});
