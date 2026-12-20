import bcrypt from 'bcryptjs';
import { db, replaceAll, id, ticketCode } from './store.js';

const DAY = 86400000;
const now = Date.now();
const at = (dayOffset, hour = 10) => {
  const d = new Date(now + dayOffset * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const between = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const FIRST = ['Aarav', 'Diya', 'Vikram', 'Meera', 'Rohan', 'Ananya', 'Karthik', 'Sneha', 'Imran', 'Priya',
  'Nikhil', 'Fatima', 'Arjun', 'Lakshmi', 'Sanjay', 'Divya', 'Rahul', 'Kavya', 'Zaid', 'Nithya'];
const LAST = ['Sharma', 'Iyer', 'Nair', 'Reddy', 'Khan', 'Patel', 'Menon', 'Verma', 'Das', 'Pillai'];

const VENUES = [
  { name: 'Chennai Trade Centre', city: 'Chennai', address: 'Nandambakkam, Mount Poonamallee Rd', capacity: 4000,
    amenities: ['Parking', 'Wi-Fi', 'AV rig', 'Catering'], contact: '+91 44 2231 0000' },
  { name: 'Phoenix Skydeck', city: 'Chennai', address: 'Velachery Main Rd', capacity: 800,
    amenities: ['Rooftop', 'Bar', 'Wi-Fi'], contact: '+91 44 4224 1010' },
  { name: 'Bengaluru Tech Hub', city: 'Bengaluru', address: 'Outer Ring Rd, Marathahalli', capacity: 1200,
    amenities: ['Wi-Fi', 'Breakout rooms', 'Live stream'], contact: '+91 80 4090 2020' },
  { name: 'Jio World Garden', city: 'Mumbai', address: 'Bandra Kurla Complex', capacity: 6000,
    amenities: ['Open air', 'Parking', 'Green room'], contact: '+91 22 3555 4040' },
  { name: 'HITEX Hall 2', city: 'Hyderabad', address: 'Izzat Nagar, Kothaguda', capacity: 2500,
    amenities: ['Wi-Fi', 'Loading bay', 'Catering'], contact: '+91 40 2311 5050' },
  { name: 'The Loft Studio', city: 'Pune', address: 'Koregaon Park Annexe', capacity: 180,
    amenities: ['Wi-Fi', 'Projector', 'Whiteboards'], contact: '+91 20 2612 7070' },
];

const EVENTS = [
  { title: 'DevSummit South 2026', category: 'Conference', price: 2499, capacity: 900, days: 12, hours: 6,
    color: '#2a78d6', tags: ['tech', 'developers', 'keynote'],
    description: 'Two tracks of engineering talks, a live systems-design clinic, and an open hallway track for the South India developer community.' },
  { title: 'Product Design Bootcamp', category: 'Workshop', price: 1200, capacity: 60, days: 5, hours: 8,
    color: '#eb6834', tags: ['design', 'hands-on'],
    description: 'A full-day, laptop-open workshop: research synthesis before lunch, prototyping and critique after.' },
  { title: 'Marina Indie Nights', category: 'Concert', price: 899, capacity: 1500, days: 21, hours: 4,
    color: '#e87ba4', tags: ['music', 'live'],
    description: 'Six independent acts across one stage, from post-rock to Carnatic fusion, closing with a headline set.' },
  { title: 'Startup Founders Meetup #14', category: 'Meetup', price: 0, capacity: 150, days: 3, hours: 6,
    color: '#1baf7a', tags: ['startup', 'networking', 'free'],
    description: 'Short founder lightning talks, then structured intros. No pitch decks, no panels, just operators talking.' },
  { title: 'Cloud Native Deep Dive', category: 'Webinar', price: 499, capacity: 2000, days: 8, hours: 9,
    color: '#4a3aa7', tags: ['cloud', 'kubernetes', 'online'],
    description: 'A live remote session on running stateful workloads on Kubernetes, with an unfiltered Q&A at the end.' },
  { title: 'Chennai Marathon 2026', category: 'Sports', price: 750, capacity: 3000, days: 35, hours: 5,
    color: '#eda100', tags: ['running', 'fitness'],
    description: 'Full, half and 10K routes along the East Coast Road, chip-timed, with hydration points every 2.5km.' },
  { title: 'AI in Healthcare Expo', category: 'Exhibition', price: 1800, capacity: 1100, days: 45, hours: 10,
    color: '#008300', tags: ['ai', 'healthcare', 'expo'],
    description: 'Forty exhibitor booths of clinical AI tooling, plus a regulated-deployment track for hospital IT teams.' },
  { title: 'Frontend Performance Clinic', category: 'Workshop', price: 1500, capacity: 45, days: -6, hours: 10,
    color: '#e34948', tags: ['frontend', 'performance'],
    description: 'Bring your slow app. We profile it live, fix the top three regressions together, and ship the diff.' },
  { title: 'Data Engineering Conclave', category: 'Conference', price: 2200, capacity: 700, days: -20, hours: 9,
    color: '#2a78d6', tags: ['data', 'pipelines'],
    description: 'Warehouse modelling, streaming ingestion and cost control, told through three production post-mortems.' },
  { title: 'Diwali Corporate Gala', category: 'Concert', price: 3500, capacity: 400, days: -40, hours: 19,
    color: '#eb6834', tags: ['gala', 'corporate'],
    description: 'A black-tie evening with a live band, a plated four-course dinner and the annual awards ceremony.' },
  { title: 'Women in Tech Leadership Circle', category: 'Meetup', price: 0, capacity: 120, days: 17, hours: 17,
    color: '#e87ba4', tags: ['leadership', 'community', 'free'],
    description: 'A closed-door circle for senior ICs and managers on negotiating scope, sponsorship and staying technical.' },
  { title: 'Robotics Makers Fair', category: 'Exhibition', price: 350, capacity: 2200, days: 28, hours: 10,
    color: '#1baf7a', tags: ['robotics', 'makers', 'family'],
    description: 'Student and hobbyist robotics on the floor, a combat-bot arena, and a soldering table open all day.' },
];

const TASK_TEMPLATES = [
  ['Lock the venue contract', 'high'],
  ['Publish the speaker line-up', 'high'],
  ['Order attendee badges', 'medium'],
  ['Confirm catering headcount', 'medium'],
  ['Test the AV and stream rig', 'high'],
  ['Send the reminder email', 'low'],
  ['Brief the volunteer team', 'medium'],
  ['Set up the check-in desks', 'medium'],
];

export function buildSeedData() {
  const hash = (plain) => bcrypt.hashSync(plain, 10);

  const users = [
    { id: id('usr'), name: 'Mohamed Vaseem', email: 'admin@ems.io', passwordHash: hash('admin123'),
      role: 'admin', title: 'Head of Events', phone: '+91 98400 11111', avatarColor: '#2a78d6',
      createdAt: at(-120) },
    { id: id('usr'), name: 'Priya Raghavan', email: 'priya@ems.io', passwordHash: hash('organizer123'),
      role: 'organizer', title: 'Senior Event Manager', phone: '+91 98400 22222', avatarColor: '#eb6834',
      createdAt: at(-90) },
    { id: id('usr'), name: 'Arjun Menon', email: 'arjun@ems.io', passwordHash: hash('organizer123'),
      role: 'organizer', title: 'Programme Lead', phone: '+91 98400 33333', avatarColor: '#1baf7a',
      createdAt: at(-60) },
    { id: id('usr'), name: 'Sneha Kulkarni', email: 'sneha@ems.io', passwordHash: hash('attendee123'),
      role: 'attendee', title: 'Attendee', phone: '+91 98400 44444', avatarColor: '#e87ba4',
      createdAt: at(-30) },
  ];

  const venues = VENUES.map((v) => ({ id: id('ven'), ...v, createdAt: at(-100) }));

  const events = EVENTS.map((e, i) => {
    const venue = venues[i % venues.length];
    const start = at(e.days, e.hours);
    const isPast = e.days < 0;
    const startsToday = e.days === 0;
    return {
      id: id('evt'),
      title: e.title,
      description: e.description,
      category: e.category,
      status: isPast ? 'completed' : startsToday ? 'ongoing' : i === 6 ? 'draft' : 'published',
      startAt: start,
      endAt: new Date(new Date(start).getTime() + (e.category === 'Conference' ? 2 : 1) * DAY).toISOString(),
      venueId: venue.id,
      organizerId: users[1 + (i % 2)].id,
      capacity: e.capacity,
      price: e.price,
      coverColor: e.color,
      tags: e.tags,
      createdAt: at(-Math.min(60, Math.abs(e.days) + 20)),
      updatedAt: at(-2),
    };
  });

  const registrations = [];
  for (const event of events) {
    if (event.status === 'draft') continue;
    // Popular events fill deeper; nothing ever exceeds capacity.
    const target = Math.round(event.capacity * (0.25 + Math.random() * 0.6));
    let sold = 0;
    const usedEmails = new Set();

    while (sold < target) {
      const tickets = Math.random() < 0.7 ? 1 : between(2, 4);
      if (sold + tickets > event.capacity) break;

      const first = pick(FIRST);
      const last = pick(LAST);
      const email = `${first}.${last}${between(1, 999)}`.toLowerCase() + '@example.com';
      if (usedEmails.has(email)) continue;
      usedEmails.add(email);

      // Registrations land in the run-up to the event, never after it.
      const eventDay = new Date(event.startAt).getTime();
      const openedOn = Math.min(now, eventDay) - between(1, 55) * DAY;
      const createdAt = new Date(Math.min(openedOn, now)).toISOString();

      const isPast = new Date(event.endAt).getTime() < now;
      const status = event.price === 0 ? 'confirmed' : Math.random() < 0.86 ? 'confirmed' : 'pending';
      const checkedIn = isPast && status === 'confirmed' && Math.random() < 0.82;

      registrations.push({
        id: id('reg'),
        eventId: event.id,
        userId: null,
        attendeeName: `${first} ${last}`,
        attendeeEmail: email,
        attendeePhone: `+91 9${between(1000000000, 9999999999)}`.slice(0, 14),
        tickets,
        amount: Number((event.price * tickets).toFixed(2)),
        ticketCode: ticketCode(),
        status,
        checkedIn,
        checkedInAt: checkedIn ? event.startAt : null,
        notes: '',
        createdAt,
      });
      sold += tickets;
    }
  }

  const tasks = [];
  for (const event of events.filter((e) => new Date(e.startAt).getTime() >= now).slice(0, 6)) {
    for (const [title, priority] of TASK_TEMPLATES.slice(0, between(4, 8))) {
      const done = Math.random() < 0.45;
      tasks.push({
        id: id('tsk'),
        eventId: event.id,
        title,
        assignee: pick(users.slice(0, 3)).name,
        status: done ? 'done' : pick(['todo', 'todo', 'in_progress', 'blocked']),
        priority,
        dueAt: new Date(new Date(event.startAt).getTime() - between(1, 14) * DAY).toISOString(),
        createdAt: at(-10),
      });
    }
  }

  return { users, venues, events, registrations, tasks };
}

/** Seeds only an empty database, unless --force is passed. */
export function ensureSeed() {
  const data = db();
  const forced = process.argv.includes('--force');
  if (!forced && data.users.length > 0) return false;

  const seeded = buildSeedData();
  replaceAll(seeded);
  console.log(
    `[ems] seeded ${seeded.users.length} users, ${seeded.venues.length} venues, ` +
      `${seeded.events.length} events, ${seeded.registrations.length} registrations, ${seeded.tasks.length} tasks`,
  );
  console.log('[ems] sign in with  admin@ems.io / admin123');
  return true;
}

// `npm run seed` runs this file directly.
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  ensureSeed();
}
