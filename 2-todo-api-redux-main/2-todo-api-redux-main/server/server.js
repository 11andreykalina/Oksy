const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const crypto = require('crypto');

const app = express();
const PORT = 3001;
const DB_FILE = path.join(__dirname, 'todos.json');
const USERS_FILE = path.join(__dirname, 'users.json');
const SESSIONS_FILE = path.join(__dirname, 'sessions.json');

app.use(cors());
app.use(express.json());

if (!fs.existsSync(DB_FILE)) {
  fs.writeFileSync(DB_FILE, JSON.stringify([]));
}

if (!fs.existsSync(USERS_FILE)) {
  fs.writeFileSync(USERS_FILE, JSON.stringify([]));
}

if (!fs.existsSync(SESSIONS_FILE)) {
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify([]));
}

const readTodos = () => {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (err) {
    return [];
  }
};

const writeTodos = (todos) => {
  fs.writeFileSync(DB_FILE, JSON.stringify(todos, null, 2));
};

const readUsers = () => {
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  } catch (err) {
    return [];
  }
};

const writeUsers = (users) => {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
};

const readSessions = () => {
  try {
    return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
  } catch (err) {
    return [];
  }
};

const writeSessions = (sessions) => {
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
};

const issueTokens = (userId) => {
  const accessToken = crypto.randomUUID();
  const refreshToken = crypto.randomUUID();
  const sessions = readSessions();
  sessions.push({
    userId,
    accessToken,
    refreshToken,
    createdAt: new Date().toISOString(),
  });
  writeSessions(sessions);
  return { accessToken, refreshToken };
};

const getBearerToken = (req) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token;
};

const requireAuth = (req, res, next) => {
  const token = getBearerToken(req);
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  const sessions = readSessions();
  const session = sessions.find((s) => s.accessToken === token);
  if (!session) return res.status(401).json({ error: 'Invalid token' });

  req.userId = session.userId;
  next();
};

// -------------------------
// Auth endpoints (dev-only)
// -------------------------
app.post('/auth/register', (req, res) => {
  const { email, password, age } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'password must be at least 6 characters' });
  }

  const users = readUsers();
  const exists = users.some((u) => String(u.email).toLowerCase() === String(email).toLowerCase());
  if (exists) {
    return res.status(409).json({ error: 'User already exists' });
  }

  const user = {
    id: Date.now(),
    email,
    password, // dev-only, plaintext storage
    age: age ?? null,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  writeUsers(users);

  const { accessToken, refreshToken } = issueTokens(user.id);
  return res.status(201).json({ accessToken, refreshToken });
});

app.post('/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  const users = readUsers();
  const user = users.find((u) => String(u.email).toLowerCase() === String(email).toLowerCase());
  if (!user || user.password !== password) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const { accessToken, refreshToken } = issueTokens(user.id);
  return res.json({ accessToken, refreshToken });
});

app.get('/auth/me', requireAuth, (req, res) => {
  const users = readUsers();
  const user = users.find((u) => u.id === req.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  return res.json({ id: user.id, email: user.email, age: user.age, createdAt: user.createdAt });
});

app.post('/auth/change-password', requireAuth, (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ error: 'oldPassword and newPassword are required' });
  }
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    return res.status(400).json({ error: 'newPassword must be at least 6 characters' });
  }

  const users = readUsers();
  const idx = users.findIndex((u) => u.id === req.userId);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });
  if (users[idx].password !== oldPassword) {
    return res.status(401).json({ error: 'Old password is incorrect' });
  }

  users[idx].password = newPassword;
  writeUsers(users);
  return res.json({ ok: true });
});


app.get('/todos', (req, res) => {
  const { page = 1, limit = 10, filter = 'all' } = req.query;
  let todos = readTodos();

  switch (filter) {
    case 'completed':
      todos = todos.filter(todo => todo.completed);
      break;
    case 'active':
      todos = todos.filter(todo => !todo.completed);
      break;
  }

  const startIndex = (page - 1) * limit;
  const endIndex = page * limit;
  
  const paginatedTodos = todos.slice(startIndex, endIndex);
  
  res.json({
    data: paginatedTodos,
    total: todos.length,
    page: parseInt(page),
    limit: parseInt(limit),
    totalPages: Math.ceil(todos.length / limit)
  });
});

app.post('/todos', (req, res) => {
  const { text } = req.body;
  if (!text) {
    return res.status(400).json({ error: 'Text is required' });
  }
  
  const todos = readTodos();
  const newTodo = {
    id: Date.now(),
    text,
    completed: false,
    createdAt: new Date().toISOString()
  };
  
  todos.unshift(newTodo);
  writeTodos(todos);
  
  res.status(201).json(newTodo);
});

app.put('/todos/:id', (req, res) => {
  const { id } = req.params;
  const { text, completed } = req.body;
  
  const todos = readTodos();
  const todoIndex = todos.findIndex(t => t.id === parseInt(id));
  
  if (todoIndex === -1) {
    return res.status(404).json({ error: 'Todo not found' });
  }
  
  if (text !== undefined) todos[todoIndex].text = text;
  if (completed !== undefined) todos[todoIndex].completed = completed;
  
  writeTodos(todos);
  res.json(todos[todoIndex]);
});

app.delete('/todos/:id', (req, res) => {
  const { id } = req.params;
  
  const todos = readTodos();
  const filteredTodos = todos.filter(t => t.id !== parseInt(id));
  
  if (todos.length === filteredTodos.length) {
    return res.status(404).json({ error: 'Todo not found' });
  }
  
  writeTodos(filteredTodos);
  res.status(204).send();
});

app.patch('/todos/:id/toggle', (req, res) => {
  const { id } = req.params;
  
  const todos = readTodos();
  const todoIndex = todos.findIndex(t => t.id === parseInt(id));
  
  if (todoIndex === -1) {
    return res.status(404).json({ error: 'Todo not found' });
  }
  
  todos[todoIndex].completed = !todos[todoIndex].completed;
  writeTodos(todos);
  
  res.json(todos[todoIndex]);
});

app.listen(PORT, () => {
  console.log(`Todo API server running on http://localhost:${PORT}`);
  console.log(`Auth API:
  POST   /auth/register (email, password, age?)
  POST   /auth/login (email, password)
  GET    /auth/me (Authorization: Bearer <token>)
  POST   /auth/change-password (Authorization: Bearer <token>)
  `);
  console.log(`API Documentation:
  GET    /todos?page=1&limit=10 - Get paginated todos
  POST   /todos - Create new todo (requires { text })
  PUT    /todos/:id - Update todo (requires { text, completed })
  DELETE /todos/:id - Delete todo
  PATCH  /todos/:id/toggle - Toggle todo status
  `);
});
