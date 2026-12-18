import { Module } from '@nestjs/common';
import { FichasController } from './fichas.controller';
import { FichasService } from './fichas.service';

/** Módulo da ficha técnica e custo do produto (Fase 3). Exporta o serviço para a produção (Fase 5). */
@Module({
  controllers: [FichasController],
  providers: [FichasService],
  exports: [FichasService],
})
export class FichasModule {}
