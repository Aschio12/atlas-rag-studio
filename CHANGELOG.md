# Changelog

## Unreleased

### Phase 12: showcase

- 12.1 README opens with screenshots of the chat, inspector, projects and knowledge graph.

## 0.11.0 - 2026-12-10

The first release: the web app for Atlas (Phases 7 to 10), now shipped as a container.

### Phase 11: packaging

- 11.1 The sign-in page offers a demo account when the server provides one.
- 11.5 Container image that takes the engine address when it starts (`ATLAS_API_URL`), published to GHCR with a GitHub Release on each version tag.

## Phase 10: platform hardening

- 10.7 Developers page: API keys (shown once) with the commands to connect an MCP client.
- 10.6 Developers page: websites allowed to embed the chat, their snippet and a preview.
- 10.5 Failed processing can be listed, retried and discarded from the usage page.
- 10.3 CI fails on high severity vulnerabilities in shipped dependencies; lint toolchain updated.
- 10.2 Usage page: quota meters, daily questions, searches and uploads.

## Phase 9: agents, teams and automations

- 9.6 Import hub: every connector in the workspace with its status, a new-connector form (website or GitHub), sync now, disconnect and the last sync's log with failures first.
- 9.5 Memory page: add, edit, switch off and delete the facts the assistant is told.
- 9.4 Automations: schedule (friendly presets or cron), new document or webhook triggers; ask an agent, send its answer to Slack, a webhook or email, or refresh a connector; history, run now, and a one-time webhook secret. The calendar shows what is coming up.
- 9.3 Visual team builder (roles and handoffs, YAML preview), run a team on a task and read its transcript and report.
- 9.2 Template gallery: five ready-made agents with sample data in one click.
- 9.1 Agent builder with persona, projects, tools, model and retrieval settings, and a test chat beside the form.

## Phase 8: chat and the retrieval inspector

- 8.8 Upload: a progress bar per file from the job's event stream (stage in words, retry, a preview once ready); a document preview with the parsed text (pages, headings, warnings) and a paged chunk browser (kind filter, enrichment, "show in text").
- 8.7 Feedback: thumbs, and "report a bad answer" into the review queue, optionally as an unreviewed test question for a golden set.
- 8.6 Answer quality chips: confidence, faithfulness check, time and cost, each saying what it means on hover or focus.
- 8.5 Knowledge graph: an interactive graph of a project's entities (a tab on the project page), with an entity list, type filter, pan and zoom, and the passages that mention the selected entity.
- 8.4 Agent timeline: the steps of an agent answer as they arrive (or from the saved run), with time, tokens per step and expandable details.
- 8.3 Retrieval inspector: the funnel from each search through fusion and reranking to what was kept, a score bar per passage, and a panel to run the same search again with other settings and compare.
- 8.2 Citations: numbered chips in the answer with a hover preview; a click opens the document with the cited span marked and the exact passage highlighted.
- 8.1 Chat: conversations, streaming answers, Markdown and code blocks, starter and follow-up chips, a composer with send and stop, mode and project choice.

## Phase 7: the Studio foundation

- 7.7 Loading skeletons, empty states, error states with retry, an error boundary, a 404 page, an offline banner and a skip-to-content link on every page.
- 7.6 Workspace page: My agents, AI teams, Automations and Import tabs; project rows with date and tag chips; a project page with documents, progress, retry and delete.
- 7.5 Workspace home: project cards with file counts, template search, activity feed; plus Tasks and Calendar pages.
- 7.4 Sign in, register, workspace switcher and first-run screen.
- 7.3 Typed API client generated from the engine's OpenAPI, TanStack Query hooks, server-sent events over fetch.
- 7.2 App shell: collapsible sidebar and icon rail, drawer on small screens, breadcrumbs, user card with plan badge.
- 7.1 Design system: light and dark tokens, components, and a /design page; contrast of every text pair checked in tests.
