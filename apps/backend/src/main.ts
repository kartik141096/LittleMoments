import './config/load-env';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { loadConfig, runsApi } from './config/env';
import { AppModule } from './app.module';
import { setupApp } from './setup-app';

async function bootstrap(): Promise<void> {
  const config = loadConfig(); // throws (refuses to boot) on invalid configuration

  if (!runsApi(config)) {
    // Worker-only process: no HTTP server, just queue processors.
    const ctx = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
    ctx.useLogger(ctx.get(Logger));
    ctx.enableShutdownHooks();
    ctx.get(Logger).log('Little Moments worker started');
    return;
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true, bodyParser: true });
  app.useBodyParser('json', { limit: '256kb' });
  setupApp(app, config);
  await app.listen(config.PORT, '0.0.0.0');
  app.get(Logger).log(`Little Moments API listening on port ${config.PORT} (mode: ${config.WORKER_MODE})`);
}

bootstrap().catch((err: Error) => {
  // Config errors carry only variable names, never values.
  console.error(err.message);
  process.exit(1);
});
