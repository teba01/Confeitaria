import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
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
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  // Cabeçalhos de segurança HTTP.
  app.use(helmet());

  // Só o frontend configurado pode chamar a API pelo navegador.
  app.enableCors({ origin: process.env.FRONTEND_URL ?? 'http://localhost:5173' });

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
