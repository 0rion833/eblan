import { config } from '../lib/config.js';

const PUBLIC_URL = 'https://relay-node-4f7a.vercel.app';

const telegram = async (method, payload) => {
  const res = await fetch(`https://api.telegram.org/bot${config.botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload ?? {}),
  });
  return res.json().catch(() => null);
};

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'method_not_allowed' });
    return;
  }

  if (!config.botToken) {
    res.status(500).json({ ok: false, error: 'TELEGRAM_BOT_TOKEN is not set' });
    return;
  }

  const webhookUrl = `${PUBLIC_URL}/api/webhook`;
  const setResult = await telegram('setWebhook', {
    url: webhookUrl,
    allowed_updates: ['message'],
    drop_pending_updates: false,
    max_connections: 40,
  });

  const info = await telegram('getWebhookInfo');

  res.status(200).json({
    ok: Boolean(setResult?.ok && info?.ok),
    set: setResult?.ok ?? false,
    description: setResult?.description || null,
    webhook: info?.ok
      ? {
          url: info.result.url,
          pending_update_count: info.result.pending_update_count,
          last_error_date: info.result.last_error_date || null,
          last_error_message: info.result.last_error_message || null,
        }
      : null,
  });
}
