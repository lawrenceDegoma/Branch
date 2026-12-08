import { Settings, UserPlus } from "lucide-react";
import Link from "next/link";
import { Feed } from "@/components/feed/feed";
import { ConfirmAction } from "@/components/forms/confirm-action";
import { MemberList } from "@/components/groups/member-list";
import { paceLabel } from "@/components/plans/plan-format";
import { PlanFacts, PlanHero, WeekProblems } from "@/components/plans/plan-summary";
import { Avatar } from "@/components/user/avatar";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { pluralize } from "@/lib/format";
import { orNotFound } from "@/lib/not-found";
import { requireViewer } from "@/modules/auth/session";
import { feedQuerySchema } from "@/modules/feed/schemas";
import { listComposerGroups, listFeed } from "@/modules/feed/service";
import { leaveGroupAction } from "@/modules/groups/actions";
import { badgesForGroup } from "@/modules/badges/service";
import { getGroupOverview } from "@/modules/groups/service";
import { countOpenReports } from "@/modules/moderation/reports";
import { getGroupProgress } from "@/modules/progress/service";
import { shownPhoto } from "@/modules/profile/photo";

type Params = { params: Promise<{ groupId: string }> };
type SearchParams = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Params) {
  const { user } = await requireViewer();
  const group = await orNotFound(getGroupOverview(user.id, (await params).groupId));
  return { title: group.name };
}

export default async function GroupPage({ params, searchParams }: Params & SearchParams) {
  const { user, profile } = await requireViewer();
  const group = await orNotFound(getGroupOverview(user.id, (await params).groupId));
  const { before, show } = feedQuerySchema.parse(await searchParams);
  const [{ plan, members }, page, composerGroups] = await Promise.all([
    getGroupProgress(user.id, group.id),
    listFeed(user.id, { groupId: group.id, before, limit: show }),
    listComposerGroups(user.id),
  ]);
  const isAdmin = group.viewerRole === "ADMIN";
  const openReports = isAdmin ? await countOpenReports(group.id) : 0;

  const badges = await badgesForGroup(group.members);
  const withBadges = group.members.map((m) => ({ ...m, badges: badges.get(m.userId) ?? [] }));
  const facts = [
    pluralize(group.members.length, "member"),
    ...(plan ? [plan.roadmap.title, paceLabel(plan.pacing)] : []),
  ];

  // A club page: who's here and what they're working on, the plan with everyone's branch, then
  // this week's problems and the group's activity beside its members.
  return (
    <div>
      <PageHeader
        title={group.name}
        description={group.description ?? undefined}
        meta={
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-ink-muted">
            <span aria-hidden="true" className="flex gap-1">
              {group.members.slice(0, 6).map((m) => (
                <Avatar
                  key={m.userId}
                  userId={m.userId}
                  name={m.name}
                  photo={m.photo}
                  size="sm"
                  className="size-7"
                />
              ))}
            </span>
            <p className="flex flex-wrap gap-x-2">
              {facts.map((fact, index) => (
                <span key={fact}>
                  {index > 0 ? (
                    <span aria-hidden="true" className="mr-2">
                      ·
                    </span>
                  ) : null}
                  <span className={index === 0 ? "font-medium text-ink" : undefined}>{fact}</span>
                </span>
              ))}
            </p>
          </div>
        }
        actions={
          isAdmin ? (
            <>
              {openReports > 0 ? (
                <Link
                  href={`/groups/${group.id}/settings#reports`}
                  className={buttonVariants({ variant: "outline" })}
                >
                  {pluralize(openReports, "open report")}
                </Link>
              ) : null}
              <Link href={`/groups/${group.id}/settings#invites`} className={buttonVariants()}>
                <UserPlus aria-hidden="true" />
                Invite
              </Link>
              <Link
                href={`/groups/${group.id}/settings`}
                aria-label="Group settings"
                className={buttonVariants({ variant: "outline", size: "icon" })}
              >
                <Settings aria-hidden="true" />
              </Link>
            </>
          ) : undefined
        }
      />
      <PlanHero groupId={group.id} plan={plan} members={members} isAdmin={isAdmin} />
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_var(--rail-width)]">
        <div className="flex min-w-0 flex-col gap-6">
          {plan ? <WeekProblems plan={plan} members={members} /> : null}
          <Feed
            page={page}
            composerGroups={composerGroups.filter((g) => g.id === group.id)}
            viewer={{
              id: user.id,
              name: user.name,
              photo: shownPhoto({ image: user.image ?? null, profile }),
            }}
            basePath={`/groups/${group.id}`}
            showGroup={false}
            timeZone={profile.timezone}
            isOlderPage={Boolean(before)}
            before={before}
            show={show}
          />
        </div>
        <aside aria-label="About this group" className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="members-heading" className="rounded-xl bg-surface p-4 sm:p-5">
            <h2 id="members-heading" className="mb-4 text-[0.9375rem] font-semibold">
              Members <span className="font-normal text-ink-muted">{group.members.length}</span>
            </h2>
            <MemberList members={withBadges} viewerId={user.id} timeZone={profile.timezone} />
          </section>
          {plan ? <PlanFacts groupId={group.id} plan={plan} timeZone={group.timezone} /> : null}
        </aside>
      </div>
      {!isAdmin ? (
        <div className="mt-6 flex justify-end">
          <ConfirmAction
            action={leaveGroupAction}
            fields={{ groupId: group.id }}
            trigger="Leave group"
            triggerVariant="destructive"
            title={`Leave ${group.name}?`}
            description={`You'll stop seeing the group's plan and members. Your own progress stays with you. To come back you'll need a new invite link (${pluralize(group.members.length - 1, "other member")} will stay).`}
            confirmLabel="Leave group"
            pendingLabel="Leaving…"
            destructive
          />
        </div>
      ) : null}
    </div>
  );
}
