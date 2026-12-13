const env = globalThis.process?.env ?? {};

const num = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const trimSlash = (value) => String(value || '').replace(/\/+$/, '');

export const VERSION = '1.0.0';

export const config = {
  botToken: env.TELEGRAM_BOT_TOKEN || '',
  webhookSecret: env.TELEGRAM_WEBHOOK_SECRET || '',

  aiBaseUrl: trimSlash(env.AI_BASE_URL || 'https://api.openai.com/v1'),
  aiApiKey: env.AI_API_KEY || '',
  aiModel: env.AI_MODEL || 'gpt-4o-mini',
  systemPrompt:
    env.SYSTEM_PROMPT ||
    'Ты — ассистент в Telegram. Отвечай по делу, на языке собеседника, без воды. Если данных не хватает — задай уточняющий вопрос. Не выдумывай факты и не приписывай себе действия, которых не совершал.',
  maxHistory: Math.min(num(env.MAX_HISTORY, 12), 40),
  maxTokens: Math.min(num(env.AI_MAX_TOKENS, 1200), 8000),
  temperature: Number.isFinite(Number(env.AI_TEMPERATURE)) ? Number(env.AI_TEMPERATURE) : 0.8,
  requestTimeoutMs: Math.min(num(env.AI_TIMEOUT_MS, 50000), 58000),

  redisUrl: trimSlash(env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || ''),
  redisToken: env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || '',

  statusToken: env.STATUS_TOKEN || '',
};

export const historyEnabled = Boolean(config.redisUrl && config.redisToken);
