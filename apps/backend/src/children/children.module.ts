import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { MemoriesModule } from '../memories/memories.module';
import { ChildrenController } from './children.controller';
import { ChildrenService } from './children.service';

@Module({
  imports: [MediaModule, MemoriesModule],
  controllers: [ChildrenController],
  providers: [ChildrenService],
})
export class ChildrenModule {}
