import OpenAI from "openai";

let _client: OpenAI | null = null;

export function getOpenAI(): OpenAI {
  if (_client) return _client;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
  _client = new OpenAI({ apiKey });
  return _client;
}

export const MODELS = {
  chat: process.env.OPENAI_MODEL || "gpt-4o",
  coach: process.env.COACH_MODEL || "gpt-5.4",
  feedback: process.env.FEEDBACK_MODEL || "gpt-4o",
  judge: process.env.JUDGE_MODEL || "gpt-4o-mini",
  memoryEmbed: process.env.MEMORY_EMBED_MODEL || "text-embedding-3-small",
};
