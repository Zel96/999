// ================= BACKEND (Node.js + Express) =================
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const SECRET = "secret123";

let users = [];
let posts = [];
let calendars = {};
let bookings = []; 
let ratings = []; // рейтинг мастеров
let reviews = []; // отзывы (текст + оценка) // записи клиентов

// AUTH
app.post('/register', async (req, res) => {
  const { name, password, role } = req.body;
  const hash = await bcrypt.hash(password, 8);
  users.push({ name, password: hash, role });
  res.send({ message: 'registered' });
});

app.post('/login', async (req, res) => {
  const { name, password } = req.body;
  const user = users.find(u => u.name === name);
  if (!user) return res.status(400).send('User not found');

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(400).send('Wrong password');

  const token = jwt.sign({ name: user.name, role: user.role }, SECRET);
  res.send({ token });
});

function auth(req, res, next) {
  const token = req.headers.authorization;
  if (!token) return res.sendStatus(403);
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.sendStatus(403);
  }
}

// CALENDAR
app.post('/calendar', auth, (req, res) => {
  if (req.user.role !== 'master') return res.sendStatus(403);
  calendars[req.user.name] = req.body.days;
  res.send({ ok: true });
});

app.get('/calendar/:master', (req, res) => {
  res.send(calendars[req.params.master] || []);
});

// GET REVIEWS
app.get('/reviews/:master', (req, res) => {
  res.send(reviews.filter(r => r.master === req.params.master));
});
});

app.get('/masters', (req, res) => {
  const masters = users.filter(u => u.role === 'master');

  const result = masters.map(m => {
    const r = ratings.filter(x => x.master === m.name);
    const avg = r.length ? (r.reduce((s, x) => s + x.value, 0) / r.length) : 0;

    const count = r.length;

    return { name: m.name, rating: avg.toFixed(1), count };
  });

  // ТОП мастера (сортировка)
  result.sort((a,b)=> b.rating - a.rating);

  res.send(result);
});

  const result = masters.map(m => {
    const r = ratings.filter(x => x.master === m.name);
    const avg = r.length ? (r.reduce((s, x) => s + x.value, 0) / r.length).toFixed(1) : 0;
    return { name: m.name, rating: avg };
  });

  res.send(result);
});
});

// BOOKINGS

// RATE MASTER (1 пользователь = 1 оценка)
app.post('/rate', auth, (req, res) => {
  const { master, value } = req.body;

  const existing = ratings.find(r => r.master === master && r.user === req.user.name);
  if (existing) {
    existing.value = Number(value);
  } else {
    ratings.push({ master, user: req.user.name, value: Number(value) });
  }

  res.send({ ok: true });
});

// ADD REVIEW (текст + оценка)
app.post('/review', auth, (req, res) => {
  const { master, text, value } = req.body;

  reviews.push({
    master,
    user: req.user.name,
    text,
    value: Number(value)
  });

  res.send({ ok: true });
});
app.post('/book', auth, (req, res) => {
  const { master, date, time } = req.body;
  bookings.push({ master, client: req.user.name, date, time });
  res.send({ ok: true });
});

// получить записи мастера
app.get('/my-bookings', auth, (req, res) => {
  if (req.user.role !== 'master') return res.sendStatus(403);
  res.send(bookings.filter(b => b.master === req.user.name));
});

// ================= FRONTEND =================
import { useState, useEffect } from "react";

const API = "http://localhost:3000";

export default function App() {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [masters, setMasters] = useState([]);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [reviews, setReviews] = useState([]);
  const [calendar, setCalendar] = useState([]);
  const [selectedMaster, setSelectedMaster] = useState(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [bookings, setBookings] = useState([]);
  const [form, setForm] = useState({ name: "", password: "", role: "user" });

  useEffect(() => { fetchMasters(); }, []);

  const fetchMasters = async () => {
    const res = await fetch(API + "/masters");
    setMasters(await res.json());
  };

  const fetchCalendar = async (m) => {
    const res = await fetch(API + "/calendar/" + m);
    setCalendar(await res.json());

    const r = await fetch(API + "/reviews/" + m);
    setReviews(await r.json());
  };

  const fetchBookings = async () => {
    const res = await fetch(API + "/my-bookings", { headers: { Authorization: token } });
    setBookings(await res.json());
  };

  const login = async () => {
    const res = await fetch(API + "/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form)
    });
    const data = await res.json();
    setToken(data.token);
    setUser(form);
  };

  const register = async () => {
    await fetch(API + "/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form)
    });
    alert("registered");
  };

  const book = async () => {
    await fetch(API + "/book", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: token },
      body: JSON.stringify({ master: selectedMaster, date, time })
    });
    alert("Запись создана");
  };

  return (
    <div style={{ padding: 20 }}>
      {!token && (
        <div>
          <input placeholder="name" onChange={e => setForm({ ...form, name: e.target.value })} />
          <input placeholder="password" type="password" onChange={e => setForm({ ...form, password: e.target.value })} />
          <select onChange={e => setForm({ ...form, role: e.target.value })}>
            <option value="user">user</option>
            <option value="master">master</option>
          </select>
          <button onClick={login}>Login</button>
          <button onClick={register}>Register</button>
        </div>
      )}

      {token && (
        <div>
          <h2>Выбери мастера</h2>
          {masters.map(m => (
            <div key={m.name}>
              <button onClick={() => { setSelectedMaster(m.name); fetchCalendar(m.name); }}>
                {m.name} ⭐ {m.rating} ({m.count})
              </button>
            </div>
          ))}
            <button key={m} onClick={() => { setSelectedMaster(m); fetchCalendar(m); }}>{m}</button>
          ))}

          {selectedMaster && (
            <div>
              <h3>Доступные дни:</h3>
              <div>{calendar.join(', ')}</div>

              <input placeholder="Дата" onChange={e => setDate(e.target.value)} />
              <input placeholder="Время (10:00)" onChange={e => setTime(e.target.value)} />
              <button onClick={book}>Записаться</button>

              <h4>Оценить мастера</h4>
              <input type="number" min="1" max="5" value={rating} onChange={e => setRating(e.target.value)} />
              <button onClick={async () => {
                await fetch(API + "/rate", {
                  method: "POST",
                  headers: { "Content-Type": "application/json", Authorization: token },
                  body: JSON.stringify({ master: selectedMaster, value: rating })
                });
                alert("Оценка отправлена");
              }}>Оценить</button>

              <h4>Оставить отзыв</h4>
              <input placeholder="Текст отзыва" onChange={e => setReviewText(e.target.value)} />
              <button onClick={async () => {
                await fetch(API + "/review", {
                  method: "POST",
                  headers: { "Content-Type": "application/json", Authorization: token },
                  body: JSON.stringify({ master: selectedMaster, text: reviewText, value: rating })
                });
                alert("Отзыв добавлен");
                fetchCalendar(selectedMaster);
              }}>Отправить отзыв</button>

              <h4>Отзывы</h4>
              {reviews.map((r,i)=>(
                <div key={i}>⭐{r.value} <b>{r.user}</b>: {r.text}</div>
              ))}
            </div>
          )}

          {user.role === "master" && (
            <div>
              <h2>Мои записи</h2>
              <button onClick={fetchBookings}>Обновить</button>
              {bookings.map((b,i)=> (
                <div key={i}>{b.client} → {b.date} {b.time}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
