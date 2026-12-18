import { PerfilUsuario, StatusCadastro } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { describe, expect, it, vi } from 'vitest';
import { ErroAutenticacao, ErroConflito, ErroNaoEncontrado, ErroRegraNegocio } from '../../comum/erros/erros';
import type { PrismaService } from '../../comum/prisma/prisma.service';
import { UsuariosService } from './usuarios.service';

/** Testes do cadastro de usuários. O banco é simulado. */

const ID = 'b6f1c1de-0000-4000-8000-000000000001';

function usuario(extra: Record<string, unknown> = {}) {
  return {
    id: ID,
    nome: 'Ana',
    email: 'ana@x.com',
    perfil: PerfilUsuario.ADMINISTRADOR,
    status: StatusCadastro.ATIVO,
    criado_em: new Date(),
    atualizado_em: new Date(),
    ...extra,
  };
}

function criarServico(tabela: Record<string, unknown>) {
  const prisma = { usuario: tabela } as unknown as PrismaService;
  return new UsuariosService(prisma);
}

describe('UsuariosService', () => {
  describe('criar', () => {
    it('grava a senha como hash, nunca em texto', async () => {
      const create = vi.fn().mockResolvedValue(usuario());
      await criarServico({ create }).criar({ nome: 'Ana', email: 'ana@x.com', senha: 'Senha1234', perfil: PerfilUsuario.PRODUCAO });

      const dados = create.mock.calls[0][0].data;
      expect(dados.senha_hash).not.toBe('Senha1234');
      expect(await bcrypt.compare('Senha1234', dados.senha_hash)).toBe(true);
      expect(create.mock.calls[0][0].select.senha_hash).toBeUndefined();
    });

    it('avisa quando o e-mail já existe', async () => {
      const create = vi.fn().mockRejectedValue({ code: 'P2002', meta: { target: ['email'] }, message: '' });
      await expect(
        criarServico({ create }).criar({ nome: 'Ana', email: 'ana@x.com', senha: 'Senha1234', perfil: PerfilUsuario.PRODUCAO }),
      ).rejects.toThrow(ErroConflito);
    });
  });

  describe('buscarPorId', () => {
    it('lança erro quando o usuário não existe', async () => {
      await expect(criarServico({ findUnique: vi.fn().mockResolvedValue(null) }).buscarPorId(ID)).rejects.toThrow(
        ErroNaoEncontrado,
      );
    });
  });

  describe('atualizar', () => {
    it('impede inativar o último administrador ativo', async () => {
      const servico = criarServico({
        findUnique: vi.fn().mockResolvedValue(usuario()),
        count: vi.fn().mockResolvedValue(1),
        update: vi.fn(),
      });
      await expect(servico.atualizar(ID, { status: StatusCadastro.INATIVO })).rejects.toThrow(ErroRegraNegocio);
    });

    it('impede rebaixar o último administrador ativo', async () => {
      const servico = criarServico({
        findUnique: vi.fn().mockResolvedValue(usuario()),
        count: vi.fn().mockResolvedValue(1),
        update: vi.fn(),
      });
      await expect(servico.atualizar(ID, { perfil: PerfilUsuario.PRODUCAO })).rejects.toThrow(ErroRegraNegocio);
    });

    it('permite inativar um administrador quando existe outro ativo', async () => {
      const update = vi.fn().mockResolvedValue(usuario({ status: StatusCadastro.INATIVO }));
      const servico = criarServico({
        findUnique: vi.fn().mockResolvedValue(usuario()),
        count: vi.fn().mockResolvedValue(2),
        update,
      });
      await servico.atualizar(ID, { status: StatusCadastro.INATIVO });
      expect(update).toHaveBeenCalled();
    });
  });

  describe('alterarSenha', () => {
    it('recusa quando a senha atual está errada', async () => {
      const servico = criarServico({
        findUnique: vi.fn().mockResolvedValue({ ...usuario(), senha_hash: await bcrypt.hash('Senha1234', 4) }),
        update: vi.fn(),
      });
      await expect(servico.alterarSenha(ID, { senhaAtual: 'errada999', novaSenha: 'Nova12345' })).rejects.toThrow(
        ErroAutenticacao,
      );
    });

    it('troca a senha quando a atual confere', async () => {
      const update = vi.fn();
      const servico = criarServico({
        findUnique: vi.fn().mockResolvedValue({ ...usuario(), senha_hash: await bcrypt.hash('Senha1234', 4) }),
        update,
      });
      await servico.alterarSenha(ID, { senhaAtual: 'Senha1234', novaSenha: 'Nova12345' });
      const novoHash = update.mock.calls[0][0].data.senha_hash;
      expect(await bcrypt.compare('Nova12345', novoHash)).toBe(true);
    });
  });

  describe('redefinirSenha', () => {
    it('grava o hash da nova senha sem pedir a antiga', async () => {
      const update = vi.fn();
      const servico = criarServico({ findUnique: vi.fn().mockResolvedValue(usuario()), update });
      await servico.redefinirSenha(ID, 'Provisoria2026');
      expect(await bcrypt.compare('Provisoria2026', update.mock.calls[0][0].data.senha_hash)).toBe(true);
    });

    it('avisa quando o usuário não existe', async () => {
      const servico = criarServico({ findUnique: vi.fn().mockResolvedValue(null), update: vi.fn() });
      await expect(servico.redefinirSenha(ID, 'Provisoria2026')).rejects.toThrow(ErroNaoEncontrado);
    });
  });
});
