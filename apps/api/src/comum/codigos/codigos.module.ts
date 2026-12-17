import { Global, Module } from '@nestjs/common';
import { GeradorCodigoService } from './gerador-codigo.service';

/** Módulo global do gerador de códigos aleatórios (ING, PRO, CLI, FOR). */
@Global()
@Module({
  providers: [GeradorCodigoService],
  exports: [GeradorCodigoService],
})
export class CodigosModule {}
