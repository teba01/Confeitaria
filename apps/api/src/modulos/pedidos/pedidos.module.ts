import { Module } from '@nestjs/common';
import { EstoqueModule } from '../estoque/estoque.module';
import { PedidosController } from './pedidos.controller';
import { PedidosService } from './pedidos.service';

/** Pedidos, produção (baixa de estoque), entregas, pagamentos e custos (Fase 5). */
@Module({
  imports: [EstoqueModule],
  controllers: [PedidosController],
  providers: [PedidosService],
  exports: [PedidosService],
})
export class PedidosModule {}
