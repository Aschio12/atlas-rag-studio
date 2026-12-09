# Atlas Studio 

The web UI for [Atlas](https://github.com/Aschio12/atlas-rag-engine): sign in, pick a workspace, see your projects (collections of documents), drop files in, watch them being processed, ask questions and read the sources, look inside a retrieval, explore the knowledge graph, and keep an eye on agents, teams and background tasks.

[![CI](https://github.com/Aschio12/atlas-rag-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/Aschio12/atlas-rag-studio/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Aschio12/atlas-rag-studio)](https://github.com/Aschio12/atlas-rag-studio/releases)

| | |
|---|---|
| ![A cited answer in the chat](docs/images/chat.png) | ![The retrieval inspector](docs/images/inspector.png) |
| **Chat.** Streamed answers; every number is a source you can open at the exact passage. | **Inspector.** What each search stage found and how the reranker reordered it; run it again with other settings. |
| ![A project's documents](docs/images/project.png) | ![The knowledge graph](docs/images/graph.png) |
| **Projects.** Drop files in and watch each one being parsed, chunked and indexed. | **Knowledge graph.** Entities and relations found in the documents, and where each is mentioned. |

<sub>Screenshots use the engine's stand-in models, so answers are copied from the best passage.</sub>

Also in the app: an agent builder with a test chat, templates with sample data, a visual team
builder, automations, workspace memory, a usage page, and API keys and a chat widget for
developers. It is built with Next.js 16, React 19, TypeScript, Tailwind CSS 4 and TanStack Query,
with an API client typed from the engine's OpenAPI description.

## Run it

The quickest way is the engine's `docker compose up`, which starts Studio too, with sample data
([quickstart](https://github.com/Aschio12/atlas-rag-engine#quickstart)). The container image is
`ghcr.io/aschio12/atlas-rag-studio`; it reads these when it starts:

| Variable | Meaning |
|---|---|
| `ATLAS_API_URL` | the engine's address, as the browser reaches it |
| `ATLAS_DEMO_EMAIL`, `ATLAS_DEMO_PASSWORD` | optional: a public demo account to offer on the sign-in page |

To work on Studio itself:

```bash
npm install
cp .env.example .env.local        # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                       # http://localhost:3000
```

The engine must be running and must allow this origin: in development it already allows `http://localhost:3000`; elsewhere set `CORS_ORIGINS` on the engine. Against an engine without sample data, register on the sign-in screen, create a workspace and add documents (or run `atlas demo seed` on the engine).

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
   [workspaceId]/chat           the chat (the conversation is in ?c=)
   [workspaceId]/agents/        the agent builder; runs/ is a run's transcript, memory the remembered facts
   [workspaceId]/agents/        the agent builder (new, or one agent)
   [workspaceId]/runs/, memory  a run's transcript; the facts the assistant is told
   [workspaceId]/projects/      the workspace page (tabs) and each project (documents, knowledge graph)
   [workspaceId]/tasks, calendar
src/app/design/                 the design system page (/design), public
src/components/ui/              buttons, fields, cards, dialog, tabs, menus, toasts, states
src/components/shell/           sidebar and rail, breadcrumbs, user card, app shell
src/components/chat/            messages, citations, the document viewer, inspector, agent timeline, feedback
src/components/graph/           the knowledge graph view
src/components/{agents,teams,automations,memory,imports}/   the Phase 9 screens (most are tabs of the workspace page)
src/components/{home,workspace,tasks,auth}/   the screens (workspace also holds the upload and the document preview)
src/lib/api/                    typed client, errors, token, query hooks
src/lib/sse.ts                  server-sent events over fetch (the hook is beside it)
src/lib/markdown.ts             the answer renderer's parser: plain data out, never HTML
src/lib/chat-stream.ts          an answer's events folded into one state; use-chat.ts drives it
src/lib/{inspector,timeline,graph,segments,jobs}.ts   the pure logic behind each screen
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

## Usage and developers (Phase 10)

- **Usage** shows documents, storage and today's questions against the engine's limits, daily counts (with every number in a table), and documents whose processing failed for good, to retry or discard. Days are in UTC.
- **Developers** (admins) creates API keys, shows the commands to connect an MCP client, and registers websites for the chat widget with the `<script>` snippet to paste. A widget can only use an agent that is limited to certain projects.
- The widget itself is served by the engine, not by Studio.

## Accessibility and themes

Light and dark themes (and "follow my system") are set before first paint, so there is no flash. Every text colour pair is checked for WCAG AA contrast in both themes by a test that reads the real CSS (`src/lib/contrast.test.ts`). Dialogs, tabs and menus are Radix primitives (focus trapping, arrow keys, Escape); controls are given accessible names; motion is switched off for people who ask for less of it. Not done: an automated audit in a real browser, and screen-reader testing by a person.

## Limits to know about

- **Never looked at in a browser, and never run against a live engine.** The tests run in jsdom (rendering, behaviour, roles and names, not layout or pixels) against a mocked `fetch`; `next build` type-checks and compiles every route, and the production server was started and its pages fetched. The request and response shapes come from the engine's own OpenAPI, so a mismatch is a compile error, and the engine's CORS and upload behaviour are tested on its side. Still, nobody has clicked through this on a screen: expect to adjust spacing and fix small things.
- In jsdom a file upload cannot be inspected as multipart (its `FormData` does not travel through Node's `Request`); the form body is tested on its own.
- **Phase 9 details worth knowing.**
  - The agent test chat sends the form as it is (saved or not) to the stateless answer endpoint, so nothing is stored and there is no feedback button there. The main chat page does not have an agent picker yet; agents are tried in the builder and used by automations and the API.
  - Saving a team from the visual builder rewrites its YAML, so comments typed in YAML are lost.
  - Only workspace admins can create or change automations. A webhook secret is shown once. A stored webhook address is never sent back; leave the field empty to keep it.
  - Email needs SMTP settings on the engine and only goes to workspace members. No real email or Slack message has been sent while building this.
- **Phase 8 details worth knowing.**
  - Answers are rendered by an in-house Markdown parser into React elements; there is no `innerHTML`, a link is followed only if it is http, https or mailto, and a test feeds it `<script>` and `javascript:` links. It supports what models write (headings, lists, tables, quotes, fenced code, bold, italic, links), not all of CommonMark. Code is not syntax-highlighted.
  - A stopped answer is not saved: the engine stores a turn only when it finishes, so Stop keeps the words on screen but they are gone after a reload (the screen says so).
  - The engine has no endpoint that suggests questions, so the starter chips are made in the browser from your project names, and follow-ups under an answer are the engine's own `related` questions.
  - The inspector's "try other settings" re-runs the search with `record: false`, so nothing is saved. A follow-up's earlier turns are not sent, so a rewritten query can differ from the original; the panel says so.
  - A saved answer's agent steps and retrieval trace are fetched only when you ask (they are large).
  - The knowledge graph is built up as you click: the engine returns a project's best-connected entities and, for one entity at a time, its relations and passages. It is capped at 250 nodes on screen and is not an overview of a very large graph.
  - Upload progress comes from the job's event stream, so it shows the engine's stages (reading, splitting, embedding, indexing). A browser cannot report how many bytes of an upload have been sent, so that first step is a spinner.
  - "Report a bad answer" sets a thumbs-down (that is what puts it in the engine's review queue) and can add a test question to a golden set, unreviewed. It creates a set called "Reported answers" if there is none.
- Accessibility: contrast and semantics are tested; no automated audit in a real browser and no screen-reader testing by a person.

## License
MIT
