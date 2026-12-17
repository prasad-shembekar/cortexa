import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  Matches,
} from 'class-validator';

const CONTENT_ID = /^[A-Za-z0-9-]{1,64}$/;
const ACTIONS = ['ARCHIVE', 'UNARCHIVE', 'TRASH', 'RESTORE', 'MOVE'] as const;

export class BulkContentDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique()
  @Matches(CONTENT_ID, { each: true })
  ids!: string[];

  @IsIn(ACTIONS)
  action!: (typeof ACTIONS)[number];

  @IsOptional()
  @Matches(CONTENT_ID)
  folderId?: string | null;
}
