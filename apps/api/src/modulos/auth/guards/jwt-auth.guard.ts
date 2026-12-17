import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { CHAVE_ROTA_PUBLICA, UsuarioAutenticado } from '../decorators';
import { ErroAutenticacao } from '../../../comum/erros/erros';

/** Conteúdo gravado dentro do token JWT. */
export interface ConteudoToken {
  sub: string;
  nome: string;
  email: string;
  perfil: UsuarioAutenticado['perfil'];
}

/**
 * Guard global de autenticação: toda rota exige o cabeçalho
 * `Authorization: Bearer <token>`, exceto as marcadas com @Publico().
 *
 * Se o token for válido, coloca o usuário em `request.usuario`.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  /**
   * Decide se a requisição pode seguir.
   * @throws ErroAutenticacao se o token estiver ausente, inválido ou expirado
   */
  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const publica = this.reflector.getAllAndOverride<boolean>(CHAVE_ROTA_PUBLICA, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);
    if (publica) return true;

    const requisicao = contexto.switchToHttp().getRequest();
    const token = this.extrairToken(requisicao.headers?.authorization);
    if (!token) throw new ErroAutenticacao('Faça login para continuar.');

    try {
      const conteudo = await this.jwt.verifyAsync<ConteudoToken>(token);
      const usuario: UsuarioAutenticado = {
        id: conteudo.sub,
        nome: conteudo.nome,
        email: conteudo.email,
        perfil: conteudo.perfil,
      };
      requisicao.usuario = usuario;
      return true;
    } catch {
      throw new ErroAutenticacao('Sessão inválida ou expirada. Faça login novamente.');
    }
  }

  /**
   * Lê o token do cabeçalho Authorization no formato "Bearer <token>".
   * @returns O token, ou undefined se o cabeçalho estiver ausente ou mal formado
   */
  private extrairToken(cabecalho?: string): string | undefined {
    const [tipo, token] = cabecalho?.split(' ') ?? [];
    return tipo === 'Bearer' && token ? token : undefined;
  }
}
