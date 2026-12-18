import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { Perfis } from '../auth/decorators';
import { AtualizarIngredienteDto, CriarIngredienteDto, ListarIngredientesDto } from './dto/ingrediente.dto';
import { IngredientesService } from './ingredientes.service';

/**
 * Rotas de ingredientes e materiais.
 * Leitura: qualquer usuário. Criar e alterar: ADMINISTRADOR e PRODUCAO.
 */
@ApiTags('Ingredientes e materiais')
@ApiBearerAuth()
@Controller('ingredientes')
export class IngredientesController {
  constructor(private readonly ingredientes: IngredientesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar ingredientes (busca por nome ou código)' })
  listar(@Query() parametros: ListarIngredientesDto) {
    return this.ingredientes.listar(parametros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar ingrediente' })
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.ingredientes.buscarPorId(id);
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Post()
  @ApiOperation({ summary: 'Cadastrar ingrediente (código ING gerado automaticamente)' })
  criar(@Body() dados: CriarIngredienteDto) {
    return this.ingredientes.criar(dados);
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Patch(':id')
  @ApiOperation({ summary: 'Alterar ou inativar ingrediente' })
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: AtualizarIngredienteDto) {
    return this.ingredientes.atualizar(id, dados);
  }
}
