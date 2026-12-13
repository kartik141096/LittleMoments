import { Module } from '@nestjs/common';
import { loadConfig, runsWorker } from '../config/env';
import { AuthModule } from '../auth/auth.module';
import { MediaModule } from '../media/media.module';
import { AccountPurgeProcessor } from './account-purge.processor';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [AuthModule, MediaModule],
  controllers: [UsersController],
  providers: [UsersService, ...(runsWorker(loadConfig()) ? [AccountPurgeProcessor] : [])],
})
export class UsersModule {}
