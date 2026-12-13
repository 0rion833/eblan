import { config, historyEnabled } from './config.js';

const TTL_SECONDS = 60 * 60 * 24 * 7;

async function redis(args) {
  const res = await fetch(config.redisUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.redisToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });

  if (!res.ok) throw new Error(`redis ${res.status}`);
  const data = await res.json().catch(() => null);
  return data?.result ?? null;
}

const historyKey = (chatId) => `relay:hist:${chatId}`;

export async function getHistory(chatId) {
  if (!historyEnabled) return [];
  const raw = await redis(['GET', historyKey(chatId)]);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function setHistory(chatId, messages) {
  if (!historyEnabled) return;
  const trimmed = messages.slice(-config.maxHistory * 2);
  await redis(['SET', historyKey(chatId), JSON.stringify(trimmed), 'EX', String(TTL_SECONDS)]);
}

export async function clearHistory(chatId) {
  if (!historyEnabled) return;
  await redis(['DEL', historyKey(chatId)]);
}

export async function markUpdate(updateId) {
  if (!historyEnabled) return true;
  try {
    const result = await redis(['SET', `relay:upd:${updateId}`, '1', 'NX', 'EX', '600']);
    return result !== null;
  } catch {
    return true;
  }
}
