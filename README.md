# PrepIQ — Florida high school football

Scores, state rankings, playoff brackets, team pages, player profiles and recruiting ratings for Florida high school football, with a coach and admin workflow for reporting scores and an AI assistant ("Ask PrepIQ") powered by Claude.

**Stack:** Next.js 15 (App Router, server components, server actions) · PostgreSQL + Prisma · Auth.js (email + password) · Anthropic Claude API · deploys to Vercel.

---

## What's included

| Area | Route | Notes |
|---|---|---|
| Home scoreboard | `/` | Latest final, next big game, coming up, Florida top 10, latest finals |
| State rankings | `/teams` | Filter by class (6A–1A, SSAA, Independent) and any of Florida's 67 counties, search school/city/coach, paged |
| Team page | `/teams/[slug]` | Record, state rank, district, schedule and results, player stats, recruits |
| Recruiting | `/recruits` | ESPN, Rivals/On3, 247Sports and Industry ratings; filter by class, re-rank by service, search |
| Player profile | `/players/[id]` | Ratings, season stats, commitment, "Is this you?" claim prompt |
| Playoffs | `/playoffs` | Every postseason game on file, grouped by round |
| Ask PrepIQ | `/ask` | Claude answers from your database only; rate-limited per IP |
| Submit a score | `/submit` | Signed-in users report finals; admins' reports post immediately |
| Admin | `/admin` | Approve/reject scores (updates records automatically), set user roles and schools, verify player claims |
| Accounts | `/login`, `/register`, `/account` | Email + password (bcrypt), JWT sessions |
| Data sync | `/api/sync` | Daily cron that pulls from a licensed data feed, if you configure one |

**Player privacy:** players are minors, so every public page shows **first initial + last name** (`K. Verpaele`). An admin can mark a profile as a verified claim and opt in to the full name (`/admin` → Player profile claims).

---

## Run it locally

Requirements: Node.js 20+, a PostgreSQL database (local, or free tiers at Neon, Supabase or Vercel Postgres).

```bash
npm install
cp .env.example .env          # then fill in DATABASE_URL, AUTH_SECRET, ANTHROPIC_API_KEY
npx auth secret               # or: openssl rand -base64 32  → paste into AUTH_SECRET
npm run db:push               # creates the tables
npm run db:seed               # loads the Dec 1, 2026 snapshot in /data
npm run admin:create -- you@example.com "Your Name" 'a-long-password'
npm run dev                   # http://localhost:3000
```

Sign in with the admin account, then open `/admin`.

## Deploy to Vercel (about 15 minutes)

1. Push this folder to a new GitHub repository.
2. In Vercel: **Add New → Project**, import the repo. Framework is detected as Next.js.
3. **Storage → Create Database → Postgres** (or paste a Neon/Supabase URL). Vercel adds `DATABASE_URL`.
4. **Settings → Environment Variables**: add `AUTH_SECRET`, `ANTHROPIC_API_KEY`, `CRON_SECRET` (any long random string), optionally `ANTHROPIC_MODEL`.
5. Deploy. Then, from your computer with the production `DATABASE_URL` in `.env`, run `npm run db:push`, `npm run db:seed` and `npm run admin:create -- …` once.
6. **Settings → Domains**: add your domain (e.g. `prepiq.com`) and follow the DNS instructions.

The daily sync in `vercel.json` calls `/api/sync` at 07:00 UTC; it does nothing until you configure a data provider.

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string |
| `AUTH_SECRET` | yes | Signs session cookies |
| `ANTHROPIC_API_KEY` | for Ask PrepIQ | From console.anthropic.com |
| `ANTHROPIC_MODEL` | no | Defaults to `claude-haiku-5-5` (fast and inexpensive) |
| `CRON_SECRET` | for sync | Vercel sends it as a Bearer token to `/api/sync` |
| `DATA_PROVIDER` | no | `manual` (default) or `licensed-feed` |
| `DATA_PROVIDER_BASE_URL`, `DATA_PROVIDER_API_KEY` | with a feed | Your provider's API |
| `CURRENT_SEASON` | no | Defaults to 2026 |

## Where the data comes from

- **Seed snapshot (`/data`)** — collected Dec 1, 2026 for the prototype: 577 schools (all 557 teams in the MaxPreps Florida rankings with record, class, district, county and head coach, plus small SSAA schools from the playoff brackets), 327 games (every 2026 playoff game statewide — FHSAA 1A–6A, Open Division, FIT, Independent League and SSAA — plus Merritt Island's regular season), and full 2026 rosters with season stats for 544 teams (25,395 players, 17,983 with stats) in `data/rosters/`. Roster files store only a first initial and last name for privacy, 116 players (Florida's top 100 recruits, every rated Brevard recruit, and Merritt Island stat leaders). Sources: FHSAA, MaxPreps, On3/Rivals, ESPN, 247Sports, floridahsfootball.com.
- **Important:** that snapshot is for building and demoing. MaxPreps, On3, ESPN and 247Sports data is copyrighted and their terms don't allow republishing it on a public site. **Before you launch publicly, replace or license it:**
  - **Scores and records:** from coach/parent submissions (built in), and/or a licensed feed. MaxPreps is the FHSAA's official stats partner — ask PlayOn/MaxPreps about a data partnership.
  - **Recruiting ratings:** license them, link out to the source, or drop the columns and show your own evaluations.
  - **Licensed feed:** fill in `src/lib/providers/licensed-feed.ts` with your provider's endpoints and field names, set `DATA_PROVIDER=licensed-feed`.
- Delete the seed's player stars/ratings with a SQL `DELETE FROM "RecruitRating";` if you launch without a ratings license.

## How the score workflow works

1. A signed-in user reports a final at `/submit` (it's saved as **pending**).
2. An admin approves it at `/admin`. Approval creates the `Game`, matches or creates both schools, and updates each team's win–loss record.
3. Make trusted coaches `COACH` and attach their school in `/admin` → Users. (Auto-approving coaches' scores for their own school is a one-line change in `src/app/submit/actions.ts`.)

## Project structure

```
prisma/schema.prisma      data model (schools, seasons, games, players, ratings, stats, users, submissions)
prisma/seed.ts            loads /data/*.json (safe to re-run)
data/                     snapshot used by the seed
scripts/create-admin.ts   creates or promotes an admin
src/auth.ts, auth.config.ts, middleware.ts   accounts, roles, route protection
src/lib/                  db client, queries, privacy-safe name helpers, data providers
src/app/                  pages, server actions and API routes (ask, sync, auth)
```

## Ideas for next steps

- Player stat entry for coaches (box scores → `PlayerSeasonStat`).
- Email verification and password reset (Auth.js email provider via Resend).
- Live scoring on Friday nights (quarter-by-quarter updates from verified coaches).
- PrepIQ's own power ratings computed from results, so rankings don't depend on outside data.
- Mobile app wrapper (the layout is already responsive).
