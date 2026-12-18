import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { ParametrosListagemDto } from '../../comum/listagem/listagem';
import { Perfis } from '../auth/decorators';
import { AtualizarFornecedorDto, CriarFornecedorDto } from './dto/fornecedor.dto';
import { FornecedoresService } from './fornecedores.service';

/**
 * Rotas de fornecedores.
 * Leitura: qualquer usuário. Criar e alterar: ADMINISTRADOR e PRODUCAO.
 */
@ApiTags('Fornecedores')
@ApiBearerAuth()
@Controller('fornecedores')
export class FornecedoresController {
  constructor(private readonly fornecedores: FornecedoresService) {}

  @Get()
  @ApiOperation({ summary: 'Listar fornecedores' })
  listar(@Query() parametros: ParametrosListagemDto) {
    return this.fornecedores.listar(parametros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar fornecedor' })
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.fornecedores.buscarPorId(id);
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Post()
  @ApiOperation({ summary: 'Cadastrar fornecedor (código FOR gerado automaticamente)' })
  criar(@Body() dados: CriarFornecedorDto) {
    return this.fornecedores.criar(dados);
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Patch(':id')
  @ApiOperation({ summary: 'Alterar ou inativar fornecedor' })
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: AtualizarFornecedorDto) {
    return this.fornecedores.atualizar(id, dados);
  }
}
