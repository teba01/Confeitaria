import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseBoolPipe, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { Perfis, UsuarioAtual, UsuarioAutenticado } from '../auth/decorators';
import { AlterarSenhaDto, AtualizarUsuarioDto, CriarUsuarioDto, RedefinirSenhaDto, UsuarioRespostaDto } from './dto/usuario.dto';
import { UsuariosService } from './usuarios.service';

/**
 * Rotas de usuários.
 * Criar, listar e alterar: somente ADMINISTRADOR.
 * Trocar a própria senha: qualquer usuário logado.
 */
@ApiTags('Usuários')
@ApiBearerAuth()
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  /** Cria um usuário. */
  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Post()
  @ApiOperation({ summary: 'Criar usuário' })
  criar(@Body() dados: CriarUsuarioDto): Promise<UsuarioRespostaDto> {
    return this.usuarios.criar(dados);
  }

  /** Lista usuários; `?inativos=true` inclui os inativos. */
  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Get()
  @ApiOperation({ summary: 'Listar usuários' })
  @ApiQuery({ name: 'inativos', required: false, type: Boolean })
  listar(@Query('inativos', new ParseBoolPipe({ optional: true })) inativos?: boolean): Promise<UsuarioRespostaDto[]> {
    return this.usuarios.listar(inativos ?? false);
  }

  /** Busca um usuário pelo id. */
  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Get(':id')
  @ApiOperation({ summary: 'Buscar usuário' })
  buscar(@Param('id', ParseUUIDPipe) id: string): Promise<UsuarioRespostaDto> {
    return this.usuarios.buscarPorId(id);
  }

  /** Altera nome, perfil ou status (inativar). */
  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Patch(':id')
  @ApiOperation({ summary: 'Alterar usuário' })
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: AtualizarUsuarioDto): Promise<UsuarioRespostaDto> {
    return this.usuarios.atualizar(id, dados);
  }

  /** Troca a senha do usuário logado. */
  @Put('eu/senha')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Trocar minha senha' })
  alterarSenha(@UsuarioAtual() usuario: UsuarioAutenticado, @Body() dados: AlterarSenhaDto): Promise<void> {
    return this.usuarios.alterarSenha(usuario.id, dados);
  }

  /**
   * O administrador define uma nova senha para outro usuário.
   * Declarada depois de 'eu/senha' para não confundir "eu" com um id.
   */
  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Put(':id/senha')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Definir nova senha para um usuário (esqueceu a senha)' })
  redefinirSenha(@Param('id', ParseUUIDPipe) id: string, @Body() dados: RedefinirSenhaDto): Promise<void> {
    return this.usuarios.redefinirSenha(id, dados.novaSenha);
  }
}
