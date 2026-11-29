import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { PgErrosFilter } from './comum/pg-erros.filter';
import type { Config } from './config/config';
import type { OpcoesCore } from './core/core.module';

/** CORS, corpo JSON, filtro de erros do Postgres, Swagger em /docs e shutdown limpo. */
export function configurarApp(app: INestApplication, config: Config): INestApplication {
  app.enableCors({ origin: config.CORS_ORIGIN, credentials: true });
  // fotos do agente chegam em base64 no JSON: o padrão de 100 kb do Express não basta
  (app as NestExpressApplication).useBodyParser('json', { limit: config.LIMITE_CORPO_JSON });
  app.useGlobalFilters(new PgErrosFilter(app.get(HttpAdapterHost).httpAdapter));
  app.enableShutdownHooks();

  const documento = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Frota API')
      .setDescription(
        'API da gestão de frota (Amazônia Máquinas). JSON em snake_case. ' +
          'Autenticação: access token do Logto ou API_SERVICE_TOKEN em Authorization: Bearer.',
      )
      .setVersion('0.1.0')
      .addBearerAuth()
      .addSecurityRequirements('bearer')
      .build(),
  );
  SwaggerModule.setup('docs', app, documento, { jsonDocumentUrl: 'docs/json' });
  return app;
}

export async function criarApp(opcoes: OpcoesCore): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.forRoot(opcoes), {
    rawBody: true,
    logger: opcoes.config.NODE_ENV === 'test' ? false : undefined,
  });
  return configurarApp(app, opcoes.config);
}
