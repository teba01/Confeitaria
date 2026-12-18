import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { ParametrosListagemDto } from '../../comum/listagem/listagem';
import { Perfis } from '../auth/decorators';
import { ClientesService } from './clientes.service';
import { AtualizarClienteDto, CriarClienteDto } from './dto/cliente.dto';

/**
 * Rotas de clientes.
 * Leitura: qualquer usuário (a entrega precisa do endereço).
 * Criar e alterar: somente ADMINISTRADOR.
 */
@ApiTags('Clientes')
@ApiBearerAuth()
@Controller('clientes')
export class ClientesController {
  constructor(private readonly clientes: ClientesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar clientes (busca por nome, código, e-mail ou telefone)' })
  listar(@Query() parametros: ParametrosListagemDto) {
    return this.clientes.listar(parametros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar cliente' })
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.clientes.buscarPorId(id);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Post()
  @ApiOperation({ summary: 'Cadastrar cliente (código CLI gerado automaticamente)' })
  criar(@Body() dados: CriarClienteDto) {
    return this.clientes.criar(dados);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Patch(':id')
  @ApiOperation({ summary: 'Alterar ou inativar cliente' })
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: AtualizarClienteDto) {
    return this.clientes.atualizar(id, dados);
  }
}
