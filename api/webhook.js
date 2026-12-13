import { config } from '../lib/config.js';
import { chat } from '../lib/ai.js';
import { getMe, sendChatAction, sendMessage } from '../lib/telegram.js';
import { clearHistory, getHistory, markUpdate, setHistory } from '../lib/store.js';

const HELP = [
  'Бот на связи.',
  '',
  '/start — это сообщение',
  '/reset — очистить контекст диалога',
  '/id — показать chat_id',
  '/ping — проверить отклик',
  '',
  'В группе отвечаю на команды, упоминание через @ или реплай на моё сообщение.',
].join('\n');

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const shortError = (err) => {
  const text = String(err?.message || err || 'неизвестная ошибка');
  return text.length > 300 ? `${text.slice(0, 300)}…` : text;
};

async function handleUpdate(update) {
  if (update?.update_id != null) {
    const fresh = await markUpdate(update.update_id);
    if (fresh === false) return;
  }

  const message = update?.message || update?.edited_message;
  if (!message || message.from?.is_bot) return;

  const tgChat = message.chat;
  if (!tgChat?.id) return;

  let text = typeof message.text === 'string' ? message.text.trim() : '';
  const isGroup = tgChat.type === 'group' || tgChat.type === 'supergroup';

  if (!text) {
    if (message.sticker || message.photo || message.voice || message.document) {
      await sendMessage(tgChat.id, 'Пока понимаю только текст.');
    }
    return;
  }

  const me = await getMe().catch(() => null);
  const username = me?.username || null;
  const mention = username ? `@${username.toLowerCase()}` : null;
  const mentioned = Boolean(mention && text.toLowerCase().includes(mention));
  const repliedToMe = Boolean(me && message.reply_to_message?.from?.id === me.id);

  if (isGroup && !text.startsWith('/') && !mentioned && !repliedToMe) return;

  if (username) {
    text = text.replace(new RegExp(`@${escapeRegExp(username)}`, 'gi'), '').trim();
  }
  if (!text) return;

  const command = text.startsWith('/') ? text.slice(1).split(/[\s@]/)[0].toLowerCase() : '';

  if (command === 'start' || command === 'help') {
    await sendMessage(tgChat.id, HELP);
    return;
  }
  if (command === 'reset' || command === 'clear') {
    await clearHistory(tgChat.id);
    await sendMessage(tgChat.id, 'Контекст очищен.');
    return;
  }
  if (command === 'id') {
    await sendMessage(tgChat.id, `chat_id: ${tgChat.id}`);
    return;
  }
  if (command === 'ping') {
    await sendMessage(tgChat.id, 'pong');
    return;
  }
  if (text.startsWith('/')) {
    await sendMessage(tgChat.id, 'Неизвестная команда. /help — список.');
    return;
  }

  if (!config.aiApiKey) {
    await sendMessage(tgChat.id, 'На сервере не задан AI_API_KEY.');
    return;
  }

  await sendChatAction(tgChat.id);

  const history = await getHistory(tgChat.id).catch(() => []);
  const messages = [
    ...(config.systemPrompt ? [{ role: 'system', content: config.systemPrompt }] : []),
    ...history,
    { role: 'user', content: text },
  ];

  let answer;
  try {
    answer = await chat(messages);
  } catch (err) {
    console.error('ai failed', err);
    await sendMessage(tgChat.id, `Не смог ответить: ${shortError(err)}`);
    return;
  }

  await setHistory(tgChat.id, [
    ...history,
    { role: 'user', content: text },
    { role: 'assistant', content: answer },
  ]).catch((err) => console.error('history save failed', err));

  try {
    await sendMessage(tgChat.id, answer);
  } catch (err) {
    console.error('send failed', err);
    await sendMessage(tgChat.id, answer.slice(0, 3500)).catch(() => {});
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'method_not_allowed' });
    return;
  }

  if (config.webhookSecret) {
    const got = req.headers['x-telegram-bot-api-secret-token'];
    if (got !== config.webhookSecret) {
      res.status(401).json({ ok: false, error: 'unauthorized' });
      return;
    }
  }

  let update = req.body;
  if (typeof update === 'string') {
    try {
      update = JSON.parse(update);
    } catch {
      update = null;
    }
  }

  if (!update || typeof update !== 'object') {
    res.status(400).json({ ok: false, error: 'bad_update' });
    return;
  }

  try {
    await handleUpdate(update);
  } catch (err) {
    console.error('update failed', err);
  }

  res.status(200).json({ ok: true });
}
