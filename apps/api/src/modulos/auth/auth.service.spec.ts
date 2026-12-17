import { JwtService } from '@nestjs/jwt';
import { PerfilUsuario, StatusCadastro } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ErroAutenticacao } from '../../comum/erros/erros';
import type { PrismaService } from '../../comum/prisma/prisma.service';
import { AuthService, MENSAGEM_LOGIN_INVALIDO } from './auth.service';

/** Testes do login. O banco é simulado; o JWT e o bcrypt são reais. */
describe('AuthService', () => {
  const jwt = new JwtService({ secret: 'segredo-de-teste-com-mais-de-32-caracteres' });
  let hashSenha: string;

  beforeAll(async () => {
    hashSenha = await bcrypt.hash('Senha1234', 4); // custo baixo só para o teste ser rápido
  });

  /** Cria o serviço com um banco falso que devolve o usuário informado. */
  function criarServico(usuario: Record<string, unknown> | null) {
    const prisma = { usuario: { findUnique: vi.fn().mockResolvedValue(usuario) } } as unknown as PrismaService;
    return new AuthService(prisma, jwt);
  }

  const usuarioAtivo = () => ({
    id: 'b6f1c1de-0000-4000-8000-000000000001',
    nome: 'Ana',
    email: 'ana@confeitaria.local',
    senha_hash: hashSenha,
    perfil: PerfilUsuario.PRODUCAO,
    status: StatusCadastro.ATIVO,
  });

  it('devolve token válido com id, nome e perfil do usuário', async () => {
    const resposta = await criarServico(usuarioAtivo()).login('ana@confeitaria.local', 'Senha1234');

    const conteudo = await jwt.verifyAsync(resposta.token);
    expect(conteudo.sub).toBe(usuarioAtivo().id);
    expect(conteudo.perfil).toBe(PerfilUsuario.PRODUCAO);
    expect(resposta.usuario).not.toHaveProperty('senha_hash');
  });

  it('recusa senha errada', async () => {
    await expect(criarServico(usuarioAtivo()).login('ana@confeitaria.local', 'errada123')).rejects.toThrow(
      ErroAutenticacao,
    );
  });

  it('recusa e-mail inexistente com a mesma mensagem da senha errada', async () => {
    await expect(criarServico(null).login('ninguem@x.com', 'Senha1234')).rejects.toThrow(MENSAGEM_LOGIN_INVALIDO);
  });

  it('recusa usuário inativo mesmo com a senha certa', async () => {
    const inativo = { ...usuarioAtivo(), status: StatusCadastro.INATIVO };
    await expect(criarServico(inativo).login('ana@confeitaria.local', 'Senha1234')).rejects.toThrow(
      MENSAGEM_LOGIN_INVALIDO,
    );
  });
});
