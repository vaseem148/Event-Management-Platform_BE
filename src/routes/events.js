import { Router } from 'express';
import { collection, findById, insert, update, remove, id } from '../store.js';
import { requireAuth, requireRole } from '../auth.js';
import { required, str, num, oneOf, isoDate, bad } from '../validate.js';

const router = Router();

export const CATEGORIES = ['Conference', 'Workshop', 'Concert', 'Sports', 'Meetup', 'Exhibition', 'Webinar'];
export const STATUSES = ['draft', 'published', 'ongoing', 'completed', 'cancelled'];

/** Joins the venue, organizer and live ticket counts onto an event row. */
export function decorate(event) {
  const regs = collection('registrations').filter(
    (r) => r.eventId === event.id && r.status !== 'cancelled',
  );
  const sold = regs.reduce((sum, r) => sum + r.tickets, 0);
  const revenue = regs.reduce((sum, r) => sum + r.amount, 0);
  const venue = findById('venues', event.venueId);
  const organizer = findById('users', event.organizerId);
  const tasks = collection('tasks').filter((t) => t.eventId === event.id);
  return {
    ...event,
    venue: venue ? { id: venue.id, name: venue.name, city: venue.city, address: venue.address } : null,
    organizer: organizer ? { id: organizer.id, name: organizer.name, avatarColor: organizer.avatarColor } : null,
    ticketsSold: sold,
    seatsLeft: Math.max(0, event.capacity - sold),
    fillRate: event.capacity > 0 ? Math.min(1, sold / event.capacity) : 0,
    revenue,
    registrationCount: regs.length,
    checkedInCount: regs.filter((r) => r.checkedIn).length,
    taskCount: tasks.length,
    openTaskCount: tasks.filter((t) => t.status !== 'done').length,
  };
}

function readBody(body, existing = {}) {
  const start = isoDate(body.startAt, existing.startAt);
  const end = isoDate(body.endAt, existing.endAt ?? start);
  if (start && end && new Date(end) < new Date(start)) {
    throw bad('The end time cannot be before the start time.');
  }
  return {
    title: str(body.title, existing.title),
    description: str(body.description, existing.description),
    category: oneOf(body.category, CATEGORIES, existing.category ?? 'Conference'),
    status: oneOf(body.status, STATUSES, existing.status ?? 'draft'),
    startAt: start,
    endAt: end,
    venueId: body.venueId !== undefined ? str(body.venueId) || null : existing.venueId ?? null,
    capacity: Math.max(0, Math.round(num(body.capacity, existing.capacity ?? 100))),
    price: Math.max(0, num(body.price, existing.price ?? 0)),
    coverColor: str(body.coverColor, existing.coverColor ?? '#2a78d6'),
    tags: Array.isArray(body.tags) ? body.tags.map((t) => str(t)).filter(Boolean) : (existing.tags ?? []),
  };
}

router.get('/', (req, res) => {
  const { q, status, category, venueId, organizerId, from, to } = req.query;
  const needle = str(q).toLowerCase();

  let rows = collection('events').map(decorate);

  if (needle) {
    rows = rows.filter((e) =>
      [e.title, e.description, e.category, e.venue?.name, e.venue?.city, ...(e.tags || [])]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(needle)),
    );
  }
  if (status && status !== 'all') rows = rows.filter((e) => e.status === status);
  if (category && category !== 'all') rows = rows.filter((e) => e.category === category);
  if (venueId) rows = rows.filter((e) => e.venueId === venueId);
  if (organizerId) rows = rows.filter((e) => e.organizerId === organizerId);
  if (from) rows = rows.filter((e) => e.startAt >= new Date(from).toISOString());
  if (to) rows = rows.filter((e) => e.startAt <= new Date(to).toISOString());

  rows.sort((a, b) => new Date(a.startAt) - new Date(b.startAt));
  res.json({ events: rows, total: rows.length });
});

router.get('/:id', (req, res) => {
  const event = findById('events', req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  res.json({ event: decorate(event) });
});

router.post('/', requireAuth, requireRole('organizer'), (req, res, next) => {
  try {
    required(req.body, ['title', 'startAt']);
    const fields = readBody(req.body);
    const event = insert('events', {
      id: id('evt'),
      ...fields,
      organizerId: req.user.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    res.status(201).json({ event: decorate(event) });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireRole('organizer'), (req, res, next) => {
  try {
    const existing = findById('events', req.params.id);
    if (!existing) return res.status(404).json({ error: 'Event not found.' });
    if (req.user.role !== 'admin' && existing.organizerId !== req.user.id) {
      return res.status(403).json({ error: 'You can only edit events you organise.' });
    }
    const updated = update('events', req.params.id, readBody(req.body, existing));
    res.json({ event: decorate(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('organizer'), (req, res) => {
  const existing = findById('events', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Event not found.' });
  if (req.user.role !== 'admin' && existing.organizerId !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete events you organise.' });
  }
  // Cascade: an event's registrations and tasks go with it.
  for (const reg of collection('registrations').filter((r) => r.eventId === existing.id)) {
    remove('registrations', reg.id);
  }
  for (const task of collection('tasks').filter((t) => t.eventId === existing.id)) {
    remove('tasks', task.id);
  }
  remove('events', existing.id);
  res.json({ ok: true });
});

export default router;
