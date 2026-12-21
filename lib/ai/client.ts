import 'server-only';

/**
 * OpenAI-mos AI shlyuzi (masalan Experiential Labs, OpenRouter, OpenAI).
 * Sozlash (Coolify → Environment): AI_API_KEY, AI_BASE_URL, AI_MODEL.
 */
export function aiConfigured(): boolean {
  return !!(process.env.AI_API_KEY || process.env.EXPLABS_API_KEY);
}

export type AiPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
export type AiMsg = { role: 'system' | 'user' | 'assistant'; content: string | AiPart[] };

export async function aiChat(messages: AiMsg[], opts: { maxTokens?: number; temperature?: number } = {}): Promise<string> {
  const key = process.env.AI_API_KEY || process.env.EXPLABS_API_KEY;
  if (!key) throw new Error('AI ulanmagan');
  const base = (process.env.AI_BASE_URL || 'https://api.experientiallabs.ai/v1').replace(/\/+$/, '');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.AI_MODEL || 'gpt-6-luna',
      messages,
      max_tokens: opts.maxTokens ?? 700,
      temperature: opts.temperature ?? 0.2,
    }),
    signal: AbortSignal.timeout(40_000),
  });
  const j = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = j?.error?.message ?? `HTTP ${res.status}`;
    if (res.status === 429) throw new Error('AI band — bir daqiqadan keyin qayta urinib ko‘ring');
    throw new Error(`AI xato: ${msg}`);
  }
  const text = j?.choices?.[0]?.message?.content;
  return typeof text === 'string' ? text.trim() : '';
}
