import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { CodigosModule } from './comum/codigos/codigos.module';
import { validarAmbiente } from './comum/config/validar-ambiente';
import { FiltroExcecoes } from './comum/erros/filtro-excecoes';
import { PrismaModule } from './comum/prisma/prisma.module';
import { SaudeController } from './comum/saude/saude.controller';
import { AuthModule } from './modulos/auth/auth.module';
import { UsuariosModule } from './modulos/usuarios/usuarios.module';
import { UnidadesModule } from './modulos/unidades/unidades.module';
import { CategoriasModule } from './modulos/categorias/categorias.module';
import { FornecedoresModule } from './modulos/fornecedores/fornecedores.module';
import { ClientesModule } from './modulos/clientes/clientes.module';
import { IngredientesModule } from './modulos/ingredientes/ingredientes.module';
import { ProdutosModule } from './modulos/produtos/produtos.module';
import { FichasModule } from './modulos/fichas/fichas.module';
import { PedidosModule } from './modulos/pedidos/pedidos.module';
import { RelatoriosModule } from './modulos/relatorios/relatorios.module';
import { OrcamentosModule } from './modulos/orcamentos/orcamentos.module';
import { EstoqueModule } from './modulos/estoque/estoque.module';

/**
 * Módulo raiz: junta configuração, logs, banco, segurança e os módulos de negócio.
 *
 * Para adicionar um módulo novo (ex.: ClientesModule), importe-o em `imports`.
 */
@Module({
  imports: [
    // Lê o .env e valida as variáveis obrigatórias na inicialização.
    ConfigModule.forRoot({ isGlobal: true, validate: validarAmbiente }),

    // Logs estruturados em JSON (produção) ou coloridos (desenvolvimento).
    // Senhas e tokens nunca aparecem no log.
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
        transport: process.env.NODE_ENV === 'production' ? undefined : { target: 'pino-pretty' },
        redact: ['req.headers.authorization', 'req.body.senha', 'req.body.senhaAtual', 'req.body.novaSenha'],
      },
    }),

    // Limite geral: 100 requisições por minuto por IP.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),

    PrismaModule,
    CodigosModule,
    AuthModule,
    UsuariosModule,
    // Etapa 1.2 — cadastros
    UnidadesModule,
    CategoriasModule,
    FornecedoresModule,
    ClientesModule,
    IngredientesModule,
    ProdutosModule,
    // Fase 2 — compras e estoque
    EstoqueModule,
    FichasModule,
    OrcamentosModule,
    PedidosModule,
    RelatoriosModule,
  ],
  controllers: [SaudeController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: FiltroExcecoes },
  ],
})
export class AppModule {}
