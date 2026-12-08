import "server-only";
import { prisma } from "@branch/database";
import { formatWeekRange, fromDbDate } from "@branch/shared/calendar";
import { DomainError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { requireMembership } from "@/modules/groups/access";
import { codeFence, languageLabel } from "@/modules/integrations/languages";
import { blockedIds } from "@/modules/moderation/blocks";
import { shownPhoto } from "@/modules/profile/photo";
import {
  FEED_PAGE_SIZE,
  postIdSchema,
  REACTIONS,
  type CreatePostInput,
  type EditPostInput,
  type ReactionKindValue,
} from "./schemas";
import { threadInclude, toThread, type CommentThread } from "./threads";

// Posts belong to exactly one group. A feed is the union of the viewer's groups, so every read
// starts from the viewer's memberships, and every write checks membership of the post's group.

const POSTS_PER_MINUTE = 5;
/** Top-level comments shown inline under a feed post; the post's page pages through the rest. */
const FEED_THREADS = 20;

const postInclude = {
  author: {
    select: {
      id: true,
      name: true,
      image: true,
      profile: { select: { username: true, photo: true, photoUrl: true, attachSolutions: true } },
    },
  },
  group: { select: { id: true, name: true } },
  problem: { select: { id: true, title: true, leetcodeSlug: true, difficulty: true } },
  plan: {
    select: {
      startDate: true,
      roadmapVersion: { select: { roadmap: { select: { id: true, title: true } } } },
    },
  },
  submission: { select: { code: true, language: true } },
  studySession: { select: { startedAt: true, endedAt: true } },
  _count: { select: { comments: true } },
} as const;

/** Automatic posts the author hid, or whose solve was undone, show to no one. */
const visible = { hiddenAt: null, withdrawnAt: null } as const;

async function loadPostView(postId: string, viewerId: string) {
  if (!postIdSchema.safeParse(postId).success) return null;
  const post = await prisma.post.findUnique({ where: { id: postId }, include: postInclude });
  if (!post) return null;
  const membership = await prisma.groupMembership.findUnique({
    where: { groupId_userId: { groupId: post.groupId, userId: viewerId } },
  });
  return membership ? { post, membership } : null;
}

/**
 * A post the viewer may see and respond to: in one of their groups, and not hidden or withdrawn.
 * Anything else is NotFound, so a post's existence never leaks.
 */
export async function requireVisiblePost(viewerId: string, postId: string) {
  const found = await loadPostView(postId, viewerId);
  if (!found || found.post.hiddenAt || found.post.withdrawnAt) {
    throw new NotFoundError("We couldn't find that post.");
  }
  return found;
}

export type ReactionSummary = { kind: ReactionKindValue; count: number; mine: boolean }[];

/**
 * Counts of each reaction on each post, and which ones the viewer gave. Two queries per page.
 * Reactions from people the viewer blocked aren't counted for them.
 */
async function reactionSummaries(
  viewerId: string,
  postIds: string[],
  blocked: ReadonlySet<string> = new Set(),
) {
  const [counts, mine] = await Promise.all([
    prisma.reaction.groupBy({
      by: ["postId", "kind"],
      where: { postId: { in: postIds }, userId: { notIn: [...blocked] } },
      _count: { _all: true },
    }),
    prisma.reaction.findMany({
      where: { postId: { in: postIds }, userId: viewerId },
      select: { postId: true, kind: true },
    }),
  ]);
  const key = (postId: string, kind: string) => `${postId}:${kind}`;
  const countOf = new Map(counts.map((c) => [key(c.postId, c.kind), c._count._all]));
  const given = new Set(mine.map((m) => key(m.postId, m.kind)));
  return (postId: string): ReactionSummary =>
    REACTIONS.map(({ kind }) => ({
      kind,
      count: countOf.get(key(postId, kind)) ?? 0,
      mine: given.has(key(postId, kind)),
    }));
}

type Activity = {
  /** Solves: the problem's section in the group's current roadmap ("Sliding Window"). */
  topic: string | null;
  /** Solves: the week of the group's current plan that assigns the problem. */
  planWeek: number | null;
  /** Solves: that plan's roadmap title. */
  planRoadmap: string | null;
  /** Milestones: how many problems the finished week (or whole plan) held. */
  problemCount: number | null;
  /** Finished weeks: "Nov 30 – Dec 6". */
  weekDates: string | null;
};
const NO_ACTIVITY: Activity = {
  topic: null,
  planWeek: null,
  planRoadmap: null,
  problemCount: null,
  weekDates: null,
};

/**
 * What an automatic post's activity line shows beyond the post itself, for a page of posts in one
 * query: for a solve, the week and section of its group's *active* plan that assigns the problem
 * (only that group's plan, so nothing crosses groups; a replaced plan leaves difficulty alone);
 * for a milestone, how many problems its week or plan held. Derived on every read, never stored.
 */
async function activityContext(posts: PostRow[]): Promise<(post: PostRow) => Activity> {
  const solves = posts.filter((p) => (p.kind === "SOLVE" || p.kind === "RESOLVE") && p.problemId);
  const milestones = posts.filter(
    (p) => (p.kind === "WEEK_DONE" || p.kind === "PLAN_DONE") && p.planId,
  );
  if (solves.length === 0 && milestones.length === 0) return () => NO_ACTIVITY;
  const groupIds = [...new Set(solves.map((p) => p.groupId))];
  const problemIds = [...new Set(solves.map((p) => p.problemId!))];
  const planIds = [...new Set(milestones.map((p) => p.planId!))];
  const rows = await prisma.$queryRaw<
    {
      groupId: string | null;
      problemId: string | null;
      planId: string | null;
      weekNumber: number;
      topic: string | null;
      roadmap: string | null;
      count: number;
    }[]
  >`
    SELECT p."groupId", ri."problemId", NULL::uuid AS "planId", wa."weekNumber",
           s."title" AS "topic", r."title" AS "roadmap", 1 AS "count"
    FROM "weekly_assignment" wa
    JOIN "group_roadmap_plan" p ON p."id" = wa."planId" AND p."status" = 'ACTIVE'
    JOIN "roadmap_item" ri ON ri."id" = wa."roadmapItemId"
    JOIN "roadmap_section" s ON s."id" = ri."sectionId"
    JOIN "roadmap_version" v ON v."id" = p."roadmapVersionId"
    JOIN "roadmap" r ON r."id" = v."roadmapId"
    WHERE p."groupId" = ANY(${groupIds}::uuid[]) AND ri."problemId" = ANY(${problemIds}::uuid[])
    UNION ALL
    SELECT NULL, NULL, wa."planId", wa."weekNumber", NULL, NULL, count(*)::int
    FROM "weekly_assignment" wa
    WHERE wa."planId" = ANY(${planIds}::uuid[])
    GROUP BY wa."planId", wa."weekNumber"`;
  const solveRows = new Map(
    rows.filter((r) => r.groupId).map((r) => [`${r.groupId}:${r.problemId}`, r]),
  );
  const weekCounts = new Map(
    rows.filter((r) => r.planId).map((r) => [`${r.planId}:${r.weekNumber}`, r.count]),
  );
  const planTotals = new Map<string, number>();
  for (const r of rows) {
    if (r.planId) planTotals.set(r.planId, (planTotals.get(r.planId) ?? 0) + r.count);
  }
  return (post) => {
    if (post.kind === "SOLVE" || post.kind === "RESOLVE") {
      const row = solveRows.get(`${post.groupId}:${post.problemId}`);
      return row
        ? { ...NO_ACTIVITY, topic: row.topic, planWeek: row.weekNumber, planRoadmap: row.roadmap }
        : NO_ACTIVITY;
    }
    if (post.kind === "WEEK_DONE" && post.planId && post.weekNumber) {
      return {
        ...NO_ACTIVITY,
        problemCount: weekCounts.get(`${post.planId}:${post.weekNumber}`) ?? null,
        weekDates: post.plan
          ? formatWeekRange(fromDbDate(post.plan.startDate), post.weekNumber)
          : null,
      };
    }
    if (post.kind === "PLAN_DONE" && post.planId) {
      return { ...NO_ACTIVITY, problemCount: planTotals.get(post.planId) ?? null };
    }
    return NO_ACTIVITY;
  };
}

type PostRow = Awaited<
  ReturnType<typeof prisma.post.findMany<{ include: typeof postInclude }>>
>[number];

function toFeedItem(
  post: PostRow,
  viewerId: string,
  adminGroupIds: ReadonlySet<string>,
  reactions: ReactionSummary,
  blocked: ReadonlySet<string>,
  activity: Activity = NO_ACTIVITY,
) {
  const isAuthor = post.authorId === viewerId;
  const written = post.kind === "TEXT";
  // A shared study session is the author's choice, like a written post: deleted, not hidden.
  const chosen = written || post.kind === "STUDY";
  return {
    id: post.id,
    kind: post.kind,
    /** Set for TEXT posts, and the optional note on a STUDY post. */
    body: post.body,
    /** How long a shared study session lasted. */
    studyMs:
      post.studySession?.endedAt != null
        ? post.studySession.endedAt.getTime() - post.studySession.startedAt.getTime()
        : null,
    spoiler: post.spoiler,
    createdAt: post.createdAt,
    editedAt: post.editedAt,
    author: {
      id: post.author.id,
      name: post.author.name,
      username: post.author.profile?.username,
      photo: shownPhoto(post.author),
    },
    group: post.group,
    problem: post.problem,
    roadmap: post.plan?.roadmapVersion.roadmap ?? null,
    weekNumber: post.weekNumber,
    activity,
    /**
     * The author's code on a solve post, as a Markdown fence: only while their setting is still on
     * (turning it off hides it from every post at once).
     */
    solution:
      post.submission && post.author.profile?.attachSolutions
        ? {
            language: languageLabel(post.submission.language),
            markdown: codeFence(post.submission.code, post.submission.language),
          }
        : null,
    reactions,
    commentCount: post._count.comments,
    /** The viewer wrote or shared it. */
    mine: isAuthor,
    /** The viewer blocked its author: shown folded. */
    blocked: blocked.has(post.authorId),
    /** Someone else's written post or shared session; the admin removes rather than reports. */
    canReport: chosen && !isAuthor && !adminGroupIds.has(post.groupId),
    canBlock: !isAuthor,
    canEdit: written && isAuthor,
    // Automatic posts hold no member-written text to moderate; the author hides them instead.
    canDelete: chosen && (isAuthor || adminGroupIds.has(post.groupId)),
    canHide: !chosen && isAuthor,
  };
}
export type FeedItem = ReturnType<typeof toFeedItem> & {
  /** In a feed: the first top-level comments with their replies, shown inside the post. */
  threads?: CommentThread[];
};
export type FeedPage = {
  items: FeedItem[];
  nextCursor: string | null;
  /** The newest post after this page: where "Show more posts" lands. */
  firstOlderId: string | null;
};

/**
 * Newest first across the viewer's groups, or one group when `groupId` is given (404 for a group
 * the viewer isn't in). Cursor pagination on the time-ordered post ID.
 */
export async function listFeed(
  viewerId: string,
  options: { groupId?: string; before?: string; limit?: number } = {},
): Promise<FeedPage> {
  const limit = options.limit ?? FEED_PAGE_SIZE;
  const memberships = await prisma.groupMembership.findMany({
    where: { userId: viewerId },
    select: { groupId: true, role: true },
  });
  if (options.groupId) await requireMembership(viewerId, options.groupId);
  const groupIds = options.groupId ? [options.groupId] : memberships.map((m) => m.groupId);
  if (groupIds.length === 0) return { items: [], nextCursor: null, firstOlderId: null };

  const posts = await prisma.post.findMany({
    where: {
      groupId: { in: groupIds },
      ...visible,
      ...(options.before ? { id: { lt: options.before } } : {}),
    },
    orderBy: { id: "desc" },
    take: limit + 1,
    include: {
      ...postInclude,
      comments: {
        where: { parentId: null },
        orderBy: { id: "asc" },
        take: FEED_THREADS,
        include: threadInclude,
      },
    },
  });
  const admin = new Set(memberships.filter((m) => m.role === "ADMIN").map((m) => m.groupId));
  const page = posts.slice(0, limit);
  const blocked = await blockedIds(viewerId);
  const [reactionsOf, activityOf] = await Promise.all([
    reactionSummaries(
      viewerId,
      page.map((post) => post.id),
      blocked,
    ),
    activityContext(page),
  ]);
  return {
    items: page.map((post) => ({
      ...toFeedItem(post, viewerId, admin, reactionsOf(post.id), blocked, activityOf(post)),
      threads: post.comments.map((c) => toThread(c, viewerId, admin.has(post.groupId), blocked)),
    })),
    nextCursor: posts.length > limit ? page.at(-1)!.id : null,
    firstOlderId: posts[limit]?.id ?? null,
  };
}

/** One post, for its own page. */
export async function getPost(viewerId: string, postId: string): Promise<FeedItem> {
  const { post, membership } = await requireVisiblePost(viewerId, postId);
  const admin = new Set(membership.role === "ADMIN" ? [post.groupId] : []);
  const blocked = await blockedIds(viewerId);
  const [reactionsOf, activityOf] = await Promise.all([
    reactionSummaries(viewerId, [post.id], blocked),
    activityContext([post]),
  ]);
  return toFeedItem(post, viewerId, admin, reactionsOf(post.id), blocked, activityOf(post));
}

/** Groups the viewer can post to, each with the problems its active plan assigns. */
export async function listComposerGroups(viewerId: string) {
  const memberships = await prisma.groupMembership.findMany({
    where: { userId: viewerId },
    orderBy: { group: { name: "asc" } },
    select: {
      group: {
        select: {
          id: true,
          name: true,
          plans: {
            where: { status: "ACTIVE" },
            take: 1,
            select: {
              assignments: {
                orderBy: [{ weekNumber: "asc" }, { roadmapItem: { position: "asc" } }],
                select: {
                  roadmapItem: { select: { problem: { select: { id: true, title: true } } } },
                },
              },
            },
          },
        },
      },
    },
  });
  return memberships.map(({ group }) => ({
    id: group.id,
    name: group.name,
    problems: (group.plans[0]?.assignments ?? []).map((a) => a.roadmapItem.problem),
  }));
}
export type ComposerGroup = Awaited<ReturnType<typeof listComposerGroups>>[number];

export async function createPost(authorId: string, input: CreatePostInput, now = new Date()) {
  await requireMembership(authorId, input.groupId);
  if (input.problemId) {
    const problem = await prisma.problem.findUnique({ where: { id: input.problemId } });
    if (!problem)
      throw new DomainError("UNKNOWN_PROBLEM", "Choose a problem from the list.", "problemId");
  }
  const recent = await prisma.post.count({
    where: { authorId, createdAt: { gt: new Date(now.getTime() - 60_000) } },
  });
  if (recent >= POSTS_PER_MINUTE) {
    throw new DomainError("RATE_LIMITED", "You're posting quickly. Wait a minute and try again.");
  }
  return prisma.post.create({
    data: {
      groupId: input.groupId,
      authorId,
      body: input.body,
      problemId: input.problemId,
      spoiler: input.spoiler,
      createdAt: now,
    },
  });
}

/** Only the author edits. Non-members get NotFound; other members get Forbidden. */
export async function editPost(
  viewerId: string,
  postId: string,
  input: EditPostInput,
  now = new Date(),
) {
  const found = await loadPostView(postId, viewerId);
  if (!found) throw new NotFoundError("We couldn't find that post.");
  if (found.post.authorId !== viewerId)
    throw new ForbiddenError("Only the author can edit a post.");
  if (found.post.kind !== "TEXT") throw new ForbiddenError("Automatic posts can't be edited.");
  return prisma.post.update({
    where: { id: postId },
    data: { body: input.body, spoiler: input.spoiler, editedAt: now },
  });
}

/** The author, or the group's admin (recorded in the audit log), may delete a post. */
export async function deletePost(viewerId: string, postId: string) {
  const found = await loadPostView(postId, viewerId);
  if (!found) throw new NotFoundError("We couldn't find that post.");
  const { post, membership } = found;
  const isAuthor = post.authorId === viewerId;
  if (post.kind !== "TEXT" && post.kind !== "STUDY") {
    throw new ForbiddenError("Automatic posts can be hidden by their author, not deleted.");
  }
  if (!isAuthor && membership.role !== "ADMIN") {
    throw new ForbiddenError("Only the author or the group admin can delete a post.");
  }
  await prisma.$transaction(async (tx) => {
    await tx.post.delete({ where: { id: postId } });
    if (!isAuthor) {
      await tx.groupAuditEvent.create({
        data: {
          groupId: post.groupId,
          action: "POST_REMOVED",
          actorId: viewerId,
          subjectUserId: post.authorId,
          metadata: { postId },
        },
      });
    }
  });
  return { groupId: post.groupId };
}

/**
 * The author hides one of their automatic posts. It stays hidden, and because the row remains,
 * solving the problem again never posts it anew. Hiding twice is harmless.
 */
export async function hidePost(viewerId: string, postId: string, now = new Date()) {
  const found = await loadPostView(postId, viewerId);
  if (!found) throw new NotFoundError("We couldn't find that post.");
  if (found.post.authorId !== viewerId) {
    throw new ForbiddenError("Only the author can hide a post.");
  }
  if (found.post.kind === "TEXT") {
    throw new ForbiddenError("Posts you wrote can be deleted instead.");
  }
  await prisma.post.updateMany({ where: { id: postId, hiddenAt: null }, data: { hiddenAt: now } });
  return { groupId: found.post.groupId };
}
