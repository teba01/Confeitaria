import { Module } from '@nestjs/common';
import { ComprasService } from './compras.service';
import { ComprasController, EstoqueController } from './estoque.controller';
import { EstoqueService } from './estoque.service';
import { MovimentacaoService } from './movimentacao.service';

/**
 * Módulo de compras e estoque (Fase 2).
 * Exporta o MovimentacaoService para a baixa de estoque na produção (Fase 5).
 */
@Module({
  controllers: [ComprasController, EstoqueController],
  providers: [MovimentacaoService, ComprasService, EstoqueService],
  exports: [MovimentacaoService],
})
export class EstoqueModule {}
