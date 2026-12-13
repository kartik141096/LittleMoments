import { Global, Inject, Logger, Module, OnApplicationBootstrap } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/env';
import { MediaUrlService } from './media-url.service';
import { S3StorageProvider } from './s3-storage.provider';
import { STORAGE_PROVIDER, StorageProvider } from './storage.provider';

@Global()
@Module({
  providers: [{ provide: STORAGE_PROVIDER, useClass: S3StorageProvider }, MediaUrlService],
  exports: [STORAGE_PROVIDER, MediaUrlService],
})
export class StorageModule implements OnApplicationBootstrap {
  private readonly logger = new Logger(StorageModule.name);

  constructor(
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.S3_AUTO_CREATE_BUCKET) return;
    try {
      await this.storage.ensureBucket();
    } catch (err) {
      this.logger.error({ reason: (err as Error).name }, 'Could not ensure the storage bucket exists');
      throw err;
    }
  }
}
