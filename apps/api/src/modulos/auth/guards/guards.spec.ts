import 'reflect-metadata';
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PerfilUsuario } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { ErroAutenticacao, ErroPermissao } from '../../../comum/erros/erros';
import { CHAVE_PERFIS, CHAVE_ROTA_PUBLICA } from '../decorators';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PerfisGuard } from './perfis.guard';

/** Testes dos guards de login e de perfil. */

const jwt = new JwtService({ secret: 'segredo-de-teste-com-mais-de-32-caracteres' });

/** Monta um contexto de requisição falso com metadados de rota e cabeçalhos. */
function contexto(opcoes: { metadados?: Record<string, unknown>; authorization?: string; usuario?: unknown }) {
  const requisicao: Record<string, unknown> = {
    headers: opcoes.authorization ? { authorization: opcoes.authorization } : {},
    usuario: opcoes.usuario,
  };
  const handler = () => undefined;
  Reflect.defineMetadata(CHAVE_ROTA_PUBLICA, opcoes.metadados?.[CHAVE_ROTA_PUBLICA], handler);
  Reflect.defineMetadata(CHAVE_PERFIS, opcoes.metadados?.[CHAVE_PERFIS], handler);
  return {
    requisicao,
    ctx: {
      getHandler: () => handler,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => requisicao }),
    } as unknown as ExecutionContext,
  };
}

describe('JwtAuthGuard', () => {
  const guard = new JwtAuthGuard(jwt, new Reflector());

  it('libera rota marcada como pública sem token', async () => {
    const { ctx } = contexto({ metadados: { [CHAVE_ROTA_PUBLICA]: true } });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('bloqueia rota protegida sem token', async () => {
    const { ctx } = contexto({});
    await expect(guard.canActivate(ctx)).rejects.toThrow(ErroAutenticacao);
  });

  it('bloqueia token inválido', async () => {
    const { ctx } = contexto({ authorization: 'Bearer token-falso' });
    await expect(guard.canActivate(ctx)).rejects.toThrow('Sessão inválida');
  });

  it('aceita token válido e coloca o usuário na requisição', async () => {
    const token = await jwt.signAsync({ sub: 'id-1', nome: 'Ana', email: 'ana@x.com', perfil: 'PRODUCAO' });
    const { ctx, requisicao } = contexto({ authorization: `Bearer ${token}` });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(requisicao.usuario).toMatchObject({ id: 'id-1', perfil: 'PRODUCAO' });
  });
});

describe('PerfisGuard', () => {
  const guard = new PerfisGuard(new Reflector());
  const somenteAdmin = { [CHAVE_PERFIS]: [PerfilUsuario.ADMINISTRADOR] };

  it('libera rota sem restrição de perfil', () => {
    const { ctx } = contexto({ usuario: { perfil: PerfilUsuario.ENTREGA } });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('bloqueia perfil não autorizado', () => {
    const { ctx } = contexto({ metadados: somenteAdmin, usuario: { perfil: PerfilUsuario.PRODUCAO } });
    expect(() => guard.canActivate(ctx)).toThrow(ErroPermissao);
  });

  it('administrador sempre tem acesso', () => {
    const { ctx } = contexto({
      metadados: { [CHAVE_PERFIS]: [PerfilUsuario.ENTREGA] },
      usuario: { perfil: PerfilUsuario.ADMINISTRADOR },
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
