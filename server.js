const express = require('express');
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static('public'));

const TRUTHS = {
  easy: [
    "Quel est ton plat préféré ?",
    "Quel est ton film préféré ?",
    "Quelle est ta matière préférée à l'école ?",
    "Quel animal aimerais-tu avoir comme compagnon ?",
    "Quelle est ta chanson du moment ?"
  ],
  mid: [
    "Quel est ton plus grand rêve ?",
    "Quel est ton plus beau souvenir d'enfance ?",
    "Quelle est la chose la plus drôle qui te soit arrivée ?",
    "Quel talent caché as-tu ?",
    "Quel est le meilleur conseil qu'on t'ait donné ?"
  ],
  hard: [
    "Quelle est ta plus grande peur ?",
    "Quel est le dernier mensonge que tu as dit ?",
    "Quelle chose regrettes-tu le plus ?",
    "Qu'est-ce qui te rend le plus fier de toi ?",
    "Si tu pouvais changer une chose dans ta vie, laquelle ?"
  ]
};
const DARES = {
  easy: [
    "Fais ton plus beau sourire pendant 10 secondes.",
    "Dis un compliment à chaque joueur.",
    "Imite un animal pendant 10 secondes.",
    "Raconte une blague au groupe."
  ],
  mid: [
    "Fais ton meilleur pas de danse pendant 15 secondes.",
    "Chante un refrain de ton choix.",
    "Parle avec un accent imaginaire pendant 1 minute.",
    "Fais 10 squats."
  ],
  hard: [
    "Fais rire le groupe sans parler pendant 30 secondes.",
    "Invente une chanson de 4 vers sur un joueur de ton choix.",
    "Fais l'imitation d'une personne célèbre.",
    "Raconte une histoire inventée en 1 minute avec 3 mots donnés par le groupe."
  ]
};
const custom = { truth: [], dare: [] };

const MAX_PLAYERS = 10;
const LEVELS = ['all', 'easy', 'mid', 'hard', 'romantic'];

let players = []; // { token, pid, name, sid, online, score, challenges }
let spinnerPid = null;
let targetPid = null;
let lastTargetPid = null;
let turnSpinnerPid = null;
let phase = 'idle'; // idle | spinning | choosing | reading
let timerEnd = 0, curCid = null, timerH = null, safeH = null;
let paused = false;
let level = 'all';
let rot = 0;
let history = [];
let seq = 0;
let spinSeq = 0;

const rand = (a) => a[Math.floor(Math.random() * a.length)];
const byPid = (pid) => players.find(p => p.pid === pid);
const onlinePlayers = () => players.filter(p => p.online);

function publicState() {
  return {
    players: players.map(p => ({ pid: p.pid, name: p.name, score: p.score, online: p.online })),
    spinnerPid, targetPid, phase, paused, level, rot, timerEnd, now: Date.now(),
    history: history.slice(-30)
  };
}
const broadcast = () => io.emit('state', publicState());
const sendChallenges = (p) => { if (p.sid) io.to(p.sid).emit('challenges', p.challenges); };

function ensureSpinner() {
  const cur = byPid(spinnerPid);
  if (!cur || !cur.online) {
    const f = onlinePlayers()[0];
    spinnerPid = f ? f.pid : null;
  }
}
function advanceSpinner() {
  const n = players.length;
  if (!n) { spinnerPid = null; return; }
  const i = players.findIndex(p => p.pid === spinnerPid);
  for (let s = 1; s <= n; s++) {
    const p = players[(i + s + n) % n];
    if (p.online) { spinnerPid = p.pid; return; }
  }
  spinnerPid = null;
}
function endTurn() {
  clearTimeout(timerH); clearTimeout(safeH);
  if (phase !== 'reading') return;
  phase = 'idle'; timerEnd = 0; curCid = null;
  advanceSpinner();
  broadcast();
}
const ROM = require('./romantic.js');
const CARDS = require('./cartes.js');
const customBy = {};
function drawCard(type, gender) {
  const pool = CARDS[type].filter(c => c.a === 'all' || c.a === gender).map(c => ({ text: c.t, level: 'all' }));
  custom[type].forEach(t => { if (type === 'truth' && customBy[t] && customBy[t] === gender) return; pool.push({ text: t, level: 'custom' }); });
  return pool.length ? rand(pool) : { text: 'Aucune carte disponible.', level: 'custom' };
}

io.on('connection', (socket) => {
  const me = () => players.find(p => p.token === socket.data.token);

  socket.emit('state', publicState());

  socket.on('join', ({ token, name, gender, adult } = {}) => {
    token = String(token || '').slice(0, 64);
    name = String(name || '').trim().slice(0, 15);
    gender = gender === 'F' ? 'F' : (gender === 'M' ? 'M' : '');
    if (!token || !name || !gender || adult !== true) return;
    let p = players.find(x => x.token === token);
    if (!p) {
      if (players.length >= MAX_PLAYERS) { socket.emit('full'); return; }
      p = { token, gender, pid: crypto.randomBytes(4).toString('hex'), name, sid: null, online: true, score: 0, challenges: [] };
      players.push(p);
    }
    p.sid = socket.id;
    p.gender = gender;
    p.online = true;
    socket.data.token = token;
    ensureSpinner();
    socket.emit('joined', { pid: p.pid });
    sendChallenges(p);
    broadcast();
  });

  socket.on('leave', () => {
    const p = me();
    if (!p) return;
    players = players.filter(x => x !== p);
    socket.data.token = null;
    if (targetPid === p.pid) { phase = 'idle'; targetPid = null; }
    if (phase === 'reading' && turnSpinnerPid === p.pid) { phase = 'idle'; timerEnd = 0; clearTimeout(timerH); clearTimeout(safeH); }
    if (spinnerPid === p.pid) spinnerPid = null;
    ensureSpinner();
    broadcast();
  });

  socket.on('spin', () => {
    const p = me();
    if (!p || phase !== 'idle' || paused || p.pid !== spinnerPid) return;
    let cands = onlinePlayers().filter(x => x.pid !== p.pid);
    if (!cands.length) return;
    if (cands.length > 1) {
      const f = cands.filter(x => x.pid !== lastTargetPid);
      if (f.length) cands = f;
    }
    const t = rand(cands);
    targetPid = t.pid;
    lastTargetPid = t.pid;
    turnSpinnerPid = p.pid;
    const n = players.length;
    const k = players.indexOf(t);
    const cur = ((rot % 360) + 360) % 360;
    const target = (k * 360) / n;
    rot += 5 * 360 + ((target - cur) + 360) % 360;
    phase = 'spinning';
    const mySpin = ++spinSeq;
    io.emit('spin', { rot });
    broadcast();
    setTimeout(() => {
      if (phase !== 'spinning' || mySpin !== spinSeq) return;
      const tg = byPid(targetPid);
      if (!tg || !tg.online) {
        phase = 'idle'; targetPid = null; advanceSpinner(); broadcast(); return;
      }
      tg.score++;
      phase = 'choosing';
      broadcast();
    }, 4100);
  });

  socket.on('pick', (type) => {
    const p = me();
    if (!p || phase !== 'choosing' || p.pid !== targetPid) return;
    if (type !== 'truth' && type !== 'dare') return;
    const owner = byPid(turnSpinnerPid);
    const c = drawCard(type, p.gender);
    phase = owner ? 'reading' : 'idle';
    targetPid = null;
    timerEnd = 0;
    if (!owner) {
      history.push({ cid: 'p' + (++seq), name: p.name, forName: p.name, type: 'none', level: '', status: 'passed' });
    } else {
      const ch = { cid: 'c' + (++seq), type, level: c.level, text: c.text, status: 'pending', forName: p.name };
      owner.challenges.push(ch);
      history.push({ cid: ch.cid, name: owner.name, forName: p.name, type, level: c.level, status: 'pending' });
      sendChallenges(owner);
      if (owner.sid) io.to(owner.sid).emit('newChallenge', ch.cid);
      curCid = ch.cid; clearTimeout(safeH); safeH = setTimeout(endTurn, 120000);
    }
    if (history.length > 100) history.shift();
    if (!owner) advanceSpinner();
    broadcast();
  });

  socket.on('passPick', () => {
    const p = me();
    if (!p || phase !== 'choosing' || p.pid !== targetPid) return;
    history.push({ cid: 'p' + (++seq), name: p.name, type: 'none', level: '', status: 'passed' });
    phase = 'idle';
    targetPid = null;
    advanceSpinner();
    broadcast();
  });

  socket.on('reveal', (cid) => {
    const p = me();
    if (!p || phase !== 'reading' || timerEnd || p.pid !== turnSpinnerPid || cid !== curCid) return;
    clearTimeout(safeH);
    timerEnd = Date.now() + 30000;
    timerH = setTimeout(endTurn, 30000);
    broadcast();
  });

  socket.on('resolve', ({ cid, status } = {}) => {
    const p = me();
    if (!p || !['done', 'skipped'].includes(status)) return;
    const ch = p.challenges.find(c => c.cid === cid);
    if (!ch || ch.status !== 'pending') return;
    ch.status = status;
    const h = history.find(x => x.cid === cid);
    if (h) h.status = status;
    sendChallenges(p);
    broadcast();
  });

  socket.on('setLevel', (l) => {
    if (!me() || !LEVELS.includes(l)) return;
    level = l;
    broadcast();
  });

  socket.on('pause', (v) => {
    if (!me()) return;
    paused = !!v;
    broadcast();
  });

  socket.on('addCard', ({ type, text } = {}) => {
    if (!me() || (type !== 'truth' && type !== 'dare')) return;
    text = String(text || '').trim().slice(0, 120);
    if (!text || custom[type].length >= 50) return;
    custom[type].push(text);
    if (type === 'truth') customBy[text] = me().gender;
  });

  socket.on('disconnect', () => {
    const p = me();
    if (!p || p.sid !== socket.id) return;
    p.online = false;
    p.sid = null;
    if (phase === 'choosing' && targetPid === p.pid) {
      phase = 'idle'; targetPid = null; advanceSpinner();
    } else if (phase === 'reading' && turnSpinnerPid === p.pid) {
      endTurn();
    } else if (phase === 'idle' && spinnerPid === p.pid) {
      advanceSpinner();
    }
    ensureSpinner();
    broadcast();
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log('Jeu lancé sur le port ' + PORT);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log('Les joueurs ouvrent : http://' + net.address + ':' + PORT);
      }
    }
  }
});
