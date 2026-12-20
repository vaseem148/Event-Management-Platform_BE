import { Router } from 'express';
import { collection, findById, update, remove } from '../store.js';
import { requireAuth, requireRole, publicUser } from '../auth.js';
import { oneOf } from '../validate.js';

const router = Router();
const ROLES = ['admin', 'organizer', 'attendee'];

router.get('/', requireAuth, (_req, res) => {
  const users = collection('users').map((u) => {
    const owned = collection('events').filter((e) => e.organizerId === u.id);
    return { ...publicUser(u), eventCount: owned.length };
  });
  res.json({ users, total: users.length });
});

router.patch('/:id/role', requireAuth, requireRole('admin'), (req, res) => {
  const user = findById('users', req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  if (user.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot change your own role.' });
  }
  const updated = update('users', user.id, { role: oneOf(req.body.role, ROLES, user.role) });
  res.json({ user: publicUser(updated) });
});

router.delete('/:id', requireAuth, requireRole('admin'), (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own account.' });
  }
  if (!remove('users', req.params.id)) return res.status(404).json({ error: 'User not found.' });
  res.json({ ok: true });
});

export default router;
