import { Body, Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import type { StorageUsageDto, UserDto, UserPreferencesDto } from '@little-moments/shared';
import { AuthUser, CurrentUser } from '../common/decorators';
import { UsersService } from './users.service';
import { ChangePasswordDto, DeleteAccountDto, UpdateMeDto, UpdatePreferencesDto } from './dto/users.dto';

@Controller('users/me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  me(@CurrentUser() u: AuthUser): Promise<UserDto> {
    return this.users.me(u.userId);
  }

  @Patch()
  update(@CurrentUser() u: AuthUser, @Body() dto: UpdateMeDto): Promise<UserDto> {
    return this.users.updateMe(u.userId, dto);
  }

  @Post('password')
  @HttpCode(204)
  async changePassword(@CurrentUser() u: AuthUser, @Body() dto: ChangePasswordDto): Promise<void> {
    await this.users.changePassword(u.userId, u.familyId, dto);
  }

  @Get('preferences')
  preferences(@CurrentUser() u: AuthUser): Promise<UserPreferencesDto> {
    return this.users.preferences(u.userId);
  }

  @Patch('preferences')
  updatePreferences(@CurrentUser() u: AuthUser, @Body() dto: UpdatePreferencesDto): Promise<UserPreferencesDto> {
    return this.users.updatePreferences(u.userId, dto);
  }

  @Get('storage')
  storage(@CurrentUser() u: AuthUser): Promise<StorageUsageDto> {
    return this.users.storage(u.userId);
  }

  @Delete()
  @HttpCode(204)
  async remove(@CurrentUser() u: AuthUser, @Body() dto: DeleteAccountDto): Promise<void> {
    await this.users.deleteAccount(u.userId, dto.password);
  }
}
