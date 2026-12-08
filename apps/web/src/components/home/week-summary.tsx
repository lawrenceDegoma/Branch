import type { CalendarDate } from "@branch/shared/calendar";
import Link from "next/link";
import { ProgressBar } from "@/components/progress/progress-bar";
import { WeekColumns } from "@/components/stats/week-columns";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { HomeView } from "@/modules/progress/service";

/** Up to this many assigned problems get a segment each; past it the bar is continuous. */
export const SEGMENTS_MAX = 20;

/**
 * "Your week": a large count of this week's assigned problems solved, one segment per problem,
 * and on wide screens the last weeks of your own solves (private, like Stats). On narrow screens
 * it's the compact card above the feed, with reviews due in its stat row.
 */
export function WeekSummary({
  summary,
  recent,
  weekLink = false,
}: {
  summary: HomeView["summary"];
  /** Your solves in each recent week, oldest first, ending with this week. */
  recent: { week: CalendarDate; value: number }[];
  /** Narrow screens list this week's problems below the feed; link down to them. */
  weekLink?: boolean;
}) {
  const { solved, total } = summary.thisWeek;
  const recentTotal = recent.reduce((sum, week) => sum + week.value, 0);
  return (
    <section aria-labelledby="week-summary-heading" className="rounded-xl bg-surface p-4 sm:p-5">
      <h2 id="week-summary-heading" className="text-[0.9375rem] leading-5 font-semibold">
        Your week
      </h2>
      {total > 0 ? (
        <>
          {/* One sentence for screen readers and tests: "4 of 10 assigned problems solved…". */}
          <p className="mt-2 tabular xl:mt-3">
            <span className="text-[2.75rem] leading-none font-semibold tracking-[-0.03em] xl:text-[3.5rem]">
              {solved}
            </span>{" "}
            <span className="ml-1 text-xl leading-6 font-medium text-ink-muted">of {total}</span>{" "}
            <span className="mt-1 block text-ink-muted">assigned problems solved this week</span>
          </p>
          <Segments solved={solved} total={total} />
        </>
      ) : (
        <>
          <p className="mt-2 text-xl leading-7 font-semibold">No problems assigned this week</p>
          <p className="mt-1 text-ink-muted">
            {summary.backlog > 0
              ? "Earlier weeks' problems wait in your backlog."
              : "You're all caught up."}
          </p>
        </>
      )}
      <div className="mt-5 hidden border-t border-line pt-4 xl:block">
        <WeekColumns
          id="home-solved-weeks"
          compact
          data={recent}
          format={(value) => `${value} solved`}
          unit="Problems solved"
          summary={`Problems you solved each week for the last ${recent.length} weeks: ${recentTotal} in all, ${recent.at(-1)?.value ?? 0} this week.`}
          caption={
            <p className="flex justify-between text-xs leading-4 text-ink-muted">
              <span>Solved each week</span>
              <span>Last {recent.length} weeks</span>
            </p>
          }
        />
      </div>
      <dl className="mt-4 grid grid-cols-3 border-t border-line pt-4 tabular [&>div+div]:border-l [&>div+div]:border-line [&>div+div]:pl-3.5">
        <Figure label="Backlog" value={summary.backlog} />
        <Figure label="Ahead" value={summary.ahead} />
        <Figure label="Reviews due" value={summary.reviewsDue} className="xl:hidden" />
        <Figure label="In total" value={summary.totalSolved} className="hidden xl:block" />
      </dl>
      <div className="mt-4 hidden flex-wrap items-center justify-between gap-3 border-t border-line pt-4 xl:flex">
        <p className="flex items-baseline gap-1.5">
          <span className="text-[1.375rem] leading-7 font-semibold tabular">
            {summary.reviewsDue}
          </span>
          <span className="text-ink-muted">
            {summary.reviewsDue === 1 ? "review due" : "reviews due"}
          </span>
        </p>
        <Link href="/review" className={buttonVariants({ variant: "outline", size: "sm" })}>
          See reviews
        </Link>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
        <Link href="/stats" className="font-medium text-ink underline-offset-4 hover:underline">
          Your stats
        </Link>
        <Link
          href="/review"
          className="font-medium text-ink underline-offset-4 hover:underline xl:hidden"
        >
          See reviews
        </Link>
        {weekLink ? (
          <a
            href="#this-week"
            className="font-medium text-ink underline-offset-4 hover:underline xl:hidden"
          >
            This week&apos;s problems
          </a>
        ) : null}
      </div>
    </section>
  );
}

function Figure({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-xs leading-4 text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-xl leading-7 font-semibold xl:text-[1.375rem]">{value}</dd>
    </div>
  );
}

/** One segment per assigned problem, solved ones orange. Decorative: the count says it. */
function Segments({ solved, total }: { solved: number; total: number }) {
  if (total > SEGMENTS_MAX)
    return <ProgressBar value={solved} total={total} className="mt-3 h-2" />;
  return (
    <span aria-hidden className="mt-3 flex gap-[3px]">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn("h-2 flex-1 rounded-[3px]", i < solved ? "bg-brand" : "bg-raised")}
        />
      ))}
    </span>
  );
}
