import { Injectable } from '@nestjs/common';
import { PerfilUsuario, Prisma, StatusCadastro } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { ErroAutenticacao, ErroConflito, ErroNaoEncontrado, ErroRegraNegocio } from '../../comum/erros/erros';
import { ehViolacaoUnicidade } from '../../comum/erros/prisma-erros';
import { AlterarSenhaDto, AtualizarUsuarioDto, CriarUsuarioDto, UsuarioRespostaDto } from './dto/usuario.dto';

/** Custo do bcrypt: 12 rodadas (~250 ms por hash), equilíbrio entre segurança e velocidade. */
export const RODADAS_BCRYPT = 12;

/** Campos devolvidos pela API — a senha_hash nunca sai do banco. */
const CAMPOS_PUBLICOS = {
  id: true,
  nome: true,
  email: true,
  perfil: true,
  status: true,
  criado_em: true,
  atualizado_em: true,
} satisfies Prisma.UsuarioSelect;

/**
 * Cadastro e manutenção de usuários do sistema (Decisão 2 da arquitetura).
 */
@Injectable()
export class UsuariosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Cria um usuário com a senha protegida por hash.
   *
   * @param dados - Nome, e-mail, senha e perfil já validados pelo DTO
   * @returns O usuário criado, sem a senha
   * @throws ErroConflito se o e-mail já estiver cadastrado
   */
  async criar(dados: CriarUsuarioDto): Promise<UsuarioRespostaDto> {
    try {
      return await this.prisma.usuario.create({
        data: {
          nome: dados.nome,
          email: dados.email,
          perfil: dados.perfil,
          senha_hash: await bcrypt.hash(dados.senha, RODADAS_BCRYPT),
        },
        select: CAMPOS_PUBLICOS,
      });
    } catch (erro) {
      if (ehViolacaoUnicidade(erro, 'email')) {
        throw new ErroConflito('Já existe um usuário com este e-mail.');
      }
      throw erro;
    }
  }

  /**
   * Lista os usuários, ordenados por nome.
   * @param incluirInativos - Se true, traz também os inativos
   */
  listar(incluirInativos = false): Promise<UsuarioRespostaDto[]> {
    return this.prisma.usuario.findMany({
      where: incluirInativos ? undefined : { status: StatusCadastro.ATIVO },
      orderBy: { nome: 'asc' },
      select: CAMPOS_PUBLICOS,
    });
  }

  /**
   * Busca um usuário pelo id.
   * @throws ErroNaoEncontrado se não existir
   */
  async buscarPorId(id: string): Promise<UsuarioRespostaDto> {
    const usuario = await this.prisma.usuario.findUnique({ where: { id }, select: CAMPOS_PUBLICOS });
    if (!usuario) throw new ErroNaoEncontrado('Usuário não encontrado.');
    return usuario;
  }

  /**
   * Altera nome, perfil ou status de um usuário.
   *
   * Regra de segurança: o sistema nunca pode ficar sem administrador ativo,
   * então o último administrador não pode ser inativado nem rebaixado.
   *
   * @param id - Usuário a alterar
   * @param dados - Campos a mudar
   * @throws ErroNaoEncontrado se o usuário não existir
   * @throws ErroRegraNegocio se a mudança deixar o sistema sem administrador ativo
   */
  async atualizar(id: string, dados: AtualizarUsuarioDto): Promise<UsuarioRespostaDto> {
    const atual = await this.buscarPorId(id);

    const deixaDeSerAdminAtivo =
      atual.perfil === PerfilUsuario.ADMINISTRADOR &&
      atual.status === StatusCadastro.ATIVO &&
      ((dados.perfil !== undefined && dados.perfil !== PerfilUsuario.ADMINISTRADOR) ||
        dados.status === StatusCadastro.INATIVO);

    if (deixaDeSerAdminAtivo) {
      const adminsAtivos = await this.prisma.usuario.count({
        where: { perfil: PerfilUsuario.ADMINISTRADOR, status: StatusCadastro.ATIVO },
      });
      if (adminsAtivos <= 1) {
        throw new ErroRegraNegocio('Não é possível remover o último administrador ativo.');
      }
    }

    return this.prisma.usuario.update({ where: { id }, data: dados, select: CAMPOS_PUBLICOS });
  }

  /**
   * O administrador define uma nova senha para outro usuário (ex.: a pessoa
   * esqueceu a senha). Não pede a senha antiga. A pessoa deve trocá-la
   * depois em "Minha senha".
   *
   * @param id - Usuário que terá a senha redefinida
   * @param novaSenha - Senha provisória, já validada pelo DTO
   * @throws ErroNaoEncontrado se o usuário não existir
   */
  async redefinirSenha(id: string, novaSenha: string): Promise<void> {
    await this.buscarPorId(id);
    await this.prisma.usuario.update({
      where: { id },
      data: { senha_hash: await bcrypt.hash(novaSenha, RODADAS_BCRYPT) },
    });
  }

  /**
   * Troca a senha do próprio usuário, conferindo a senha atual.
   *
   * @param id - Usuário logado
   * @param dados - Senha atual e nova senha
   * @throws ErroAutenticacao se a senha atual estiver errada
   * @throws ErroRegraNegocio se a nova senha for igual à atual
   */
  async alterarSenha(id: string, dados: AlterarSenhaDto): Promise<void> {
    const usuario = await this.prisma.usuario.findUnique({ where: { id } });
    if (!usuario) throw new ErroNaoEncontrado('Usuário não encontrado.');

    if (!(await bcrypt.compare(dados.senhaAtual, usuario.senha_hash))) {
      throw new ErroAutenticacao('Senha atual incorreta.');
    }
    if (dados.senhaAtual === dados.novaSenha) {
      throw new ErroRegraNegocio('A nova senha deve ser diferente da atual.');
    }

    await this.prisma.usuario.update({
      where: { id },
      data: { senha_hash: await bcrypt.hash(dados.novaSenha, RODADAS_BCRYPT) },
    });
  }
}
