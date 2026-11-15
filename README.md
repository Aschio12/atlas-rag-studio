# Atlas Studio

The web UI for [Atlas](https://github.com/Aschio12/atlas-rag-engine): sign in, pick a workspace, see your projects (collections of documents), drop files in, watch them being processed, and keep an eye on agents, teams and background tasks.

> **Status:** Phase 7 (the foundation) is built: design system, app shell, typed API client, sign-in, workspace home, workspace and project pages, tasks, calendar, and loading/empty/error states. The chat with citations (Phase 8) and the retrieval inspector come next; the sidebar and pages are laid out for them.

## Run it

```bash
npm install
cp .env.example .env.local        # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                       # http://localhost:3000
```

The engine must be running and must allow this origin: in development it already allows `http://localhost:3000`; elsewhere set `CORS_ORIGINS` on the engine. There is no demo data: register on the sign-in screen, create a workspace, and add documents.

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js. `build` caps Node's memory at 1 GB (small machines). |
| `npm test` | Vitest and Testing Library (jsdom). No browser or server needed. |
| `npm run lint` / `typecheck` | ESLint (Next's rules) and `tsc --noEmit`. |
| `npm run api:types` | Regenerate `src/lib/api/schema.d.ts` from `openapi.json` (below). |

## What is where

```
src/app/(auth)/                 sign in and register
src/app/(app)/w/                the signed-in app
   [workspaceId]/               home: project cards, templates, activity
   [workspaceId]/projects/      the workspace page (tabs) and each project
   [workspaceId]/tasks, calendar
src/app/design/                 the design system page (/design), public
src/components/ui/              buttons, fields, cards, dialog, tabs, menus, toasts, states
src/components/shell/           sidebar and rail, breadcrumbs, user card, app shell
src/components/{home,workspace,tasks,auth}/   the screens
src/lib/api/                    typed client, errors, token, query hooks
src/lib/sse.ts                  server-sent events over fetch (the hook is beside it)
docs/DESIGN.md                  the design direction
```

## The API client

`openapi.json` is the engine's OpenAPI document, committed; `npm run api:types` turns it into TypeScript types, and `openapi-fetch` gives a client where a wrong path, parameter or body is a compile error. To refresh after the engine changes:

```bash
# in atlas-rag-engine, with its dependencies installed
python -c "import json; from app.main import app; print(json.dumps(app.openapi(), indent=2))" > ../atlas-rag-studio/openapi.json
# in atlas-rag-studio
npm run api:types
```

Every failure becomes an `ApiError` (RFC 9457 problem documents from the engine, or a network error), and `describe(error)` turns it into a sentence for a person. Streams (answers, runs, ingestion jobs) use `streamEvents`/`useEventStream`: `EventSource` cannot send the Authorization header or a POST body the engine needs, so events are read from a `fetch` stream.

## Sign-in and the token

The engine issues a short-lived bearer token. Studio keeps it in `localStorage` so a reload does not sign you out. Any script on the page can read localStorage; the UI loads no third-party scripts, and the move to an httpOnly cookie would be a change in `src/lib/api/token.ts` and the engine's auth, not in the pages. A 401 from the engine clears the token and sends you to sign in again.

## Accessibility and themes

Light and dark themes (and "follow my system") are set before first paint, so there is no flash. Every text colour pair is checked for WCAG AA contrast in both themes by a test that reads the real CSS (`src/lib/contrast.test.ts`). Dialogs, tabs and menus are Radix primitives (focus trapping, arrow keys, Escape); controls are given accessible names; motion is switched off for people who ask for less of it. Not done: an automated audit in a real browser, and screen-reader testing by a person.

## Limits to know about

- **Never looked at in a browser, and never run against a live engine.** The tests run in jsdom (rendering, behaviour, roles and names, not layout or pixels) against a mocked `fetch`; `next build` type-checks and compiles every route, and the production server was started and its pages fetched. The request and response shapes come from the engine's own OpenAPI, so a mismatch is a compile error, and the engine's CORS and upload behaviour are tested on its side. Still, nobody has clicked through this on a screen: expect to adjust spacing and fix small things.
- In jsdom a file upload cannot be inspected as multipart (its `FormData` does not travel through Node's `Request`); the form body is tested on its own.
- Calendar and Automations are honest about the engine: it has no scheduler until a later phase, so Calendar records the past and Automations explains instead of pretending.
- Phase 8 (chat, citations, the retrieval inspector) is not here. "My agents" lists runs started elsewhere (the API); asking questions from Studio comes with the chat.
- Accessibility: contrast and semantics are tested; no automated audit in a real browser and no screen-reader testing by a person.

## License
MIT
