import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PerfilUsuario } from '@prisma/client';
import { CHAVE_PERFIS, UsuarioAutenticado } from '../decorators';
import { ErroPermissao } from '../../../comum/erros/erros';

/**
 * Guard global de autorização por perfil.
 *
 * Roda depois do JwtAuthGuard. Se a rota tiver @Perfis(...), só os perfis
 * listados passam. O ADMINISTRADOR sempre tem acesso.
 */
@Injectable()
export class PerfisGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  /**
   * @throws ErroPermissao se o perfil do usuário não estiver autorizado
   */
  canActivate(contexto: ExecutionContext): boolean {
    const permitidos = this.reflector.getAllAndOverride<PerfilUsuario[] | undefined>(CHAVE_PERFIS, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);
    if (!permitidos || permitidos.length === 0) return true;

    const usuario: UsuarioAutenticado | undefined = contexto.switchToHttp().getRequest().usuario;
    if (!usuario) return true; // rota pública: o JwtAuthGuard já liberou

    if (usuario.perfil === PerfilUsuario.ADMINISTRADOR || permitidos.includes(usuario.perfil)) {
      return true;
    }
    throw new ErroPermissao('Seu perfil não tem permissão para esta ação.');
  }
}
