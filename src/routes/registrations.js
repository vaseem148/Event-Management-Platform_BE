import { Router } from 'express';
import { collection, findById, insert, update, remove, id, ticketCode } from '../store.js';
import { requireAuth, requireRole } from '../auth.js';
import { required, str, num, oneOf, isEmail, bad } from '../validate.js';

const router = Router();
const STATUSES = ['confirmed', 'pending', 'cancelled'];

function decorate(reg) {
  const event = findById('events', reg.eventId);
  return {
    ...reg,
    event: event
      ? { id: event.id, title: event.title, startAt: event.startAt, category: event.category, coverColor: event.coverColor }
      : null,
  };
}

router.get('/', requireAuth, (req, res) => {
  const { eventId, status, q, checkedIn } = req.query;
  const needle = str(q).toLowerCase();

  let rows = collection('registrations');
  if (eventId) rows = rows.filter((r) => r.eventId === eventId);
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (checkedIn === 'true') rows = rows.filter((r) => r.checkedIn);
  if (checkedIn === 'false') rows = rows.filter((r) => !r.checkedIn);
  if (needle) {
    rows = rows.filter((r) =>
      [r.attendeeName, r.attendeeEmail, r.ticketCode, r.attendeePhone]
        .filter(Boolean)
        .some((f) => f.toLowerCase().includes(needle)),
    );
  }

  const out = rows.map(decorate).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ registrations: out, total: out.length });
});

router.post('/', (req, res, next) => {
  try {
    required(req.body, ['eventId', 'attendeeName', 'attendeeEmail']);
    const event = findById('events', str(req.body.eventId));
    if (!event) throw bad('That event no longer exists.');
    if (event.status === 'cancelled') throw bad('This event has been cancelled.');
    if (event.status === 'draft') throw bad('This event is not open for registration yet.');

    const email = str(req.body.attendeeEmail).toLowerCase();
    if (!isEmail(email)) throw bad('That email address does not look valid.');

    const tickets = Math.max(1, Math.round(num(req.body.tickets, 1)));
    const active = collection('registrations').filter(
      (r) => r.eventId === event.id && r.status !== 'cancelled',
    );
    const sold = active.reduce((sum, r) => sum + r.tickets, 0);
    if (sold + tickets > event.capacity) {
      throw bad(`Only ${Math.max(0, event.capacity - sold)} seat(s) left for this event.`);
    }
    if (active.some((r) => r.attendeeEmail === email)) {
      throw bad('That email is already registered for this event.');
    }

    const reg = insert('registrations', {
      id: id('reg'),
      eventId: event.id,
      userId: req.user?.id ?? null,
      attendeeName: str(req.body.attendeeName),
      attendeeEmail: email,
      attendeePhone: str(req.body.attendeePhone),
      tickets,
      amount: Number((event.price * tickets).toFixed(2)),
      ticketCode: ticketCode(),
      status: event.price > 0 ? oneOf(req.body.status, STATUSES, 'pending') : 'confirmed',
      checkedIn: false,
      checkedInAt: null,
      notes: str(req.body.notes),
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ registration: decorate(reg) });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireRole('organizer'), (req, res, next) => {
  try {
    const reg = findById('registrations', req.params.id);
    if (!reg) return res.status(404).json({ error: 'Registration not found.' });

    const patch = {};
    if (req.body.status !== undefined) patch.status = oneOf(req.body.status, STATUSES, reg.status);
    if (req.body.attendeeName !== undefined) patch.attendeeName = str(req.body.attendeeName);
    if (req.body.attendeePhone !== undefined) patch.attendeePhone = str(req.body.attendeePhone);
    if (req.body.notes !== undefined) patch.notes = str(req.body.notes);

    res.json({ registration: decorate(update('registrations', reg.id, patch)) });
  } catch (err) {
    next(err);
  }
});

/** Toggle check-in. Idempotent per desired state. */
router.post('/:id/check-in', requireAuth, requireRole('organizer'), (req, res, next) => {
  try {
    const reg = findById('registrations', req.params.id);
    if (!reg) return res.status(404).json({ error: 'Registration not found.' });
    if (reg.status === 'cancelled') throw bad('This registration was cancelled — it cannot be checked in.');

    const next_ = req.body.checkedIn !== undefined ? Boolean(req.body.checkedIn) : !reg.checkedIn;
    const updated = update('registrations', reg.id, {
      checkedIn: next_,
      checkedInAt: next_ ? new Date().toISOString() : null,
      status: next_ && reg.status === 'pending' ? 'confirmed' : reg.status,
    });
    res.json({ registration: decorate(updated) });
  } catch (err) {
    next(err);
  }
});

/** Look a ticket up by its printed code — powers the check-in scanner. */
router.get('/lookup/:code', requireAuth, requireRole('organizer'), (req, res) => {
  const code = str(req.params.code).toUpperCase();
  const reg = collection('registrations').find((r) => r.ticketCode === code);
  if (!reg) return res.status(404).json({ error: `No ticket matches ${code}.` });
  res.json({ registration: decorate(reg) });
});

router.delete('/:id', requireAuth, requireRole('organizer'), (req, res) => {
  if (!remove('registrations', req.params.id)) {
    return res.status(404).json({ error: 'Registration not found.' });
  }
  res.json({ ok: true });
});

export default router;
