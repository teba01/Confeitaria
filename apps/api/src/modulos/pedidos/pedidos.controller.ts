import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { Perfis, UsuarioAtual, UsuarioAutenticado } from '../auth/decorators';
import {
  AtualizarEntregaDto,
  AvancarPedidoDto,
  CancelarPedidoDto,
  ListarPedidosDto,
  RegistrarCustoDto,
  RegistrarPagamentoDto,
  RegistrarTransporteDto,
} from './dto/pedido.dto';
import { PedidosService } from './pedidos.service';

/**
 * Pedidos (Seções 22 a 32).
 * Todos os perfis veem a lista e mudam o status que lhes cabe (produção produz,
 * entrega entrega). Cancelar, pagamentos, custos e finalizar: administrador.
 * Custos, lucro e margem aparecem só para o administrador.
 */
@ApiTags('Pedidos')
@ApiBearerAuth()
@Controller('pedidos')
export class PedidosController {
  constructor(private readonly pedidos: PedidosService) {}

  @Get()
  @ApiOperation({ summary: 'Listar pedidos por data e horário de entrega' })
  listar(@Query() parametros: ListarPedidosDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.pedidos.listar(parametros, usuario);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar pedido completo' })
  buscar(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.pedidos.buscarPorId(id, usuario);
  }

  @Post(':id/status')
  @ApiOperation({ summary: 'Levar ao próximo status (produção baixa o estoque; finalizar congela o lucro)' })
  avancar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: AvancarPedidoDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.pedidos.avancar(id, dados, usuario);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Post(':id/cancelar')
  @ApiOperation({ summary: 'Cancelar com motivo (consumo já feito vira perda)' })
  cancelar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: CancelarPedidoDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.pedidos.cancelar(id, dados, usuario);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Patch(':id/entrega')
  @ApiOperation({ summary: 'Alterar data, horário, endereço e observações' })
  atualizarEntrega(@Param('id', ParseUUIDPipe) id: string, @Body() dados: AtualizarEntregaDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.pedidos.atualizarEntrega(id, dados, usuario);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Post(':id/pagamentos')
  @ApiOperation({ summary: 'Registrar pagamento recebido' })
  registrarPagamento(@Param('id', ParseUUIDPipe) id: string, @Body() dados: RegistrarPagamentoDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.pedidos.registrarPagamento(id, dados, usuario);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Post(':id/pagamentos/:idPagamento/estornar')
  @ApiOperation({ summary: 'Estornar pagamento (deixa de contar como pago)' })
  estornar(@Param('id', ParseUUIDPipe) id: string, @Param('idPagamento', ParseUUIDPipe) idPagamento: string, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.pedidos.estornarPagamento(id, idPagamento, usuario);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Post(':id/transportes')
  @ApiOperation({ summary: 'Lançar custo de transporte' })
  adicionarTransporte(@Param('id', ParseUUIDPipe) id: string, @Body() dados: RegistrarTransporteDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.pedidos.adicionarTransporte(id, dados, usuario);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Delete(':id/transportes/:idTransporte')
  @ApiOperation({ summary: 'Remover transporte lançado por engano' })
  removerTransporte(@Param('id', ParseUUIDPipe) id: string, @Param('idTransporte', ParseUUIDPipe) idTransporte: string, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.pedidos.removerTransporte(id, idTransporte, usuario);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Post(':id/custos')
  @ApiOperation({ summary: 'Lançar outro custo (embalagem, material, outros)' })
  adicionarCusto(@Param('id', ParseUUIDPipe) id: string, @Body() dados: RegistrarCustoDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.pedidos.adicionarCusto(id, dados, usuario);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Delete(':id/custos/:idCusto')
  @ApiOperation({ summary: 'Remover custo lançado à mão' })
  removerCusto(@Param('id', ParseUUIDPipe) id: string, @Param('idCusto', ParseUUIDPipe) idCusto: string, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.pedidos.removerCusto(id, idCusto, usuario);
  }
}
