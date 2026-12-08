import Link from "next/link";
import { Feed, GroupFilter } from "@/components/feed/feed";
import { Backlog, GroupWeek, isPlanned } from "@/components/home/group-week";
import { GettingStarted } from "@/components/home/getting-started";
import { WhatsNew } from "@/components/home/whats-new";
import { StudyTimer } from "@/components/study/study-timer";
import { WeekSummary } from "@/components/home/week-summary";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/states/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { serverEnv } from "@/lib/env";
import { requireViewer } from "@/modules/auth/session";
import { whatsNewFor } from "@/modules/changelog/service";
import { feedQuerySchema } from "@/modules/feed/schemas";
import { listComposerGroups, listFeed } from "@/modules/feed/service";
import { listConnections } from "@/modules/integrations/connections";
import { shownPhoto } from "@/modules/profile/photo";
import { getHome } from "@/modules/progress/service";
import { getRecentSolves } from "@/modules/stats/service";
import { runningSession } from "@/modules/study/service";

export const metadata = { title: "Home" };

// Feed-first Home (PRD §4): activity from every group in the centre, starting with a one-line
// composer; on wide screens a rail with the study timer, Your week, this week's problems, Get
// started while it's shown, the backlog (folded), and What's new. On narrow screens a compact summary
// comes first (with a link down to this week's problems), then the feed, then the lists.
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, profile } = await requireViewer();
  const query = feedQuerySchema.parse(await searchParams);
  const home = await getHome(user.id, profile.timezone);
  const whatsNew = whatsNewFor(user, profile);

  if (home.groups.length === 0) {
    // New accounts: the checklist starts with joining a group. Hidden, the plain prompt remains.
    if (!profile.gettingStartedHidden) {
      const connections = await listConnections(user.id);
      return (
        <div className="max-w-3xl">
          <PageHeader title="Home" headingId="home-heading" />
          <div className="flex flex-col gap-6">
            <WhatsNew entries={whatsNew} focusTarget="home-heading" />
            <GettingStarted
              inGroup={false}
              hasPlan={false}
              connected={connections.length > 0}
              shareSolves={profile.shareSolves}
              solved={home.summary.totalSolved > 0}
              storeUrl={serverEnv().EXTENSION_STORE_URL}
            />
          </div>
        </div>
      );
    }
    return (
      <div className="max-w-4xl">
        <PageHeader title="Home" headingId="home-heading" />
        <div className="mb-6 empty:hidden">
          <WhatsNew entries={whatsNew} focusTarget="home-heading" />
        </div>
        <EmptyState
          title="Start with a group"
          description="Create a group for your friends, or open an invite link someone shared with you. Your weekly problems and your groups' activity show up here."
          action={
            <Link href="/groups/new" className={buttonVariants()}>
              Create group
            </Link>
          }
        />
      </div>
    );
  }

  const groups = home.groups.map((g) => g.group);
  // A stale or foreign ?group= falls back to every group rather than revealing anything.
  const selected = groups.some((g) => g.id === query.group) ? query.group : undefined;
  const [page, composerGroups, connections, studying, recent] = await Promise.all([
    listFeed(user.id, { groupId: selected, before: query.before, limit: query.show }),
    listComposerGroups(user.id),
    profile.gettingStartedHidden ? Promise.resolve([]) : listConnections(user.id),
    runningSession(user.id),
    getRecentSolves(user.id, profile.timezone),
  ]);
  const planned = home.groups.filter(isPlanned);
  const unplanned = home.groups.filter((g) => !isPlanned(g));
  const filter = <GroupFilter groups={groups} selected={selected} />;

  return (
    <div>
      <PageHeader
        title="Home"
        className="xl:pr-[calc(var(--rail-width)+1.5rem)]"
        actions={<div className="hidden xl:block">{filter}</div>}
      />
      {/* minmax(0,1fr): a long problem title must never widen the single column on phones. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 [grid-template-areas:'summary'_'feed'_'week'_'backlog'] xl:grid-cols-[minmax(0,1fr)_var(--rail-width)] xl:grid-rows-[auto_auto_1fr] xl:items-start xl:[grid-template-areas:'feed_summary'_'feed_week'_'feed_backlog']">
        <aside
          aria-label="Weekly summary"
          className="flex min-w-0 flex-col gap-3 [grid-area:summary]"
        >
          {/* Above Your week in the rail; under it on phones, where the summary leads. */}
          <div className="max-xl:order-last">
            <StudyTimer
              running={
                studying
                  ? {
                      id: studying.id,
                      startedAt: studying.startedAt.toISOString(),
                      expired: studying.expired,
                    }
                  : null
              }
              groups={groups.map(({ id, name }) => ({ id, name }))}
            />
          </div>
          <WeekSummary summary={home.summary} recent={recent} weekLink={planned.length > 0} />
        </aside>
        <section
          aria-labelledby="this-week-heading"
          id="this-week"
          className="flex min-w-0 scroll-mt-4 flex-col gap-3 [grid-area:week]"
        >
          <h2 id="this-week-heading" className="mt-1 ml-0.5 text-[0.9375rem] font-semibold">
            This week
          </h2>
          {planned.map((entry) => (
            <GroupWeek key={entry.group.id} entry={entry} />
          ))}
          {unplanned.length > 0 ? (
            <div className="rounded-xl bg-surface p-4 sm:p-5">
              <p className="font-medium">Waiting for a roadmap</p>
              <ul className="mt-1 flex flex-col gap-1 text-ink-muted">
                {unplanned.map(({ group }) => (
                  <li key={group.id}>
                    <Link
                      href={`/groups/${group.id}`}
                      className="underline-offset-4 hover:text-ink hover:underline"
                    >
                      {group.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
        <div className="flex min-w-0 flex-col gap-6 [grid-area:feed]">
          <Feed
            page={page}
            composerGroups={
              selected ? composerGroups.filter((g) => g.id === selected) : composerGroups
            }
            viewer={{
              id: user.id,
              name: user.name,
              photo: shownPhoto({ image: user.image ?? null, profile }),
            }}
            basePath="/home"
            query={selected ? { group: selected } : undefined}
            showGroup={!selected}
            timeZone={profile.timezone}
            filter={<div className="xl:hidden">{filter}</div>}
            headingHidden
            isOlderPage={Boolean(query.before)}
            before={query.before}
            show={query.show}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-3 [grid-area:backlog]">
          {profile.gettingStartedHidden ? null : (
            <GettingStarted
              inGroup
              hasPlan={planned.length > 0}
              connected={connections.length > 0}
              shareSolves={profile.shareSolves}
              solved={home.summary.totalSolved > 0}
              storeUrl={serverEnv().EXTENSION_STORE_URL}
            />
          )}
          <Backlog groups={planned} />
          <WhatsNew entries={whatsNew} focusTarget="activity-heading" />
        </div>
      </div>
    </div>
  );
}
