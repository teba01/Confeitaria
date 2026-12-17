import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto, RespostaLoginDto } from './dto/login.dto';
import { Publico, UsuarioAtual, UsuarioAutenticado } from './decorators';

/**
 * Rotas de autenticação.
 * - POST /auth/login → recebe e-mail e senha, devolve o token
 * - GET  /auth/eu    → devolve os dados do usuário logado
 */
@ApiTags('Autenticação')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /**
   * Faz login. Limitado a 5 tentativas por minuto por IP (proteção contra
   * tentativa de adivinhar senhas).
   */
  @Publico()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Entrar no sistema' })
  login(@Body() dados: LoginDto): Promise<RespostaLoginDto> {
    return this.auth.login(dados.email, dados.senha);
  }

  /** Retorna quem está logado (útil para o frontend e para testar o token). */
  @ApiBearerAuth()
  @Get('eu')
  @ApiOperation({ summary: 'Dados do usuário logado' })
  eu(@UsuarioAtual() usuario: UsuarioAutenticado): UsuarioAutenticado {
    return usuario;
  }
}
