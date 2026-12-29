const http = require('http');
const fs = require('fs');

const BOT_KEY = process.env.BOT_KEY;      // secret used by your MT5
const USER_CODE = process.env.USER_CODE;  // code you give your users
if (!BOT_KEY || !USER_CODE) throw new Error('Set BOT_KEY and USER_CODE');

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
  if (req.method === 'GET' && req.url === '/api/signals') {
    if (req.headers['x-code'] !== USER_CODE) return send(res, 401, '{}');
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
          signal: ['BUY', 'SELL', 'BOTH'].includes(a.signal) ? a.signal : 'NONE',
          events: a.events.slice(0, 12),
          reports: (a.reports || []).slice(0, 4).map(r => ({
            tag: r.tag, signal: r.signal, events: r.events.slice(0, 8),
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
