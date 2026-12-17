import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { PerfilUsuario } from '@prisma/client';

/** Dados do usuário logado, extraídos do token JWT em cada requisição. */
export interface UsuarioAutenticado {
  id: string;
  nome: string;
  email: string;
  perfil: PerfilUsuario;
}

/** Chave de metadado que marca uma rota como pública (sem login). */
export const CHAVE_ROTA_PUBLICA = 'rotaPublica';

/** Chave de metadado com os perfis autorizados a acessar a rota. */
export const CHAVE_PERFIS = 'perfisPermitidos';

/**
 * Marca a rota como pública: o JwtAuthGuard não exige token.
 * Use apenas em login e verificação de saúde.
 *
 * @example
 * @Publico()
 * @Post('login')
 */
export const Publico = () => SetMetadata(CHAVE_ROTA_PUBLICA, true);

/**
 * Restringe a rota a um ou mais perfis. Sem este decorator, qualquer
 * usuário logado acessa.
 *
 * @example
 * @Perfis(PerfilUsuario.ADMINISTRADOR)
 * @Post()
 */
export const Perfis = (...perfis: PerfilUsuario[]) => SetMetadata(CHAVE_PERFIS, perfis);

/**
 * Injeta o usuário logado no parâmetro do método do controller.
 *
 * @example
 * criar(@UsuarioAtual() usuario: UsuarioAutenticado) { ... }
 */
export const UsuarioAtual = createParamDecorator(
  (_dados: unknown, contexto: ExecutionContext): UsuarioAutenticado =>
    contexto.switchToHttp().getRequest().usuario,
);
