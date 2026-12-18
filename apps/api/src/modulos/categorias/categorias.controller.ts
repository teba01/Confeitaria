import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { ParametrosListagemDto } from '../../comum/listagem/listagem';
import { Perfis } from '../auth/decorators';
import { CategoriasService } from './categorias.service';
import { AtualizarCategoriaDto, CriarCategoriaDto } from './dto/categoria.dto';

/**
 * Categorias de ingrediente.
 * Leitura: qualquer usuário. Criar e alterar: ADMINISTRADOR e PRODUCAO.
 */
@ApiTags('Categorias de ingrediente')
@ApiBearerAuth()
@Controller('categorias-ingrediente')
export class CategoriasIngredienteController {
  constructor(private readonly categorias: CategoriasService) {}

  @Get()
  @ApiOperation({ summary: 'Listar categorias de ingrediente' })
  listar(@Query() parametros: ParametrosListagemDto) {
    return this.categorias.listar('ingrediente', parametros.inativos);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar categoria de ingrediente' })
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.categorias.buscarPorId('ingrediente', id);
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Post()
  @ApiOperation({ summary: 'Criar categoria de ingrediente' })
  criar(@Body() dados: CriarCategoriaDto) {
    return this.categorias.criar('ingrediente', dados);
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Patch(':id')
  @ApiOperation({ summary: 'Alterar ou inativar categoria de ingrediente' })
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: AtualizarCategoriaDto) {
    return this.categorias.atualizar('ingrediente', id, dados);
  }
}

/**
 * Categorias de produto.
 * Leitura: qualquer usuário. Criar e alterar: somente ADMINISTRADOR.
 */
@ApiTags('Categorias de produto')
@ApiBearerAuth()
@Controller('categorias-produto')
export class CategoriasProdutoController {
  constructor(private readonly categorias: CategoriasService) {}

  @Get()
  @ApiOperation({ summary: 'Listar categorias de produto' })
  listar(@Query() parametros: ParametrosListagemDto) {
    return this.categorias.listar('produto', parametros.inativos);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar categoria de produto' })
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.categorias.buscarPorId('produto', id);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Post()
  @ApiOperation({ summary: 'Criar categoria de produto' })
  criar(@Body() dados: CriarCategoriaDto) {
    return this.categorias.criar('produto', dados);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Patch(':id')
  @ApiOperation({ summary: 'Alterar ou inativar categoria de produto' })
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: AtualizarCategoriaDto) {
    return this.categorias.atualizar('produto', id, dados);
  }
}
