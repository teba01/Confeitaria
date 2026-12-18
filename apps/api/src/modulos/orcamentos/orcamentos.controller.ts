import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { Perfis, UsuarioAtual, UsuarioAutenticado } from '../auth/decorators';
import { CancelarOrcamentoDto, CriarOrcamentoDto, ListarOrcamentosDto, ReutilizarOrcamentoDto } from './dto/orcamento.dto';
import { OrcamentosService } from './orcamentos.service';

/**
 * Orçamentos (Seções 13 a 21). Somente ADMINISTRADOR: envolve preços e vendas.
 * Não há rota de exclusão: orçamento cancelado fica no histórico (Seção 16).
 */
@ApiTags('Orçamentos')
@ApiBearerAuth()
@Perfis(PerfilUsuario.ADMINISTRADOR)
@Controller('orcamentos')
export class OrcamentosController {
  constructor(private readonly orcamentos: OrcamentosService) {}

  @Get()
  @ApiOperation({ summary: 'Listar orçamentos por situação (ativos, vencidos, aprovados, cancelados)' })
  listar(@Query() parametros: ListarOrcamentosDto) {
    return this.orcamentos.listar(parametros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar orçamento completo (para a tela e o PDF)' })
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.orcamentos.buscarPorId(id);
  }

  @Post()
  @ApiOperation({ summary: 'Criar orçamento (os preços vêm do cadastro de produtos)' })
  criar(@Body() dados: CriarOrcamentoDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.orcamentos.criar(dados, usuario.id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Alterar orçamento que ainda aguarda aprovação' })
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: CriarOrcamentoDto) {
    return this.orcamentos.atualizar(id, dados);
  }

  @Post(':id/aprovar')
  @ApiOperation({ summary: 'Aprovar: cria o pedido PED-xxxxxx (não baixa estoque)' })
  aprovar(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.orcamentos.aprovar(id, usuario.id);
  }

  @Post(':id/cancelar')
  @ApiOperation({ summary: 'Cancelar com motivo (gera auditoria permanente)' })
  cancelar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: CancelarOrcamentoDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.orcamentos.cancelar(id, dados, usuario.id);
  }

  @Post(':id/reutilizar')
  @ApiOperation({ summary: 'Reutilizar orçamento vencido: novo orçamento com os itens escolhidos e preços de hoje' })
  reutilizar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: ReutilizarOrcamentoDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.orcamentos.reutilizar(id, dados, usuario.id);
  }
}
