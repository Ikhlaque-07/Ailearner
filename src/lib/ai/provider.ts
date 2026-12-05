/**
 * Server-side AI provider access.
 *
 * - Keys are read from environment variables only; nothing is ever exposed to
 *   the browser bundle. The browser talks to /api/runs/:id/turns, never to the
 *   provider directly.
 * - If no provider is configured (or the provider fails / times out), the
 *   tutor degrades gracefully to the deterministic phrase library, so the
 *   prescribed flow keeps working with zero network dependency.
 */

export type ProviderCall = {
  system: string;
  user: string;
  maxOutputTokens?: number;
};

export type ProviderResult = {
  text: string;
  provider: string;
  model: string;
};

export type ProviderStatus = {
  available: boolean;
  provider: string | null;
  model: string | null;
  reason: string;
};

const TIMEOUT_MS = 12000;

type ProviderConfig = { name: string; model: string; keyEnv: string };

const PROVIDERS: ProviderConfig[] = [
  { name: "gemini", model: "gemini-2.5-flash", keyEnv: "GEMINI_API_KEY" },
  { name: "openai", model: "gpt-4.1-mini", keyEnv: "OPENAI_API_KEY" },
  { name: "anthropic", model: "claude-3-5-haiku-latest", keyEnv: "ANTHROPIC_API_KEY" },
  { name: "openrouter", model: "meta-llama/llama-3.3-70b-instruct", keyEnv: "OPENROUTER_API_KEY" },
];

function pickProvider(): ProviderConfig | null {
  for (const provider of PROVIDERS) {
    const key = process.env[provider.keyEnv];
    if (key && key.trim().length > 10) return provider;
  }
  return null;
}

export function getProviderStatus(): ProviderStatus {
  const provider = pickProvider();
  if (!provider) {
    return {
      available: false,
      provider: null,
      model: null,
      reason: "No LLM provider key configured — running on the deterministic grounded engine.",
    };
  }
  return { available: true, provider: provider.name, model: provider.model, reason: "ok" };
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error("provider timeout")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function callGemini(config: ProviderConfig, call: ProviderCall, key: string): Promise<string> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: call.system }] },
        contents: [{ role: "user", parts: [{ text: call.user }] }],
        generationConfig: {
          temperature: 0.6,
          maxOutputTokens: call.maxOutputTokens ?? 320,
        },
      }),
    },
  );
  if (!response.ok) throw new Error(`gemini ${response.status}`);
  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
  if (!text) throw new Error("gemini empty response");
  return text;
}

async function callOpenAI(config: ProviderConfig, call: ProviderCall, key: string): Promise<string> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: "system", content: call.system },
        { role: "user", content: call.user },
      ],
      temperature: 0.6,
      max_tokens: call.maxOutputTokens ?? 320,
    }),
  });
  if (!response.ok) throw new Error(`openai ${response.status}`);
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("openai empty response");
  return text;
}

async function callAnthropic(config: ProviderConfig, call: ProviderCall, key: string): Promise<string> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: config.model,
      system: call.system,
      max_tokens: call.maxOutputTokens ?? 320,
      messages: [{ role: "user", content: call.user }],
    }),
  });
  if (!response.ok) throw new Error(`anthropic ${response.status}`);
  const data = (await response.json()) as { content?: Array<{ text?: string }> };
  const text = data.content?.map((c) => c.text ?? "").join("").trim();
  if (!text) throw new Error("anthropic empty response");
  return text;
}

async function callOpenRouter(config: ProviderConfig, call: ProviderCall, key: string): Promise<string> {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: "system", content: call.system },
        { role: "user", content: call.user },
      ],
      temperature: 0.6,
      max_tokens: call.maxOutputTokens ?? 320,
    }),
  });
  if (!response.ok) throw new Error(`openrouter ${response.status}`);
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("openrouter empty response");
  return text;
}

export async function callModel(call: ProviderCall): Promise<ProviderResult | null> {
  const config = pickProvider();
  if (!config) return null;
  const key = (process.env[config.keyEnv] ?? "").trim();

  try {
    const text = await withTimeout(
      config.name === "gemini"
        ? callGemini(config, call, key)
        : config.name === "openai"
          ? callOpenAI(config, call, key)
          : config.name === "anthropic"
            ? callAnthropic(config, call, key)
            : callOpenRouter(config, call, key),
      TIMEOUT_MS,
    );
    return { text: normalise(text), provider: config.name, model: config.model };
  } catch (error) {
    console.error("[ai] provider call failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

function normalise(text: string): string {
  return text
    .replace(/^\s*(here'?s?( is)?|sure,?|okay,?|certainly,?)\s+/i, "")
    .replace(/^["“']|["”']$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
