# CLAUDE.md

A learning prototype of a small HubSpot-inspired CRM for the sales team of an IT firm. It is not a production system. All data is fictional, but treat anything typed into it as potentially real.

## Project facts

- The spec in `spec/` is the source of truth. Start with `spec/00-overview.md`.
- Field names, keys and allowed values come from `spec/01-data-dictionary.md`. Use those keys exactly.
- Behaviour: stage gates and rules in `spec/02`, views in `spec/03`, data handling in `spec/04`, look and feel in `spec/05`, seed data in `spec/06`.
- Build only what version 1 describes. Everything in `spec/07-deferred-and-open.md` is out of scope unless the user says otherwise.
- Stack: Next.js with TypeScript, Tailwind and shadcn/ui, Supabase Postgres, deployed on Vercel.
- Commands for run, typecheck and test are added here when the project is scaffolded. Do not guess them.
- Everything is in English: interface, code, comments and docs. Amounts are in euros. Dates look like 20 Nov 2026.

## Conventions

- The interface follows `spec/05-design-brief.md`: shadcn/ui defaults, light theme only, colour only for status. Never copy HubSpot's logo, colours or icons.
- Interface text lives in one place, so a translation can be added later.
- Schema changes are hand-written SQL migrations in `supabase/migrations/`, created with `npx supabase migration new <name>` and applied with `npx supabase db push --db-url "$SUPABASE_DB_URL"`. Never edit a migration that has been applied: every change is a new file. Do not use Docker or the local Supabase stack.
- Before database work, use the `supabase` and `supabase-postgres-best-practices` skills. After UI work, review it with `web-design-guidelines`.

## Spec changes

You may change the spec if building shows it is wrong, unclear or incomplete. Every change needs:

1. An entry in `spec/CHANGES.md` with the date, the file, what changed and why.
2. Once the project is a git repository: its own commit, separate from code changes. Until then the `spec/CHANGES.md` entry is the record.

Never change the spec silently, and never change code to contradict the spec without changing the spec first.

## Access and secrets

- The whole site, including API routes, sits behind a shared passphrase check in middleware. The password comes from an environment variable. If `SITE_PASSPHRASE` is not set, the site refuses every request. Search engines are told not to index it.
- Database access happens on the server only. Row-level security is on for every table, with no public policies. The service key never reaches the browser, so it never goes in a `NEXT_PUBLIC_` variable.
- You may read environment variable names. Never print their values.
- Environment variables live in `.env.local`, which is never committed: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (server only), `SUPABASE_DB_URL` (used only to apply migrations) and `SITE_PASSPHRASE`. Do not open `.env.local` itself.
- Do not connect the Supabase MCP server. Use the CLI and local files.

## What you can do

- After every UI change, run the dev server, take screenshots with the `playwright-skill` (headless, saved in `screenshots/`), look at them, compare them with the spec and the design brief, and fix what is wrong before moving on.
- Browser testing uses the `playwright-skill`. Its one-time setup is `npm run setup` inside its folder.
- Third-party skills are pinned and recorded in `.claude/skills/SOURCES.md`. Do not update or add one without reviewing it first.

## Failure log

When the same mistake happens twice, or a correction has to be repeated, add a rule here with the date.

- (empty)

## Way of working

You coordinate a small team of role agents in `.claude/agents/`: `analyst`, `designer`, `builder`, `tester` and `reviewer`. You orchestrate. You do not write the feature code yourself.

For each piece of work, in this order:

1. **analyst:** a brief with the applicable spec rules, field keys and edge cases, plus any open points.
2. **designer:** for anything with a screen or flow, a design note under `docs/design/`.
3. **builder:** implements from the brief and the note, and returns a handoff.
4. **tester:** derives its own cases from the spec, runs the checks and the browser walkthrough, and reports.
5. **reviewer:** reviews the change with fresh eyes. Give it only the diff location and the names of the spec files, never your reasoning.
6. Fix what the tester and reviewer found by sending it back to the builder, then repeat steps 4 and 5 until both are clean.
7. Commit.

Spec changes go through the analyst only, and follow the rules in the section above. Pass each role what it needs and no more. Roles do not see each other's reasoning, only the handoffs you give them.
