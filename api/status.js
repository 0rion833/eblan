import { config, VERSION } from '../lib/config.js';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ ok: false, error: 'method_not_allowed' });
    return;
  }

  if (config.statusToken) {
    let token = req.headers['x-status-token'];
    try {
      token = token || new URL(req.url, 'https://x').searchParams.get('token');
    } catch {
      token = null;
    }
    if (!token || token !== config.statusToken) {
      res.status(401).json({ ok: false, error: 'unauthorized' });
      return;
    }
  }

  let provider = null;
  try {
    provider = new URL(config.aiBaseUrl).host;
  } catch {
    provider = config.aiBaseUrl;
  }

  res.status(200).json({
    ok: true,
    service: 'relay-node-4f7a',
    version: VERSION,
    uptime_sec: Math.round(process.uptime()),
    now: new Date().toISOString(),
    region: process.env.VERCEL_REGION || null,
    model: config.aiModel,
    provider,
    env: {
      telegram: Boolean(config.botToken),
      ai: Boolean(config.aiApiKey),
      history: Boolean(config.redisUrl && config.redisToken),
      webhook_secret: Boolean(config.webhookSecret),
    },
  });
}