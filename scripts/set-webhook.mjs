const mode = (process.argv[2] || 'set').toLowerCase();

try {
  process.loadEnvFile('.env');
} catch {
  // .env не обязателен, можно передать переменные окружения вручную
}

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET || '';
const publicUrl = String(process.env.PUBLIC_URL || '').replace(/\/+$/, '');

if (!token) {
  console.error('Нет TELEGRAM_BOT_TOKEN');
  process.exit(1);
}

const api = (method, payload) =>
  fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload ?? {}),
  }).then((res) => res.json());

const printInfo = async () => {
  const info = await api('getWebhookInfo');
  if (!info.ok) {
    console.error(info.description || info);
    process.exit(1);
  }
  console.log(JSON.stringify(info.result, null, 2));
};

if (mode === 'info') {
  await printInfo();
  process.exit(0);
}

if (mode === 'delete') {
  const res = await api('deleteWebhook', { drop_pending_updates: true });
  console.log(res.ok ? 'Webhook удалён' : res.description);
  process.exit(res.ok ? 0 : 1);
}

if (!publicUrl) {
  console.error('Нет PUBLIC_URL, например https://relay-node-4f7a.vercel.app');
  process.exit(1);
}

const result = await api('setWebhook', {
  url: `${publicUrl}/api/webhook`,
  secret_token: secret || undefined,
  allowed_updates: ['message', 'edited_message'],
  drop_pending_updates: true,
  max_connections: 40,
});

if (!result.ok) {
  console.error('Ошибка:', result.description || result);
  process.exit(1);
}

console.log(`Webhook: ${publicUrl}/api/webhook`);
await printInfo();
