import test from 'node:test';
import assert from 'node:assert/strict';

process.env.TELEGRAM_BOT_TOKEN = '123:test';
process.env.TELEGRAM_WEBHOOK_SECRET = 'test-secret';
process.env.AI_API_KEY = '';
process.env.UPSTASH_REDIS_REST_URL = '';
process.env.UPSTASH_REDIS_REST_TOKEN = '';

const { default: statusHandler } = await import('../api/status.js');
const { default: webhookHandler } = await import('../api/webhook.js');
const { chunk } = await import('../lib/telegram.js');

function mockRes() {
  return {
    statusCode: 0,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end() {},
  };
}

test('status отвечает ok и не светит ключи', async () => {
  const res = mockRes();
  await statusHandler({ method: 'GET', url: '/api/status', headers: {} }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.env.telegram, true);
  assert.equal(res.body.env.ai, false);
  assert.equal('aiApiKey' in res.body, false);
});

test('webhook отклоняет неверный secret', async () => {
  const res = mockRes();
  await webhookHandler(
    { method: 'POST', url: '/api/webhook', headers: { 'x-telegram-bot-api-secret-token': 'wrong' }, body: {} },
    res,
  );

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.ok, false);
});

test('webhook принимает пустой update без ошибок', async () => {
  const res = mockRes();
  await webhookHandler(
    {
      method: 'POST',
      url: '/api/webhook',
      headers: { 'x-telegram-bot-api-secret-token': 'test-secret' },
      body: { update_id: 1 },
    },
    res,
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
});

test('webhook не пропускает GET', async () => {
  const res = mockRes();
  await webhookHandler({ method: 'GET', url: '/api/webhook', headers: {} }, res);
  assert.equal(res.statusCode, 405);
});

test('chunk режет длинный текст в пределах лимита', () => {
  const text = Array.from({ length: 900 }, (_, i) => `строка ${i}`).join('\n');
  const parts = chunk(text, 1000);

  assert.ok(parts.length > 1);
  for (const part of parts) assert.ok(part.length <= 1000);
  assert.equal(parts.join('\n').replace(/\s+/g, ' '), text.replace(/\s+/g, ' '));
});

test('chunk не трогает короткий текст', () => {
  assert.deepEqual(chunk('привет'), ['привет']);
  assert.deepEqual(chunk('   '), []);
});

test('webhook обрабатывает личку и просит настроить ключ', async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (url, init) => {
    const method = String(url).split('/').pop();
    calls.push({ method, body: init?.body ? JSON.parse(init.body) : null });
    const result = method === 'getMe' ? { id: 42, username: 'relay_test_bot' } : {};
    return new Response(JSON.stringify({ ok: true, result }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    const res = mockRes();
    await webhookHandler(
      {
        method: 'POST',
        url: '/api/webhook',
        headers: { 'x-telegram-bot-api-secret-token': 'test-secret' },
        body: {
          update_id: 2,
          message: {
            message_id: 1,
            text: 'привет',
            chat: { id: 555, type: 'private' },
            from: { id: 7, is_bot: false },
          },
        },
      },
      res,
    );

    assert.equal(res.statusCode, 200);
    const sent = calls.filter((call) => call.method === 'sendMessage');
    assert.equal(sent.length, 1);
    assert.match(sent[0].body.text, /AI_API_KEY/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('webhook молчит в группе без упоминания', async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (url) => {
    calls.push(String(url).split('/').pop());
    return new Response(JSON.stringify({ ok: true, result: { id: 42, username: 'relay_test_bot' } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    const res = mockRes();
    await webhookHandler(
      {
        method: 'POST',
        url: '/api/webhook',
        headers: { 'x-telegram-bot-api-secret-token': 'test-secret' },
        body: {
          update_id: 3,
          message: {
            message_id: 2,
            text: 'просто болтаем',
            chat: { id: -100, type: 'supergroup' },
            from: { id: 8, is_bot: false },
          },
        },
      },
      res,
    );

    assert.equal(res.statusCode, 200);
    assert.equal(calls.filter((method) => method === 'sendMessage').length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
