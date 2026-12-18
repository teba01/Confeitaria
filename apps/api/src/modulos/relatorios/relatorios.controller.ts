import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { Perfis } from '../auth/decorators';
import { PeriodoDto } from './dto/relatorio.dto';
import { RelatoriosService } from './relatorios.service';

/** Relatórios (somente administrador: mostram faturamento e lucro). */
@ApiTags('Relatórios')
@ApiBearerAuth()
@Perfis(PerfilUsuario.ADMINISTRADOR)
@Controller('relatorios')
export class RelatoriosController {
  constructor(private readonly relatorios: RelatoriosService) {}

  @Get('vendas')
  @ApiOperation({ summary: 'Vendas e lucro do período (por data de entrega)' })
  vendas(@Query() periodo: PeriodoDto) {
    return this.relatorios.vendas(periodo.de, periodo.ate);
  }
}
