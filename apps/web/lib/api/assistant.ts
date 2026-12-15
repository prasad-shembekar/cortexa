import { apiRequest } from "@/lib/api/client";

export interface AssistantCitation {
  reference: string;
  chunkId: string;
  contentId: string;
  attachmentId: string;
  chunkIndex: number;
  title: string;
  excerpt: string;
  similarity: number | null;
}

export async function summarizeContent(id: string): Promise<AssistantAnswer> {
  const response = await apiRequest<ApiEnvelope<AssistantAnswer>>(
    `/assistant/summaries/${encodeURIComponent(id)}`,
    { method: "POST", requiresAuth: true },
  );
  return response.data;
}

export interface AssistantAnswer {
  answer: string;
  citations: AssistantCitation[];
}

interface ApiEnvelope<T> {
  data: T;
}

export async function askKnowledgeAssistant(
  question: string,
): Promise<AssistantAnswer> {
  const normalizedQuestion = question.trim();
  if (normalizedQuestion.length < 3 || normalizedQuestion.length > 4000) {
    throw new Error("Your question must be between 3 and 4,000 characters.");
  }

  const response = await apiRequest<ApiEnvelope<AssistantAnswer>>(
    "/assistant/ask",
    {
      method: "POST",
      body: JSON.stringify({ question: normalizedQuestion }),
      requiresAuth: true,
    },
  );

  if (
    typeof response?.data?.answer !== "string" ||
    !Array.isArray(response.data.citations)
  ) {
    throw new Error("The assistant returned an invalid response.");
  }

  return response.data;
}
