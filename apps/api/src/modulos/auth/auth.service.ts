import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { StatusCadastro } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../comum/prisma/prisma.service';
import { ErroAutenticacao } from '../../comum/erros/erros';
import { RespostaLoginDto } from './dto/login.dto';
import { ConteudoToken } from './guards/jwt-auth.guard';

/**
 * Hash usado quando o e-mail não existe, para que a verificação leve o mesmo
 * tempo nos dois casos (evita descobrir e-mails cadastrados pelo tempo de resposta).
 */
const HASH_FALSO = bcrypt.hashSync('usuario-inexistente', 12);

/** Mensagem única para e-mail inexistente, senha errada ou usuário inativo. */
export const MENSAGEM_LOGIN_INVALIDO = 'E-mail ou senha incorretos.';

/**
 * Autenticação de usuários (login).
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  /**
   * Confere e-mail e senha e devolve um token JWT.
   *
   * Por segurança, a mensagem de erro é a mesma para e-mail inexistente,
   * senha errada e usuário inativo.
   *
   * @param email - E-mail já normalizado (minúsculo, sem espaços)
   * @param senha - Senha em texto, como digitada
   * @returns Token e dados básicos do usuário
   * @throws ErroAutenticacao se as credenciais forem inválidas
   */
  async login(email: string, senha: string): Promise<RespostaLoginDto> {
    const usuario = await this.prisma.usuario.findUnique({ where: { email } });

    const senhaConfere = await bcrypt.compare(senha, usuario?.senha_hash ?? HASH_FALSO);
    if (!usuario || !senhaConfere || usuario.status !== StatusCadastro.ATIVO) {
      throw new ErroAutenticacao(MENSAGEM_LOGIN_INVALIDO);
    }

    const conteudo: ConteudoToken = {
      sub: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      perfil: usuario.perfil,
    };

    return {
      token: await this.jwt.signAsync(conteudo),
      usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, perfil: usuario.perfil },
    };
  }
}
