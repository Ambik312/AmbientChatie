// server.js
// AmbientChat — простой сервер на Node.js + Express

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(cors());
app.use(express.json({ limit: '5mb' }));

// ====== Утилиты работы с хранилищем ======
function load() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ users: [], chats: {} }, null, 2));
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}
function save(db) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}
function randDigits(n = 10) {
  let s = '';
  for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 10);
  return s.replace(/^0+/, '') || '1';
}
function chatKey(a, b) {
  const [x, y] = [a, b].sort();
  return `${x}__${y}`;
}
const NICK_RE = /^@([A-Za-z0-9_]{1,11})$/;

// ====== Пользователи ======
app.post('/api/register', (req, res) => {
  const db = load();
  const { nickname, name, avatarDataUrl } = req.body || {};

  if (!NICK_RE.test(nickname)) return res.status(400).json({ error: 'bad_nickname' });
  if (!name || name.trim().length === 0 || name.trim().length > 20) return res.status(400).json({ error: 'bad_name' });
  if (db.users.some(u => u.nickname.toLowerCase() === nickname.toLowerCase())) {
    return res.status(409).json({ error: 'nickname_taken' });
  }

  let id = randDigits(10);
  while (db.users.some(u => u.id === id)) id = randDigits(10);

  const user = {
    id,
    nickname,
    name: name.trim(),
    avatarDataUrl: avatarDataUrl || '',
    createdAt: Date.now(),
    privacy: { discoverByName: true }
  };

  db.users.push(user);
  save(db);
  res.json(user);
});

app.post('/api/login', (req, res) => {
  const { id, nickname } = req.body || {};
  const db = load();
  const user = db.users.find(u => u.id === id && u.nickname === nickname);
  if (!user) return res.status(401).json({ error: 'invalid_credentials' });
  res.json(user);
});

app.get('/api/users/search', (req, res) => {
  const db = load();
  const q = (req.query.q || '').toLowerCase();
  if (!q) return res.json([]);
  const results = db.users.filter(
    u => u.id === q || u.nickname.toLowerCase() === q || (u.privacy.discoverByName && u.name.toLowerCase().includes(q))
  );
  res.json(results);
});

// ====== Чаты ======
app.post('/api/chats/open', (req, res) => {
  const db = load();
  const { a, b } = req.body || {};
  if (!a || !b) return res.status(400).json({ error: 'bad_request' });

  const key = chatKey(a, b);
  if (!db.chats[key]) db.chats[key] = { users: [a, b], messages: [] };

  save(db);
  res.json({ id: key, ...db.chats[key] });
});

app.post('/api/chats/:key/messages', (req, res) => {
  const db = load();
  const { from, text } = req.body || {};
  const chat = db.chats[req.params.key];
  if (!chat) return res.status(404).json({ error: 'not_found' });
  if (!text || !from) return res.status(400).json({ error: 'bad_request' });

  const msg = { id: Date.now().toString(), from, text, ts: Date.now() };
  chat.messages.push(msg);
  save(db);
  res.json(msg);
});

app.listen(PORT, () => {
  console.log(`✅ AmbientChat server running on http://localhost:${PORT}`);
});
