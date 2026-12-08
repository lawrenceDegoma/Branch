import { formatCalendarDate } from "@branch/shared/calendar";
import Link from "next/link";
import { BranchGraph, BranchGraphLegend } from "@/components/progress/branch-graph";
import { CompletionToggle } from "@/components/progress/completion-toggle";
import { SolvedBy } from "@/components/progress/solved-by";
import { EmptyState } from "@/components/states/empty-state";
import { buttonVariants } from "@/components/ui/button";
import type { GroupPlan } from "@/modules/plans/service";
import type { MemberProgress } from "@/modules/progress/service";
import { paceLabel, planPosition } from "./plan-format";
import { ProblemRow } from "./problem-row";

/** "America/Los_Angeles" → "Los Angeles". */
function zoneLabel(timeZone: string): string {
  return (timeZone.split("/").at(-1) ?? timeZone).replaceAll("_", " ");
}

/**
 * The group page's plan card: where the group is, three figures (this week's problems, the
 * viewer's own count this week, weeks left), and everyone's progress on the branch graph. The
 * viewer's figure is theirs alone; nobody is compared or ranked.
 */
export function PlanHero({
  groupId,
  plan,
  members,
  isAdmin,
}: {
  groupId: string;
  plan: GroupPlan | null;
  members: MemberProgress[];
  isAdmin: boolean;
}) {
  if (!plan) {
    return (
      <section aria-labelledby="roadmap-heading" className="rounded-xl bg-surface p-4 sm:p-5">
        <h2 id="roadmap-heading" className="mb-4 text-[0.9375rem] font-semibold">
          Roadmap
        </h2>
        {isAdmin ? (
          <EmptyState
            title="Choose a roadmap"
            description="Pick a list and a start date, and Branch spreads the problems across weeks for everyone."
            action={
              <Link href={`/groups/${groupId}/plan/new`} className={buttonVariants()}>
                Choose a roadmap
              </Link>
            }
          />
        ) : (
          <p className="text-ink-muted">The group admin hasn&apos;t chosen a roadmap yet.</p>
        )}
      </section>
    );
  }

  const position = planPosition(plan);
  const week =
    position.isLive && position.featuredWeek ? plan.weeks[position.featuredWeek - 1] : null;
  const viewer = members.find((m) => m.isViewer);
  const mine = new Set(viewer?.solvedProblemIds);
  const figures = week
    ? [
        {
          label: "This week",
          value: week.items.length,
          unit: week.items.length === 1 ? "problem" : "problems",
        },
        {
          label: "You, this week",
          value: week.items.filter((item) => mine.has(item.problem.id)).length,
          unit: `of ${week.items.length}`,
        },
        { label: "Weeks left", value: plan.totalWeeks - plan.currentWeek, unit: null },
      ]
    : [];

  return (
    <section aria-labelledby="roadmap-heading" className="rounded-xl bg-surface p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h2 id="roadmap-heading" className="text-xl leading-7 font-semibold tracking-[-0.01em]">
            <Link
              href={`/roadmaps/${plan.roadmap.id}?version=${plan.versionNumber}`}
              className="underline-offset-4 hover:underline"
            >
              {plan.roadmap.title}
            </Link>
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-ink-muted">
            {position.isLive ? (
              <span aria-hidden="true" className="size-2 rounded-full bg-brand" />
            ) : null}
            <span className="text-ink">{position.label}</span>
          </p>
        </div>
        {figures.length > 0 ? (
          <dl className="flex flex-wrap gap-y-3 tabular [&>div]:pr-5 [&>div+div]:border-l [&>div+div]:border-line [&>div+div]:pl-5 [&>div:last-child]:pr-0">
            {figures.map((figure) => (
              <div key={figure.label}>
                <dt className="text-xs leading-4 text-ink-muted">{figure.label}</dt>
                <dd className="mt-0.5 text-[1.375rem] leading-7 font-semibold">
                  {figure.value}
                  {figure.unit ? (
                    <span className="ml-1 text-sm font-medium text-ink-muted">{figure.unit}</span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      {members.length > 0 ? (
        <>
          <h3 className="sr-only">Progress</h3>
          <BranchGraph plan={plan} members={members} />
          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
            <BranchGraphLegend showBand={position.isLive} />
            <Link
              href={`/groups/${groupId}/plan`}
              className="font-medium text-ink underline-offset-4 hover:underline"
            >
              Full schedule
            </Link>
          </div>
        </>
      ) : null}
    </section>
  );
}

/** This week's problems with who in the group has solved each, and the viewer's own toggles. */
export function WeekProblems({ plan, members }: { plan: GroupPlan; members: MemberProgress[] }) {
  const position = planPosition(plan);
  const week = position.featuredWeek ? plan.weeks[position.featuredWeek - 1] : null;
  if (!week) return null;
  const viewer = members.find((m) => m.isViewer);
  const solvedByViewer = new Set(viewer?.solvedProblemIds);
  const solvers = (problemId: string) =>
    members.filter((m) => m.solvedProblemIds.includes(problemId));
  const mine = week.items.filter((item) => solvedByViewer.has(item.problem.id)).length;
  const title = position.isLive ? "This week's problems" : `Week ${week.number}'s problems`;

  return (
    <section aria-labelledby="week-problems-heading" className="rounded-xl bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="week-problems-heading" className="text-[0.9375rem] font-semibold">
          {title}
        </h2>
        {week.items.length > 0 ? (
          <p className="text-ink-muted tabular">
            You: <span className="font-semibold text-ink">{mine}</span> of {week.items.length}
          </p>
        ) : null}
      </div>
      {week.items.length > 0 ? (
        <>
          <p className="mt-0.5 text-xs text-ink-muted">
            Avatars show who in the group has solved each one.
          </p>
          <ul className="mt-2 divide-y divide-rule" aria-label={`Week ${week.number} problems`}>
            {week.items.map((item) => (
              <ProblemRow
                key={item.roadmapItemId}
                problem={item.problem}
                sectionTitle={item.sectionTitle}
                leading={
                  <CompletionToggle
                    problemId={item.problem.id}
                    title={item.problem.title}
                    solved={solvedByViewer.has(item.problem.id)}
                  />
                }
              >
                <SolvedBy people={solvers(item.problem.id)} />
              </ProblemRow>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-3 text-ink-muted">No problems this week. A breather.</p>
      )}
    </section>
  );
}

/** The plan's settings at a glance, beside the members. */
export function PlanFacts({
  groupId,
  plan,
  timeZone,
}: {
  groupId: string;
  plan: GroupPlan;
  timeZone: string;
}) {
  const facts = [
    { label: "Roadmap", value: `${plan.roadmap.title} · version ${plan.versionNumber}` },
    {
      label: "Started",
      value: formatCalendarDate(plan.startDate, { weekday: "short", year: "numeric" }),
    },
    { label: "Pace", value: paceLabel(plan.pacing) },
    { label: "Time zone", value: zoneLabel(timeZone) },
  ];
  return (
    <section aria-labelledby="plan-facts-heading" className="rounded-xl bg-surface p-4 sm:p-5">
      <h2 id="plan-facts-heading" className="text-[0.9375rem] font-semibold">
        Plan
      </h2>
      <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
        {facts.map((fact) => (
          <div key={fact.label} className="contents">
            <dt className="text-ink-muted">{fact.label}</dt>
            <dd className="min-w-0 break-words">{fact.value}</dd>
          </div>
        ))}
      </dl>
      <Link
        href={`/groups/${groupId}/plan`}
        className="mt-3 inline-block font-medium text-ink underline-offset-4 hover:underline"
      >
        Full schedule
      </Link>
    </section>
  );
}
