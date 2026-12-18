import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';

/**
 * Ponto de entrada da API.
 *
 * Configura segurança (helmet, CORS), validação automática dos dados de
 * entrada e a documentação interativa (Swagger) em /docs, onde é possível
 * testar todas as rotas pelo navegador.
 */
async function iniciar(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  // Corpo JSON de até 3 MB: comporta a foto do produto (até 1,5 MB, em base64).
  app.useBodyParser('json', { limit: '3mb' });

  // Cabeçalhos de segurança HTTP.
  app.use(helmet());

  // Só os endereços do frontend configurados podem chamar a API pelo navegador.
  // FRONTEND_URL aceita vários, separados por vírgula (ex.: Vercel + local).
  const origens = (process.env.FRONTEND_URL ?? 'http://localhost:5173')
    .split(',')
    .map((origem) => origem.trim().replace(/\/$/, ''))
    .filter(Boolean);
  app.enableCors({ origin: origens });

  // Valida todo corpo de requisição contra o DTO:
  // - whitelist: descarta campos que o DTO não declara;
  // - forbidNonWhitelisted: recusa a requisição se vier campo desconhecido;
  // - transform: converte tipos (ex.: texto "10" → número 10).
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );

  // Documentação e teste manual das rotas: http://localhost:3000/docs
  const configSwagger = new DocumentBuilder()
    .setTitle('API — Sistema da Confeitaria')
    .setDescription('Faça login em /auth/login, copie o token e clique em "Authorize".')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, configSwagger));

  app.enableShutdownHooks();

  const porta = Number(process.env.PORT ?? 3000);
  await app.listen(porta);
  app.get(Logger).log(`API no ar em http://localhost:${porta} — documentação em /docs`);
}

void iniciar();
