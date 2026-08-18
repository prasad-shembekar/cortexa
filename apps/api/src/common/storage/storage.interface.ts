export interface StorageService {
  upload(key: string, buffer: Buffer, contentType: string): Promise<string>;

  delete(key: string): Promise<void>;

  getPublicUrl(key: string): string;
}
