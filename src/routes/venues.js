import { Router } from 'express';
import { collection, findById, insert, update, remove, id } from '../store.js';
import { requireAuth, requireRole } from '../auth.js';
import { required, str, num, bad } from '../validate.js';

const router = Router();

function decorate(venue) {
  const events = collection('events').filter((e) => e.venueId === venue.id);
  const upcoming = events.filter((e) => new Date(e.startAt) >= new Date() && e.status !== 'cancelled');
  return { ...venue, eventCount: events.length, upcomingCount: upcoming.length };
}

router.get('/', (req, res) => {
  const needle = str(req.query.q).toLowerCase();
  let rows = collection('venues').map(decorate);
  if (needle) {
    rows = rows.filter((v) =>
      [v.name, v.city, v.address].filter(Boolean).some((f) => f.toLowerCase().includes(needle)),
    );
  }
  rows.sort((a, b) => a.name.localeCompare(b.name));
  res.json({ venues: rows, total: rows.length });
});

router.post('/', requireAuth, requireRole('organizer'), (req, res, next) => {
  try {
    required(req.body, ['name', 'city']);
    const venue = insert('venues', {
      id: id('ven'),
      name: str(req.body.name),
      address: str(req.body.address),
      city: str(req.body.city),
      capacity: Math.max(0, Math.round(num(req.body.capacity, 100))),
      amenities: Array.isArray(req.body.amenities) ? req.body.amenities.map(str).filter(Boolean) : [],
      contact: str(req.body.contact),
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ venue: decorate(venue) });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireRole('organizer'), (req, res, next) => {
  try {
    const venue = findById('venues', req.params.id);
    if (!venue) return res.status(404).json({ error: 'Venue not found.' });
    const patch = {};
    for (const f of ['name', 'address', 'city', 'contact']) {
      if (req.body[f] !== undefined) patch[f] = str(req.body[f]);
    }
    if (req.body.capacity !== undefined) patch.capacity = Math.max(0, Math.round(num(req.body.capacity)));
    if (Array.isArray(req.body.amenities)) patch.amenities = req.body.amenities.map(str).filter(Boolean);
    res.json({ venue: decorate(update('venues', venue.id, patch)) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('organizer'), (req, res, next) => {
  try {
    const venue = findById('venues', req.params.id);
    if (!venue) return res.status(404).json({ error: 'Venue not found.' });
    const booked = collection('events').filter((e) => e.venueId === venue.id).length;
    if (booked) throw bad(`${venue.name} is used by ${booked} event(s). Move those first.`);
    remove('venues', venue.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
