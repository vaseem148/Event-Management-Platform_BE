import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { collection, insert, update, id } from '../store.js';
import { signToken, publicUser, requireAuth } from '../auth.js';
import { required, str, isEmail, bad } from '../validate.js';

const router = Router();
const AVATAR_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#4a3aa7'];

router.post('/register', async (req, res, next) => {
  try {
    required(req.body, ['name', 'email', 'password']);
    const email = str(req.body.email).toLowerCase();
    if (!isEmail(email)) throw bad('That email address does not look valid.');
    if (str(req.body.password).length < 6) throw bad('Password must be at least 6 characters.');

    const users = collection('users');
    if (users.some((u) => u.email === email)) throw bad('An account with that email already exists.');

    const user = {
      id: id('usr'),
      name: str(req.body.name),
      email,
      passwordHash: await bcrypt.hash(str(req.body.password), 10),
      // First account to exist becomes the admin; everyone after is an organizer.
      role: users.length === 0 ? 'admin' : 'organizer',
      phone: str(req.body.phone),
      title: str(req.body.title) || 'Event Organizer',
      avatarColor: AVATAR_COLORS[users.length % AVATAR_COLORS.length],
      createdAt: new Date().toISOString(),
    };
    insert('users', user);
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    required(req.body, ['email', 'password']);
    const email = str(req.body.email).toLowerCase();
    const user = collection('users').find((u) => u.email === email);
    const ok = user && (await bcrypt.compare(str(req.body.password), user.passwordHash));
    if (!ok) return res.status(401).json({ error: 'Email or password is incorrect.' });
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const patch = {};
    for (const field of ['name', 'phone', 'title', 'avatarColor']) {
      if (req.body[field] !== undefined) patch[field] = str(req.body[field]);
    }
    if (req.body.password) {
      if (str(req.body.password).length < 6) throw bad('Password must be at least 6 characters.');
      patch.passwordHash = await bcrypt.hash(str(req.body.password), 10);
    }
    const updated = update('users', req.user.id, patch);
    res.json({ user: publicUser(updated) });
  } catch (err) {
    next(err);
  }
});

export default router;
