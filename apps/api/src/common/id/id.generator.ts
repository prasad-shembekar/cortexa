import { ulid } from 'ulid';

export class IdGenerator {
  static generate(): string {
    return ulid();
  }
}
