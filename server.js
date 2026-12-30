const http = require('http');
const fs = require('fs');
const crypto = require('crypto');

const BOT_KEY = process.env.BOT_KEY;      // secret used by your MT5
const ADMIN_KEY = process.env.ADMIN_KEY;  // your password for /admin
if (!BOT_KEY || !ADMIN_KEY || ADMIN_KEY.length < 12) throw new Error('Set BOT_KEY and ADMIN_KEY (12+ characters)');

// Access codes. Keep DATA_DIR on permanent storage or codes are lost on redeploy.
const CODES = (process.env.DATA_DIR || __dirname) + '/codes.json';
let codes = {};
try { codes = JSON.parse(fs.readFileSync(CODES, 'utf8')); }
catch (e) { if (e.code !== 'ENOENT') throw e; } // never overwrite a damaged file
const saveCodes = () => { fs.writeFileSync(CODES + '.tmp', JSON.stringify(codes)); fs.renameSync(CODES + '.tmp', CODES); };

let data = { open: [], closed: [], lastSeen: 0 };
try { data = JSON.parse(fs.readFileSync('data.json', 'utf8')); } catch {}

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
};

http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    return send(res, 200, fs.readFileSync(__dirname + '/index.html'), 'text/html; charset=utf-8');
  }
  if (req.method === 'GET' && req.url === '/admin') {
    return send(res, 200, fs.readFileSync(__dirname + '/admin.html'), 'text/html; charset=utf-8');
  }
  if (req.url === '/api/admin') {
    if (req.headers['x-admin'] !== ADMIN_KEY) return send(res, 401, '{}');
    if (req.method === 'GET') return send(res, 200, JSON.stringify(codes));
    if (req.method === 'POST') {
      let body = '';
      req.on('data', c => { body += c; if (body.length > 1000) req.destroy(); });
      req.on('end', () => {
        try {
          const { action, code, email } = JSON.parse(body);
          const mail = String(email || '').trim().toLowerCase();
          if (action === 'create') {
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail) || mail.length > 100) return send(res, 400, '{}');
            codes[crypto.randomBytes(6).toString('hex').toUpperCase()] =
              { email: mail, device: '', created: Date.now() };
          } else if (!Object.hasOwn(codes, code)) return send(res, 404, '{}');
          else if (action === 'reset') codes[code].device = '';
          else if (action === 'delete') delete codes[code];
          else return send(res, 400, '{}');
          saveCodes();
          send(res, 200, JSON.stringify(codes));
        } catch { send(res, 400, '{}'); }
      });
      return;
    }
  }
  if (req.method === 'GET' && req.url === '/api/signals') {
    const code = String(req.headers['x-code'] || '').toUpperCase();
    const device = String(req.headers['x-device'] || '');
    let email = '';
    try { email = decodeURIComponent(req.headers['x-email'] || '').trim().toLowerCase(); } catch {}
    if (!Object.hasOwn(codes, code) || !email || codes[code].email !== email) return send(res, 401, '{}');
    if (!/^[a-f0-9]{32}$/.test(device)) return send(res, 400, '{}');
    if (!codes[code].device) { codes[code].device = device; saveCodes(); }
    if (codes[code].device !== device) return send(res, 403, '{}');
    return send(res, 200, JSON.stringify(data));
  }
  if (req.method === 'POST' && req.url === '/api/bot') {
    if (req.headers['x-bot-key'] !== BOT_KEY) return send(res, 401, '{}');
    let body = '';
    req.on('data', c => { body += c; if (body.length > 100000) req.destroy(); });
    req.on('end', () => {
      try {
        const now = Date.now();
        const msg = JSON.parse(body.replace(/\0+$/, ''));
        const a = msg.analysis;
        const open = msg.positions.map(p => ({
          id: String(p.id),
          symbol: String(p.symbol).slice(0, 20),
          side: p.side === 'SELL' ? 'SELL' : 'BUY',
          entry: Number(p.entry), sl: Number(p.sl), tp: Number(p.tp),
          price: Number(p.price),
          pending: p.pending === true,
          time: data.open.find(o => o.id === String(p.id))?.time || now
        }));
        const gone = data.open.filter(o => !o.pending && !open.some(p => p.id === o.id));
        data.closed = [...gone.map(o => ({ ...o, closedAt: now })), ...data.closed].slice(0, 30);
        data.open = open;
        data.lastSeen = now;
        data.analysis = a ? {
          releaseAt: a.secs >= 0 ? now + a.secs * 1000 : 0,
          symbol: String(a.symbol || '').slice(0, 20),
          signal: ['BUY', 'SELL', 'BOTH'].includes(a.signal) ? a.signal : 'NONE',
          events: a.events.slice(0, 12),
          reports: (a.reports || []).slice(0, 4).map(r => ({
            tag: r.tag, symbol: String(r.symbol || '').slice(0, 20), signal: r.signal, events: r.events.slice(0, 8),
            releaseAt: r.secs >= 0 ? now + r.secs * 1000 : 0
          }))
        } : null;
        fs.writeFileSync('data.json', JSON.stringify(data));
        send(res, 200, '{"ok":true}');
      } catch { send(res, 400, '{}'); }
    });
    return;
  }
  send(res, 404, '{}');
}).listen(process.env.PORT || 3000);
