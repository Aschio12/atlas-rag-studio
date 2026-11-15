# Studio design direction

Derived from three reference mockups (a workspace dashboard, a glass chat landing, a workspace and agents hub). They were inspiration, not a template: the layout, the palette values, the logo and the components here are our own.

## What was taken

- **The shell** (dashboard mockup): a dark sidebar that collapses to an icon rail, around a light canvas; a plan badge on the user card; a light/dark switch. Here it is the same dark shell in both themes.
- **Hero surfaces** (chat mockup): soft lavender gradients, frosted glass and a glossy orb, used for the template banner, the sign-in screen and the design page; kept off the working screens so reading stays easy.
- **The hub** (workspace mockup): four tab tiles and a list of projects with a date and tag chips.

## Tokens (`src/app/globals.css`)

Every colour is a CSS variable with a light and a dark value; components never use a literal colour. Violet marks what is active and links, lime is for the one primary action on a surface, status colours come in a strong and a soft pair. A test reads the stylesheet and checks that every text-on-ground pair meets WCAG AA (4.5:1; 3:1 for placeholders and focus rings) in both themes.

## Rules we follow

- Accessible first: roles and names before looks; every control reachable and operable by keyboard; Radix for dialogs, tabs and menus; motion off for people who ask.
- One state vocabulary: a skeleton while loading (announced once), an empty state that says what the place is for, an error state that says what happened and offers a retry.
- Honest placeholders: where the engine cannot do something yet (scheduled automations), the screen says so instead of pretending.
- No text that sounds like marketing: short sentences, plain verbs.

## Still to come (Phase 8)

Chat with streaming answers and clickable citations, and the Retrieval Inspector (dense, sparse, fused and reranked scores) with an agent step timeline.
