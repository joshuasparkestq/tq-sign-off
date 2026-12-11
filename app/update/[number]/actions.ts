"use server";

import { describeError, repoConfig, userOctokit } from "@/lib/github";

export interface ActionResult {
  ok: boolean;
  message: string;
  /** self-approval: the viewer opened the PR. head-moved: reload. */
  code?: "self-approval" | "head-moved" | "not-signed-in" | "approved-not-merged";
}

const notSignedIn: ActionResult = { ok: false, code: "not-signed-in", message: "You are not signed in. Sign in and try again." };

function isSelfApproval(e: unknown) {
  const msg = typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : "";
  const status = typeof e === "object" && e && "status" in e ? Number((e as { status: unknown }).status) : 0;
  return status === 422 && /own pull request/i.test(msg);
}

async function merge(number: number, headSha: string): Promise<ActionResult> {
  const octokit = await userOctokit();
  if (!octokit) return notSignedIn;
  const { owner, repo } = repoConfig();
  try {
    const { data } = await octokit.pulls.merge({ owner, repo, pull_number: number, merge_method: "merge", sha: headSha });
    return { ok: data.merged, message: data.merged ? "Approved. These items are now the agreed version." : data.message };
  } catch (e) {
    const d = describeError(e, "approve this update");
    return { ok: false, code: d.status === 409 ? "head-moved" : undefined, message: d.message };
  }
}

export async function approveAndMerge(number: number, headSha: string): Promise<ActionResult> {
  const octokit = await userOctokit();
  if (!octokit) return notSignedIn;
  const { owner, repo } = repoConfig();
  try {
    await octokit.pulls.createReview({ owner, repo, pull_number: number, commit_id: headSha, event: "APPROVE" });
  } catch (e) {
    if (isSelfApproval(e)) {
      return {
        ok: false,
        code: "self-approval",
        message: "You prepared this update yourself, so it cannot carry your approval. You can still make it the agreed version.",
      };
    }
    const d = describeError(e, "approve this update");
    return { ok: false, code: d.status === 409 || d.status === 422 ? "head-moved" : undefined, message: d.message };
  }
  const merged = await merge(number, headSha);
  if (merged.ok) return { ok: true, message: "Approved. These items are now the agreed version." };
  return { ...merged, code: merged.code ?? "approved-not-merged", message: `Your approval is recorded, but the update is not yet the agreed version. ${merged.message}` };
}

export async function mergeOnly(number: number, headSha: string): Promise<ActionResult> {
  return merge(number, headSha);
}

export async function requestChanges(number: number, headSha: string, comment: string): Promise<ActionResult> {
  const body = comment.trim();
  if (!body) return { ok: false, message: "Say what needs to change." };
  const octokit = await userOctokit();
  if (!octokit) return notSignedIn;
  const { owner, repo } = repoConfig();
  try {
    await octokit.pulls.createReview({ owner, repo, pull_number: number, commit_id: headSha, event: "REQUEST_CHANGES", body });
    return { ok: true, message: "Sent back to the team." };
  } catch (e) {
    if (isSelfApproval(e)) {
      return { ok: false, message: "You prepared this update yourself, so you cannot send it back. Comment on the items instead." };
    }
    const d = describeError(e, "ask for changes");
    return { ok: false, code: d.status === 409 ? "head-moved" : undefined, message: d.message };
  }
}

export async function commentOnRecord(
  number: number,
  headSha: string,
  path: string,
  recordId: string | null,
  text: string,
): Promise<ActionResult> {
  const comment = text.trim();
  if (!comment) return { ok: false, message: "Write a comment first." };
  const octokit = await userOctokit();
  if (!octokit) return notSignedIn;
  const { owner, repo } = repoConfig();
  const body = recordId ? `${recordId}: ${comment}` : comment;
  try {
    await octokit.pulls.createReview({
      owner,
      repo,
      pull_number: number,
      commit_id: headSha,
      event: "COMMENT",
      comments: [{ path, line: 1, side: "RIGHT", body }],
    });
    return { ok: true, message: "Comment posted." };
  } catch (e) {
    // Line 1 may sit outside the changed lines of a modified file. Fall back to a comment on the whole file.
    const status = describeError(e).status;
    if (status === 422) {
      try {
        await octokit.pulls.createReviewComment({
          owner,
          repo,
          pull_number: number,
          commit_id: headSha,
          path,
          body,
          subject_type: "file",
        });
        return { ok: true, message: "Comment posted." };
      } catch (e2) {
        return { ok: false, message: describeError(e2, "comment on this item").message };
      }
    }
    return { ok: false, code: status === 409 ? "head-moved" : undefined, message: describeError(e, "comment on this item").message };
  }
}
