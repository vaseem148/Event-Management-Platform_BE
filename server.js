import express from 'express';
import cors from 'cors';
import { attachUser } from './src/auth.js';
import { HttpError } from './src/validate.js';
import { db } from './src/store.js';
import { ensureSeed } from './src/seed.js';

import authRoutes from './src/routes/auth.js';
import eventRoutes from './src/routes/events.js';
import registrationRoutes from './src/routes/registrations.js';
import venueRoutes from './src/routes/venues.js';
import taskRoutes from './src/routes/tasks.js';
import statsRoutes from './src/routes/stats.js';
import userRoutes from './src/routes/users.js';

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(attachUser);

app.get('/api/health', (_req, res) => {
  const data = db();
  res.json({
    ok: true,
    uptime: Math.round(process.uptime()),
    counts: {
      users: data.users.length,
      events: data.events.length,
      registrations: data.registrations.length,
      venues: data.venues.length,
      tasks: data.tasks.length,
    },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/registrations', registrationRoutes);
app.use('/api/venues', venueRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/users', userRoutes);

app.use('/api', (_req, res) => res.status(404).json({ error: 'That endpoint does not exist.' }));

// Single error funnel: thrown HttpErrors keep their status, everything else is a 500.
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  console.error('[ems] unhandled', err);
  res.status(500).json({ error: 'Something went wrong on our side.' });
});

ensureSeed();

app.listen(PORT, () => {
  console.log(`\n  EMS API  ->  http://localhost:${PORT}/api`);
  console.log(`  Health   ->  http://localhost:${PORT}/api/health\n`);
});
