import { config } from './config.js';

const API = 'https://api.telegram.org';

export async function call(method, payload = {}) {
  if (!config.botToken) throw new Error('TELEGRAM_BOT_TOKEN не задан');

  const res = await fetch(`${API}/bot${config.botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => null);
  if (!data || !data.ok) {
    throw new Error(`telegram ${method}: ${data?.description || `HTTP ${res.status}`}`);
  }
  return data.result;
}

export function chunk(text, size = 3800) {
  const clean = String(text ?? '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  const parts = [];
  let rest = clean;

  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n', size);
    if (cut < size * 0.5) cut = rest.lastIndexOf(' ', size);
    if (cut < size * 0.5) cut = size;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

export async function sendMessage(chatId, text, extra = {}) {
  const parts = chunk(text);
  if (!parts.length) return;

  for (const part of parts) {
    await call('sendMessage', {
      chat_id: chatId,
      text: part,
      link_preview_options: { is_disabled: true },
      ...extra,
    });
  }
}

export async function sendChatAction(chatId, action = 'typing') {
  try {
    await call('sendChatAction', { chat_id: chatId, action });
  } catch {
    // индикатор набора не критичен
  }
}

let mePromise = null;

export function getMe() {
  if (!mePromise) {
    mePromise = call('getMe').catch((err) => {
      mePromise = null;
      throw err;
    });
  }
  return mePromise;
}
