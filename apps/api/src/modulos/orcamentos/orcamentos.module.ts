import { Module } from '@nestjs/common';
import { OrcamentosController } from './orcamentos.controller';
import { OrcamentosService } from './orcamentos.service';

/** Módulo de orçamentos (Fase 4): criação, validade, aprovação → pedido, cancelamento, reutilização. */
@Module({
  controllers: [OrcamentosController],
  providers: [OrcamentosService],
})
export class OrcamentosModule {}
