import { StorageProvider, type Attachment } from '@prisma/client';

export function isManagedObject(
  attachment: Pick<
    Attachment,
    'storageProvider' | 'path' | 'extension' | 'contentId' | 'id'
  >,
): boolean {
  const [prefix, uploader, content, file, extra] = attachment.path.split('/');
  const extension = attachment.extension ? `.${attachment.extension}` : '';
  return (
    attachment.storageProvider === StorageProvider.CLOUDFLARE_R2 &&
    prefix === 'attachments' &&
    Boolean(uploader) &&
    content === attachment.contentId &&
    file === attachment.id + extension &&
    extra === undefined
  );
}
