import type { DocumentClassification, Prisma } from '@prisma/client';

const CATEGORY_TAGS: Partial<Record<DocumentClassification, string>> = {
  INVOICE: 'Finance',
  AGREEMENT: 'Contracts',
  RESEARCH: 'Research',
  MEETING_NOTES: 'Meetings',
  DATASET: 'Data',
};

function tokens(text: string) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export async function writeDocumentTagSuggestions(
  tx: Prisma.TransactionClient,
  attachment: { id: string; content: { workspaceId: string } },
  scanDigest: string,
  classification: DocumentClassification,
  text: string,
) {
  const sample = ` ${tokens(text.slice(0, 32_000))} `;
  const tags = await tx.tag.findMany({
    where: { workspaceId: attachment.content.workspaceId },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { name: true },
    take: 250,
  });
  const category = CATEGORY_TAGS[classification];
  const names = new Map<string, string>();
  if (category) names.set(tokens(category), category);
  for (const { name } of tags) {
    const key = tokens(name);
    if (key.length >= 3 && sample.includes(` ${key} `)) names.set(key, name);
    if (names.size >= 6) break;
  }
  await tx.attachmentTagSuggestion.deleteMany({
    where: { attachmentId: attachment.id, sourceDigest: { not: scanDigest } },
  });
  if (names.size) {
    await tx.attachmentTagSuggestion.createMany({
      data: [...names.values()].map((name) => ({
        name,
        attachmentId: attachment.id,
        sourceDigest: scanDigest,
      })),
      skipDuplicates: true,
    });
  }
  await tx.attachment.update({
    where: { id: attachment.id },
    data: { tagSuggestionDigest: scanDigest },
  });
}
