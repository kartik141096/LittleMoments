import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Queue } from 'bullmq';
import { MEDIA_QUEUE, MediaJobs } from '../queue/queues';

/** Registers the hourly cleanup job (worker processes only). Idempotent across restarts. */
@Injectable()
export class MediaScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(MediaScheduler.name);

  constructor(@InjectQueue(MEDIA_QUEUE) private readonly queue: Queue) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler('media-cleanup', { every: 60 * 60 * 1000 }, { name: MediaJobs.CLEANUP, data: {} });
    this.logger.log('Media cleanup scheduled hourly');
  }
}
