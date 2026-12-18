import { Module } from '@nestjs/common';
import { CategoriasIngredienteController, CategoriasProdutoController } from './categorias.controller';
import { CategoriasService } from './categorias.service';

/** Módulo de categorias. Exporta o service para ingredientes e produtos. */
@Module({
  controllers: [CategoriasIngredienteController, CategoriasProdutoController],
  providers: [CategoriasService],
  exports: [CategoriasService],
})
export class CategoriasModule {}
