import { google } from "@ai-sdk/google";
import { generateObject, generateText } from "ai";
import type { z } from "zod";

export interface GeminiAttachment {
  data: Buffer | string;
  mimeType: string;
}

export interface GeminiAdapter {
  readonly isStub: boolean;
  generateText(prompt: string, system?: string): Promise<string>;
  generateStructured<T>(params: {
    prompt: string;
    system?: string;
    schema: z.ZodType<T>;
    fallback: T;
    attachments?: GeminiAttachment[];
  }): Promise<T>;
}

const DEFAULT_MODEL_ID = "gemini-2.5-pro";

function getModelId(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL_ID;
}

export class LiveGeminiAdapter implements GeminiAdapter {
  readonly isStub = false;

  async generateText(prompt: string, system?: string): Promise<string> {
    const result = await generateText({
      model: google(getModelId()),
      system,
      prompt,
    });
    return result.text;
  }

  async generateStructured<T>(params: {
    prompt: string;
    system?: string;
    schema: z.ZodType<T>;
    fallback: T;
    attachments?: GeminiAttachment[];
  }): Promise<T> {
    if (params.attachments && params.attachments.length > 0) {
      const content: Array<
        | { type: "text"; text: string }
        | { type: "image"; image: Buffer | string; mimeType?: string }
        | { type: "file"; data: Buffer | string; mimeType: string }
      > = [{ type: "text", text: params.prompt }];

      for (const att of params.attachments) {
        if (att.mimeType.startsWith("image/")) {
          content.push({
            type: "image",
            image: att.data,
            mimeType: att.mimeType,
          });
        } else {
          content.push({
            type: "file",
            data: att.data,
            mimeType: att.mimeType,
          });
        }
      }

      const result = await generateObject({
        model: google(getModelId()),
        system: params.system,
        messages: [{ role: "user", content }],
        schema: params.schema,
      });
      return result.object;
    }

    const result = await generateObject({
      model: google(getModelId()),
      system: params.system,
      prompt: params.prompt,
      schema: params.schema,
    });
    return result.object;
  }
}

export class StubGeminiAdapter implements GeminiAdapter {
  readonly isStub = true;

  async generateText(prompt: string): Promise<string> {
    return `[Stub Agen Pembukuan] Diterima: ${prompt.slice(0, 120)}`;
  }

  async generateStructured<T>(params: {
    prompt: string;
    system?: string;
    schema: z.ZodType<T>;
    fallback: T;
    attachments?: GeminiAttachment[];
  }): Promise<T> {
    return params.schema.parse(params.fallback);
  }
}

let customAdapter: GeminiAdapter | null = null;

export function setGeminiAdapter(adapter: GeminiAdapter | null): void {
  customAdapter = adapter;
}

export function getGeminiAdapter(): GeminiAdapter {
  if (customAdapter) return customAdapter;
  const forceStub = process.env.USE_STUB_GEMINI === "true";
  const hasApiKey = Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim());
  if (forceStub || !hasApiKey) {
    return new StubGeminiAdapter();
  }
  return new LiveGeminiAdapter();
}
