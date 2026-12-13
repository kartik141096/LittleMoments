import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { LoggerModule } from 'nestjs-pino';
import Redis from 'ioredis';
import { APP_CONFIG, AppConfig, loadConfig } from './config/env';
import { ConfigModule } from './config/config.module';
import { PrismaModule } from './prisma/prisma.module';
import { REDIS, RedisModule } from './redis/redis.module';
import { QueueModule } from './queue/queue.module';
import { StorageModule } from './storage/storage.module';
import { AccessModule } from './access/access.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { MediaModule } from './media/media.module';
import { MemoriesModule } from './memories/memories.module';
import { LettersModule } from './letters/letters.module';
import { ChildrenModule } from './children/children.module';
import { TagsModule } from './tags/tags.module';
import { HealthModule } from './health/health.module';
import { AllExceptionsFilter } from './common/http-exception.filter';
import { loggerParams } from './common/logger';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { AppThrottlerGuard } from './auth/throttler.guard';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRoot(loggerParams(loadConfig())),
    PrismaModule,
    RedisModule,
    ThrottlerModule.forRootAsync({
      inject: [APP_CONFIG, REDIS],
      useFactory: (config: AppConfig, redis: Redis) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: config.RATE_LIMIT_GLOBAL_PER_MIN }],
        storage: new ThrottlerStorageRedisService(redis),
      }),
    }),
    QueueModule,
    StorageModule,
    AccessModule,
    AuthModule,
    UsersModule,
    MediaModule,
    MemoriesModule,
    LettersModule,
    ChildrenModule,
    TagsModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    // Order matters: authenticate first so rate limits can be tracked per user.
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
  ],
})
export class AppModule {}
