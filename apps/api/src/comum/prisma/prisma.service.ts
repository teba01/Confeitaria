import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Conexão única com o banco de dados (PostgreSQL no Neon), compartilhada
 * por toda a aplicação.
 *
 * Os services usam `this.prisma.<tabela>` para ler e gravar, e
 * `this.prisma.$transaction(...)` quando várias tabelas precisam mudar juntas.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  /** Abre a conexão quando a API sobe. */
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  /** Fecha a conexão quando a API é desligada. */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
