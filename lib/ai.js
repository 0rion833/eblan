import { config } from './config.js';

function extractText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('');
  }
  return '';
}

export async function chat(messages) {
  if (!config.aiApiKey) throw new Error('AI_API_KEY не задан');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${config.aiApiKey}`,
  };

  if (config.aiBaseUrl.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'https://vercel.app';
    headers['X-Title'] = 'relay-node';
  }

  try {
    const res = await fetch(`${config.aiBaseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.aiModel,
        messages,
        temperature: config.temperature,
        max_tokens: config.maxTokens,
        stream: false,
      }),
      signal: controller.signal,
    });

    const raw = await res.text();
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }

    if (!res.ok) {
      const detail = data?.error?.message || raw.slice(0, 300) || `HTTP ${res.status}`;
      throw new Error(`${res.status}: ${detail}`);
    }

    const text = extractText(data?.choices?.[0]?.message?.content).trim();
    if (!text) throw new Error('модель вернула пустой ответ');
    return text;
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error('таймаут ожидания модели');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
