import { Module } from '@nestjs/common';
import { RelatoriosController } from './relatorios.controller';
import { RelatoriosService } from './relatorios.service';

/** Relatórios gerenciais. Por enquanto: vendas e lucro por período. */
@Module({ controllers: [RelatoriosController], providers: [RelatoriosService] })
export class RelatoriosModule {}
