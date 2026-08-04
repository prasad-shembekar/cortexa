export interface FolderTree {
  id: string;

  name: string;

  icon?: string | null;

  color?: string | null;

  parentFolderId?: string | null;

  children: FolderTree[];
}
