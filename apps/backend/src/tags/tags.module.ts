import { Module } from '@nestjs/common';
import { TagsController, TagsService } from './tags.controller';

@Module({ controllers: [TagsController], providers: [TagsService] })
export class TagsModule {}
