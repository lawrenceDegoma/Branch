# Architecture decisions and milestone log

Implementation notes for Branch. Product behavior is defined in [PRD.md](../PRD.md); engineering
conventions in [CLAUDE.md](../CLAUDE.md). This file records how those were applied and why.

## Approved Phase 1 decisions (2026-11-03)

| Topic                     | Decision                                                                                                                                                                                                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Curated roadmaps          | Seed ~25 well-known problems (slug, title, difficulty only; no problem text) and a clearly labeled sample roadmap. Build a validated JSON importer. Draft NeetCode 150 / Blind 75 / Grind 75 from public sources with citations for owner review before anything is marked curated. |
| Authentication            | Better Auth email + password (no verification or reset emails in Phase 1) plus optional GitHub OAuth when configured. Email sending sits behind an adapter that logs to the console until a provider is chosen.                                                                     |
| Group progress visibility | Members see each other's status on the group's **assigned** problems only. Completions outside the plan and any review or weakness data stay private.                                                                                                                               |
| User-added problems       | Users may add a problem by LeetCode URL; the slug is deduplicated, title and difficulty are user-entered, and the record is marked `source: USER`.                                                                                                                                  |
| Admin model               | Exactly one admin per group, enforced by a partial unique index; transfer is a single transaction.                                                                                                                                                                                  |
| Invites                   | Link-based (no email). Tokens are stored hashed, with expiry, optional use limit, and revocation.                                                                                                                                                                                   |
| Calendar                  | Weeks are computed from the plan's start date and IANA timezone at request time; no scheduler. Week starts Monday by default.                                                                                                                                                       |
| Navigation                | The Review tab stays hidden until Phase 4; Phase 1 Home shows this week, backlog, and progress (the feed arrives in Phase 2).                                                                                                                                                       |
| 21st.dev                  | No API key or MCP. Used only as visual reference; components are built on shadcn/ui and Branch tokens.                                                                                                                                                                              |
| Repository                | Docs live at the root. Commit at the end of each milestone and push `main` to GitHub.                                                                                                                                                                                               |

## Dependency choices

| Choice                   | Reason                                                                                                                                                                                                                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript 6.0, not 7.0  | `typescript-eslint` supports TypeScript `<6.1`.                                                                                                                                                                                                                                                                           |
| Prisma 7.10, not 8.0     | npm's `latest` tag points at an 8.0 release candidate, and Better Auth supports Prisma `^5–^7`.                                                                                                                                                                                                                           |
| ESLint 9.39              | `eslint-config-next` depends on React, a11y, and import plugins that support ESLint `<=9`. ESLint 9 is marked deprecated upstream; upgrade once those plugins support 10.                                                                                                                                                 |
| No `vite-tsconfig-paths` | Vite 8 (via Vitest 5) resolves tsconfig paths natively.                                                                                                                                                                                                                                                                   |
| Single root `.env`       | Loaded with Node's `process.loadEnvFile` in the Next, Prisma, and Playwright configs. Variables already set in the environment take precedence, which is how E2E runs point the app at `TEST_DATABASE_URL`. (`@next/env`'s `loadEnvConfig` caches its first call, so it cannot load the root file from `next.config.ts`.) |

## Design tooling: taste skill

The `design-taste-frontend` skill ([Leonxlnx/taste-skill](https://github.com/leonxlnx/taste-skill))
is installed in `.claude/skills/`, copied and pinned in `skills-lock.json`.

The installer's security scan rated it Critical (Gen Agent Trust Hub) and Medium (Snyk); Socket
reported no alerts. A review on 2026-11-03 found:

- The "malware" flag is on `library/sites.json`, a plain JSON list of 202 design-gallery sites with
  no executable content. Two of its URLs appear on threat blocklists; no script fetches them.
- `scripts/lib/cdp.mjs` spawns headless Chrome for screenshots.
- `scripts/assets.mjs` fetches metadata from public image archives (indirect prompt-injection risk).

How Branch uses it: only its app-screen guidance plus `lint.mjs` and `inspect.mjs --app`, pointed
at our own localhost. `assets.mjs` is not run, its gallery links are not followed, and its
GSAP/Lenis CDN recommendations are not adopted. Where its landing-page rules (heavy motion, imagery
floors) conflict with the PRD's restraint, the PRD wins.

## Design system

Tokens live in `apps/web/src/app/globals.css`. Branch's semantic names (`ground`, `surface`,
`raised`, `line`, `control`, `ink`, `ink-muted`, `ink-faint`, `brand`, status pairs) are the
source of truth; shadcn/ui's variable contract (`--background`, `--primary`, ...) is mapped onto
them so generated components stay compatible. Components use the Base UI primitives (shadcn
`base-nova`).

The taste skill dealt the `true-black-flat` app style (seed 518019275, kind `community`, dark),
applied with Branch's brand palette kept:

| Rule                   | Application                                                                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Elevation by lightness | Ground `#17191D` → surface `#1E2125` → raised `#262A30`. Dark cards have no border or shadow; only floating layers get `--shadow-float`.                 |
| Colour on data only    | Orange (`#FF683B` dark, `#D9480F` light) marks progress data, the logo, and the focus ring. It never fills buttons, tabs, or navigation.                 |
| Inverted primary       | The one primary action per screen is an inverted pill (light on dark, near-black on light).                                                              |
| Navigation             | Dark: the active label brightens. Light: a neutral grey pill.                                                                                            |
| Type                   | Geist, one family (400/500/600). Body 14px, titles 24px/600, tabular figures via the `tabular` utility. Geist Mono is added with code blocks in Phase 2. |
| Radius                 | Cards 16px, nested panels and inputs 10px, controls full pills.                                                                                          |

Deviations from the sheet, with reasons:

- **Charcoal, not true black.** The PRD fixes a charcoal canvas; it is a cool near-black, which the
  sheet allows as "a ground with the product's temperature".
- **Geist, not the dealt Inter.** The product brief names Vercel's typography as a reference.
- **Shell redrawn to the "open plane" (no 64px top bar with a scope switcher).** Branch's Home is a
  union of all the viewer's groups (PRD §4), so a global group switcher would wrongly scope the
  whole app. Desktop uses a labelled sidebar and the PRD's right rail; mobile uses a compact header
  and a bottom bar.
- **Planned signature element (M7):** a git-style branch graph, with the group's calendar as the
  main line and each member's progress branching ahead of or behind it.

Contrast was computed for every text and data colour against every surface in its theme: all text
is at least 4.5:1, control outlines at least 3:1 (WCAG 1.4.11), and the light-mode orange 3:1 as a
graphic. Re-check after changing any token.

## Authentication and profiles

- **Better Auth owns** `user`, `session`, `account`, `verification`, and `rateLimit` (generated with
  `npx auth@1.7.15 generate`). **Branch owns** `profile` (username, bio, timezone, appearance), so
  domain data never depends on the auth vendor's tables.
- **Authorization root:** `requireViewer()` validates the session against the database and requires
  a profile; every app page and server action starts there. User IDs are never accepted from the
  client.
- **Proxy is optimistic only.** `src/proxy.ts` redirects requests with no session cookie to
  `/sign-in?next=...` and forwards the path so server code can return users after sign-in. Return
  paths pass through `safeNextPath()` to prevent open redirects.
- **Usernames** are stored lowercase, so uniqueness is case-insensitive; the format and bio length
  are also database CHECK constraints.
- **Rate limiting** uses Better Auth's database storage (5 attempts per minute on sign-in, sign-up,
  and password change), enabled in production.
- **Appearance** is saved to the profile and applied on other devices after sign-in.
- **Password change** revokes other sessions and confirms via a URL parameter, because the rotated
  session cookie re-renders the page and would discard client-side form state.

## Domain schema

- **IDs:** domain tables use UUIDv7 (`@default(uuid(7))`, time-ordered for index locality); auth
  tables keep Better Auth's text IDs.
- **Canonical problems** are independent of roadmaps and store identifiers and metadata only
  (LeetCode slug, title, difficulty, pattern tags); the URL is derived from the slug.
- **Roadmaps** have versions. A version is a draft (at most one per roadmap) or published.
  Published versions are immutable, enforced by triggers on sections and items and on the version
  row itself. Groups attach to a published version, so editing a roadmap never rewrites a group's
  plan.
- **Plans:** week _n_ runs from `startDate + 7(n−1)` days in the group's timezone, so there is no
  separate week-start setting that could disagree with the start date (the UI will suggest the
  next Monday). Timezone lives on the group, as the PRD recommends. At most one active plan per
  group; replacing a plan archives the old one.
- **Weekly assignments** carry the plan's version ID and reference both the plan and the roadmap
  item by composite foreign keys, so a plan can only schedule items from its own version.
- **Completions:** one row per user and problem (unique), shared by every group and roadmap. The
  external submission ID belongs to the `Submission` table that arrives with the extension in
  Phase 3.
- **Deletion:** removing a user cascades their memberships, profile, and completions, and nulls
  authorship fields; a roadmap version used by any plan cannot be deleted.

## Groups and invites

- **Privacy:** non-members get a 404 (with a real 404 status) for group pages, settings, and every
  group action; members get a 404 for admin-only pages and a clear "only the admin" message for
  admin-only actions. Malformed IDs are treated as not found.
- **Loading boundaries:** a route-level `loading.tsx` makes Next stream with status 200 before the
  page can call `notFound()`, so only `home/` has one. Pages that can 404 render fully first.
- **Invites:** 256-bit random tokens, stored only as SHA-256 hashes, so a link is shown once when
  created (copy it then). Expiry of 1, 7, or 30 days; optional use limit of 1, 5, 10, or 25; can be
  turned off. Joining is idempotent for existing members, and claiming a use is a single
  conditional update, so a limited link cannot be over-used by concurrent joins. Admins can create
  at most 20 links per group per hour. Invite pages are `noindex`.
- **Admin role:** transfer demotes the current admin and promotes the target in one transaction,
  re-checking the role inside it, so concurrent transfers still leave exactly one admin. The admin
  cannot leave or be removed; they transfer first, or delete the group if they are the only
  member.
- **Audit:** group creation and updates, joins, leaves, removals, admin transfers, and invite
  creation and revocation are recorded and shown to the admin as "Admin activity". Deleting a group
  removes its audit trail with it, so deletion is also written to the server log.

## Roadmaps

- **Who sees what:** curated roadmaps are visible to every signed-in user. A custom roadmap is
  visible to its owner, to members of any group whose plan uses one of its versions, and to anyone
  signed in who holds its share link (through the share URL only). Everyone else gets a 404.
  Drafts are visible only to the owner.
- **Editing model:** a roadmap has at most one draft. "Edit" copies the latest published version
  into a draft; saving replaces the draft's content in one transaction; publishing validates it
  (at least one section, no empty sections, no duplicate problems, at most 50 sections and 500
  problems) and freezes it as the next version. Groups keep the version they attached to.
- **Editor accessibility:** reordering uses "move up / move down" buttons rather than
  drag-and-drop, so it works by keyboard and screen reader. Add buttons keep their visible word at
  the start of the accessible name (WCAG 2.5.3).
- **Adding problems by link:** only `leetcode.com` / `leetcode.cn` `/problems/<slug>` URLs (or a
  bare slug) are accepted. Unknown problems are added to the shared catalog as `source: USER` with
  the title and difficulty the user enters; at most 50 per person per day.
- **Sharing:** link sharing uses a 192-bit random token shown in the roadmap's settings; turning it
  off invalidates the link. Share pages require sign-in and are `noindex`.
- **Deletion:** a roadmap can be deleted only while no group's plan uses any of its versions.

## Curated lists

Approved by the owner on 2026-11-03, with these decisions:

- **Patterns 150 and Essentials 75**, not "NeetCode 150" and "Blind 75": other parties' list names
  are kept out of titles and descriptions to avoid legal risk (a data test enforces this). The MIT
  license's attribution requirement is met by each roadmap's "Source" link to the pinned file and
  the notices in `packages/database/prisma/data/SOURCES.md`.
- **Essentials 75 is the version most people practise from**: NeetCode's rendition of the original
  forum list (which has no license). Every problem is also in Patterns 150 (tested).
- **LeetCode's official titles.** 27 NeetCode titles were re-cased to LeetCode's (cross-checked
  against an MIT-licensed LeetCode index, pinned); difficulties follow NeetCode's data, which
  reflects LeetCode's current ratings. No existing seed title changed.
- **Premium problems** (7) show a "Premium" label and a "Free version" link to the free equivalent
  recorded in the source data (LintCode). New columns `problem.premium` and
  `problem.freeAlternativeUrl`, with a CHECK allowing only NULL or an https URL of at most 300
  characters. The owner spot-checked the links.
- The 150-problem catalog replaces the 31-problem seed catalog (a superset), so one file is the
  record for every problem's title, difficulty, and tags.
- **Grind 75 is out of scope** (owner decision): there is no openly licensed, machine-readable
  source, and scraping its site would not be appropriate.

## Plans and weekly schedules

- **Calendar dates, not instants.** A plan stores a start date (`DATE`); the group stores an IANA
  timezone. Today is the calendar date in that timezone, and week n runs from
  `startDate + 7(n−1)` to six days later. Because the arithmetic is on dates, daylight saving
  changes (23- or 25-hour days) never move a boundary; tests cover both US transitions,
  half-hour offsets, and the date line. Weeks advance by computation; there is no scheduler.
- **Any start day.** The start date need not be a Monday (week boundaries follow it); the UI
  suggests the next Monday in the group's timezone. Start dates must be within a year of today.
- **Pacing** is stored on the plan (N problems a week, or one section a week) so "switch to the
  newer version" can regenerate the schedule the same way. Generation is a pure function in
  `@branch/shared/schedule`, used by both the app and the seed.
- **One active plan.** Choosing or switching a roadmap archives the current plan in the same
  transaction and records `PLAN_CHANGED`; concurrent replacements leave exactly one active plan.
  Completions belong to people and problems, so members keep all progress.
- **Admin adjustments:** move any problem to another week (1–104), change the start date, switch
  to a newer published version (manual moves reset, with a warning), or end the plan. Moving uses
  an explicit button, not a select that acts on change (WCAG 3.2.2).
- **Eligible roadmaps:** curated, the admin's own, and ones the admin's groups already use;
  published versions only.

## Progress and Home

- **One completion per person and problem**, enforced by the unique `(userId, problemId)` index.
  Marking a problem solved is `INSERT … ON CONFLICT DO NOTHING`, so retries, double clicks, and
  racing tabs leave one row; the service reports whether the request changed anything (the hook
  Phase 2 needs to avoid duplicate celebrations). Unmarking deletes it. Source is `MANUAL` until
  the extension arrives.
- **Progress is derived, never stored.** Every view matches the person's completions against the
  problems it contains, so solving once updates every group, plan, and roadmap together, and
  changing or ending a plan cannot lose progress.
- **Backlog and ahead** (pure functions in `modules/progress/standing.ts`): backlog is unsolved
  problems from weeks before the current one and is only ever cleared by solving; ahead is solved
  problems from later weeks. Both are computed on the group's calendar, so they move at local
  midnight like the weeks do.
- **What members see of each other:** only completions of problems assigned in the group's active
  plan (the approved "assigned only" rule). The query is restricted to those problems, so nothing
  else can leak through the page. Members are listed viewer first, then by join order, never
  ranked; the graph labels state counts ("1 in backlog", "1 ahead") rather than verdicts.
- **Branch graph** (the signature element planned in M1): the group's calendar is the main line,
  the current week a shaded column, and each member a branch whose length is their solved count
  mapped onto the weekly allotments. Drawn in HTML and CSS (percentages on a shared track, rounded
  borders for the elbows) so lines stay crisp at any width; it is decorative, and each row's text
  carries the same information for screen readers. Only the viewer's branch is orange.
- **Home** (Phase 1, before the feed): this week per group with checkboxes, next week behind a
  disclosure for working ahead, the backlog by group, groups still waiting for a roadmap, and the
  "Your week" summary as the right rail (a compact card first on narrow screens). Summary counts
  are per problem, so one shared by two groups counts once; "solved this week" uses the viewer's
  own timezone.
- **The toggle** is a button with `aria-pressed`, flipped optimistically; if saving fails, React
  drops the optimistic value and the reason is shown next to it. Saving revalidates the whole
  app layout, since one completion appears on many pages.

## Social feed (Phase 2)

Phase 2 plan approved 2026-11-04, with the owner's decisions:

- **Milestones:** M9 feed and text posts; M10 code highlighting and spoilers; M11 automatic posts;
  M12 reactions and comments; M14 privacy journeys and docs. **M13 (images) was dropped** by the
  owner on 2026-11-04 (first deferred, then judged unnecessary), and PRD scenario 4 no longer
  includes an image.
- **Automatic posts:** off by default; a "Share my solves" setting. When on, a solve posts only to
  groups whose plan assigns the problem. Any single post can be hidden.
- **Reactions:** a fixed set of four (kudos, impressive, helpful, same here).
- **Home:** the feed is the centre column; the rail holds "Your week", this week's problems, and
  the backlog. On narrow screens the summary comes first with a link to this week's problems,
  then the feed, then the lists.

Feed rules:

- Every post belongs to exactly one group (no cross-posting). A feed is the union of the viewer's
  memberships; a single-group feed for a group the viewer isn't in is a 404, and a foreign
  `?group=` on Home falls back to all of the viewer's groups.
- Post IDs are UUIDv7, so the feed orders and pages by ID (`?before=<id>`), 20 per page, with an
  "Older posts" link rather than infinite scroll: server-rendered and works without JavaScript.
- Markdown via `react-markdown` + `remark-gfm`: raw HTML is never rendered, unsafe URL schemes are
  dropped, Markdown images are disallowed (tracking pixels; uploads are deferred), headings render
  as bold text, links open in a new tab with `noopener noreferrer nofollow ugc`.
- The author edits (marked "edited"); the author or the group admin deletes. An admin removing
  someone else's post is recorded in the group's audit log (`POST_REMOVED`). Deletion is a hard
  delete. Posts stay when their author leaves the group.
- Posting is limited to 5 posts a minute per person (counted in Postgres, no extra service).
- **Code highlighting** uses `rehype-highlight` (highlight.js grammars, its 37 common languages,
  LeetCode's main ones included) rather than shiki, which the plan named: it runs synchronously
  inside react-markdown and emits classes, not inline colours, so token colours are theme tokens
  (`--code-*` in `globals.css`), each checked at 4.5:1 on the code background in both themes, and
  never orange. Only fences that name a language are highlighted (guessing is unreliable on short
  snippets); unknown languages stay plain (of LeetCode's languages, Scala, Dart, Elixir, Erlang,
  and Racket aren't in the common set; adding a grammar is one import if anyone asks). Its `span`s are the only ones allowed through.
- **Spoilers** are a post-level "Contains spoilers" mark (`post.spoiler`, migration
  `post_spoiler`) that folds every code block behind a native `<details>` disclosure ("Show
  spoiler code"), keeping the question around it readable: solutions are code. It works without
  JavaScript and by keyboard. It is a courtesy, not access control: the code is in the page. Hints
  written as prose aren't folded; per-block or inline spoilers can come later if people want them.
  Comments (M12) reuse the same mark.
- **Automatic posts** (M11) are posts of kind `SOLVE`, `WEEK_DONE`, or `PLAN_DONE` with no body,
  made only when "Share my solves" (`profile.shareSolves`, off by default) is on. A solve posts to
  each group whose _active_ plan assigns the problem, never elsewhere (the same rule as member
  progress). Finishing every problem of the solve's week adds "Finished week N of <roadmap>";
  finishing the whole plan adds "Finished every problem in <roadmap>" instead of a post for its
  last week. They are written by `setCompletion` in the completion's transaction, only when the
  completion actually changed, and partial unique indexes allow each one once per author, so
  repeated or racing solves never post twice (PRD scenario 7).
- **Undo, redo, and hiding:** unmarking a solve sets `withdrawnAt` on every automatic post it made
  true, whatever the sharing setting; marking it again (with sharing on) clears it, so the same
  post returns in its original place rather than celebrating twice. The author can hide an
  automatic post (`hiddenAt`): it is gone for everyone and never posted again. Automatic posts
  can't be edited or deleted (they hold no member-written text; deletion would let them be
  re-created); admins can't remove them. Turning sharing off stops new posts and leaves earlier
  ones until hidden. CHECK constraints fix which columns each kind uses, and a trigger keeps a
  milestone's plan in the post's group (Prisma can't model that composite key on an optional
  relation).
- **Reactions** (M12): the fixed four (👏 Kudos, 🔥 Impressive, 💡 Helpful, 🤝 Same here) as toggle
  buttons on every visible post, written or automatic. Each person holds each kind once per post
  (primary key `(postId, userId, kind)`), so toggling is idempotent and needs no rate limit. The
  feed shows counts and the viewer's own (two queries per page); not who reacted. Buttons flip
  optimistically and revert with a message on failure; pressed ones carry an outline, not only a
  fill. The emoji are `aria-hidden`; the label is the accessible name.
- **Comments** (M12; inline since 2026-11-04) open inside the post's card: the count is a toggle,
  and the feed query loads each post's first 20 top-level comments with their replies (bounded),
  with "See all N comments" linking to the post's own page, `/posts/[id]`, when there are more.
  That page is the permalink and pages long threads (members of its group only; hidden,
  withdrawn, foreign, or malformed IDs are a 404). Two levels: top-level comments oldest first (50 a page, `?after=`),
  each with its replies (up to 100 shown) and a folded "Reply" form at the end of the thread;
  replying to a reply files it in the same thread (a trigger enforces two levels and the same
  post). Markdown and the spoiler mark work as in posts; 1-2000 characters; 10 comments a minute
  per person. The author edits; the author or the group admin deletes (admin removals are audited
  as `COMMENT_REMOVED`). Deleting a comment deletes its replies with it (owner decision,
  2026-11-04, replacing the M12 "Comment deleted." placeholder; the parent foreign key cascades).
  Deleting a post takes its comments and reactions with it.
- **Focus** (M14): nothing a person does leaves keyboard focus on the page body. `SubmitButton` is
  `aria-disabled` while pending and ignores clicks, but is never natively disabled (a disabled
  button drops focus; this applies to every form in the app). Leaving an edit form returns focus
  to Edit, and the editor opens with the caret at the end. Comment and post forms keep focus on
  their button while the fields clear. When an action removes the item holding its button
  (deleting a post or comment, hiding a post), `ConfirmAction`'s `focusAfterRemoval` moves focus
  to the section heading ("Activity", "Comments"), which is focusable for that reason. Deleting or
  hiding a post from its own page returns to the group (`returnTo`, checked by `safeNextPath`),
  since the page would otherwise become a 404.
- The body is 1-5000 characters and not only whitespace (CHECK `body ~ '\S'`; `btrim` alone keeps
  newlines).

## Milestone log

### M0 — Workspace and tooling (complete)

- pnpm workspace: `apps/web` (Next.js 16.4, React 19.3, Tailwind 4.3) and `packages/database`
  (Prisma 7.10 with the `pg` driver adapter).
- Strict TypeScript (`noUncheckedIndexedAccess`, `verbatimModuleSyntax`), ESLint, Prettier.
- Vitest unit tests; Playwright E2E on desktop and mobile viewports against the test database.
- Docker Compose PostgreSQL 18 with separate `branch` and `branch_test` databases.
- Validated server environment, structured JSON logger, `GET /api/health`, baseline security
  headers, `X-Powered-By` disabled.

Verified: `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (4 unit tests),
`pnpm build`, `pnpm test:e2e` (4 tests: title and heading, health endpoint, on desktop and mobile).

### M1 — Design system and app shell (complete)

- Semantic light and dark tokens, the Base UI button restyled to the system, shared skeleton,
  empty, and error states.
- Temporary original branch mark, `branch.` wordmark, SVG favicon, page metadata with the
  `%s · Branch` title template, theme-coloured browser chrome.
- Dark / Light / System appearance (default System, persisted per device with `next-themes`);
  account-level sync arrives with profiles in M2.
- Responsive shell: sidebar on desktop, header and bottom bar below 1024px, skip link, branded
  404 (also used for resources the viewer may not access), loading and error boundaries.
- Reduced motion collapses transitions and animations to 1ms; touch devices get 44px targets.
- Home, Roadmaps, Groups, and Profile currently render only their titles; their content arrives
  in M2–M7. The landing page becomes the sign-in entry point in M2.

Verified: 8 unit tests; 55 E2E tests on desktop and mobile (1 desktop-only test skipped on mobile),
including axe WCAG 2.2 A/AA scans of every route in both themes with no violations; theme default,
override, persistence, and keyboard control; navigation state; skip link; 404; reduced motion.
Taste-skill lint: 0 FAIL. Inspector on `/settings`: 0 FAIL, 2 WARN (empty canvas on a one-section
page, expected until more settings exist).

### M2 — Authentication and profiles (complete)

- Email and password sign-up and sign-in; optional GitHub OAuth when configured; sign-out.
- Onboarding: username (suggested from the name) and timezone (detected from the browser).
- Settings: profile (name, username, bio, timezone), appearance synced to the account, password
  change, sign-out. Profile page with identity, bio, and member-since date.
- Sidebar shows the signed-in person with a stable identity tint.
- Test infrastructure: Vitest `unit` and `integration` projects; integration and E2E runs migrate
  and empty the `_test` database; E2E creates a fresh account per test through Better Auth's API.

Verified: 45 unit tests; 10 integration tests (case-insensitive and concurrent username claims,
CHECK constraints with the application bypassed, transactional rollback, scoped updates); 97 E2E
tests on desktop and mobile, stable across three consecutive runs (sign-up through onboarding,
protected-route round trip, wrong password, duplicate email and username, open-redirect guard,
incomplete account sent to onboarding, profile edit, password change, sign-out, appearance synced
to a second browser, axe scans of every public and signed-in page in both themes). Taste-skill
lint: 0 FAIL.

### M3 — Domain schema and seed data (complete)

- Schema for groups, memberships, invites, audit events, problems and tags, roadmaps with
  versions, sections and items, group plans, weekly assignments, and completions, with the
  invariants above enforced in the database.
- `@branch/shared/catalog`: validated contracts for the problem catalog and roadmap definitions.
- `@branch/database/catalog-import`: idempotent catalog sync, and a curated-roadmap importer that
  publishes changed content as a new version.
- Idempotent dev seed: 31 well-known problems (identifiers and metadata only), a "Starter sample"
  roadmap labeled as a development sample, two dev accounts with real password hashes, and one
  group. Verified the seeded accounts sign in through Better Auth.

Verified: 7 shared-contract tests; 45 unit tests; 31 integration tests, including 21 new ones
covering each database invariant with the application bypassed, cascade deletion through the
immutability triggers, and importer versioning; 97 E2E tests; production build.

The seed catalog lists problems from memory of their public LeetCode identifiers; spot-check slugs
and difficulties before any public launch. Curated NeetCode 150 / Blind 75 / Grind 75 lists are
drafted for review in M5.

### M4 — Groups, membership, invites, and admin (complete)

- Groups list, create group, group page with members, and admin settings (details, invite links,
  member management, admin activity, delete group).
- Invite landing page for signed-out and signed-in visitors; new users sign up, finish onboarding,
  and return to the invite to join.
- Leave group, remove member, and transfer admin behind accessible confirmation dialogs; delete
  requires typing the group's name.
- Fixed: link-styled outline buttons lost their border because their classes were not merged.

Verified: 51 unit tests; 50 integration tests, including 19 for groups (privacy for non-members
and members, hashed tokens, invite states, concurrent joins on a single-use link, cross-group
revocation, invite rate limit, leave/remove/transfer rules, racing transfers keeping one admin,
delete confirmation and cascade); 121 E2E tests, stable across consecutive runs, including two
friends joining through an invite link from sign-up, 404 status for non-members and for members on
admin pages, removal, transfer, leaving, deletion, a turned-off link, and axe scans of every group
page and an open dialog in both themes. Taste-skill lint: 0 FAIL.

### M5 — Roadmaps (complete)

- Roadmaps page (yours, used by your groups, curated), roadmap view with version history and
  LeetCode links, custom roadmap creation, the draft editor (sections, catalog search, add by
  LeetCode link, keyboard reordering, save, publish, discard), settings (details, link sharing,
  delete), and the shared-link view.
- Curated NeetCode 150 and Blind 75 drafts with provenance, an import command, and data-file
  validation tests. Grind 75 deliberately not drafted.
- Mobile: scroll padding keeps focused elements clear of the sticky header and bottom bar.

Verified: 71 unit tests (LeetCode URL parsing, publish rules, all data files valid with the
expected 150/75 sizes and pinned sources); 66 integration tests, including 16 for roadmaps
(visibility for strangers, group members, and share links; drafts owner-only; version 2 leaving
version 1 intact; concurrent draft start; publish validation; delete blocked while in use;
catalog search; add by URL with deduplication under concurrency and a daily limit); 135 E2E tests
stable across consecutive runs (create → publish → revise with version history, draft save and
publish validation, private vs shared access with 404s, deletion, curated read-only, axe scans of
roadmap pages and the editor in both themes); curated import verified against the test database
(idempotent, refuses drafts without the flag). Taste-skill lint: 0 FAIL.

### M6 — Group plans and weekly schedules (complete)

- Group page "Roadmap" block: where the group is ("Week 2 of 6 · Nov 2 – Nov 8"), the pace, and
  this week's problems; empty states for admins and members.
- Schedule page with every week, "This week" marker, and admin controls (move, start date,
  switch version, end plan); roadmap setup page with a live preview of weeks and end date.
- Calendar and schedule logic moved to `@branch/shared`; the dev seed now gives the sample group
  a plan that started last Monday.
- Fixed: the pacing CHECK let a NULL problems-per-week through (`NULL BETWEEN …` is NULL, and a
  NULL CHECK passes); corrected in a follow-up migration. All other CHECKs were audited for the
  same pattern.

Verified: 21 shared tests (calendar math across DST, offsets, and the date line; schedule
generation); 71 unit tests; 79 integration tests, including 12 for plans (identical schedules for
all members, week advancement at local midnight, admin-only changes, outsiders 404, drafts and
others' private roadmaps refused, archive on replace, racing replacements, moves, start-date
change, version upgrade, ending); 151 E2E tests stable across consecutive runs (scheduling with
two members seeing the same week-1 problems, moving a problem, member read-only access and 404 on
setup, future start, pace validation, ending, axe scans of plan pages in both themes).

### Curated lists approved (between M7 and M8)

- Patterns 150 and Essentials 75 loaded by the seed and E2E setup; Premium label and free-version
  link; LeetCode titles; the drafts folder retired in favour of `SOURCES.md`.

Verified: 24 shared tests (Premium contract); data-file tests (sizes, pinned source, no
third-party list names, the seven Premium problems with https free links, Essentials ⊂ Patterns);
integration tests for the new CHECK (NULL allowed, http, `javascript:`, and overlong rejected) and
for the importer setting and clearing Premium fields; E2E for the curated lists, the Source link,
and Premium rows; accessibility scans now include a 19-week schedule with Premium rows.

### M7 — Progress, completion, Home, and branch graph (complete)

- Mark and unmark problems solved from Home, the group page, the schedule, and roadmap pages.
- Home: this week across all groups, next week for working ahead, backlog, and the "Your week"
  rail; empty states for no groups and groups without a roadmap.
- Group page: who solved each of this week's problems, and the branch graph of everyone's
  progress. Schedule: the viewer's checks, per-week solved counts, and backlog labels. Roadmap
  page: the viewer's progress overall and per section.
- The dev seed adds progress for Ada and Grace.
- Fixed: past weeks on the schedule were dimmed with opacity, which dropped the light-mode
  difficulty pills below 4.5:1; the dimming is gone. Accessibility scans now wait for the
  streamed `<title>` (an intermittent "document has no title" result).

Verified: 21 shared tests; 79 unit tests (backlog, ahead, position across empty weeks, labels);
92 integration tests, including 13 for progress (idempotent and racing completions, undo,
unknown problems, progress surviving the end of a plan, members seeing only assigned problems,
non-members 404, backlog persisting across weeks and past the plan's end, work ahead, one
completion updating two groups and counted once, "solved this week" in the viewer's timezone);
165 E2E tests passed on two consecutive full runs (marking and undoing with a second member seeing
it, backlog after two weeks, the same problem in two groups, working ahead, Home without groups,
axe scans of Home, the group page with the graph, the schedule, and a roadmap in both themes).
Taste-skill lint: 0 FAIL.

### M8 — Journeys, accessibility pass, and docs (complete)

- **Phase 1 journey** (`e2e/journey.spec.ts`), UI only: an admin signs up, creates a group,
  schedules Essentials 75 from last week, and invites a friend who signs up from the link; both see
  the same week 2 problems; each marks different problems; Home and the branch graph show
  independent progress and backlog; an outsider gets 404 on the group, schedule, and settings.
  Covers PRD acceptance scenarios 1, 2, and 5 (scenario 3 is in `progress.spec.ts`).
- **Keyboard** (`e2e/keyboard.spec.ts`): completion toggles with Space and Enter keep focus
  across the data refresh; "Next week" opens from the keyboard; confirmation dialogs open on the
  safe choice, close with Escape, and return focus to the trigger.
- **Reflow and text spacing:** nine main pages fit 320px without sideways scrolling (WCAG
  1.4.10); branch-graph and problem rows grow under the WCAG 1.4.12 text-spacing overrides (graph
  rows changed from a fixed to a minimum height).
- **Axe coverage** extended to the invite page (signed out, and signed in as a non-member) and a
  shared-link roadmap, in both themes. Non-member 404 checks now include the schedule pages.
- **Security review:** every server action starts from `requireViewer()` except sign-in and
  sign-up (public by design) and the background appearance save (checks the session and does
  nothing without one). Route handlers are Better Auth's and the health check.
- README: what works in Phase 1 and a local walkthrough with the dev accounts.

Verified: 24 shared tests; 80 unit tests; 94 integration tests; 179 E2E tests passed on two
consecutive full runs (3 skipped by design: keyboard journeys run on desktop only); production
build; taste-skill lint 0 FAIL.

### Soft launch (between Phase 1 and Phase 2)

Owner decisions (2026-11-03): deploy before Phase 2 for the owner and one friend; host on Vercel
Hobby with Neon Free (terms checked 2026-11-03, recorded in `docs/DEPLOY.md`); password reset
through **owner-issued links**, still with no email provider.

- `pnpm auth:reset-link -- <email>` (`@branch/database/password-reset`) writes a one-hour token in
  Better Auth's own verification format (`reset-password:<token>` → user ID) and prints
  `/reset-password?token=…`. Better Auth's `resetPassword` endpoint validates it, consumes it once,
  and sets the password; `revokeSessionsOnPasswordReset` signs out every device. Writing the token
  ourselves avoids running the auth instance outside Next; the E2E test pins the format against the
  installed Better Auth (exact version 1.7.15), so an upgrade that changes it fails the suite.
- `/forgot-password` explains that the owner issues links. `/reset-password` is rate-limited like
  the other credential endpoints (5 a minute). The public `/request-password-reset` endpoint stays
  disabled (no `sendResetPassword` configured).
- `pnpm db:load-curated` imports the catalog and the two approved lists (not the dev starter
  sample) into any database. Migrations run from the owner's machine against Neon's direct
  connection (`pnpm db:deploy`) before pushing a migration, not during the Vercel build.

Verified: 24 shared, 80 unit, 96 integration tests; 189 E2E passed (3 skipped by design);
production build.

### Google sign-in (soft launch)

Owner request (2026-11-03): offer Google, GitHub, and email/password on the sign-in and sign-up
pages. Google is Better Auth's built-in provider; each provider's button renders only when both of
its credentials are set (the environment check rejects a half-configured pair). One server action
handles both providers, validating the provider name. Failed sign-ins land on
`/sign-in?error=oauth`. E2E tests run with placeholder credentials and stop at the provider,
checking the client ID and callback URL. Implicit account linking stays off for unverified emails
(Better Auth default); a "Connected accounts" settings section is proposed, not built.

### M9 — Feed and text posts (complete)

- `Post` model and migration `posts` (body CHECK, feed index on group and ID, `POST_REMOVED`
  audit action).
- `modules/feed/`: schemas, service (`listFeed`, `listComposerGroups`, `createPost`, `editPost`,
  `deletePost`), actions. Home and group pages render `Feed`: the composer, posts, and paging;
  Home adds the group filter.
- `SearchSelect`: the timezone combobox generalised; the composer's optional problem field uses it
  (the selected group's plan problems).
- Tests: 13 feed integration tests (isolation, filter 404, paging, rate limit, edit and delete
  rights, admin removal audit); Markdown sanitisation unit tests; a body CHECK test; 5 E2E feed
  journeys on desktop and mobile (visibility and outsiders, filter and group posting, edit and
  delete and admin removal, hostile Markdown, paging); axe scans of feeds in both themes, including
  the edit and error states; 320px reflow with a long URL, wide code, and a table.

Verified: 24 shared, 89 unit, 107 integration tests; 209 E2E passed (3 skipped by design);
production build; taste-skill lint 0 FAIL on the shipped files.

### M10 — Code highlighting and spoilers (complete)

- `rehype-highlight` in `Markdown`, with `--code-keyword/string/number/title` tokens per theme and
  comments in the faint ink.
- `post.spoiler` (migration `post_spoiler`: one column, default false, so it can reach production
  before the code). `Markdown spoiler` folds code blocks; the composer and the edit form have a
  "Contains spoilers" checkbox (`CheckboxField`, shared with M11's setting).
- Tests: Markdown unit tests (highlighting, plain fallbacks, folding); checkbox parsing; the mark
  stored, edited, and returned in the feed (integration); an E2E journey (post with the mark, a
  friend opens and closes the code by mouse and keyboard, the author removes the mark); axe scans
  with every token colour and an open spoiler in both themes; 320px reflow with wide folded code.

Verified: 24 shared, 94 unit, 108 integration tests; 211 E2E passed (3 skipped by design);
production build; taste-skill lint 0 FAIL.

### M11 — Automatic posts (complete)

- Migration `automatic_posts`: `PostKind`, nullable `body` (TEXT only), `planId`, `weekNumber`,
  `hiddenAt`, `withdrawnAt`; shape CHECKs, once-per-author partial unique indexes, the
  plan-in-group trigger; `profile.shareSolves` (default false). Additive: production can take it
  before the code.
- `modules/feed/automatic.ts` (`syncAutomaticPosts`), called from `setCompletion` in its
  transaction. `hidePost` and `hidePostAction`; edit and delete refuse automatic posts.
- Settings: a Sharing section with "Share my solves" (`CheckboxField`). The feed renders solves and
  milestones as one line with an orange progress mark, and the author's Hide beside it.
- `checkboxSchema` moved to `lib/form.ts`. Settings now says "Google or GitHub" for accounts
  without a password.
- Tests: 8 integration tests (sharing off by default, only groups whose plan assigns the problem,
  no duplicates under racing requests, undo and redo restore the same post, sharing turned off,
  hidden stays hidden, week and plan milestones through undo and redo, who may hide, edit, or
  delete); constraint tests for each kind's shape (NULL cases included), once-per-author indexes,
  and the trigger; 2 E2E journeys (scenario 6; sharing on through undo, redo, and hide); axe scans
  with all three kinds and the Hide control.

Verified: 24 shared, 94 unit, 119 integration tests; 215 E2E passed (3 skipped by design);
production build; taste-skill lint 0 FAIL.

### M12 — Reactions and comments (complete)

- Migration `reactions_comments`: `reaction`, `comment` (body/deletion CHECK, two-level trigger),
  `COMMENT_REMOVED`. Additive.
- `modules/feed/reactions.ts` (`setReaction`), `modules/feed/comments.ts` (`listComments`,
  `createComment`, `editComment`, `deleteComment`), `requireVisiblePost` and `getPost` in the
  feed service; actions for each. `/posts` is a protected prefix in the proxy.
- UI: `ReactionBar`; a footer on every post card (reactions, comments link, the owner's actions);
  `EditableBody` now serves posts and comments; `CommentList`, `CommentForm`, and the post page.
- Tests: 11 integration tests (reaction toggling and races, visibility, threading and the
  reply-to-reply rule, foreign parents, edit rights, deletion with replies, admin removal
  audit, rate limit, paging, cascade with the post); constraint tests for reactions, comment
  bodies (NULL cases included), and the two-level trigger; 2 E2E journeys (PRD scenario 4 without
  the image; edit, delete, admin removal, and a surviving reply); axe scans of the post page with
  every comment state; 320px reflow of a post page.

Verified: 24 shared, 94 unit, 132 integration tests; 223 E2E passed (3 skipped by design);
production build; taste-skill lint 0 FAIL on the shipped files.

### M14 — Privacy journeys, accessibility, and docs (complete)

- Focus fixes above, found by probing where focus lands after each feed action (it fell to the
  page body after editing, posting, commenting, and deleting). Deleting a post from its own page
  no longer shows a 404.
- PRD scenario coverage, end to end: 4 in `e2e/comments.spec.ts`; 5 in
  `e2e/privacy.spec.ts` (outsider and former member across the feed, crafted filter and cursor
  links, group pages, and post pages) and `modules/feed/privacy.int.test.ts` (every feed read and
  write, as an outsider and as a former member, plus malformed IDs); 6 and 7 in
  `e2e/sharing.spec.ts` (sharing off by default; one post through undo and redo, hiding, and two
  tabs marking the same problem).
- Keyboard: reactions, editing with focus return, commenting, the reply disclosure, and deletion
  focus in `e2e/keyboard.spec.ts`; text spacing on posts and comments (WCAG 1.4.12).
- README, deploy smoke test, and this log brought up to date.

Verified: 24 shared, 94 unit, 135 integration tests; 230 E2E passed (4 skipped by design:
desktop-only keyboard journeys); production build; taste-skill lint 0 FAIL.

## LeetCode extension (Phase 3)

Owner decisions (2026-11-05): the extension **stores solution code** (private to its author,
deletable, never shown to groups; it feeds Phase 4 analysis); it is a **Chrome** extension (the
owner already has a Chrome Web Store developer account); it is **passive only** (observes the
person's own submissions in the open tab, never requests anything from LeetCode, no background
activity), following LeetCode's published terms.

### M15 — Feasibility spike (complete)

Feasible, passively. Findings, evidence, and design consequences are in
[LEETCODE-SPIKE.md](LEETCODE-SPIKE.md): the submit request carries code, language, and question
ID; the verdict arrives in the page's own `submissionDetails` GraphQL polls (`statusCode` 10 =
Accepted); resubmits get new IDs; LeetCode rate-limits rapid submits. A submission counts only
when the extension saw the Submit in that tab and then an accepted verdict for that ID.

### M16 — Extension server side (complete)

- **Connections:** Settings → LeetCode extension → "Connect a browser" creates a random bearer
  token (`brx_` + 32 random bytes), shown once in a copy field; only its SHA-256 is stored
  (CHECK: 64 hex characters). Up to 5 per person; Disconnect (or the extension's own disconnect,
  `DELETE /api/extension/connection`) revokes it at once. M17 hands the token to the extension
  directly; pasting it is the fallback.
- **Ingestion:** `POST /api/extension/submissions` (bearer token, JSON, at most 256 KB, strict
  Zod contract with `verdict: "ACCEPTED"`). Stored once per (user, source, LeetCode submission
  ID); repeats and retries return `duplicate`. If the slug is in the catalog the problem is marked
  solved through `setCompletion` (source `EXTENSION`, the submission's language), so automatic
  posts behave exactly as for manual solves and an earlier manual completion keeps its source.
  20 a minute per person; timestamps more than 5 minutes in the future are refused.
- **Waiting submissions** (owner decision): a submission for a problem not in Branch is kept with
  no problem, counted as soon as the problem is added (adding by URL matches at once; the
  submissions page and the daily job catch catalog imports), and deleted 30 days after it
  arrived. A trigger keeps a matched submission on the problem with its own slug.
- **Daily job:** Vercel Cron (Hobby: once a day, free) calls `/api/cron/daily` with
  `CRON_SECRET`; it matches and purges, both idempotent. Missed runs are harmless; reads hide
  expired waiting submissions regardless.
- **Privacy:** `/settings/submissions` lists only the viewer's own submissions with their code
  (folded, highlighted, fenced so code can't break out of the block), with Delete and Delete all.
  Deleting a submission never un-solves the problem. Account deletion cascades.
- **Migration** `extension_submissions` (additive): `extension_connection`, `submission`,
  `SubmissionSource`, CHECKs on every field (NULL handled), a partial index for the purge, and
  the slug trigger.
- **Tests:** integration (connections, ingestion, duplicates, other people's data, waiting →
  matched → purged, deletion, route handlers including malformed and oversized bodies and revoked
  tokens, the cron secret, every constraint); E2E `e2e/extension.spec.ts` (connect, sync through
  the API, waiting notice, code, delete, disconnect), plus axe scans and 320px reflow of the new
  page.

### M17 — The Chrome extension (complete)

- **Stack:** WXT 0.21.4 (pinned; 0.21.5 was under two weeks old), Manifest V3, plain TypeScript
  (no UI framework in the popup). New package `apps/extension`; the payload contract moved to
  `@branch/shared/extension` so the extension and the API validate the same schema.
- **Detection** (`src/detect.ts`, pure, unit-tested against the spike's recorded shapes): a
  submission counts only when its Submit was seen in that tab and then `submissionDetails`
  reported statusCode 10 with every test passed; the older `/check/` polling and LeetCode's
  "Accepted" label are fallbacks. Old submissions, runs, failures, unknown shapes, and submits
  with no verdict within 10 minutes send nothing. Only the six contract fields are sent; never the
  username or anything else in LeetCode's responses.
- **Page script** runs in LeetCode's page context (`world: "MAIN"`, `document_start`), wraps
  `fetch` and XHR (decoding blob responses), never alters requests or responses, never makes one,
  and swallows its own errors. A separate isolated content script validates and forwards.
- **Background:** connection and a queue of at most 50 in `storage.local`; sends one at a time;
  `ok` and permanent refusals leave the queue, 401 disconnects (Branch revoked the key),
  429/5xx/offline retry by alarm with backoff (1, 2, 4 … 60 minutes). Nothing is collected while
  disconnected; disconnecting clears the queue and revokes the key in Branch. Every message's
  sender is checked: submissions only from leetcode.com tabs, connecting only from Branch's origin
  or the popup.
- **Connecting:** Settings hands the new key to the extension's content script on Branch's
  Settings page (`window.postMessage`, origin-checked both ways), which needs no extension ID
  configured in the web app. If no extension answers within 1.5 s, the key is shown to paste into
  the popup instead. Trade-off: another extension with access to Branch's pages could read the key
  in transit; such an extension could already read the session, so this adds no new exposure.
- **Permissions:** `storage`, `alarms`, and host access to the Branch origin (to send without
  CORS); content scripts on `https://leetcode.com/*` and Branch's `/settings*`. No `tabs`,
  `webRequest`, `cookies`, or `<all_urls>`.
- **Popup:** connection, last sync, anything waiting (with Retry now), Disconnect, a paste-key
  fallback, and "What this extension sends". Branch's tokens, system theme, axe-clean in both
  states.
- **Tests:** 17 unit tests (detector, API outcomes, queue); `e2e/extension-browser.spec.ts` loads
  the built extension into Chromium with a Playwright-served fake LeetCode (submit, then GraphQL
  read as a blob, judging then accepted): connect from Settings without copying, an old accepted
  submission ignored, one submission and one `EXTENSION` completion, the popup, and disconnect
  revoking the key. `pnpm test:e2e` builds the extension first.

### M18 — Journeys, docs, and the store listing (complete)

- **Owner decision (2026-11-05):** publish publicly on the Chrome Web Store; the owner submits it
  from their developer account (`docs/CHROME-WEB-STORE.md`).
- **Store policy:** user data needs a prominent disclosure and consent inside the product before
  collection, a privacy policy, a Limited Use statement, and no human reading of user data except
  for support, security, or law. So: a welcome page opens on install with the disclosure;
  the popup shows it in full while disconnected ("Agree and open Branch settings", "Agree and
  connect"); Settings shows it beside "Connect a browser" ("Connecting means you agree"). The text
  is one constant, `EXTENSION_DISCLOSURE`, in `@branch/shared/extension-text`.
- **Privacy policy** at `/privacy` (public; linked from the landing page, auth pages, Settings, the
  welcome page, and the popup): what the web app and extension collect, use, sharing (Vercel,
  Neon, OAuth providers), human access, retention (30-day waiting submissions), choices, Limited
  Use. Account deletion is by request to `PRIVACY_CONTACT_EMAIL` (no self-serve deletion yet; a
  candidate follow-up).
- **Popup:** "Last seen on LeetCode" (submitted / not accepted / accepted; slug only, never code;
  nothing recorded while disconnected) and a note that only tabs loaded since install or update
  are watched (the owner's first sync was missed for that reason).
- **Size:** text constants split from the zod schemas, so the Branch-page script is 4 KB; the two
  LeetCode scripts keep zod to validate payloads. Package: 66 KB, version 1.0.0,
  `branch-for-leetcode-1.0.0-chrome.zip`.
- **Store images:** `apps/extension/store/` (five 1280×800 screenshots, 440×280 and 1400×560
  tiles), generated from the real app and extension by `e2e/store-assets.spec.ts`
  (`STORE_ASSETS=1`), with seeded example data; no LeetCode artwork.
- **Tests:** the real-extension E2E covers the welcome page (and its axe scan), "Last seen", and
  the popup in both states; `/privacy` joins the axe scans and 320px reflow.

### After M18: "Get the extension" in Settings (2026-11-05)

Owner request. Settings → LeetCode extension shows **Get the extension** (the Chrome Web Store
page, from `EXTENSION_STORE_URL`; "coming soon" until it's set) unless this browser already has the
extension, which it learns by pinging the extension's content script on the page
(`PAGE_MESSAGE.ping`, answered with `present`; the extension's on-load `present` can arrive before
the page hydrates). Only a `https://chromewebstore.google.com` link is accepted. A direct zip
download was not offered: installing unpacked needs Developer mode and gets no updates.

### After Phase 3: neetcode.io in the extension (2026-11-07)

Owner request, approved after a spike ([NEETCODE-SPIKE.md](NEETCODE-SPIKE.md)): the extension
also syncs accepted submissions made on neetcode.io. The owner read neetcode.io's terms (nothing
about extensions or automated access; the extension sends none of neetcode.io's material) and
agreed to the listing, disclosure, and `/privacy` naming neetcode.io.

- **Detection:** neetcode.io's Submit request (`executeCodeFunctionHttp`) and its reply carry the
  code, language, and verdict; accepted is status 3 with every test passed. Runs use a different
  request and never count. Passive only, like LeetCode: the extension never calls neetcode.io.
- **Which problem:** neetcode.io uses its own IDs (`duplicate-integer`), but a problem's details
  name it with LeetCode's title, and every catalog problem's slug is its title made into a slug.
  Only `id` and `name` are kept from that reply (never descriptions, NeetCode's solutions, or past
  submissions). If the title wasn't seen, nothing is sent and the popup says so.
- **Data:** migration `submission_sites` renames `SubmissionSource.EXTENSION` to `LEETCODE` (in
  place) and adds `NEETCODE`. The contract gains `source` (default `LEETCODE`, so 1.0.0 keeps
  working); neetcode.io's ID is its judging time in milliseconds. The background only accepts a
  submission from a tab on the site it names. Synced submissions (now Your solutions) show the site.
- **Extension 1.1.0:** shared traffic watcher (`src/traffic.ts`), `src/neetcode.ts` detector,
  `neetcode-observer` content script, `site-relay` (was `leetcode-relay`) for both sites. New host
  match, so Chrome asks existing users to approve it. Disclosure, welcome page, popup, `/privacy`,
  and `docs/CHROME-WEB-STORE.md` (step 8) updated together.

## Review and analysis (Phase 4)

The extension was published to the Chrome Web Store (public) on 2026-11-06 and
`EXTENSION_STORE_URL` is set in production.

Owner decisions (2026-11-06), approving the Phase 4 plan (M19 review queue, M20 weak topics and
suggestions, M21 code analysis, M22 journeys and docs):

- **Four review outcomes:** Couldn't solve, Struggled, Solved, Easy.
- **The analyzer is Python (FastAPI)**, a separate service hosted free as a second Vercel project
  (its free-plan terms to be confirmed before relying on it, in M21). Jobs wait in a Postgres
  table; no paid queue. Python solutions first; other languages show "not analyzed yet".
- **No AI model** for now: analysis is rule-based and free. Adding one later needs an API key, a
  spending cap set by the owner, and an opt-in disclosure.
- **Paste your solution:** people without the extension can paste their own solution to a solved
  problem (private, deletable) so it can be analyzed (M21).
- The complexity estimate is information for the user only; it doesn't steer suggestions.

### M19 — Review queue (complete)

- **Schedule** (`modules/review/schedule.ts`, pure): a solved problem first comes back 3 days
  later. Couldn't solve → tomorrow; Struggled → the gap × 1.2 (at least 2 days); Solved → the gap
  × ease; Easy → the gap × ease × 1.3. Ease starts at 2.5, drops after Couldn't solve and
  Struggled, rises after Easy, and stays within 1.3–3.0; gaps are capped at 180 days. Each button
  says when the problem would come back.
- **Data:** `review_schedule` (one row per user and solved problem, due date as a calendar date in
  the user's timezone) and `review_attempt` (the private history). The schedule's composite
  foreign key to `problem_completion` cascades, so a schedule exists exactly while the problem is
  solved; `setCompletion` creates it in the completion's transaction. Unsolving deletes the
  schedule and keeps past attempts. CHECKs bound gaps (1–365) and ease (130–300).
- **Rating** is allowed only when due, and the update is conditional on the schedule being
  unchanged, so a double submit or a second tab records one review.
- **Existing solves** (migration `review_queue`) join the queue three a day per person, oldest
  first, from the day after the migration runs; a recent solve still waits its 3 days.
- **UI:** the Review tab (now in the navigation, between Groups and Profile) shows due reviews (10
  at a time), the next five coming up, and a paged history. Home's weekly summary shows how many
  are due. Rating removes the card, announces when it comes back, and moves focus to the "Due
  today" heading. Reviews never change completion, never post, and only their owner sees them.

### M20 — Weak topics and suggestions (complete)

- **Topics** are the catalog's tags (each curated problem has one of 18). How a topic is going is
  derived on every read from the user's completions and reviews, never stored, so there is no
  migration and no `ConceptProficiency` table.
- **The rule** (`modules/review/topics.ts`, pure): only a topic's latest 5 reviews count, so
  improvement shows. A topic needs practice when the user struggled (Couldn't solve or Struggled)
  on at least half of them, or on two. Each topic needing practice says why, e.g. "You struggled on
  2 of your last 3 Sliding Window reviews." Topics are listed as needing practice, going well, or
  not reviewed yet, with how many of their problems the user has solved. No scores, no ranking.
- **Suggestions** (`modules/review/practice.ts`): for up to 3 topics needing practice (most
  struggled first), 2 problems the user hasn't solved, free ones only, easiest first. Solving one
  works like any solve (the same completion toggle). A suggestion solved after the topic's latest
  struggle stays in place, checked, for a day so it doesn't vanish when clicked; anything solved
  before the struggle is never suggested.
- **UI:** Practice and Topics sections on the Review page. Complexity estimates (M21) don't feed
  any of this.

### M21 — Code analysis (complete)

- **Analyzer** (`services/analyzer`, Python 3.13, FastAPI, locked with `uv` to packages at least
  two weeks old): stateless, reads Python with `ast` and never runs it, keeps and logs nothing.
  `POST /analyze` and `GET /version`, both requiring `Authorization: Bearer ANALYZER_SECRET`; no
  public docs. Deployed as a second Vercel project (Hobby: Python is generally available, 300 s
  functions, 1M invocations and 4 CPU-hours a month; personal non-commercial use, like the app).
  Confirmed against Vercel's documentation on 2026-11-07.
- **Rules** (`branch_analyzer/complexity.py`): loops over the input multiply, sorting is n log n,
  heap operations log n, `in` on a list or slicing is n, binary search halving is log n;
  amortized patterns (a pointer that never resets, a stack popped inside a loop, a queue drained
  level by level) count once overall; recursion is classified as memoized (n per argument),
  visited-marking (each item once), tree (each node once), halving, linear, or branching (2ⁿ).
  Each estimate has a confidence (high, medium, low), the reasons that produced it, and its
  limits; amortized patterns, `while` loops, inputs of unknown type, and recursion lower the
  confidence. 30 evaluation cases in `tests/test_complexity.py` record what a careful reviewer
  would say. Other languages answer "unsupported". The version (`2026.11.1`) changes with the
  rules.
- **Pipeline** (`apps/web/src/modules/analysis`): the analyzer is behind an interface
  (`Analyzer`; `httpAnalyzer` in production, fakes in tests). `analysis_job` per solution, claimed
  with `FOR UPDATE SKIP LOCKED`; 3 attempts, abandoned runs retried after 10 minutes; 100 analyses
  per person per day. `analysis_result` is cached by (normalized code hash, language, problem,
  analyzer version) and holds no code. Runs after a sync or paste (`after()`), when someone opens
  Your solutions with analyses waiting (the page then refreshes itself a few times), and from the
  daily job (up to 200), which also deletes estimates whose solutions are gone. Without
  `ANALYZER_URL` nothing runs and nothing is shown.
- **Paste your solution** (owner decision): on the renamed **Your solutions** page (was Synced
  submissions; same address), for problems the person has marked solved; it doesn't change
  completion. Submissions gain source `PASTED` (no external ID; CHECK). 15 languages offered;
  only Python is analyzed for now.
- **UI:** "Probably O(n) time and O(1) space. High confidence, from reading the code." with the
  reasons and limits behind a disclosure. Never a verdict and never an optimal solution; the
  estimate doesn't feed review or suggestions.
- **Migrations:** `pasted_solutions_source` (enum value, on its own so the next can use it) and
  `code_analysis` (tables, a composite foreign key keeping a job's owner the solution's owner, and
  CHECKs). `/privacy` describes the analysis service.

### After M21: analyzer fixes (2026-11-07)

The owner found Top K Frequent Elements (bucket sort, O(n)) estimated as O(n²). A sweep of common
solutions found the same mistake for BFS over adjacency lists, and Coin Change (loops over two
inputs) reported as n² with high confidence.

- **Buckets and adjacency lists:** an inner loop over `buckets[i]` counts as one pass over
  everything in them overall (medium confidence), when items are filed with
  `buckets[key].append(…)` (or `.add`) inside a single loop, however the container was built (the
  owner's version appends empty lists one by one). Filing inside nested loops builds a grid of n²
  items, so it doesn't count; recognizing buckets by how they were built (`[[] for …]`) was tried
  and dropped for that reason.
- **Different inputs:** nested loops over different parameters keep n² but drop to medium
  confidence and say the cost is really the two sizes multiplied.
- 37 evaluation cases now (Top K bucket sort, Course Schedule, Coin Change, Longest Consecutive
  Sequence, Minimum Window Substring, the owner's Top K, and a grid counter-example added).
  Analyzer version `2026.11.3`.
- **Outdated estimates are redone:** each run asks the analyzer's version first and requeues
  finished jobs whose estimate came from another version (200 per run); the old estimates are
  then unused and deleted daily. While the analyzer is down, nothing is claimed, so no attempts
  are used up.
- **Your solutions checks when it opens** (`checkAnalysesAction`): it runs a few of the viewer's
  waiting or outdated analyses and returns a fingerprint of their analyses (count, waiting, latest
  finish); the page refreshes when that differs from the one it was drawn with, whoever did the
  work, and checks again every 2 seconds while any are waiting (6 checks at most). Before this, an
  estimate from an older version only updated at the daily job.

### After M21: the analyzer rebuilt (2026-11-08)

The owner pointed out that fixes were landing case by case: Valid Anagram with
`{c: s.count(c) for c in set(s)}` read as O(n²), because the rules matched code shapes ("a loop
inside a loop") instead of reasoning about sizes. The engine was rebuilt as an abstract
interpretation of the code (`branch_analyzer/engine.py`, `cost.py`, `values.py`, `report.py`):

- **Sizes, not shapes.** Each input gets size symbols from its type hint (LeetCode's code has
  them) or its name; values carry sizes derived from them (`set(s)` and a dict keyed by
  characters hold at most k, the number of different characters; containers grow by how often
  they're filled). Costs are sums of products of several symbols (O(n·m), O(V + E)), not one n.
- **Line counts with provable loop bounds**, not patterns: a loop that takes an item out every
  pass runs at most as often as items went in; a pointer that only moves one way, isn't reset by
  the loops around it, and stays in a sequence bounds the total; halving gives log; iterating a
  different bucket per pass totals the buckets' contents; an item passes a visited check or a
  counter reaching zero once; descending a tree reaches each node once; runs of consecutive values
  entered only at their start don't overlap.
- **Operation costs** from Python's documented costs (`in` on a list scans it, `s.count` scans,
  dict equality compares entries, slices copy their width, sorting is n log n, heap operations
  log n).
- **Recursion by structure:** per tree node; halving via the master theorem; memoized per
  distinct argument; visited-checked once per item (with a shared visited set paid once across
  calls); branching exponentially, with backtracking paths bounded by depth and collected results
  counted toward space.
- **Reporting:** sizes of the same kind that never multiply are merged (the lengths of `s` and `t`
  become one n); k ≤ n and h ≤ n simplify sums; a "where" line explains each letter and, for
  characters, the fixed-alphabet result; reasons cite line numbers; "at most" marks a ceiling the
  code may never reach (a loop whose count can't be bounded, branching recursion).
- **Evaluation:** 70 cases with the answer a careful reviewer would give, including the owner's
  Valid Anagram and Top K; fuzzing 560 stripped and mutated variants found no crashes, and any
  unexpected error now returns "couldn't analyze" rather than failing. Analyzer `2026.11.4`.
- **Migration `analysis_notation`:** `notation` and `bound` on `analysis_result`, and longer limits
  for multi-size estimates (120 characters).

### After M21: solutions in Review, an analysis setting, and sharing (2026-11-08)

Owner decisions:

- **Your solutions moved into Review** (`/review/solutions`, a second tab beside the review queue;
  `/settings/submissions` redirects). Due review cards show the estimate of the person's latest
  solution to that problem.
- **Analysis is a setting** (Settings → Code analysis, `profile.analyzeSolutions`, on by default;
  migration `profile_analyze_solutions`). Off skips the person in every analysis run and deletes
  their estimates at once; on analyzes their solutions again.
- **Analysis is never attached to posts automatically** (asked, and the owner chose a share
  button only): automatic posts would turn progress into comparison, hint at approaches, and
  publish estimates that can be wrong; the PRD keeps code and analysis private unless explicitly
  shared. **Share** on a solution posts it to a group the person picks, with an optional note,
  its estimate, and the code only if they tick it (then the post is a spoiler). It's an ordinary
  post of theirs: editable, deletable, within the post length limit.
- `/privacy`, the shared disclosure ("unless you choose to share it"), and the store guide's
  wording were updated. The extension's built-in copy of the disclosure updates with its next
  version.

### Onboarding: "Get started" on Home (2026-11-08)

Owner request, as more friends join. Home shows a "Get started" checklist above the feed (and,
for an account in no group yet, in place of the "Start with a group" prompt): join or create a
group, sync LeetCode solves (done once the extension is connected; it links to the store and to
Settings), share solves with groups (sharing is off by default, so friends otherwise never see each
other's solves), and solve a first problem. Steps are checked off from what the person has done;
the card disappears when all are done, or for good when hidden (`profile.gettingStartedHidden`,
migration `profile_getting_started`). Whether the extension is installed can't be told on Home
(its content script only runs on Settings, and widening that needs a store update), so the step
is "connected", which is what matters.

### Navigation: Solutions gets a tab, Profile goes (2026-11-09)

Owner decisions, ahead of widening the user base. Solutions is a main tab (`/solutions`;
`/review/solutions` and `/settings/submissions` redirect). The Profile tab and page are gone: they
only repeated what Settings edits, so `/profile` redirects to `/settings#profile`, and the
sidebar's account card links there. The navigation is Home, Roadmaps, Groups, Review, Solutions.
Settings' extension section is shorter: a one-line description, install status, connected
browsers, the full disclosure behind "What it reads and sends" (the extension's own welcome page
and popup still show it before connecting), and the connect button.

### Re-solve posts (2026-11-09)

Owner change to an original PRD rule (no second celebration for a re-submission): when the
extension syncs a new accepted submission of a problem the person had already solved, Branch
posts "Solved Two Sum again" (`PostKind.RESOLVE`) to each group whose active plan assigns it, with
"Share my solves" on, at most once a week per problem and group, counting the original solve post.
Retries of the same submission, manual marks, and pasted solutions never post. An advisory lock
per person and problem keeps simultaneous syncs to one post; unsolving withdraws re-solve posts
with the rest. Migrations `post_resolve_kind` (the enum value, alone) and `post_resolve_shape`
(the kind's CHECK branch and an index for the weekly look-up). The PRD records the change.

### Badges (2026-11-09)

Owner decision: milestone badges only (no streaks, per the brand rules): first solve, 10, 50 and
100 solved, finished a week, finished a roadmap, and 25 reviews. Earned once and kept
(`badge_award`, migration `badges`), checked whenever badges are shown, so they catch up on earlier
progress. Privacy: a solve count reveals progress beyond a group's plan, so groups see a member's
top two badges (the highest solve count, and a finished roadmap or week) only while that member
shares their solves; the review badge is never shown to anyone else. Settings lists all of them,
earned (with the date) and still to come.

### Sign-in with Google and GitHub only (2026-11-09)

Owner decision: new accounts sign up with Google or GitHub only, so there are no new passwords to
reset by hand; existing password accounts get a way to move without losing anything. Better
Auth's `disableSignUp` turns off password sign-up whenever a provider is configured (with none,
the password form stays, so a fresh checkout still works; `PASSWORD_SIGN_UP=true` keeps the API
open for local development and E2E). Password sign-in stays, on `/sign-in/password` ("Sign in
with your password" under the provider buttons), for accounts made before the change.

Moving is linking, not copying: a password account connects Google or GitHub on `/account/move`
(`linkSocialAccount`, `accountLinking.allowDifferentEmails`, so the provider's email may differ),
which adds a provider row to the same user. Every group, completion, post, and solution stays,
because nothing moves. Once a provider is connected, `finishMove` deletes the password (so the
account has one way in, and the password can't be guessed later). Until then, every app page shows
a notice linking to the move, Settings → Account says the password is being phased out, and a
password sign-in lands on the move page. Better Auth still refuses to link a provider whose email
it hasn't verified (`unable_to_link_account`, explained on the page). If someone has already
signed up again with Google, that second account is separate: there's no merge, and the owner
merges by hand if it ever comes up. Password resets (`pnpm auth:reset-link`) still work for
accounts that haven't moved. E2E accounts get a GitHub account row by default (`passwordOnly`
leaves one unmoved); the GitHub round trip itself is stubbed at github.com, as before.

### Profile photos (2026-11-09)

Owner decision: the photo from Google or GitHub by default, plus uploads ("Uploads too"), on
Vercel Blob's free Hobby allowance. `profile.photo` is PROVIDER, UPLOAD, or NONE (initials);
`photoUrl` exists exactly while it's UPLOAD (CHECK, migration `profile_photo`, https or the local
route only). Better Auth's `user.image` is the provider photo; connecting a provider while moving
brings it (`updateUserInfoOnLink`), and so does every later sign-in (`overrideUserInfoOnSignIn`,
added the same day, so a changed Google or GitHub photo shows on the next sign-in; with both
connected, the last one used wins). A user-update hook (`keepChosenIdentity`) keeps only the photo
from those callbacks: the provider never renames anyone or changes their email.

Owner decision (same day): keep Google photos current automatically rather than through a
"refresh my photo" button. Google has no public address for someone's current photo, so Google
sign-in asks for offline access (`accessType: "offline"`, `prompt: "consent"`, since Google issues
a refresh token only with consent; scopes unchanged: openid, email, profile), Better Auth stores
provider tokens encrypted (`encryptOAuthTokens`; older plain tokens stay readable), and the daily
job's `refreshGooglePhotos` (`modules/profile/google-photos.ts`) refreshes the token and reads
Google's userinfo `picture` for people whose photo is PROVIDER, up to 100 a run, least recently
checked first, five at a time. It replaces only a Google photo (or none), so someone whose last
sign-in was GitHub keeps GitHub's (`newGooglePhoto` in `photo.ts`), and only if it hasn't changed
meanwhile. Failures (revoked access, Google down) are logged and retried the next day. GitHub
needs nothing: `avatars.githubusercontent.com/u/<id>` follows the account. The consent screen must
be published: in Testing, Google expires refresh tokens after 7 days. Uploads are cropped to a 256px square and re-encoded (WebP, else JPEG) in the
browser, then checked on the server by their first bytes (JPEG, PNG, or WebP; never SVG) and size
(200 KB), with one change a minute (a conditional update, so two uploads at once can't strand a
photo). Replacing or switching away deletes the old upload. Storage sits behind `PhotoStorage`
(`modules/profile/photo-storage.ts`): Blob when `BLOB_READ_WRITE_TOKEN` is set (public store,
random names, cached for a year since a new photo gets a new name), a local folder served by
`/api/photos/[name]` outside production, and no uploads in production without the token. Photos
render as plain `<img>` with no referrer over the initials, so a failed load shows initials; they
skip Next's image optimizer and its monthly allowance. Groups see a member's photo wherever their
name appears (posts, comments, members, who solved a problem).

### M22 — Journeys, accessibility, and docs (complete)

- **Phase 4 journey** (`e2e/review-journey.spec.ts`): a solve synced from the extension with
  Python code (twice; the second is a duplicate) posts once to the group without code; its
  estimate arrives in the background, worded as an estimate; once due, a "Struggled" review flags
  the topic and suggests new problems in it. The groupmate sees none of the code, estimate,
  review, or weak topic (on Review, Solutions, or the group's page) until the person shares the
  solution themselves.
- **Keyboard:** pasting a solution (the problem picker by typing and Enter) and deleting one, with
  focus on the safe choice in the dialog and on the heading afterwards. Rating a review by
  keyboard was already covered (`e2e/review.spec.ts`).
- **Text spacing (WCAG 1.4.12):** review and solution cards keep their text with increased
  spacing. Review and Solutions were already in the axe scans and the 320px reflow list.
- **Docs:** README (Solutions has its own tab; Phase 4 complete), Phase 4 known limitations, and
  this summary. `/privacy` was checked against Phase 4 and needed no change.
- **Checks:** `pnpm check` (unit 180, integration 220, analyzer 87), `pnpm build`, and
  `pnpm test:e2e` (290 passed; 8 skipped by design: keyboard journeys and one shell and one
  extension test are desktop-only, and store images are generated only with `STORE_ASSETS=1`).

Approved directions, to be built as milestones after M22 and before Phase 5 (chat); each gets a
plan before it starts:

- **Solutions on solve posts:** a Settings toggle, off by default. When it's on, an automatic
  solve post made from an extension sync includes the latest accepted code, folded as a spoiler;
  manual completions have no code, so nothing is attached. This is an owner change to the PRD
  rule against automatically exposing code: turning the toggle on is the person choosing to share.
  No complexity estimate is attached.
- **Timers:** a study-session timer in Branch, and a problem timer with the extension: it notes
  when a problem is opened and reports the solve time with the accepted submission; the running
  time and an optional time budget show on the extension's toolbar badge and popup. The extension
  never changes LeetCode's or neetcode.io's pages. What it reads changes, so the disclosure,
  /privacy, and `docs/CHROME-WEB-STORE.md` change together, the version is bumped, and the store
  reviews it again.
- **Personal statistics:** private by default, like reviews. A setting lets groups see weekly
  study-time totals only; never per-problem times or weak topics, and no rankings. (Changed the
  same day, below: groups see study sessions one at a time, shared by choice.)

### Plan for the additions approved (2026-11-09)

The owner approved `docs/PLAN-ADDITIONS.md` (M23 solutions on solve posts, M24 study sessions, M25
the extension's problem timer, M26 stats, M27 journeys and docs) with these decisions:

- **Code on posts follows the setting at read time:** turning it off takes the code off past solve
  posts too; deleting a solution takes it off its post.
- **The study timer is an orange button above "Your week" on Home.** Owner exception to the rule
  that orange is never used for buttons, for this button only; its text still holds 4.5:1 (dark
  text on orange). No indicator elsewhere.
- **Sessions stop counting at 4 hours** ("stopped automatically"), can be deleted, not edited, and
  are tied to no group or problem.
- **Study sessions reach groups one at a time, by choice:** stopping offers "Share to a group"
  (group, optional note) with "Remember my decision" (always that group, or never), changeable in
  Settings. This replaces the weekly totals. A session that stopped automatically is never shared
  without asking.
- **The problem timer counts visible time** in the problem's tab until accepted; **one optional
  budget**, set in the popup, turns the toolbar button to a warning colour; nothing else alerts.
- **Stats at `/stats`**, linked from Home and Review, no new tab; the owner may move it later.

### M23 — Solutions on solve posts (complete)

- **Setting:** `profile.attachSolutions` ("Add my code to my solve posts", Settings → Sharing),
  off by default. A CHECK keeps it on only while `shareSolves` is, and `setSharing` saves both
  together, so turning sharing off also takes code off past posts.
- **Linking:** a SOLVE post made by a sync (`ingestSubmission`, or `matchWaitingSubmissions` once
  the problem arrives) links that submission, and a RESOLVE post its new one, through
  `setCompletion`'s `origin.submissionId`. Only with the setting on at that moment and code of at
  most `POST_BODY_MAX` (5,000) characters; manual solves have none. Turning the setting on never
  adds code to earlier posts.
- **Showing:** the feed shows the code only while the author's setting is on (decision 1), folded
  as a spoiler under "Python 3 code"; `toFeedItem` builds it on the server, so a hidden one never
  reaches the browser.
- **Database:** `post.submissionId` has a composite foreign key to the author's own submission
  (`(submissionId, authorId)` → `submission(id, userId)`), `ON DELETE NO ACTION` since a
  column-list SET NULL can't be declared in Prisma; every delete goes through
  `deleteSubmissions`, which unlinks posts first. CHECKs: only SOLVE and RESOLVE posts carry code;
  `attachSolutions` implies `shareSolves`. Migration `solve_post_code`.
- **Privacy:** `/privacy`, the Settings text, and README say so; the extension's disclosure
  ("visible only to you unless you choose to share it") was already accurate, so the extension is
  unchanged.
- **Tests:** `src/modules/feed/solution-posts.int.test.ts` (off by default; linking on sync,
  re-solve, and match; manual and too-long attach nothing; the setting read at show time; deletes
  unlink; outsiders 404; the foreign key and CHECKs; account deletion still works) and an E2E in
  `e2e/sharing.spec.ts` (Settings, sync, the groupmate opens the spoiler, then it's gone).

### M24 — Study sessions (complete)

- **Timer:** Home's orange "Start studying" button above "Your week" (the owner's exception to
  the no-orange-buttons rule, with its own tokens, `--study-fill` and dark `--study-ink`: 5.6:1
  text and 3.2:1 outline in light, 6.1:1 and 5.6:1 in dark; hover darkens instead of fading).
  Running, it reads "Stop studying" with the time beside it; the time is `aria-hidden` (axe's
  label-in-name rule failed while it was inside the button) and screen readers get "Studying
  since …" instead, so nothing is announced every second. It counts from the server's start time.
- **Rules:** one running session per person (partial unique index); at most 4 hours (CHECK). A
  session found running past that is saved as 4 hours, `autoStopped`, the next time it's touched
  (stop, or start, which saves it first); Home then says so and offers "Save 4 h" or "Delete it".
  Sessions under a minute aren't kept (a start and stop by mistake leaves nothing).
- **Sharing:** stopping asks "Share this session?" (group, optional note up to 500 characters,
  "Remember my decision"), unless a choice is remembered: `profile.studySharing` ASK, NEVER, or
  GROUP with `studyShareGroupId` (CHECK: the group only with GROUP; deleting the group clears it,
  and a group the person left is treated as ASK). An auto-stopped session always asks. A shared
  session is a `STUDY` post ("Studied for 45 min"), linked by a composite foreign key to the
  author's own session (`ON DELETE CASCADE`), one per session and group; its author or the admin
  can delete it, and deleting the session deletes its posts. Settings → Sharing shows and
  changes the remembered choice.
- **Migrations:** `study_post_kind` (the enum value, on its own) and `study_sessions`.
- **Tests:** unit (`duration.test.ts`), integration (`modules/study/service.int.test.ts`: start,
  stop, the cap, discarding, remembered choices, leaving the group, ownership and membership,
  deleting, the database rules, the feed), and E2E (`e2e/study.spec.ts`: across reloads,
  sharing with a note seen by a groupmate, keyboard and focus back to the timer, remembering then
  asking again from Settings, a timer left running, a mistaken start, axe in both themes with
  the dialog open).

### M25 — The extension's problem timer (complete; 1.2.0 awaits store review)

- **Counting** (`apps/extension/src/timer.ts`, pure, unit-tested with a fake clock): one timer per
  tab, keyed by the problem in the address (`/problems/<slug>` on both sites). It counts while
  the tab is in view (owner decision 5): the site relay reports every 15 s while visible, on
  visibility changes, and within 2 s of moving to another page; each report adds at most 45 s, so
  a sleeping computer or a stopped service worker doesn't add hours. Leaving problem pages
  pauses it; another problem starts a new one; a reload keeps counting, except after an accepted
  submission, when a reload starts over (to solve it again). Accepted, it stops and reports whole
  seconds (at least 1). Timers live in `storage.session` (gone when the browser closes), only
  while connected, and are cleared on disconnect and when a tab closes.
- **Badge and budget** (owner decision 6): the toolbar badge shows the tab's minutes (neutral
  grey `#5f6368`, amber `#b45309` past the budget, white text, 6:1 and 5:1). One budget, 1–600
  minutes, set or turned off in the popup's new "Problem timer" section, which also says the
  current tab's time. No new permissions: the badge needs none, and the popup finds its tab
  without `tabs`.
- **Sending:** an accepted submission from a timed tab carries `timeSpentSeconds` (optional in the
  shared contract, 1–86400; on LeetCode only if the timer's problem is the submission's). The
  background always replaces whatever the page's script sent. Branch stores it once (a retry
  keeps the first; migration `submission_time_spent`, CHECK) and shows "about 24 min on it" on
  Solutions, to the owner only; never to groups. Older extensions send none and keep working.
- **Disclosure:** `EXTENSION_DISCLOSURE` now says the extension notes how long each problem page
  is open and in view and sends it with accepted submissions; `/privacy`, the welcome page, and
  `docs/CHROME-WEB-STORE.md` (listing, single purpose, storage and host justifications, **Web
  browsing activity** now ticked, test instructions, step 9) changed together. Version 1.2.0.
- **Tests:** unit (`timer.test.ts`: page addresses, counting, pausing, the sleep cap, new
  problems, reloads, accepting, the badge), integration (route: the field's range, stored once,
  none from old versions, the CHECK), and the real-extension E2E (both sites' submissions carry a
  time, Solutions shows it, the popup's budget).

### M26 — Your stats (complete)

- **Page:** `/stats` (owner decision 7: linked from "Your week" on Home and from Review's header,
  no new tab; the page doesn't depend on where it's linked from). Private, derived on every read.
  Sections: solving (total and per difficulty as figures; solves each week for 12 weeks), time
  (study time each week; the median time per problem by difficulty from the extension's timer,
  with how many solves it rests on), topics (Review's own standings, solved of total, "Needs
  practice" as text), reviews in the last 30 days by outcome, and the latest 20 study sessions,
  each deletable (the list M24 promised).
- **Queries:** grouped in SQL per person (`count`, `sum`, `percentile_cont`), weeks by
  `date_trunc('week', … AT TIME ZONE <profile zone>)` so a Sunday-night solve in New York lands
  in that week, not UTC's next one. No new tables or migration.
- **Charts** (the dataviz skill's method, Branch's tokens): one series each, in `--brand` (orange
  marks progress data); columns at most 24px with 4px rounded tops, 2px gaps, a hairline
  baseline, no gridlines; only this week labelled (values on hover, every value in the table
  view); horizontal count bars with the value at the tip. Labels stay in text colours. The
  skill's validator passes `#d9480f` on light surfaces; `#ff683b` fails only its lightness band
  for dark mode (L 0.70), a check its own note scopes to categorical palettes, while contrast
  passes (5.6:1), so the existing brand token stays.
- **Accessibility:** each chart is `role="img"` with a written summary, plus a table; deleting a
  session moves focus to the section heading (`ConfirmAction` gained `triggerName`, so each
  "Delete" names its session).
- **Tests:** unit (`weeks.test.ts`), integration (`stats/service.int.test.ts`: own rows only,
  time zone week boundaries, 30-day reviews, running sessions excluded, the median, empty), and
  E2E (`e2e/stats.spec.ts`: from Home and Review, figures, table view, deleting a session from
  the keyboard, privacy between two people, axe in both themes with data, 320px, text spacing).

### M27 — The additions' journeys, accessibility, and docs (complete)

- **Journey** (`e2e/additions-journey.spec.ts`): Settings (share solves with code), a study
  session shared with a note, an extension sync with its measured time, then the groupmate's
  view (the session, the solve with its code folded until opened, and no time spent or stats)
  and the person's own (the time on Solutions, and Your stats); the groupmate's stats are their
  own. The extension's timer itself is covered by the real-extension test (M25).
- **Accessibility:** the study timer from the keyboard, with focus kept on the button as it
  flips; the ticking time is `aria-hidden` and the live region doesn't change while it ticks;
  Escape closes the share dialog without sharing and returns focus to the timer. Every new page
  (`/stats`, `/changelog` and an entry) is in the axe scans and the 320px reflow list; the stats
  page is also checked in both themes with data and with text spacing (M26), and the timer and
  its dialog in both themes (M24).
- **Docs:** `/privacy` now lists study sessions and measured times among what's stored, how long
  sessions are kept (until deleted; deleting one deletes the posts that shared it), and the
  sharing choices in Settings. README, CLAUDE.md, and `docs/PLAN-ADDITIONS.md` say the additions
  are complete. `docs/DEPLOY.md` needed nothing: no new services or variables.

### Changelog: "What's new" (2026-11-09)

Owner decisions: an in-app, plain-language changelog, built before M24; a dismissible card on Home
after an update, with a link to a longer description of each one; the main releases so far
backfilled.

- **Entries** live in one file, `apps/web/src/modules/changelog/entries.ts` (newest first; a
  permanent `YYYY-MM-DD-slug` ID, date, title, a one-line summary, Markdown details), added in the
  same commit as each update (CLAUDE.md). A unit test checks IDs, order, and lengths, and keeps
  other parties' list names out. Eleven entries backfill the launch (2026-11-03) to M23.
- **Pages:** `/changelog` (every update) and `/changelog/[id]` (one, statically generated;
  unknown IDs 404) are public, like `/privacy`, and linked from the landing page and Settings.
- **Home card:** the newest entry the person hasn't seen, "And N more updates" if several, "Read
  more", and "Dismiss" (focus then moves to the feed's heading). Seen means up to the entry they
  dismissed (`profile.changelogSeenId`, migration `profile_changelog_seen`, CHECK on the ID's
  shape); updates from on or before the day someone joined never show. The PRD's "no
  notifications" stands: the card is part of Home, with no counts, pop-ups, or emails.
- **Tests:** unit (entries, `unseenEntries`), integration (dismissing, joined-after, the CHECK),
  E2E `e2e/changelog.spec.ts` (card, read more, keyboard dismiss and focus, new accounts don't see
  it, public pages, 404), and both pages in the axe scans and 320px reflow.

## Chat, reporting and blocking, and hardening (Phase 5)

Owner decision (2026-11-09): reporting and blocking, deferred since 2026-11-04, are part of
Phase 5. The plan (M28 chat, M29 reporting and blocking, M30 hardening, M31 rollout readiness) is
in `docs/PLAN-PHASE-5.md`.

Owner decisions (2026-11-09): start with M29; M28 (chat) waits while the owner works out the
database side (decisions 1, 2, and 5 are open). Reports go to the group's admin, who removes the
content or dismisses the report; that includes reports about the admin's own content (the owner
accepted that an admin can dismiss those). Blocking is personal and silent: it hides the blocked
person's content from the blocker and stops them commenting on the blocker's posts or replying
to their comments; nobody leaves a group.

### M29 — Reporting and blocking (complete)

- **Reporting:** the ⋯ menu on someone else's written post, shared study session, or comment
  offers "Report…": a reason (spam, harassment or abuse, an unmarked spoiler, something else) and
  an optional note up to 500 characters. Not your own writing, not as the group's admin (who
  removes directly), not automatic posts (hidden by their author instead); at most 10 a day, and
  once per target (a dismissed report can't be refiled). The group's settings get **Reports**:
  one row per reported item with an excerpt, the reasons and notes, a link to it in context,
  **Remove** (the existing audited delete, which takes its reports with it) and **Dismiss**
  (audited as `REPORT_DISMISSED`). The admin's group page shows "N open reports". The reporter
  is never shown, to the admin or anyone. Per the owner, reports about the admin's own writing go
  to the admin too.
- **Blocking:** "Block …" in the same menu, between people who share a group. The blocker's feed,
  post pages, and comments fold the blocked person's posts and comments ("Hidden: you blocked …
  Show") and leave their reactions out of the counts; the blocked person can't comment on the
  blocker's posts or reply to the blocker's comments ("This person isn't taking replies."). Nobody
  leaves a group; progress stays visible. Settings → **Blocked people** lists them, with Unblock.
- **Database:** migrations `report_audit_action` (the enum value, on its own) and
  `reports_and_blocks`: `report` (CHECK one target, CHECK note, CHECK dismissed exactly when
  resolved; a trigger keeping it in its target's group, which skips rows the one-target CHECK will
  refuse, since triggers run before CHECKs; unique per reporter and target) and `user_block`
  (CHECK not yourself).
- **UI pieces:** a Base UI menu wrapper (`components/ui/menu.tsx`); dialogs opened from it return
  focus to the menu button (`finalFocus`); `SettingsSection` headings are now focusable, so focus
  can land there after an item is removed.
  The menu's wrapper is an inline `<span>`: it sits in a comment's author line, a paragraph, and a
  `<div>` there made the server and browser HTML differ (React hydration errors in the full E2E
  run, now gone).
- **Tests:** integration (`moderation/moderation.int.test.ts`: who can report what, once, the
  daily limit, the admin's list without reporters, removal and dismissal with their audit, the
  database rules, folding and reaction counts for the blocker only, refused comments and replies,
  unblocking, blocking only within shared groups) and E2E (`e2e/moderation.spec.ts`: report by
  keyboard, the admin removes it; the admin keeps one up; block, fold and Show, a refused comment,
  unblock from Settings; axe with the dialog, the reports list, and folded content).
- **Not yet:** chat messages can't be reported until chat exists (M28, on hold).

### M30 — Hardening (complete)

Owner decision (2026-11-10): a full audit first, then fixes; errors in a small table rather than a
hosted service (decision 5).

- **Audit findings:** every server action already started from `requireViewer()` before any work
  (now enforced by `src/test/authorization.test.ts`, 62 actions; the five sign-in actions are the
  exceptions); no raw SQL, no `dangerouslySetInnerHTML`, no environment variables reaching the
  browser, no outbound fetch of a user-supplied URL (the LeetCode lookup only parses the URL), the
  local photo route checks names against a strict pattern, invite tokens are hashed, the Markdown
  allow-list excludes images and HTML, the extension and cron routes use bearer secrets with no
  cookies (so no CSRF surface), and Better Auth checks origins on its own routes. One dependency
  finding: `@vercel/blob`'s chain resolved a zod below 4.6.6 (memory exhaustion on oversized
  collections); pinned with a root `pnpm.overrides` entry, and `pnpm audit --prod` is clean.
- **Rate limits** where there were none, through one fixed-window counter in Postgres
  (`lib/limits.ts`, `rate_limit_bucket`, atomic upsert, pruned daily): reactions 60/min,
  completion toggles 60/min (closing the known limitation), group creation 20/day, roadmap
  creation 20/day, study starts 30/hour, blocks 30/day. Writes that leave rows keep counting them.
- **Errors:** `src/instrumentation.ts` (`onRequestError`, Node runtime only) records unexpected
  errors in `server_error`: request ID, Next's digest, path without query string, method, route
  type, name, message, and a trimmed stack; never a body, code, or message text; lengths bounded
  by a CHECK; 14 days, pruned daily. The error page shows the digest as an error code to quote;
  `pnpm errors [-- <code>]` reads the table. Request IDs: `src/proxy.ts` gives every request and
  response an `x-request-id` (incoming ones replaced; API routes included in the matcher now).
- **Headers:** a per-request Content Security Policy (`lib/csp.ts`): scripts only by nonce with
  `strict-dynamic` (`unsafe-eval` added in development for hot reloading), inline styles allowed
  (server-rendered style attributes), images from Branch, `data:` (the select chevron), Vercel
  Blob, Google, and GitHub avatars, `form-action` including the two sign-in providers (Chrome
  applies it to the redirect after a form submission), `frame-ancestors 'none'`,
  `object-src 'none'`, `upgrade-insecure-requests` in production; next-themes' inline script gets
  the nonce via `ThemeProvider`. `Strict-Transport-Security` (two years, subdomains) joins the
  existing headers. `E2E_SERVER=start pnpm test:e2e` runs the whole browser suite against a
  production build so the strict policy is tested, not just the development one. That run turns
  Better Auth's sign-in rate limiter off for itself (`AUTH_RATE_LIMIT_OFF=true`, a test-only
  flag like `PASSWORD_SIGN_UP`; without it, the account-per-test sign-ups from one address hit the
  limiter's 5 a minute and 281 tests failed), which is also the first time the limiter was seen
  working against a real production build. The two photo-upload tests skip themselves in that
  run: production has no upload storage without Vercel Blob, so the control isn't there.
- **Performance:** the heaviest reads measured by query count with a full page of data
  (`src/test/query-budget.int.test.ts`, query events on in the integration config): feed 20, Home
  13, group 14, stats 15, solutions 4, review 15, all fixed per read because Prisma batches each
  included relation (a 5-post page costs the feed the same 20), so there's no N+1 to fix. Prisma's
  `relationLoadStrategy: "join"` would cut the feed to a few round trips but needs the
  `relationJoins` preview feature; not adopted. Client JavaScript: 434 KB shared, 1,276 KB in all,
  with budgets of 480 and 1,400 KB checked by the repository's `pnpm build`
  (`scripts/bundle-budget.mjs`). It was first hooked into the app's own build (npm's
  `postbuild`), which Vercel runs too: Vercel's build has no `.next/static/chunks` where the
  script looked, so the first M30 deploy failed (the previous deployment stayed live). Fixed by
  running it from the root script only; a measurement never blocks a deploy.
- **Node 26** (owner decision, 2026-11-10): Vercel had been building on Node 26 while `.nvmrc`,
  the docs, and every test run used 22, so production ran an untested runtime. Node 22 reaches
  end of life in April 2027 and 26 is the current LTS, so everything moved to 26: `.nvmrc`,
  `engines.node` `26.x` in the root and in `apps/web/package.json` (Vercel follows that over its
  dashboard setting), README, and DEPLOY.md. Next, Prisma, Vitest, and Playwright all declare
  support. Repeated on 26.13.0 first: `pnpm check`, both builds, and the browser suite on the dev
  server (347 passed). Against a production build, 342 passed and the roadmap accessibility scan
  failed once; it failed 1 run in 20 on rerun, in both themes. A test race, not Node: the
  editor's heading is the roadmap's title, so the wait after Publish passed before navigation and
  the scan could catch the page between titles. It now waits for the published page's URL (40 of
  40 runs pass).
- **Server bundles** (after the first M30 deploy): the build's four "Dynamic filesystem access
  causes tracing of the whole project" warnings, all from the local photo storage (a file name
  joined onto `.photos` at runtime), meant every server bundle importing the profile service
  carried the whole app: 289 source files and the 32 browser tests in each (no `.env`, keys, or
  photos; checked in the `.nft.json` traces). `turbopackIgnore` comments on the paths silenced
  some warnings but changed nothing traced, so they were reverted; the documented fix is
  `outputFileTracingExcludes` (`'/*'`: source, tests, scripts, `.photos`, configs; nothing the
  server reads at runtime), plus a `turbopack.ignoreIssue` rule for that one warning in that one
  file. Traces: the photo route 454 → 126 files, Home 631 → 303, Settings 629 → 301, onboarding
  594 → 266 (the group page, never affected, has 288).
- **Accessibility:** no new findings; every page added since M22 is in the axe scans and the 320px
  list, the moderation dialogs and folded content were scanned in M29, and the full suite runs
  again here. (Chat's screen-reader read-through waits for M28.)
- **Not done, on purpose:** no changelog entry (the only visible change is the error code on the
  error page); the health route stays unauthenticated (it reveals only up/down); Better Auth's
  cookies keep their defaults (httpOnly, SameSite Lax, Secure under https).
- **Tests:** unit (`lib/limits.test.ts`, `lib/csp.test.ts`, the authorization audit), integration
  (`lib/limits.int.test.ts`, `modules/errors/service.int.test.ts`, the query budgets), and E2E
  (`e2e/hardening.spec.ts`: the headers and a fresh request ID per response that a client can't
  choose; the main pages and the theme switch without a CSP violation).
- **Checks at the end:** `pnpm check` (unit: web 201, extension 38, shared 24; integration 265;
  analyzer 87), `pnpm build` (434 KB shared, 1,276 KB in all, within budget), `pnpm test:e2e`
  against the dev server (347 passed, 9 skipped by design) and against a production build
  (343 passed, the 4 upload cases skipped by design, no CSP violation).

### M31 — Rollout readiness (complete, except chat's parts)

- **`pnpm release:check`** (`scripts/release-check.mjs`): Node matches `.nvmrc`, `pnpm check`, the
  root build with its JavaScript budget, the browser suite against a production build, and, with
  `PROD_DIRECT_URL` set, Prisma's read-only `migrate status` against production, listing what
  must be applied before pushing (it applies nothing). It warns on uncommitted changes and ends
  with the items it can't check (docs/DEPLOY.md, "Before a release").
- **`docs/SCALING.md`**: what to watch monthly and when to act, what each free limit does when
  reached, and the next step for each, with prices checked on 2026-11-10 from the providers' own
  pages: Neon Launch ($0.106 per CU-hour, $0.35 per GB-month, no minimum), Vercel Pro ($20 a seat
  with $20 of usage, then from $0.60 per million invocations, $0.128 per CPU-hour, $0.15 per GB
  past 1 TB), Blob on Pro (regional; $0.023 per GB-month, $5 per million uploads, $0.05 per GB in
  Washington, D.C.). Hobby can't buy extra usage: past a limit the feature pauses.
- **`docs/ACCEPTANCE.md`**: PRD scenarios 1–11, plus reporting and blocking (12) and hardening
  (13), each mapped to the browser tests that prove it; `pnpm test:acceptance` runs exactly those;
  `src/test/acceptance-map.test.ts` fails if a mapped test is renamed or removed. Every scenario
  already had tests, several annotated when written; nothing new was needed for 1–11.
- **A gap closed:** blocking leaves group progress alone (owner decision 4) had no test; now an
  integration test checks both people still see each other in the group's progress.
- **`/privacy`**: error records (when, where without the query, a request ID, the technical
  description; tied to the request, never content; 14 days) and rate-limit counts (a day), both
  added in M30 without a privacy update.
- **A Phase 5 journey** across chat, reporting, and blocking waits for chat; reporting and
  blocking's journeys are `e2e/moderation.spec.ts`.
- **Checks:** `pnpm release:check` on Node 26.13.0, its first full run (with `PROD_DIRECT_URL`
  pointed at the local database, so the migration step read a schema known to be current):
  unit 226 (web) + 38 + 24, integration 266, analyzer 87, the build within budget, 343 browser
  tests passed against a production build (13 skipped by design), "Production has every
  migration". `pnpm test:acceptance`: 24 tests in 13 files, 48 passed on desktop and mobile.

### Terms of service (2026-11-11)

Owner request: a terms of service page next to the privacy policy. Owner decisions: the terms
name "Branch" and no person; 13 and older; governed by California law (state or federal courts in
California, unless local law gives someone the right to sue at home); signing up says continuing
means agreeing to both documents.

- `/terms` is public, in plain language, built from what Branch actually does: accounts through
  Google or GitHub, one per person; the extension key kept private; people keep ownership of what
  they post and grant only what running Branch needs (ending on deletion, apart from short-lived
  backups); no copyrighted material such as copied problem statements; fair use (no harassment,
  spam, impersonation, probing or automated scraping beyond the extension, or breaking other
  sites' terms through Branch); admins remove and members report; LeetCode and neetcode.io are
  independent and their terms apply; estimates and statistics are approximate; the service is
  free, "as is", may change or stop, liability capped at US$50, and a claim caused by someone's
  breach is theirs; ending an account (deletion by email, as on `/privacy`); changes announced
  by date and on What's new.
- The consent line ("By continuing, you agree to Branch's terms of service and privacy policy")
  sits under the Google and GitHub buttons in `SocialSignIn`, so sign-up and sign-in both show it
  before an account exists. Terms links sit next to Privacy on the landing page, the sign-in
  pages' footer, and Settings; `/privacy` links to `/terms`. In the axe scans and 320px list; E2E
  in `e2e/legal.spec.ts`. Changelog entry added.
- It's a plain-language draft for a small free app, not legal advice: have a lawyer review it
  before any commercial or wider launch.

### M32 — Schools and companies (2026-11-17)

Owner request: people may add their school or company, so Branch can show statistics by school
and company without exposing anyone. Plan in `docs/PLAN-AFFILIATIONS.md`. Owner decisions: rank
by total problems solved by members, with a per-member average; this month only (so rankings keep
changing); an organization is listed only with 5 or more members (applied to companies too, for
the same reason); choosing one counts you automatically; companies are a fixed list of big names
(no requests); rankings for signed-in people only; one switch, off by default, shows a person's
school and company to their groups. People are never ranked. This is an owner change to the PRD's
"no compulsory leaderboards": these rankings are of organizations, and only of people who opt in.

- **It's personal data.** A school or employer tied to an account is personal information, so it
  stays private: shown to nobody by default, deleted on removal, described on `/privacy`
  (effective date 2026-11-17). `/terms` asks people to choose truthfully and says Branch isn't
  affiliated with any school or company. Choices aren't verified (Branch sends no email).
- **Lists:** schools from Hipo's university-domains-list (MIT, pinned commit in `SOURCES.md`),
  10,269 after keeping one per web domain; the domain is the permanent ID (`school:<domain>`).
  Two names corrected in `build-schools.ts` (California State University, East Bay; Cal Poly
  Humboldt). About 90 abbreviations in `school-aliases.json` for names a domain doesn't give
  ("CSUF"). 123 companies in `companies.json` (`company:<slug>`), with aliases ("Alphabet",
  "Facebook"). Contracts in `@branch/shared/organizations`; loaded by `pnpm
db:load-organizations` (idempotent, never deletes), also by the seed and the E2E setup.
- **Database:** `organization` (kind, name, country, aliases); `profile.schoolId`, `companyId`
  (foreign keys, `Restrict`), `showAffiliation`. CHECKs: an ID's prefix matches its kind, a
  profile's school is a school and its company a company, names 1–200 characters, country a
  two-letter code.
- **Search:** every word of the query must match the name, an alias, or the start of the web
  address; exact abbreviations and addresses first, then names starting with the query, then the
  shortest; 20 results; LIKE wildcards escaped. Settings' boxes (`OrganizationSelect`, Base UI
  combobox) ask the server after a 200 ms pause and drop out-of-date answers.
- **Rankings** (`/rankings`, linked from Your stats): derived on every read in one query (no
  cache: the database is awake while people use Branch, so caching saves little and would delay
  changes). Each person's solves count in their own time zone's month. Competition ranking for
  ties, then name. The top 50 are shown, and the viewer's own school or company gets a line saying
  where it stands; a small one says only that it needs 5 people, never how many it has.
- **Groups:** with the switch on, the member list (group page and group settings) shows
  "School · Company" under the member's name. Nowhere else.
- **Limits:** changing the school or company 10 times a day (`takeToken`); the switch alone isn't
  counted.
- Tests: unit (IDs, search terms, ranking and ties, ordinals), integration (search, saving,
  limits, CHECKs, rankings with the 5-member rule and time zones, group visibility, the loader),
  E2E `e2e/affiliations.spec.ts` (acceptance scenario 14), `/rankings` in the axe and reflow
  lists. Changelog entry added. Migration `20261117010000_organizations`; production also needs
  `pnpm db:load-organizations`.

### A tidier feed (2026-11-17)

Owner request: a full page of 20 posts looked like a wall. Owner decisions: start with fewer posts
and add more on request, and fold long posts. Not infinite scroll (the footer becomes unreachable
and keyboard and screen reader users lose their place).

- **Show more posts:** feeds (Home and group pages) start with 10 posts (`FEED_PAGE_SIZE`).
  "Show more posts" is a link that adds 10 (`?show=20`, up to `FEED_SHOW_MAX` 50) and points at
  the first new post (`#post-<id>`, from `FeedPage.firstOlderId`); `FocusFromHash` moves focus
  there. The count lives in the URL, so the server renders the whole list: deleting, hiding,
  reloading, and going back all stay correct with no client-side list, and it works without
  JavaScript. Past 50, "Older posts" opens the next page by cursor as before. Posts are focusable
  (`tabIndex={-1}`) for this.
- **Long posts fold:** a text post longer than 12 lines or 900 characters (`modules/feed/fold.ts`)
  renders in feeds inside `LongPostFold`, clipped at 20rem with "Show more" / "Show less"
  (`aria-expanded`). The browser drops the fold when the post fits, never folds one again once it
  fits, and opens it when focus moves inside (so nothing focusable is hidden). Before hydration,
  the control is "Read the whole post", linking to the post's page, which never folds. No fade:
  dimming text would break contrast.
- JavaScript: two small client components. Tests: `e2e/feed.spec.ts` (paging, focus, reload, the
  fold, the permalink), a unit test for the length rule. Changelog entry added.

### Client JavaScript: Zod off the client, and budgets that measure downloads (2026-11-17)

After M32 the client chunks reached 1,347 of 1,400 KB. Zod (about 107 KB raw, 27 KB compressed)
was shipped to about 20 pages, Home and sign-in included, though no browser code uses it: client
forms imported `initialFormState` from `lib/form.ts` and limits like `POST_BODY_MAX` from
`schemas.ts` files, all built with Zod, and the extension's connect form `PAGE_MESSAGE` through
`@branch/shared/extension`. Now `lib/form-state.ts` holds the form result, each module's
`limits.ts` holds the limits and labels forms show (re-exported by its `schemas.ts`), and the
connect form imports `@branch/shared/extension-text`. `src/test/client-bundle.test.ts` walks every
client component's runtime imports (stopping at `"use server"` files) and fails if one reaches
`zod`.

The budget script now leaves out Next's polyfills (only very old browsers download them, about
110 KB) and adds Home as downloaded, Brotli-compressed. Measured: 434 KB shared (budget 480),
1,134 KB in all (budget 1,200, down from 1,400), Home 211 KB compressed (was 238; budget 230).
Considered and left for later: loading the ⋯ menu (Base UI menu, about 15–19 KB compressed) only
when it's first opened.

### M33 — The Activity redesign (2026-12-08)

Owner request: "elevate the current design". A design review (a critique of the live app and three
mockup directions: Tuned, Activity, Branch line) went to the owner, who chose **direction B,
Activity**, on 2026-12-08. Plan: `docs/PLAN-DESIGN-ACTIVITY.md`. No migration, no new colour
token, no new feature: restyled and regrouped, with two reads added.

- **Activity posts** (`components/feed/post-card.tsx`): solves and solved-again posts get an 18px
  title line ("Solved <problem ↗>") and a stat row of difficulty, topic, and roadmap week. Topic and
  week come from `activityContext` in `modules/feed/service.ts`: one SQL query per page, reading the
  _active_ plan of each post's own group (the section of the problem's roadmap item and the week
  that assigns it), so nothing crosses groups; once a group's plan is replaced, its old solves
  show difficulty only. A finished week or plan draws its problems as one orange branch ending in a
  check, with the week's dates and count (from the same query; past 12 problems the branch is one
  line). Study posts lead with "Studied for 45 min". Nothing new is stored.
- **Kudos bar:** Kudos carries a visible label (the other reactions stay emoji, named for screen
  readers), a divider above, comments on the right (icon and count on phones).
- **Day labels** (`modules/feed/days.ts`): "Today", "Yesterday", the weekday within a week, then
  the date, on calendar days in the viewer's time zone. Each day is a section with an `h3` and a
  list named "Posts, <day>".
- **Composer** (`components/feed/composer.tsx`): starts as one line (avatar, the message field,
  Post) and opens on a click or typing. The message field is the same element in both states, so
  focus is never lost; Cancel or Escape folds it with focus left in the field; a successful post
  starts a new folded draft with focus still on Post. A failed post opens it.
- **Home:** the group filter sits in the page header on wide screens (beside the title, over the
  feed column) and above the composer on narrow ones; the Activity heading is screen-reader only.
  Rail order: study timer, Your week, This week, Get started (only the next step explains itself),
  Backlog (a closed `<details>`; the browser keeps it open across a toggle), What's new. Your week
  shows a large count, one segment per assigned problem (a plain bar past 20), the last 8 weeks of
  the viewer's own solves (`getRecentSolves`, sharing the Stats query), Backlog, Ahead, In total,
  and reviews due; "No problems assigned this week" replaces "0 of 0". On phones the card is
  compact (Reviews due in the stat row, the study button below it). The grid gets
  `grid-cols-[minmax(0,1fr)]`, which ends a 35px sideways scroll at 390px caused by long backlog
  titles.
- **Group page** (club page): a header with member avatars and "N members · roadmap · pace"; a
  full-width plan card (`PlanHero`) with three figures (this week's problems, the viewer's own
  count this week, weeks left) and the branch graph, now with a date axis (start, "This week",
  end) and taller rows; then This week's problems (`WeekProblems`) and Activity beside Members
  (badges with an award icon, on their own line) and Plan facts (`PlanFacts`). Solved-by avatars sit
  side by side. Order in the graph is unchanged: you first, then join order.
- **Tests:** unit tests for day labels; an integration test for activity context (own group's
  active plan only; a replaced plan drops it); query budgets re-measured (`listFeed` 21, was 20, with
  solves on the page; `getRecentSolves` 1). Browser tests updated for the one-line composer, the
  folded backlog, and the week figure's wording.

## Additions summary (M23–M27)

The owner's requests of 2026-11-09, built after Phase 4 and before Phase 5 (plan:
`docs/PLAN-ADDITIONS.md`; decisions above):

- **Code on solve posts (M23):** opt-in, off by default, folded as a spoiler, shown only while
  the setting is on; the database lets a post link only its author's own submission.
- **Study sessions (M24):** an orange timer above "Your week" (the one exception to the
  no-orange-buttons rule, contrast-checked); one session at a time, at most 4 hours; shared to a
  group only by the person's choice, each time or remembered.
- **The extension's problem timer (M25):** visible time per tab, a badge with an optional budget,
  sent with accepted submissions and shown only to their owner; extension 1.2.0 with an updated
  disclosure, awaiting the owner's store submission.
- **Your stats (M26):** a private page, derived on read, with charts that each have a table.
- **What's new (between M23 and M24):** a public changelog and a dismissible Home card after an
  update.
- **Hosting:** nothing new; Vercel and Neon free plans as before.
- **Migrations** (each applied to production by the owner before its push): `solve_post_code`,
  `profile_changelog_seen`, `study_post_kind`, `study_sessions`, `submission_time_spent`.
- **Checks at the end:** `pnpm check` (unit: web 135, extension 38, shared 24; integration 248;
  analyzer 87), `pnpm build`, and `pnpm test:e2e` (337 passed; 9 skipped by design: desktop-only
  keyboard, shell, and extension tests on mobile, and the store images).

## Phase 4 summary

Done when "a user receives useful private review suggestions; analysis is asynchronous, bounded,
and uncertainty-aware":

- **Review suggestions:** every solved problem comes back 3 days later, then on a spaced schedule
  set by four outcomes (Couldn't solve, Struggled, Solved, Easy; at most 180 days apart). A topic
  needs practice when at least half of its last 5 reviews, or two of them, were struggles; Review
  then suggests up to 2 unsolved free problems in each of up to 3 such topics, easiest first, with
  the reason in words. Everything is derived on each read, and only the person sees it.
- **Asynchronous:** a solution is saved and counted first; analysis runs after the response
  (`analyzeAfterResponse`), from a Postgres job table claimed with SKIP LOCKED, and the daily job
  catches up anything missed. Progress never waits for it.
- **Bounded:** 100 analyses per person per day, 3 attempts per job, a 15-second request timeout,
  answers cached by normalized code, language, problem, and analyzer version, and no paid
  provider (no AI model; the analyzer is a free Vercel project).
- **Uncertainty-aware:** estimates read "probably" (or "at most") with a confidence level, the
  reasons, and what reading code can't tell; they never feed reviews or suggestions, and can be
  turned off (which deletes them).
- **Beyond the plan:** paste your solution (for people without the extension), sharing one
  solution to one group by choice, "solved again" posts, badges, and Solutions as its own tab.
- **Tests:** see M22; the PRD's privacy scenario for analysis (scenario 9) is covered by the
  journey and `e2e/analysis.spec.ts`.

## Phase 3 summary

Done when "supported accepted submissions sync once without exposing source to groups; failures
do not corrupt progress":

- Accepted submissions made in a connected Chrome sync once (keyed by LeetCode's submission ID)
  and mark the problem solved through the same path as manual completion; groups never see code.
- Failures can't corrupt progress: unknown LeetCode shapes send nothing, refused payloads are
  dropped, transient failures retry, a revoked key stops syncing, and manual completion is
  unchanged.
- Two migrations: `comment_delete_with_replies` (owner request) and `extension_submissions`. One new
  env var each for the daily job and the privacy contact.
- Open for the owner: publishing (`docs/CHROME-WEB-STORE.md`), the name/logo rights check before
  the public listing, and Phase 4 (review and analysis), which starts only after approval.

## Phase 2 summary

Done when "members can post questions with code/images, react/reply, and see only authorized
group activity", met except images, which the owner deferred (M13):

- A unified feed across a person's groups with a group filter, cursor paging, and a post page;
  Markdown posts with highlighted code and spoilers; opt-in automatic solve and milestone posts
  that never duplicate; four reactions; two-level comments; author and admin edit and delete,
  with admin removals audited; posting and commenting rate limits.
- Privacy: every read starts from the viewer's memberships, every write checks membership of the
  post's group, and anything else is a 404. Automatic posts go only to groups whose plan assigns
  the problem.
- Four migrations (`posts`, `post_spoiler`, `automatic_posts`, `reactions_comments`), each
  additive and applied to production before its code was pushed.
- Owner decisions (2026-11-04): image uploads are dropped (M13 cancelled; posts stay text and
  code); reporting and blocking are deferred to a later phase. Moving review and analysis ahead of
  the extension was considered and reverted the same day: the extension is how solution code
  reaches the analyzer, so Phase 3 stays the extension and Phase 4 review and analysis.

### After Phase 2: threaded comments (2026-11-04)

The owner asked for comments to read as one thread rather than separate posts, then for the
thread to be part of the post itself rather than a separate screen, and for a deleted comment's
replies to go with it.

- Comments open inside the post's card in every feed (Home, group pages) from the count, which
  is a toggle (`aria-expanded`); the post's page shows the same card with comments open. Replies
  hang off a line under the commenter's avatar; Edit and Delete sit right under each comment's
  text; the form's button is "Post comment" (distinct from the toggle's "Comment").
- Deleting a comment deletes its replies; the confirmation says so. Migration
  `comment_delete_with_replies` removes existing placeholders (with their replies), drops
  `deletedAt`, makes `body` NOT NULL, and narrows the `comment_body` CHECK.
- After a comment is deleted, focus goes to the post's comments toggle.

## Phase 1 summary

Done when "two test users can join one group, see synchronized assignments, and track independent
progress; all tests pass" — demonstrated end to end by `e2e/journey.spec.ts`. Five migrations
(auth and profiles, domain schema, plan pacing and its NULL fix, Premium problems). Owner
decisions still open: none for Phase 1. Phase 2 (the social feed) starts only after the owner's
approval.

## Known limitations

- There is no email delivery, so no email verification, and password resets (for accounts that
  haven't moved to Google or GitHub yet) need the owner to run `pnpm auth:reset-link`.
- Accounts cannot yet be deleted from the UI.
- User-added problems become part of the shared catalog with user-entered titles; there is no
  moderation of catalog edits yet.
- Other people's profile pages don't exist yet; members see each other's name and username in the
  group's member list only.
- ESLint 9 is end-of-life upstream (see dependency choices).
- No CI pipeline yet; checks run locally (including the bundle and query budgets, and the
  production-build browser run before a release).
- Marking problems solved is limited to 60 toggles a minute (M30); each toggle is one small
  idempotent write (plus its automatic posts, in the same transaction).
- Two different problems solved at the same instant that together finish a week can both miss the
  milestone (each transaction may not see the other's completion); unmarking and re-marking one
  of them posts it. Rare with manual toggles.
- After a deletion, focus moves to the section heading rather than to the next item. Member
  removal and invite revocation (Phase 1) don't use `focusAfterRemoval` yet.
- Reactions show counts, not who reacted. Comments have no reactions of their own. A thread shows
  its first 100 replies.
- Redoing a solve restores automatic posts for active plans only; a milestone of an archived plan
  that was withdrawn stays withdrawn.
- The shared-link roadmap view is read-only (no completion toggles); progress shows on the
  roadmap's own page.
- Sign-up is open to anyone who finds the deployed URL (they see nothing without an invite).
  Acceptable for the soft launch; revisit before a wider one.
- Neon Free keeps 6 hours of restore history; backups are manual `pg_dump`s (see `docs/DEPLOY.md`).
- Only Python solutions are analyzed; others are kept and marked "not analyzed yet".
- Estimates come from reading the code, not running it: library calls of unknown cost, amortized
  costs, and inputs the type hints don't describe can be misread. They're labelled with a
  confidence and their limits, and each misread found becomes an evaluation case.
- The daily job runs once a day (Vercel Hobby), so an analysis missed right after a sync, an
  expired waiting submission, or a changed Google photo can wait up to a day.
- Suggestions come only from Branch's catalog and skip premium problems; a topic with no unsolved
  free problems left has no suggestions.
