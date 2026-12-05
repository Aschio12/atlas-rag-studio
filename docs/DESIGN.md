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

## The chat (Phase 8)

- **Sources are the point.** Every claim carries a numbered chip; hovering shows where it points, clicking opens the document with that passage highlighted. A chip for a source the engine does not know is plain text, never a dead button.
- **Say what the number means.** Quality chips are words with a colour, never a colour alone, and each explains itself (confidence reasons, how many sentences lack a citation, where the time went).
- **Bars are honest.** Scores from different stages are on different scales, so a bar is drawn against the best score of its own stage. The inspector never compares a cosine score with a BM25 score.
- **Nothing the model writes becomes markup.** Answers are parsed into data and rendered as elements.
- **A way in without a pointer.** The graph has an entity list that does everything the picture does; nodes are buttons you can tab to.
- **Don't pretend.** A stopped answer says it was not saved; a lost live feed says the list below still updates; an answer saved without a trace says so.

## Agents and automations (Phase 9)

- **Test beside the form.** The builder's chat uses what is on screen now, so a change can be tried before it is saved.
- **Draw the handoffs.** A team is shown in the order work moves through it, with the critic's loop back drawn where it happens.
- **Say it in words.** Every automation reads as a sentence: when it runs, then what it does.
- **Secrets are one way.** A webhook secret appears once; a stored address shows only its host.

## Usage and developers (Phase 10)

- **A limit is a meter and a sentence.** Close or full is written next to an icon, not shown by colour alone.
- **One chart, one thing.** Questions, searches and uploads each get their own small chart on one colour; the table has every number.
- **Secrets appear once.** A new key is shown with the command that uses it, then never again.
