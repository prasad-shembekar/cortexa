import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma/prisma.module.js';
import { SecurityModule } from '../../common/security';

import { UserController } from './user.controller.js';
import { UserService } from './user.service.js';
import { UserRepository } from './user.repository.js';

@Module({
  imports: [PrismaModule, SecurityModule],

  controllers: [UserController],

  providers: [UserService, UserRepository],

  exports: [UserRepository, UserService],
})
export class UserModule {}
