// ──────────────────────────────────────────────────────────
// Groq API Client — LLM para o agente de WhatsApp
// Modelo: llama-3.3-70b-versatile (gratuito e muito rápido)
// ──────────────────────────────────────────────────────────

export interface GroqMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_call_id?: string;
  name?: string;
}

export interface GroqTool {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface GroqToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

export interface GroqResponse {
  choices: Array<{
    message: {
      role: string;
      content: string | null;
      tool_calls?: GroqToolCall[];
    };
    finish_reason: string;
  }>;
}

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "llama-3.3-70b-versatile";

export async function callGroq({
  messages,
  tools,
  apiKey,
  model = DEFAULT_MODEL,
  maxTokens = 1024,
  temperature = 0.4,
}: {
  messages: GroqMessage[];
  tools?: GroqTool[];
  apiKey: string;
  model?: string;
  maxTokens?: number;
  temperature?: number;
}): Promise<GroqResponse> {
  const body: Record<string, unknown> = {
    model,
    messages,
    max_tokens: maxTokens,
    temperature,
  };

  if (tools && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = "auto";
  }

  const response = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Groq API error ${response.status}: ${error}`);
  }

  return response.json() as Promise<GroqResponse>;
}
