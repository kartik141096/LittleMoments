import { Module } from '@nestjs/common';
import { loadConfig, runsWorker } from '../config/env';
import { MediaController } from './media.controller';
import { MediaProcessor } from './media.processor';
import { MediaScheduler } from './media.scheduler';
import { MediaService } from './media.service';

const workerProviders = runsWorker(loadConfig()) ? [MediaProcessor, MediaScheduler] : [];

@Module({
  controllers: [MediaController],
  providers: [MediaService, ...workerProviders],
  exports: [MediaService],
})
export class MediaModule {}
