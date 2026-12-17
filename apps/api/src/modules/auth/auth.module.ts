import { Module } from '@nestjs/common';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthRepository } from './auth.repository';

import { JwtStrategy } from './strategies/jwt.strategy';
import { AccountLifecycleController } from './account-lifecycle.controller';
import { AccountLifecycleService } from './account-lifecycle.service';
import { PersonalExportService } from './personal-export.service';
import { AccountErasureService } from './account-erasure.service';
import { StorageModule } from '../../common/storage/storage.module';
import {
  OrganizationArchiveController,
  PersonalArchiveController,
} from './personal-archive.controller';
import { PersonalArchiveService } from './personal-archive.service';
import { RedisModule } from '../../common/redis/redis.module';
import { AuthAbuseGuard } from './auth-abuse.guard';

@Module({
  imports: [StorageModule, RedisModule],
  controllers: [
    AuthController,
    AccountLifecycleController,
    PersonalArchiveController,
    OrganizationArchiveController,
  ],

  providers: [
    AuthService,
    AuthRepository,
    JwtStrategy,
    AccountLifecycleService,
    PersonalExportService,
    AccountErasureService,
    PersonalArchiveService,
    AuthAbuseGuard,
  ],

  exports: [AuthService],
})
export class AuthModule {}
