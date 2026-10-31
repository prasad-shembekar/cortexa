import { PasswordService } from '../../common/security';
import { UserRepository } from './user.repository';
import { UserService } from './user.service';

describe('UserService credential handling', () => {
  const userRepository = {
    create: jest.fn(),
    findById: jest.fn(),
    findByEmail: jest.fn(),
    existsByEmail: jest.fn(),
  };

  const passwordService = {
    hash: jest.fn(),
  };

  let service: UserService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UserService(
      userRepository as unknown as UserRepository,
      passwordService as unknown as PasswordService,
    );
  });

  it('hashes a password before passing user data to persistence', async () => {
    passwordService.hash.mockResolvedValue('bcrypt-hash');
    userRepository.create.mockResolvedValue({
      id: 'user-a',
      email: 'person@example.com',
      passwordHash: 'bcrypt-hash',
    });

    await service.create({
      email: 'person@example.com',
      password: 'StrongPassword123',
      displayName: 'Person',
    });

    expect(passwordService.hash).toHaveBeenCalledWith('StrongPassword123');
    expect(userRepository.create).toHaveBeenCalledWith({
      email: 'person@example.com',
      displayName: 'Person',
      passwordHash: 'bcrypt-hash',
    });
    expect(userRepository.create).not.toHaveBeenCalledWith(
      expect.objectContaining({ password: 'StrongPassword123' }),
    );
  });
});
