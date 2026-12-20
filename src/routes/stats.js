import { Router } from 'express';
import { collection, findById } from '../store.js';
import { requireAuth } from '../auth.js';

const router = Router();
const DAY = 86400000;

const activeRegs = () => collection('registrations').filter((r) => r.status !== 'cancelled');
const dayKey = (iso) => new Date(iso).toISOString().slice(0, 10);

/** Percent change, guarding the divide-by-zero case. */
function delta(current, previous) {
  if (previous === 0) return current === 0 ? 0 : 100;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

router.use(requireAuth);

router.get('/overview', (req, res) => {
  const now = Date.now();
  const window = Math.max(1, Number(req.query.days) || 30);
  const since = now - window * DAY;
  const prevSince = since - window * DAY;

  const events = collection('events');
  const regs = activeRegs();

  const inWindow = regs.filter((r) => new Date(r.createdAt).getTime() >= since);
  const inPrev = regs.filter((r) => {
    const t = new Date(r.createdAt).getTime();
    return t >= prevSince && t < since;
  });

  const revenue = (rows) => rows.reduce((s, r) => s + r.amount, 0);
  const tickets = (rows) => rows.reduce((s, r) => s + r.tickets, 0);

  const upcoming = events.filter((e) => new Date(e.startAt).getTime() >= now && e.status !== 'cancelled');
  const live = events.filter(
    (e) =>
      new Date(e.startAt).getTime() <= now &&
      new Date(e.endAt).getTime() >= now &&
      e.status !== 'cancelled',
  );

  const capacity = events.reduce((s, e) => s + e.capacity, 0);
  const sold = tickets(regs);
  const checkedIn = regs.filter((r) => r.checkedIn).length;

  res.json({
    windowDays: window,
    kpis: {
      revenue: {
        value: Number(revenue(inWindow).toFixed(2)),
        delta: delta(revenue(inWindow), revenue(inPrev)),
      },
      registrations: { value: inWindow.length, delta: delta(inWindow.length, inPrev.length) },
      ticketsSold: { value: tickets(inWindow), delta: delta(tickets(inWindow), tickets(inPrev)) },
      seatFillRate: { value: capacity ? Number(((sold / capacity) * 100).toFixed(1)) : 0, delta: 0 },
    },
    totals: {
      events: events.length,
      published: events.filter((e) => e.status === 'published').length,
      drafts: events.filter((e) => e.status === 'draft').length,
      upcoming: upcoming.length,
      liveNow: live.length,
      registrations: regs.length,
      attendees: tickets(regs),
      revenue: Number(revenue(regs).toFixed(2)),
      venues: collection('venues').length,
      checkInRate: regs.length ? Number(((checkedIn / regs.length) * 100).toFixed(1)) : 0,
      openTasks: collection('tasks').filter((t) => t.status !== 'done').length,
    },
  });
});

/** Daily registrations + revenue for the last N days, zero-filled so the line has no gaps. */
router.get('/timeseries', (req, res) => {
  const days = Math.min(180, Math.max(7, Number(req.query.days) || 30));
  const buckets = new Map();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = days - 1; i >= 0; i--) {
    const key = new Date(today.getTime() - i * DAY).toISOString().slice(0, 10);
    buckets.set(key, { date: key, registrations: 0, revenue: 0, tickets: 0 });
  }
  for (const reg of activeRegs()) {
    const bucket = buckets.get(dayKey(reg.createdAt));
    if (!bucket) continue;
    bucket.registrations += 1;
    bucket.tickets += reg.tickets;
    bucket.revenue += reg.amount;
  }
  res.json({
    days,
    series: [...buckets.values()].map((b) => ({ ...b, revenue: Number(b.revenue.toFixed(2)) })),
  });
});

/** Registrations and revenue grouped by event category. */
router.get('/categories', (_req, res) => {
  const byCategory = new Map();
  for (const event of collection('events')) {
    const row = byCategory.get(event.category) || {
      category: event.category,
      events: 0,
      tickets: 0,
      revenue: 0,
    };
    row.events += 1;
    byCategory.set(event.category, row);
  }
  for (const reg of activeRegs()) {
    const event = findById('events', reg.eventId);
    if (!event) continue;
    const row = byCategory.get(event.category);
    if (!row) continue;
    row.tickets += reg.tickets;
    row.revenue += reg.amount;
  }
  const rows = [...byCategory.values()]
    .map((r) => ({ ...r, revenue: Number(r.revenue.toFixed(2)) }))
    .sort((a, b) => b.tickets - a.tickets);
  res.json({ categories: rows });
});

/** The registration funnel: seats offered, registered, confirmed, checked in. */
router.get('/funnel', (_req, res) => {
  const active = activeRegs();
  const capacity = collection('events')
    .filter((e) => e.status !== 'draft' && e.status !== 'cancelled')
    .reduce((s, e) => s + e.capacity, 0);

  res.json({
    stages: [
      { stage: 'Seats offered', value: capacity },
      { stage: 'Registered', value: active.reduce((s, r) => s + r.tickets, 0) },
      {
        stage: 'Confirmed',
        value: active.filter((r) => r.status === 'confirmed').reduce((s, r) => s + r.tickets, 0),
      },
      { stage: 'Checked in', value: active.filter((r) => r.checkedIn).reduce((s, r) => s + r.tickets, 0) },
    ],
  });
});

/** Events ranked by revenue, for the dashboard leaderboard. */
router.get('/top-events', (req, res) => {
  const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 5));
  const regsByEvent = new Map();
  for (const reg of activeRegs()) {
    const row = regsByEvent.get(reg.eventId) || { tickets: 0, revenue: 0, count: 0 };
    row.tickets += reg.tickets;
    row.revenue += reg.amount;
    row.count += 1;
    regsByEvent.set(reg.eventId, row);
  }
  const rows = collection('events')
    .map((e) => {
      const agg = regsByEvent.get(e.id) || { tickets: 0, revenue: 0, count: 0 };
      return {
        id: e.id,
        title: e.title,
        category: e.category,
        status: e.status,
        startAt: e.startAt,
        coverColor: e.coverColor,
        capacity: e.capacity,
        tickets: agg.tickets,
        revenue: Number(agg.revenue.toFixed(2)),
        registrations: agg.count,
        fillRate: e.capacity ? Number(((agg.tickets / e.capacity) * 100).toFixed(1)) : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue || b.tickets - a.tickets)
    .slice(0, limit);
  res.json({ events: rows });
});

export default router;
