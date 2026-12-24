import { google } from "@ai-sdk/google";
import { type ToolSet, generateObject, generateText } from "ai";
import type { z } from "zod";

export interface GeminiAttachment {
  data: Buffer | string;
  mimeType: string;
}

export interface AgentLoopParams {
  system: string;
  prompt: string;
  tools: ToolSet;
  maxSteps?: number;
  abortSignal?: AbortSignal;
}

export interface AgentLoopResult {
  text: string;
  stepsCount?: number;
}

export interface GeminiAdapter {
  readonly isStub: boolean;
  readonly modelId?: string;
  generateText(
    prompt: string,
    system?: string,
    options?: { abortSignal?: AbortSignal },
  ): Promise<string>;
  generateStructured<T>(params: {
    prompt: string;
    system?: string;
    schema: z.ZodType<T>;
    fallback: T;
    attachments?: GeminiAttachment[];
    abortSignal?: AbortSignal;
  }): Promise<T>;
  runAgentLoop(params: AgentLoopParams): Promise<AgentLoopResult>;
}

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export function resolveGeminiModelId(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export class LiveGeminiAdapter implements GeminiAdapter {
  readonly isStub = false;

  get modelId(): string {
    return resolveGeminiModelId();
  }

  async generateText(
    prompt: string,
    system?: string,
    options?: { abortSignal?: AbortSignal },
  ): Promise<string> {
    const result = await generateText({
      model: google(resolveGeminiModelId()),
      system,
      prompt,
      abortSignal: options?.abortSignal,
    });
    return result.text;
  }

  async generateStructured<T>(params: {
    prompt: string;
    system?: string;
    schema: z.ZodType<T>;
    fallback: T;
    attachments?: GeminiAttachment[];
    abortSignal?: AbortSignal;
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
        model: google(resolveGeminiModelId()),
        system: params.system,
        messages: [{ role: "user", content }],
        schema: params.schema,
        abortSignal: params.abortSignal,
      });
      return result.object;
    }

    const result = await generateObject({
      model: google(resolveGeminiModelId()),
      system: params.system,
      prompt: params.prompt,
      schema: params.schema,
      abortSignal: params.abortSignal,
    });
    return result.object;
  }

  async runAgentLoop(params: AgentLoopParams): Promise<AgentLoopResult> {
    const result = await generateText({
      model: google(resolveGeminiModelId()),
      system: params.system,
      prompt: params.prompt,
      tools: params.tools,
      maxSteps: params.maxSteps ?? 12,
      abortSignal: params.abortSignal,
    });
    return {
      text: result.text,
      stepsCount: Array.isArray(result.steps) ? result.steps.length : 0,
    };
  }
}

export class StubGeminiAdapter implements GeminiAdapter {
  readonly isStub = true;
  readonly modelId = "stub-deterministic";

  async generateText(prompt: string): Promise<string> {
    return `[Stub Agen Pembukuan] Diterima: ${prompt.slice(0, 120)}`;
  }

  async generateStructured<T>(params: {
    prompt: string;
    system?: string;
    schema: z.ZodType<T>;
    fallback: T;
    attachments?: GeminiAttachment[];
    abortSignal?: AbortSignal;
  }): Promise<T> {
    return params.schema.parse(params.fallback);
  }

  async runAgentLoop(params: AgentLoopParams): Promise<AgentLoopResult> {
    return {
      text: `[Stub Agen Pembukuan] Diterima: ${params.prompt.slice(0, 120)}`,
      stepsCount: 0,
    };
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
