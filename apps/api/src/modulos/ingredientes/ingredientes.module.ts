import { Module } from '@nestjs/common';
import { CategoriasModule } from '../categorias/categorias.module';
import { UnidadesModule } from '../unidades/unidades.module';
import { IngredientesController } from './ingredientes.controller';
import { IngredientesService } from './ingredientes.service';

/** Módulo de ingredientes. Exporta o service para compras, estoque e fichas técnicas. */
@Module({
  imports: [CategoriasModule, UnidadesModule],
  controllers: [IngredientesController],
  providers: [IngredientesService],
  exports: [IngredientesService],
})
export class IngredientesModule {}
