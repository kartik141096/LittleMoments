import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/env';
import { redisOptionsFromUrl } from '../redis/redis.module';
import { ACCOUNT_QUEUE, MEDIA_QUEUE } from './queues';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        connection: { ...redisOptionsFromUrl(config.REDIS_URL), maxRetriesPerRequest: null },
        prefix: config.REDIS_PREFIX,
        defaultJobOptions: { removeOnComplete: 1000, removeOnFail: 5000 },
      }),
    }),
    BullModule.registerQueue({ name: MEDIA_QUEUE }, { name: ACCOUNT_QUEUE }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
