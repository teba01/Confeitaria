import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UnidadesService } from './unidades.service';

/** Consulta de unidades de medida e conversões (somente leitura). */
@ApiTags('Unidades de medida')
@ApiBearerAuth()
@Controller('unidades')
export class UnidadesController {
  constructor(private readonly unidades: UnidadesService) {}

  /** Lista as unidades (kg, g, L, ml, un, cx, pct, bdj, pl, lt). */
  @Get()
  @ApiOperation({ summary: 'Listar unidades de medida' })
  listar() {
    return this.unidades.listar();
  }

  /** Lista as conversões configuradas (kg → g, L → ml). */
  @Get('conversoes')
  @ApiOperation({ summary: 'Listar conversões entre unidades' })
  listarConversoes() {
    return this.unidades.listarConversoes();
  }
}
