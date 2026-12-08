import { ArrowUpRight, Check, CircleCheck, Flag, RotateCw, Timer } from "lucide-react";
import Link from "next/link";
import { ConfirmAction } from "@/components/forms/confirm-action";
import { BlockedFold } from "@/components/moderation/blocked-fold";
import { ContentMenu } from "@/components/moderation/content-menu";
import { DifficultyPill } from "@/components/roadmaps/difficulty-pill";
import { Avatar } from "@/components/user/avatar";
import { formatDateTime, formatRelative } from "@/lib/format";
import { deletePostAction, hidePostAction } from "@/modules/feed/actions";
import { formatStudyTime } from "@/modules/study/duration";
import { mightBeLong } from "@/modules/feed/fold";
import type { FeedItem } from "@/modules/feed/service";
import { PostComments } from "./comments";
import { CommentsDisclosure, CommentsPanel, CommentsToggle } from "./comments-disclosure";
import { Markdown } from "./markdown";
import { LongPostFold } from "./long-post-fold";
import { EditableBody } from "./post-actions";
import { ReactionBar } from "./reactions";

export function PostCard({
  post,
  now,
  timeZone,
  showGroup,
  comments,
  commentsOpen = false,
  returnTo,
  foldLong = true,
}: {
  post: FeedItem;
  now: Date;
  timeZone: string;
  showGroup: boolean;
  /** The thread to show when comments open; by default, the threads the feed loaded. */
  comments?: React.ReactNode;
  commentsOpen?: boolean;
  /** Where to go after deleting or hiding the post, when the current page would be gone. */
  returnTo?: string;
  /** Fold a long post behind "Show more" (feeds); its own page shows it whole. */
  foldLong?: boolean;
}) {
  const headingId = `post-${post.id}-author`;
  const footer = (
    <>
      <ReactionBar postId={post.id} reactions={post.reactions} />
      <div className="ml-auto">
        <CommentsToggle postId={post.id} count={post.commentCount} />
      </div>
    </>
  );
  return (
    <article
      id={`post-${post.id}`}
      // Focusable, so "Show more posts" can move focus to the first new post.
      tabIndex={-1}
      aria-labelledby={headingId}
      className="flex scroll-mt-20 flex-col gap-3 rounded-xl bg-surface p-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
    >
      <CommentsDisclosure defaultOpen={commentsOpen}>
        <header className="flex items-center gap-3">
          <Avatar
            userId={post.author.id}
            name={post.author.name}
            photo={post.author.photo}
            className="size-10 text-sm"
          />
          <div className="min-w-0 flex-1">
            <p id={headingId} className="leading-5 font-semibold">
              {post.author.name}
            </p>
            <p className="text-xs leading-4 text-ink-muted">
              {showGroup ? (
                <>
                  <Link
                    href={`/groups/${post.group.id}`}
                    className="font-medium text-ink underline-offset-4 hover:underline"
                  >
                    {post.group.name}
                  </Link>
                  {" · "}
                </>
              ) : null}
              <time
                dateTime={post.createdAt.toISOString()}
                title={formatDateTime(post.createdAt, timeZone)}
              >
                {formatRelative(post.createdAt, now, timeZone)}
              </time>
              {post.editedAt ? <span> · edited</span> : null}
            </p>
          </div>
          <ContentMenu
            target={{ postId: post.id }}
            authorId={post.author.id}
            authorName={post.author.name}
            canReport={post.canReport}
            canBlock={post.canBlock}
          />
        </header>
        <BlockedFold blocked={post.blocked} name={post.author.name}>
          {post.kind === "TEXT" ? (
            <>
              {post.problem ? (
                <p className="flex flex-wrap items-center gap-2 text-ink-muted">
                  <span>About</span>
                  <ProblemLink problem={post.problem} />
                </p>
              ) : null}
              <EditableBody
                target="post"
                id={post.id}
                body={post.body ?? ""}
                spoiler={post.spoiler}
                canEdit={post.canEdit}
                canDelete={post.canDelete}
                footer={footer}
                returnTo={returnTo}
              >
                {foldLong && mightBeLong(post.body ?? "") ? (
                  <LongPostFold postId={post.id}>
                    <Markdown spoiler={post.spoiler}>{post.body ?? ""}</Markdown>
                  </LongPostFold>
                ) : (
                  <Markdown spoiler={post.spoiler}>{post.body ?? ""}</Markdown>
                )}
              </EditableBody>
            </>
          ) : (
            <>
              <ActivityBody post={post} />
              {post.kind === "STUDY" && post.body ? (
                <div className="sm:pl-[1.875rem]">
                  <Markdown>{post.body}</Markdown>
                </div>
              ) : null}
              {post.solution ? (
                <div className="flex flex-col gap-1">
                  <p className="text-xs text-ink-muted">{post.solution.language} code</p>
                  <Markdown spoiler>{post.solution.markdown}</Markdown>
                </div>
              ) : null}
              <div className="-mb-1 flex flex-wrap items-center gap-1 border-t border-line pt-3">
                {footer}
                {post.kind === "STUDY" && post.canDelete ? (
                  <div>
                    <ConfirmAction
                      action={deletePostAction}
                      fields={{ postId: post.id, ...(returnTo ? { returnTo } : {}) }}
                      focusAfterRemoval="activity-heading"
                      trigger="Delete"
                      title="Delete this post?"
                      description={
                        post.mine
                          ? "It disappears from the group's feed, with its comments. The session itself stays in your study time."
                          : "You're removing a member's post as the group admin. It disappears from the group's feed and the removal is recorded in the group's activity log."
                      }
                      confirmLabel="Delete post"
                      pendingLabel="Deleting…"
                      destructive
                    />
                  </div>
                ) : null}
                {post.canHide ? (
                  <div>
                    <ConfirmAction
                      action={hidePostAction}
                      fields={{ postId: post.id, ...(returnTo ? { returnTo } : {}) }}
                      focusAfterRemoval="activity-heading"
                      trigger="Hide"
                      title="Hide this post?"
                      description="It disappears from the group's feed for everyone and won't be posted again. Your progress doesn't change."
                      confirmLabel="Hide post"
                      pendingLabel="Hiding…"
                    />
                  </div>
                ) : null}
              </div>
            </>
          )}
        </BlockedFold>
        <CommentsPanel postId={post.id}>
          {comments ?? (
            <PostComments
              postId={post.id}
              threads={post.threads ?? []}
              total={post.commentCount}
              now={now}
              timeZone={timeZone}
            />
          )}
        </CommentsPanel>
      </CommentsDisclosure>
    </article>
  );
}

function ProblemLink({ problem }: { problem: NonNullable<FeedItem["problem"]> }) {
  return (
    <>
      <a
        href={`https://leetcode.com/problems/${problem.leetcodeSlug}/`}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-ink underline-offset-4 hover:underline"
      >
        {problem.title}
        <span className="sr-only"> (opens LeetCode in a new tab)</span>
      </a>
      <DifficultyPill difficulty={problem.difficulty} />
    </>
  );
}

/** A problem's title as a link to LeetCode, for an activity's title line. */
function ProblemTitle({ problem }: { problem: NonNullable<FeedItem["problem"]> }) {
  return (
    <a
      href={`https://leetcode.com/problems/${problem.leetcodeSlug}/`}
      target="_blank"
      rel="noopener noreferrer"
      className="text-ink underline-offset-4 hover:underline"
    >
      {problem.title}
      <ArrowUpRight aria-hidden className="ml-0.5 inline size-4 align-[-2px] text-ink-faint" />
      <span className="sr-only"> (opens LeetCode in a new tab)</span>
    </a>
  );
}

const titleLine =
  "flex items-start gap-2.5 text-[1.0625rem]/6 font-semibold tracking-[-0.01em] sm:text-lg/6";
const titleIcon = "mt-0.5 size-5 flex-none text-brand";

/**
 * An automatic post as an activity: a title line (the orange mark is progress data), then what
 * the post already shares, laid out as stats. Solves show their week and section of the group's
 * plan; milestones draw the finished week as one branch.
 */
function ActivityBody({ post }: { post: FeedItem }) {
  if ((post.kind === "SOLVE" || post.kind === "RESOLVE") && post.problem) {
    const Icon = post.kind === "SOLVE" ? CircleCheck : RotateCw;
    const { topic, planWeek, planRoadmap } = post.activity;
    return (
      <div className="flex flex-col gap-3">
        <p className={titleLine}>
          <Icon aria-hidden className={titleIcon} />
          <span>
            <span className="font-medium text-ink-muted">Solved</span>{" "}
            <ProblemTitle problem={post.problem} />
            {post.kind === "RESOLVE" ? (
              <span className="font-medium text-ink-muted"> again</span>
            ) : null}
          </span>
        </p>
        <dl className="grid grid-cols-2 justify-start gap-x-5 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-0 sm:pl-[1.875rem]">
          <Stat label="Difficulty">
            <DifficultyPill difficulty={post.problem.difficulty} />
          </Stat>
          {topic ? <Stat label="Topic">{topic}</Stat> : null}
          {planWeek && planRoadmap ? (
            <Stat label="Roadmap" wide>
              Week {planWeek} · {planRoadmap}
            </Stat>
          ) : null}
        </dl>
      </div>
    );
  }
  if (post.kind === "STUDY") {
    return (
      <p className={titleLine}>
        <Timer aria-hidden className={titleIcon} />
        <span>
          {post.studyMs !== null ? `Studied for ${formatStudyTime(post.studyMs)}` : "Studied"}
        </span>
      </p>
    );
  }
  const roadmap = post.roadmap?.title;
  const { problemCount, weekDates } = post.activity;
  const weekDone = post.kind === "WEEK_DONE";
  return (
    <div className="flex flex-col gap-3">
      <p className={titleLine}>
        <span className="-mt-1 flex size-8 flex-none items-center justify-center rounded-full bg-brand-soft text-brand-ink">
          <Flag aria-hidden className="size-4" />
        </span>
        <span>
          {weekDone
            ? `Finished week ${post.weekNumber} of ${roadmap}`
            : `Finished every problem in ${roadmap}`}
        </span>
      </p>
      {problemCount ? (
        <MilestoneBranch
          count={problemCount}
          label={
            weekDone
              ? `All ${problemCount} problems of week ${post.weekNumber} solved`
              : `All ${problemCount} problems of ${roadmap} solved`
          }
          caption={
            weekDone
              ? `Week ${post.weekNumber}${weekDates ? ` · ${weekDates}` : ""}`
              : `Every week of ${roadmap}`
          }
        />
      ) : null}
    </div>
  );
}

function Stat({
  label,
  wide = false,
  children,
}: {
  label: string;
  /** Takes a row of its own on narrow screens. */
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={
        "min-w-0 sm:border-l sm:border-line sm:px-5 sm:first:border-l-0 sm:first:pl-0" +
        (wide ? " col-span-2" : "")
      }
    >
      <dt className="text-xs leading-4 text-ink-muted">{label}</dt>
      <dd className="mt-0.5 flex min-h-[22px] items-center text-[0.9375rem]/[22px] font-medium">
        {children}
      </dd>
    </div>
  );
}

/** Up to this many problems get a node each; past it the branch is one line. */
export const MILESTONE_NODES_MAX = 12;

/** A finished week (or plan) drawn as one branch of solved problems ending in a check. */
function MilestoneBranch({
  count,
  label,
  caption,
}: {
  count: number;
  label: string;
  caption: string;
}) {
  const nodes = count <= MILESTONE_NODES_MAX ? count - 1 : 0;
  return (
    <div className="rounded-lg bg-raised px-4 pt-4 pb-3.5 sm:ml-[2.625rem]">
      <div role="img" aria-label={label} className="relative flex h-6 items-center justify-between">
        <span aria-hidden className="absolute inset-x-1.5 top-1/2 -mt-px h-0.5 bg-brand" />
        {Array.from({ length: nodes }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className="relative size-3 rounded-full bg-brand ring-3 ring-raised"
          />
        ))}
        <span
          aria-hidden
          className="relative flex size-6 items-center justify-center rounded-full bg-brand text-ground ring-3 ring-raised"
        >
          <Check className="size-3.5" strokeWidth={3} />
        </span>
      </div>
      <p className="mt-2.5 flex flex-wrap justify-between gap-x-3 text-xs leading-4 text-ink-muted">
        <span>{caption}</span>
        <span>
          <b className="font-semibold text-ink tabular">
            {count} of {count}
          </b>{" "}
          problems
        </span>
      </p>
    </div>
  );
}
