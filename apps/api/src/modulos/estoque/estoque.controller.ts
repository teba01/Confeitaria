import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { Perfis, UsuarioAtual, UsuarioAutenticado } from '../auth/decorators';
import { ComprasService } from './compras.service';
import {
  ListarMovimentacoesDto,
  ListarPorIngredienteDto,
  RegistrarAjusteDto,
  RegistrarCompraDto,
  RegistrarPerdaDto,
  ResumoEstoqueDto,
} from './dto/estoque.dto';
import { EstoqueService } from './estoque.service';

/**
 * Compras (Seções 4 e 5). Consultar: todos. Registrar: ADMINISTRADOR e PRODUCAO.
 * Não há rota de alteração nem exclusão: o histórico de compras é permanente.
 */
@ApiTags('Compras')
@ApiBearerAuth()
@Controller('compras')
export class ComprasController {
  constructor(private readonly compras: ComprasService) {}

  @Get()
  @ApiOperation({ summary: 'Listar compras (mais recentes primeiro)' })
  listar(@Query() parametros: ListarPorIngredienteDto) {
    return this.compras.listar(parametros);
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Post()
  @ApiOperation({ summary: 'Registrar compra: dá entrada no estoque e recalcula o custo médio' })
  registrar(@Body() dados: RegistrarCompraDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.compras.registrar(dados, usuario.id);
  }
}

/**
 * Estoque (Seções 6 e 7). Consultar: todos. Perdas e ajustes: ADMINISTRADOR e PRODUCAO.
 */
@ApiTags('Estoque')
@ApiBearerAuth()
@Controller('estoque')
export class EstoqueController {
  constructor(private readonly estoque: EstoqueService) {}

  @Get('resumo')
  @ApiOperation({ summary: 'Saldo, custo médio e valor em estoque de cada ingrediente' })
  resumo(@Query() parametros: ResumoEstoqueDto) {
    return this.estoque.resumo(parametros);
  }

  @Get('movimentacoes')
  @ApiOperation({ summary: 'Listar movimentações (entradas, consumos, perdas, ajustes)' })
  movimentacoes(@Query() parametros: ListarMovimentacoesDto) {
    return this.estoque.listarMovimentacoes(parametros);
  }

  @Get('historico-precos/:idIngrediente')
  @ApiOperation({ summary: 'Evolução do preço de um ingrediente' })
  historico(@Param('idIngrediente', ParseUUIDPipe) idIngrediente: string) {
    return this.estoque.historicoPrecos(idIngrediente);
  }

  @Get('perdas')
  @ApiOperation({ summary: 'Listar perdas com o custo de cada uma' })
  perdas(@Query() parametros: ListarPorIngredienteDto) {
    return this.estoque.listarPerdas(parametros);
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Post('perdas')
  @ApiOperation({ summary: 'Registrar perda (baixa o estoque e calcula o custo da perda)' })
  registrarPerda(@Body() dados: RegistrarPerdaDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.estoque.registrarPerda(dados, usuario.id);
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Post('ajustes')
  @ApiOperation({ summary: 'Ajuste de inventário: informe a quantidade contada' })
  registrarAjuste(@Body() dados: RegistrarAjusteDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.estoque.registrarAjuste(dados, usuario.id);
  }
}
