"use client";

import { useActionState, useRef, useState } from "react";
import { CheckboxField } from "@/components/forms/checkbox-field";
import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { SearchSelect } from "@/components/forms/search-select";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { Avatar } from "@/components/user/avatar";
import { initialFormState } from "@/lib/form-state";
import { cn } from "@/lib/utils";
import { createPostAction } from "@/modules/feed/actions";
import { POST_BODY_MAX } from "@/modules/feed/limits";
import type { ComposerGroup } from "@/modules/feed/service";

const NO_PROBLEM = { value: "", label: "No problem" };
const FOLDED = "folded";

export type ComposerViewer = Pick<React.ComponentProps<typeof Avatar>, "name" | "photo"> & {
  id: string;
};

/**
 * Writes a post to one group. On Home the group is chosen; on a group page it is fixed. The
 * optional problem list is that group's plan, so a post can point at "this week's" problem.
 *
 * It starts as one line (the message field and Post) so the feed comes first, and opens in place
 * when someone clicks or types in it. The message field is the same element in both states, so
 * typing never loses focus; Cancel or Escape folds it back and leaves focus in the field. A post
 * that went through folds it too, with focus still on Post.
 */
export function Composer({
  groups,
  viewer,
  defaultGroupId,
}: {
  groups: ComposerGroup[];
  viewer: ComposerViewer;
  defaultGroupId?: string;
}) {
  const [state, action] = useActionState(createPostAction, initialFormState);
  const fixed = groups.length === 1;
  const [groupId, setGroupId] = useState(
    state.values?.groupId ?? defaultGroupId ?? groups[0]?.id ?? "",
  );
  const group = groups.find((g) => g.id === groupId);
  const problems = [
    NO_PROBLEM,
    ...(group?.problems ?? []).map((p) => ({ value: p.id, label: p.title })),
  ];
  // A successful post returns its ID; keying the fields on it clears them for the next post.
  const draftKey = state.status === "success" ? (state.data?.postId ?? "posted") : "draft";
  // Open for this draft; a successful post starts a new draft, which starts folded.
  const [openFor, setOpenFor] = useState<string | null>(null);
  // A failed post opens it to show what to fix, unless the person folded it since.
  const expanded = openFor === draftKey || (state.status === "error" && openFor !== FOLDED);
  const message = useRef<HTMLTextAreaElement>(null);
  const open = () => setOpenFor(draftKey);
  const fold = () => {
    setOpenFor(FOLDED);
    message.current?.focus();
  };

  return (
    <form
      action={action}
      noValidate
      aria-label="New post"
      className={cn(
        "flex rounded-xl bg-surface",
        expanded ? "flex-col gap-4 p-4 sm:p-5" : "flex-wrap items-center gap-3 p-3 sm:pl-4",
      )}
    >
      <FormAlert state={state} className={expanded ? undefined : "basis-full"} />
      {fixed || !expanded ? (
        <input type="hidden" name="groupId" value={groupId} />
      ) : (
        <FormField name="groupId" label="Post to" error={state.fieldErrors?.groupId}>
          {(props) => (
            <NativeSelect
              {...props}
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
      )}
      <Avatar
        userId={viewer.id}
        name={viewer.name}
        photo={viewer.photo}
        className={expanded ? "hidden" : "flex-none"}
      />
      <div key={draftKey} className={expanded ? "flex flex-col gap-4" : "min-w-0 flex-1"}>
        <FormField
          name="body"
          label={fixed ? `Post to ${group?.name ?? "this group"}` : "Message"}
          labelClassName={expanded ? undefined : "sr-only"}
          description={
            expanded ? (
              <>
                Ask for help, share a tip, or reflect on a problem. Markdown works, and{" "}
                <code>```python</code> starts highlighted code.
              </>
            ) : undefined
          }
          error={state.fieldErrors?.body}
        >
          {(props) => (
            <Textarea
              {...props}
              ref={message}
              rows={expanded ? undefined : 1}
              placeholder={
                fixed
                  ? `Post to ${group?.name ?? "this group"}: ask for help, share a tip`
                  : "Ask for help, share a tip, or say how your week is going"
              }
              className={
                expanded
                  ? undefined
                  : "min-h-10 resize-none overflow-hidden rounded-full px-4 whitespace-nowrap pointer-coarse:min-h-11"
              }
              onClick={open}
              onInput={open}
              onKeyDown={(event) => {
                if (event.key === "Escape" && expanded) {
                  event.preventDefault();
                  fold();
                }
              }}
              maxLength={POST_BODY_MAX}
              required
              defaultValue={state.status === "error" ? state.values?.body : undefined}
            />
          )}
        </FormField>
        {expanded && problems.length > 1 ? (
          <FormField
            name="problemId"
            label="About a problem (optional)"
            error={state.fieldErrors?.problemId}
          >
            {(props) => (
              <SearchSelect
                key={groupId}
                {...props}
                items={problems}
                defaultValue={state.status === "error" ? (state.values?.problemId ?? "") : ""}
                emptyText="No problem in this plan matches."
              />
            )}
          </FormField>
        ) : null}
        {expanded ? (
          <CheckboxField
            id="field-spoiler"
            name="spoiler"
            label="Contains spoilers"
            description="Code blocks stay folded until each reader opens them."
            defaultChecked={state.status === "error" && state.values?.spoiler === "on"}
          />
        ) : null}
      </div>
      <div className={expanded ? "flex justify-end gap-2" : "flex-none max-sm:hidden"}>
        {expanded ? (
          <Button type="button" variant="ghost" onClick={fold}>
            Cancel
          </Button>
        ) : null}
        <SubmitButton pendingLabel="Posting…">Post</SubmitButton>
      </div>
    </form>
  );
}
