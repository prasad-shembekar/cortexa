import { Injectable } from '@nestjs/common';
import { PasswordService } from '../../common/security';
import { UserRepository } from './user.repository';
import { CreateUserDto } from './dto/create-user.dto';

@Injectable()
export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordService: PasswordService,
  ) {}

  async create(createUserDto: CreateUserDto) {
    const passwordHash = await this.passwordService.hash(
      createUserDto.password,
    );

    return this.userRepository.create({
      email: createUserDto.email,
      displayName: createUserDto.displayName,
      passwordHash,
    });
  }

  findById(id: string) {
    return this.userRepository.findById(id);
  }

  findByEmail(email: string) {
    return this.userRepository.findByEmail(email);
  }

  existsByEmail(email: string) {
    return this.userRepository.existsByEmail(email);
  }
}
