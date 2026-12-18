import { BadRequestException, HttpStatus } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ErroConflito, ErroNaoEncontrado, ErroRegraNegocio } from './erros';
import { FiltroExcecoes } from './filtro-excecoes';
import { ehViolacaoUnicidade, extrairMensagemTrigger } from './prisma-erros';

/** Testes do tratamento centralizado de erros. */
describe('FiltroExcecoes', () => {
  const filtro = new FiltroExcecoes();

  it('envio grande demais vira 413 com mensagem clara', () => {
    const r = filtro.montarResposta(Object.assign(new Error('request entity too large'), { type: 'entity.too.large', status: 413 }), '/produtos/x/imagem');
    expect(r.statusCode).toBe(413);
    expect(r.mensagem).toContain('grande demais');
  });

  it('converte erro de negócio no status e mensagem do próprio erro', () => {
    const resposta = filtro.montarResposta(new ErroRegraNegocio('Orçamento vencido não pode ser aprovado.'), '/x');
    expect(resposta.statusCode).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
    expect(resposta.erro).toBe('ErroRegraNegocio');
    expect(resposta.mensagem).toBe('Orçamento vencido não pode ser aprovado.');
    expect(resposta.caminho).toBe('/x');
  });

  it.each([
    [new ErroNaoEncontrado('x'), HttpStatus.NOT_FOUND],
    [new ErroConflito('x'), HttpStatus.CONFLICT],
  ])('usa o status HTTP de cada tipo de erro', (erro, status) => {
    expect(filtro.montarResposta(erro, '/').statusCode).toBe(status);
  });

  it('agrupa as mensagens de validação do DTO em "detalhes"', () => {
    const erro = new BadRequestException({ message: ['Informe um e-mail válido.', 'Informe a senha.'] });
    const resposta = filtro.montarResposta(erro, '/auth/login');
    expect(resposta.statusCode).toBe(400);
    expect(resposta.mensagem).toBe('Dados inválidos.');
    expect(resposta.detalhes).toEqual(['Informe um e-mail válido.', 'Informe a senha.']);
  });

  it('traduz o aviso de campo não permitido para português', () => {
    const erro = new BadRequestException({ message: ['property admin should not exist'] });
    expect(filtro.montarResposta(erro, '/usuarios').detalhes).toEqual(['Campo não permitido: admin.']);
  });

  it('traduz o aviso de identificador inválido na URL', () => {
    const erro = new BadRequestException('Validation failed (uuid is expected)');
    expect(filtro.montarResposta(erro, '/produtos/abc').mensagem).toBe('Identificador inválido.');
  });

  it('traduz UNIQUE violado do banco em 409 sem expor nomes de colunas', () => {
    const erro = Object.assign(new Error('Unique constraint failed on the fields: (`email`)'), {
      code: 'P2002',
      meta: { target: ['email'] },
    });
    const resposta = filtro.montarResposta(erro, '/');
    expect(resposta.statusCode).toBe(HttpStatus.CONFLICT);
    expect(resposta.mensagem).not.toContain('email');
  });

  it('mostra a mensagem do trigger do banco (ex.: auditoria inalterável) com status 422', () => {
    const erro = new Error(
      'Error occurred during query execution: ConnectorError(ConnectorError { kind: QueryError(PostgresError { code: "P0001", message: "Registro de auditoria não pode ser alterado nem excluído.", severity: "ERROR" }) })',
    );
    const resposta = filtro.montarResposta(erro, '/');
    expect(resposta.statusCode).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
    expect(resposta.mensagem).toBe('Registro de auditoria não pode ser alterado nem excluído.');
  });

  it('esconde detalhes de erros inesperados (500)', () => {
    const resposta = filtro.montarResposta(new TypeError('cannot read x of undefined'), '/');
    expect(resposta.statusCode).toBe(500);
    expect(resposta.mensagem).not.toContain('undefined');
  });
});

describe('prisma-erros', () => {
  it('reconhece UNIQUE violado no campo informado', () => {
    const erro = { code: 'P2002', meta: { target: ['codigo'] }, message: '' };
    expect(ehViolacaoUnicidade(erro, 'codigo')).toBe(true);
    expect(ehViolacaoUnicidade(erro, 'email')).toBe(false);
    expect(ehViolacaoUnicidade(erro)).toBe(true);
  });

  it('não confunde outros erros com UNIQUE', () => {
    expect(ehViolacaoUnicidade(new Error('x'), 'codigo')).toBe(false);
    expect(ehViolacaoUnicidade({ code: 'P2003', message: '' }, 'codigo')).toBe(false);
    expect(ehViolacaoUnicidade(null)).toBe(false);
  });

  it('só extrai mensagem de trigger quando o código é P0001', () => {
    expect(extrairMensagemTrigger(new Error('outro erro'))).toBeNull();
    expect(extrairMensagemTrigger('texto')).toBeNull();
  });
});
