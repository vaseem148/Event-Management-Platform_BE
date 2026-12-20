# Pulse — Event Management System

> This repository is the **backend**. The frontend is in [Event-Management-Platform_FE](https://github.com/vaseem148/Event-Management-Platform_FE).
> Clone both next to each other and the commands below work as they are:
>
> ```bash
> git clone https://github.com/vaseem148/Event-Management-Platform_BE ems_backend
> git clone https://github.com/vaseem148/Event-Management-Platform_FE ems_frontend
> ```

A full-stack event operations console: publish events, sell tickets, work a run sheet with your
team, and check people in at the door.

```
ems_backend/    Node + Express REST API, JSON-file persistence, JWT auth
ems_frontend/   React 19 + Vite 7 + Tailwind 4, hand-built SVG charts
```

## Run it

Two terminals.

```bash
# 1 — API on http://localhost:4000
cd ems_backend
npm install        # first time only
npm run dev

# 2 — UI on http://localhost:5173
cd ems_frontend
npm install        # first time only
npm run dev
```

The UI proxies `/api` to port 4000, so there is no CORS setup and no API URL in the client.

### Demo accounts

The database seeds itself on first boot with 12 events, 6 venues and ~3,300 registrations.

| Role      | Email             | Password       |
| --------- | ----------------- | -------------- |
| Admin     | `admin@ems.io`    | `admin123`     |
| Organiser | `priya@ems.io`    | `organizer123` |
| Attendee  | `sneha@ems.io`    | `attendee123`  |

Reseed at any time with `npm run seed` in `ems_backend` (this wipes and regenerates the data).

## What is in it

- **Dashboard** — KPI tiles with period-over-period deltas, a registration trend with a crosshair
  tooltip, an attendance funnel, a ticket-mix donut, and a revenue leaderboard.
- **Events** — grid, table and month-calendar views; search, status and category filters; CSV export.
  The create/edit form previews the event card live as you type.
- **Registrations** — every ticket across the portfolio, with confirm, check-in and delete actions.
  Capacity and duplicate-email are enforced server-side, not just in the form.
- **Check-in desk** — a scanner-ready input (a barcode gun types the code and hits Enter), a live
  arrival gauge, a not-yet-arrived list, and a session log. Duplicate scans are called out rather
  than silently re-checked.
- **Run sheet** — a drag-and-drop board (to do / in progress / blocked / done) with optimistic moves.
- **Venues** — capacity per room, and a warning on the event form when you sell past what it holds.
- **Analytics** — revenue and sign-ups as two separate charts on one scale each (never a dual axis),
  category breakdowns, a weekday booking pattern, and a table view of every chart.
- **Team** — role management (admin / organiser / attendee), admin-only.
- **Settings** — profile, avatar colour, password, light/dark theme, and workspace record counts.

Plus: `Ctrl`/`Cmd` + `K` command palette, light and dark themes, skeleton loaders, toasts,
keyboard-dismissable modals, and a reduced-motion pass on every animation.

## API

Base URL `http://localhost:4000/api`. Protected routes take `Authorization: Bearer <token>`.

| Method                 | Path                              | Notes                                    |
| ---------------------- | --------------------------------- | ---------------------------------------- |
| `POST`                 | `/auth/register` · `/auth/login`  | Returns `{ token, user }`                |
| `GET` `PATCH`          | `/auth/me`                        | Current profile                          |
| `GET` `POST`           | `/events`                         | Filters: `q, status, category, from, to` |
| `GET` `PATCH` `DELETE` | `/events/:id`                     | Delete cascades to registrations + tasks |
| `GET` `POST`           | `/registrations`                  | Create is public (attendee sign-up)      |
| `POST`                 | `/registrations/:id/check-in`     | Toggles, and confirms a pending ticket   |
| `GET`                  | `/registrations/lookup/:code`     | Powers the scanner                       |
| `GET` `POST`           | `/venues` · `/tasks`              | `PATCH`/`DELETE` on `/:id`               |
| `GET`                  | `/users`                          | `PATCH /users/:id/role` is admin-only    |
| `GET`                  | `/stats/overview`                 | KPIs with period-over-period deltas      |
| `GET`                  | `/stats/timeseries`               | Zero-filled daily buckets                |
| `GET`                  | `/stats/categories` · `/funnel`   | Chart feeds                              |
| `GET`                  | `/stats/top-events`               | Leaderboard                              |

### Roles

`admin` passes every gate. `organizer` can create and manage events, registrations, venues and
tasks — but only edit or delete events they own. `attendee` is read-only. The first account ever
created becomes the admin; everyone after signs up as an organiser.

## Notes on the build

- **Storage** is a single JSON file at `ems_backend/data/db.json`, written through a debounced
  in-memory cache. No database to install. Swapping in SQLite or Postgres means rewriting only
  `src/store.js` — the routes never touch the file directly.
- **Charts** are hand-built SVG, not a charting library: 2px lines, a 2px surface gap between
  adjacent marks, crosshair tooltips, and a colourblind-safe categorical palette with separate
  steps selected for the dark surface (not an automatic flip). Every chart has a table view.
- **Theme** tokens live as CSS custom properties on `:root` / `[data-theme]`, mapped into Tailwind
  via `@theme inline` — so `bg-surface` follows the theme with no class swapping anywhere.
- The theme is applied by an inline script in `index.html` before first paint, so the shell never
  flashes the wrong colours on reload.
