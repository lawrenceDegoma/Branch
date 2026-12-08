# Plan: the Activity redesign (direction B)

Owner chose direction B ("Activity") of the design review on 2026-12-08. The mockups, critique and
the other directions are in the published review ("Branch design directions"). This plan builds B
in the app. It adds no feature, no table, no migration and no colour token; it restyles, regroups
and adds two reads. Milestone name: **M33 Activity redesign**.

## The idea

Every solve, finished week and study session reads like an activity worth a kudos: a strong title
line, a stat row built only from what the post already shares, and a clear kudos and comment bar.
Your own numbers get bigger and calmer, Home opens on the feed, and the group page becomes a club
page with the plan, the branch graph and this week's problems at the top.

## Slices (each ends with checks; one commit for the milestone)

### 1. Feed posts (`components/feed/`, `modules/feed/service.ts`)

- **Solve and solved-again posts:** an 18px line, orange check (or the solved-again arrow) and
  "Solved <problem ↗>", then a stat row: **Difficulty · Topic · Roadmap week** ("Week 3 · Patterns
  150"). Topic is the problem's section in the group's roadmap (what This week rows already show).
- **Where topic and week come from:** one batched query per feed page (`weekly_assignment` →
  `roadmap_item` → `roadmap_section`, for the active plan of each post's group and its problem). A
  problem sits in exactly one week of a plan, so it's one row per post. If the group's plan has since
  changed and the problem isn't in it, the row shows difficulty only. Nothing new is stored.
- **Finished week:** a flag on `--brand-soft`, "Finished week 3 of Patterns 150", and a raised panel
  drawing the week's problems as one orange branch ending in a check, with "Week 3 · Nov 30 – Dec 6"
  and "6 of 6 problems" (the count and dates come from the same batched query and
  `@branch/shared/calendar`; more than 12 problems draw as a continuous line). **Finished plan**
  gets the same panel with the plan's total.
- **Study post:** "Studied for 45 min" as the title line, then the note.
- **Kudos bar:** Kudos carries a visible "Kudos" label; the other three stay emoji (with their
  names for screen readers, as today). A divider above the bar, comments on the right, 44px targets
  on touch screens.
- **Day labels:** "Today", "Yesterday", then the weekday or date, in the viewer's time zone, as
  headings between posts (a pure `groupByDay` with unit tests). An "Older posts" page starts with
  its own label.
- Text posts, code, spoilers, solutions on solve posts, folding, the ⋯ menu and blocked folds are
  unchanged.

### 2. Home (`app/(app)/home/page.tsx`, `components/home/`, `components/feed/composer.tsx`)

- **Feed first.** The group filter moves into the page header row. The composer starts as one line
  (avatar, a field-styled button, Post) and opens in place into today's form; focus moves into the
  message on open and back to the one-line button on cancel or after posting. The feed follows.
- **Rail order:** Start studying, Your week, This week (per group), Backlog as a closed disclosure,
  then What's new and Get started as compact cards at the bottom.
- **Your week:** a large "4 of 10", one bar segment per assigned problem (a plain bar past 20), an
  8-week column strip of your own solves (the Stats chart rules: one orange series, columns ≤ 24px,
  only "This week" labelled, `role="img"` with a summary), then Backlog, Ahead and In total, then
  reviews due with "See reviews", then Your stats. The weekly counts reuse the Stats query
  (`modules/stats`, extracted into a shared function), so it's one grouped SQL query, private to you.
- **No more "0 of 0":** when nothing is assigned this week, the figure says so ("No problems this
  week", with the backlog as the next step, or "Plan finished" when it ended).
- **Phone:** one compact card (figure, segments, Backlog, Ahead and Reviews due, Start studying
  inside it), then the filter, composer and feed, then This week, Backlog and What's new. The grid
  gets `grid-cols-[minmax(0,1fr)]`, which ends the 35px sideways scroll at 390px.

### 3. Group page (`app/(app)/groups/[groupId]/page.tsx`, `components/plans/`, `components/progress/`, `components/groups/`)

- **Header:** name, description, a member avatar stack, "5 members · Patterns 150 · 6 problems a
  week", Invite and Settings (admins only, as today).
- **Plan card (full width):** roadmap title, "Week 4 of 25 · Dec 7 – 13", three figures (this week's
  problems, **you** this week, weeks left), and the branch graph with an axis (start date, "This
  week" under the shaded column, end date) and slightly taller rows. Order stays you first, then
  join order; never by progress. The caption about the shaded column shows only when it exists.
- **Below, two columns on wide screens:** This week's problems with who solved each, then Activity
  (same posts as Home) / Members with badge chips (award icon) and Plan facts (roadmap and version,
  start, pace, time zone, Full schedule). Stacks on narrow screens with Members after Activity.
- **Solved-by:** avatars side by side, so initials stay readable.
- The no-plan state, Leave group and the reports link are unchanged.

### 4. Tests, docs, release

- **Unit:** `groupByDay`, the segment rule, the milestone panel's week dates.
- **Integration:** solve posts carry topic and week only from the post's own group's plan (no data
  from other groups); a changed plan drops them. `query-budget.int.test.ts` re-measured for the feed
  (+1) and Home (+1).
- **Browser:** update locators for the one-line composer (a shared `openComposer` helper), kudos,
  and the group layout; add the new Home and group layouts to the reflow and axe scans; check
  320px reflow and text spacing. `pnpm check`, `pnpm build`, `pnpm test:e2e`, and
  `E2E_SERVER=start pnpm test:e2e` before the push.
- **Docs:** a changelog entry ("A livelier feed"), `docs/DECISIONS.md` (Design: direction B), and
  CLAUDE.md's status table and feed notes.

## Rules kept

Orange only on progress data (checks, segments, columns, milestone nodes, your branch, the live dot),
the logo, focus and the study button; the inverted pill for Post and Invite; elevation by lightness;
4.5:1 text and 3:1 outlines in both themes (pairs listed in the review); no streaks, rankings or
comparisons ("you this week" is only yours); reviews, code and timing never reach group views.

## Risks

- The collapsed composer is the riskiest piece for focus and for the browser tests that post.
- Early in a long plan the graph is sparse (week 4 of 25). That's the honest picture.
- Two extra reads (feed page, Home); both batched and measured.
