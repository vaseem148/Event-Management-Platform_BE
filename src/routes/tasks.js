import { Router } from 'express';
import { collection, findById, insert, update, remove, id } from '../store.js';
import { requireAuth, requireRole } from '../auth.js';
import { required, str, oneOf, isoDate } from '../validate.js';

const router = Router();
const STATUSES = ['todo', 'in_progress', 'blocked', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

router.get('/', requireAuth, (req, res) => {
  const { eventId, status } = req.query;
  let rows = collection('tasks');
  if (eventId) rows = rows.filter((t) => t.eventId === eventId);
  if (status && status !== 'all') rows = rows.filter((t) => t.status === status);

  const out = rows
    .map((t) => {
      const event = findById('events', t.eventId);
      return { ...t, event: event ? { id: event.id, title: event.title, coverColor: event.coverColor } : null };
    })
    .sort((a, b) => {
      const rank = { high: 0, medium: 1, low: 2 };
      return rank[a.priority] - rank[b.priority] || String(a.dueAt).localeCompare(String(b.dueAt));
    });
  res.json({ tasks: out, total: out.length });
});

router.post('/', requireAuth, requireRole('organizer'), (req, res, next) => {
  try {
    required(req.body, ['title', 'eventId']);
    const task = insert('tasks', {
      id: id('tsk'),
      eventId: str(req.body.eventId),
      title: str(req.body.title),
      assignee: str(req.body.assignee) || req.user.name,
      status: oneOf(req.body.status, STATUSES, 'todo'),
      priority: oneOf(req.body.priority, PRIORITIES, 'medium'),
      dueAt: isoDate(req.body.dueAt),
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireRole('organizer'), (req, res) => {
  const task = findById('tasks', req.params.id);
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  const patch = {};
  if (req.body.title !== undefined) patch.title = str(req.body.title);
  if (req.body.assignee !== undefined) patch.assignee = str(req.body.assignee);
  if (req.body.status !== undefined) patch.status = oneOf(req.body.status, STATUSES, task.status);
  if (req.body.priority !== undefined) patch.priority = oneOf(req.body.priority, PRIORITIES, task.priority);
  if (req.body.dueAt !== undefined) patch.dueAt = isoDate(req.body.dueAt);
  res.json({ task: update('tasks', task.id, patch) });
});

router.delete('/:id', requireAuth, requireRole('organizer'), (req, res) => {
  if (!remove('tasks', req.params.id)) return res.status(404).json({ error: 'Task not found.' });
  res.json({ ok: true });
});

export default router;
