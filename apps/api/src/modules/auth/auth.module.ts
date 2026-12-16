import { Module } from '@nestjs/common';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthRepository } from './auth.repository';

import { JwtStrategy } from './strategies/jwt.strategy';
import { AccountLifecycleController } from './account-lifecycle.controller';
import { AccountLifecycleService } from './account-lifecycle.service';
import { PersonalExportService } from './personal-export.service';
import { AccountErasureService } from './account-erasure.service';

@Module({
  controllers: [AuthController, AccountLifecycleController],

  providers: [
    AuthService,
    AuthRepository,
    JwtStrategy,
    AccountLifecycleService,
    PersonalExportService,
    AccountErasureService,
  ],

  exports: [AuthService],
})
export class AuthModule {}
