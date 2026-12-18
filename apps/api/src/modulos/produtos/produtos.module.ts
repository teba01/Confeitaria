import { Module } from '@nestjs/common';
import { CategoriasModule } from '../categorias/categorias.module';
import { ProdutosController } from './produtos.controller';
import { ProdutosService } from './produtos.service';

/** Módulo de produtos. Exporta o service para fichas técnicas e orçamentos. */
@Module({
  imports: [CategoriasModule],
  controllers: [ProdutosController],
  providers: [ProdutosService],
  exports: [ProdutosService],
})
export class ProdutosModule {}
