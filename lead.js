// Vercel serverless function: POST /api/lead
// Переменные окружения: TG_BOT_TOKEN, TG_CHAT_ID (в коде их нет)
const esc = s => String(s || '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const hits = new Map(); // простой лимит: 5 заявок в час с одного IP (на время жизни инстанса)

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  if (body.site) return res.status(200).json({ ok: true }); // скрытое поле: бот

  const name = String(body.name || '').trim().slice(0, 60);
  const phone = String(body.phone || '').trim().slice(0, 30);
  const master = String(body.master || '').trim().slice(0, 40);
  if (name.length < 2 || phone.replace(/\D/g, '').length < 10) {
    return res.status(400).json({ ok: false, error: 'invalid' });
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (list.length >= 5) return res.status(429).json({ ok: false });
  hits.set(ip, [...list, now]);

  const { TG_BOT_TOKEN, TG_CHAT_ID } = process.env;
  if (!TG_BOT_TOKEN || !TG_CHAT_ID) return res.status(500).json({ ok: false, error: 'config' });

  const text = `<b>Новая заявка с сайта</b>\nИмя: ${esc(name)}\nТелефон: ${esc(phone)}` +
    (master ? `\nМастер: ${esc(master)}` : '') + `\nСогласие на обработку данных: да`;

  const r = await fetch(`https://api.telegram.org/bot${TG_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: TG_CHAT_ID, text, parse_mode: 'HTML' })
  });
  return res.status(r.ok ? 200 : 502).json({ ok: r.ok });
};
