import { Module } from '@nestjs/common';
import { InformationController } from './information.controller';
import { InformationService } from './information.service';
import { InformationRepository } from './information.repository';

@Module({
  controllers: [InformationController],
  providers: [InformationService, InformationRepository],
})
export class InformationModule {}
