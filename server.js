const express = require('express'), http = require('http'), path = require('path'), crypto = require('crypto');
const { Server } = require('socket.io');
const app = express(), srv = http.createServer(app);
const io = new Server(srv, { cors: { origin: process.env.ALLOWED_ORIGIN || '*' }, maxHttpBufferSize: 2e4 });
const rooms = new Map(), GRACE = +process.env.GRACE_MS || 60000;
app.get('/', (_, res) => res.sendFile(path.join(__dirname, 'abtal (1).html')));
app.get('/health', (_, res) => res.json({ ok: true, rooms: rooms.size }));
app.use(express.static(__dirname));
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => { let c; do c = Array.from({ length: 5 }, () => ABC[crypto.randomInt(ABC.length)]).join(''); while (rooms.has(c)); return c; };
const player = (s, name) => ({ id: s.id, token: crypto.randomUUID(), name: String(name || 'لاعب').slice(0, 16), team: null, ready: false, timer: null });

io.on('connection', s => {
  const reply = (cb, v) => typeof cb === 'function' && cb(v);
  const room = () => rooms.get(s.data.code);
  const me = () => room()?.players.findIndex(p => p.id === s.id) ?? -1;
  const lobby = code => { const r = rooms.get(code); if (r) io.to(code).emit('lobby', r.players.map(p => ({ name: p.name, team: p.team, ready: p.ready, online: !!p.id }))); };
  const close = code => { const r = rooms.get(code); if (!r) return; r.players.forEach(p => clearTimeout(p.timer)); rooms.delete(code); io.to(code).emit('closed'); io.socketsLeave(code); };
  const leave = () => { if (me() >= 0) close(s.data.code); s.data.code = null; };
  const enter = (code, p, cb, side) => { s.data.code = code; s.join(code); reply(cb, { code, token: p.token, side }); lobby(code); };

  s.on('create', (d, cb) => { leave(); const code = newCode(), p = player(s, d?.name); rooms.set(code, { players: [p], started: false }); enter(code, p, cb, 0); });
  s.on('join', (d, cb) => {
    const code = String(d?.code || '').trim().toUpperCase(), r = rooms.get(code);
    if (!r) return reply(cb, { error: 'الغرفة غير موجودة' });
    if (r.players.length > 1 || r.players[0].id === s.id) return reply(cb, { error: 'الغرفة ممتلئة' });
    leave(); const p = player(s, d.name); r.players.push(p); enter(code, p, cb, 1);
  });
  s.on('rejoin', (d, cb) => {
    const r = rooms.get(d?.code), i = r ? r.players.findIndex(p => p.token === d.token) : -1;
    if (i < 0) return reply(cb, { error: 'انتهت الغرفة' });
    const p = r.players[i]; clearTimeout(p.timer); p.id = s.id; enter(d.code, p, cb, i);
    if (r.players.every(x => x.id)) io.to(d.code).emit('resumed');
  });
  s.on('set', d => {
    const r = room(), i = me(); if (i < 0 || r.started) return;
    const p = r.players[i];
    if (Number.isInteger(d?.team) || typeof d?.team === 'string') p.team = d.team;
    p.ready = !!d?.ready && p.team !== null;
    if (i === 0 && d?.S) r.S = d.S;
    lobby(s.data.code);
    if (r.players.length === 2 && r.players.every(x => x.ready && x.id)) {
      r.started = true; io.to(s.data.code).emit('start', { a: r.players[0].team, b: r.players[1].team, S: r.S });
    }
  });
  const relay = (ev, side, volatile) => s.on(ev, d => {
    const r = room(); if (!r || me() !== side) return;
    const to = r.players[1 - side]?.id; if (to) (volatile ? io.to(to).volatile : io.to(to)).emit(ev, d);
  });
  relay('state', 0, true); relay('event', 0); relay('input', 1);
  s.on('leave', leave);
  s.on('disconnect', () => {
    const r = room(), i = me(); if (i < 0) return;
    const code = s.data.code, p = r.players[i]; p.id = null;
    if (!r.started) p.ready = false;
    s.to(code).emit('paused'); lobby(code); p.timer = setTimeout(() => close(code), GRACE);
  });
});
srv.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('ABTAL 27 server ready'));
