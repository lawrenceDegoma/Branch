import Link from "next/link";
import { EmptyState } from "@/components/states/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { FEED_PAGE_SIZE, FEED_SHOW_MAX } from "@/modules/feed/limits";
import { groupByDay } from "@/modules/feed/days";
import type { ComposerGroup, FeedPage } from "@/modules/feed/service";
import { Composer, type ComposerViewer } from "./composer";
import { FocusFromHash } from "./focus-from-hash";
import { PostCard } from "./post-card";

/**
 * A feed: composer, posts newest first, then "Show more posts", which adds the next ten in place
 * (the count is in the URL, so reloading or going back keeps it) up to FEED_SHOW_MAX, after which
 * "Older posts" opens the next page. Used on Home (every group, filterable) and on a group page.
 */
export function Feed({
  page,
  composerGroups,
  viewer,
  basePath,
  query,
  showGroup,
  timeZone,
  filter,
  headingHidden = false,
  isOlderPage,
  before,
  show,
}: {
  page: FeedPage;
  composerGroups: ComposerGroup[];
  /** Shown beside the composer. */
  viewer: ComposerViewer;
  /** Path the "Older posts" link stays on, with `query` kept alongside the cursor. */
  basePath: string;
  query?: Record<string, string>;
  showGroup: boolean;
  timeZone: string;
  filter?: React.ReactNode;
  /** The page already says what this is (Home): keep the heading for screen readers only. */
  headingHidden?: boolean;
  isOlderPage: boolean;
  /** The cursor this page starts after, if it's an older page. */
  before?: string;
  /** How many posts this page shows. */
  show: number;
}) {
  const now = new Date();
  const more =
    page.nextCursor && page.firstOlderId && show < FEED_SHOW_MAX
      ? `${basePath}?${new URLSearchParams({
          ...query,
          ...(before ? { before } : {}),
          show: String(Math.min(show + FEED_PAGE_SIZE, FEED_SHOW_MAX)),
        })}#post-${page.firstOlderId}`
      : null;
  const older =
    page.nextCursor && !more
      ? `${basePath}?${new URLSearchParams({ ...query, before: page.nextCursor })}`
      : null;
  const newest = `${basePath}${query && Object.keys(query).length ? `?${new URLSearchParams(query)}` : ""}`;

  return (
    <section aria-labelledby="activity-heading" className="flex flex-col gap-4">
      {/* Focusable so focus has somewhere to go when a post is deleted or hidden. */}
      <h2
        id="activity-heading"
        tabIndex={-1}
        className={headingHidden ? "sr-only" : "text-[0.9375rem] font-semibold"}
      >
        Activity
      </h2>
      {filter}
      {isOlderPage ? (
        <Link
          href={newest}
          className={buttonVariants({ variant: "outline", className: "self-start" })}
        >
          Back to newest
        </Link>
      ) : composerGroups.length > 0 ? (
        <Composer groups={composerGroups} viewer={viewer} />
      ) : null}
      {page.items.length > 0 ? (
        // Day by day in the viewer's time zone: "Today", "Yesterday", then weekdays and dates.
        <div className="flex flex-col gap-3">
          {groupByDay(page.items, now, timeZone).map(({ day, label, items }, index) => (
            // Keyed by position too: posts are ordered by ID, so a day could in principle recur.
            <section
              key={`${day}-${index}`}
              aria-labelledby={`day-${day}-${index}`}
              className="flex flex-col gap-3"
            >
              <h3
                id={`day-${day}-${index}`}
                className="mt-2 ml-1 text-xs font-semibold tracking-[0.04em] text-ink-muted uppercase"
              >
                {label}
              </h3>
              <ol aria-label={`Posts, ${label}`} className="flex flex-col gap-3">
                {items.map((post) => (
                  <li key={post.id}>
                    <PostCard post={post} now={now} timeZone={timeZone} showGroup={showGroup} />
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState
          title={isOlderPage ? "No older posts" : "No posts yet"}
          description={
            isOlderPage
              ? "You've reached the beginning."
              : "Ask for help, share a tip, or say how this week is going. Only members of the group see it."
          }
        />
      )}
      {more ? (
        <Link
          href={more}
          scroll={false}
          className={buttonVariants({ variant: "outline", className: "self-center" })}
        >
          Show more posts
        </Link>
      ) : null}
      {older ? (
        <Link
          href={older}
          className={buttonVariants({ variant: "outline", className: "self-center" })}
        >
          Older posts
        </Link>
      ) : null}
      <FocusFromHash />
    </section>
  );
}

/** Group filter for Home: links, so the choice is in the URL and works without JavaScript. */
export function GroupFilter({
  groups,
  selected,
}: {
  groups: { id: string; name: string }[];
  selected?: string;
}) {
  if (groups.length < 2) return null;
  const options = [{ id: undefined, name: "All groups" }, ...groups];
  return (
    <nav aria-label="Filter by group">
      <ul className="flex flex-wrap gap-2">
        {options.map((option) => {
          const current = option.id === selected;
          return (
            <li key={option.id ?? "all"}>
              <Link
                href={option.id ? `/home?group=${option.id}` : "/home"}
                aria-current={current ? "page" : undefined}
                className={buttonVariants({ variant: current ? "secondary" : "ghost", size: "sm" })}
              >
                {option.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
