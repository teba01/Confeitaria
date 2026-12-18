import { Module } from '@nestjs/common';
import { PedidosModule } from '../pedidos/pedidos.module';
import { OrcamentosController } from './orcamentos.controller';
import { OrcamentosService } from './orcamentos.service';

/** Módulo de orçamentos (Fase 4): criação, validade, aprovação → pedido, cancelamento, reutilização. */
@Module({
  imports: [PedidosModule],
  controllers: [OrcamentosController],
  providers: [OrcamentosService],
})
export class OrcamentosModule {}
