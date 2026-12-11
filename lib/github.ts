import "server-only";
import { Octokit } from "@octokit/rest";
import { headers } from "next/headers";
import { getToken } from "next-auth/jwt";
import { parseCitations, parseRecord, idFromPath } from "@/lib/records/parse";
import { diffRecord, sortForReview, summarise } from "@/lib/records/diff";
import { runChecks } from "@/lib/records/checks";
import { fileRole, findTranscriptLine } from "@/lib/records/files";
import type { CheckWarning, Citation, ParsedRecord, RecordChange } from "@/lib/records/types";

export function repoConfig() {
  const owner = process.env.GITHUB_REPO_OWNER;
  const repo = process.env.GITHUB_REPO_NAME;
  if (!owner || !repo) {
    throw new ConfigError("GITHUB_REPO_OWNER and GITHUB_REPO_NAME must be set.");
  }
  return { owner, repo };
}

export class ConfigError extends Error {}

/** Read the signed-in person's GitHub token from the encrypted session cookie. Server only. */
async function accessToken(): Promise<string | null> {
  const h = await headers();
  const cookie = h.get("cookie") ?? "";
  const secureCookie = cookie.includes("__Secure-authjs.session-token");
  const token = await getToken({ req: { headers: h }, secret: process.env.AUTH_SECRET, secureCookie });
  return typeof token?.accessToken === "string" ? token.accessToken : null;
}

export async function userOctokit(): Promise<Octokit | null> {
  const token = await accessToken();
  return token ? new Octokit({ auth: token, userAgent: "po-review-app" }) : null;
}

/** Plain words for a GitHub error. The product owner never sees the word GitHub. */
export function describeError(e: unknown, action = "load this"): { status: number | null; message: string } {
  const status = typeof e === "object" && e && "status" in e ? Number((e as { status: unknown }).status) : null;
  const ghMessage = typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : "";
  switch (status) {
    case 401:
      return { status, message: "Your sign-in has expired. Sign out and sign in again." };
    case 403:
    case 429:
      if (status === 429 || /rate limit/i.test(ghMessage)) {
        return { status, message: "Too many requests just now. Try again in a few minutes." };
      }
      return {
        status,
        message: `You do not have access to ${action}. Ask the TQ IMA team to add you.`,
      };
    case 404:
      return {
        status,
        message: `You do not have access to ${action}. Ask the TQ IMA team to add you.`,
      };
    case 405:
      return {
        status,
        message: "This update could not be approved yet. The team may need to fix a clash first.",
      };
    case 409:
      return {
        status,
        message: "The update changed while you were reviewing it. The page has been reloaded with the latest version.",
      };
    default:
      return { status, message: ghMessage || `Something went wrong while trying to ${action}.` };
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type MergeStatus = "can-merge" | "conflicts" | "blocked" | "checking" | "draft" | "merged" | "closed";

export function mergeStatus(pr: {
  state: string;
  merged?: boolean | null;
  merged_at?: string | null;
  draft?: boolean | null;
  mergeable?: boolean | null;
  mergeable_state?: string | null;
}): MergeStatus {
  if (pr.merged || pr.merged_at) return "merged";
  if (pr.state === "closed") return "closed";
  if (pr.draft) return "draft";
  if (pr.mergeable === false || pr.mergeable_state === "dirty") return "conflicts";
  if (pr.mergeable_state === "blocked") return "blocked";
  if (pr.mergeable === null || pr.mergeable === undefined || pr.mergeable_state === "unknown") return "checking";
  return "can-merge";
}

async function getPull(octokit: Octokit, number: number) {
  const { owner, repo } = repoConfig();
  let { data } = await octokit.pulls.get({ owner, repo, pull_number: number });
  if (data.state === "open" && data.mergeable === null) {
    // GitHub works out mergeability in the background. Ask once more.
    await sleep(1500);
    ({ data } = await octokit.pulls.get({ owner, repo, pull_number: number }));
  }
  return data;
}

async function listFiles(octokit: Octokit, number: number) {
  const { owner, repo } = repoConfig();
  return octokit.paginate(octokit.pulls.listFiles, { owner, repo, pull_number: number, per_page: 100 });
}

export interface PrListItem {
  number: number;
  title: string;
  author: string;
  createdAt: string;
  closedAt: string | null;
  recordCount: number;
  newCount: number;
  changedCount: number;
  inputs: string[];
  merge: MergeStatus;
  url: string;
}

export async function listPulls(octokit: Octokit, which: "open" | "closed"): Promise<PrListItem[]> {
  const { owner, repo } = repoConfig();
  const { data } = await octokit.pulls.list({
    owner,
    repo,
    state: which,
    sort: which === "open" ? "created" : "updated",
    direction: "desc",
    per_page: which === "open" ? 50 : 15,
  });
  return Promise.all(
    data.map(async (pr) => {
      const [files, full] = await Promise.all([
        listFiles(octokit, pr.number),
        which === "open" ? getPull(octokit, pr.number) : Promise.resolve(null),
      ]);
      return {
        number: pr.number,
        title: pr.title,
        author: pr.user?.login ?? "unknown",
        createdAt: pr.created_at,
        closedAt: pr.merged_at ?? pr.closed_at,
        recordCount: files.filter((f) => fileRole(f.filename) === "record").length,
        newCount: files.filter((f) => fileRole(f.filename) === "record" && f.status === "added").length,
        changedCount: files.filter((f) => fileRole(f.filename) === "record" && f.status !== "added").length,
        inputs: files.filter((f) => fileRole(f.filename) === "input" && f.status === "added").map((f) => f.filename),
        merge: mergeStatus(full ?? { ...pr, mergeable: null }),
        url: pr.html_url,
      };
    }),
  );
}

async function readFile(octokit: Octokit, path: string, ref: string): Promise<string | null> {
  const { owner, repo } = repoConfig();
  try {
    const res = await octokit.repos.getContent({ owner, repo, path, ref, mediaType: { format: "raw" } });
    return typeof res.data === "string" ? res.data : null;
  } catch (e) {
    if (describeError(e).status === 404) return null;
    throw e;
  }
}

export interface Quote {
  citation: Citation;
  line: string | null;
  url: string;
}

export interface LinkTarget {
  id: string;
  /** Anchor on this page when the record changes in the same pull request. */
  anchor: string | null;
  /** File on main otherwise. */
  url: string | null;
}

export interface ReviewRecord extends RecordChange {
  fileUrl: string;
  quotes: Record<string, Quote>;
  links: Record<string, LinkTarget[]>;
  warnings: CheckWarning[];
}

export interface PlainFile {
  path: string;
  status: string;
  additions: number;
  deletions: number;
  url: string;
}

export interface PrReview {
  number: number;
  title: string;
  url: string;
  author: string;
  viewerIsAuthor: boolean;
  createdAt: string;
  closedAt: string | null;
  merge: MergeStatus;
  mergeableState: string | null;
  headSha: string;
  baseRef: string;
  inputsAdded: PlainFile[];
  citedInput: { path: string; url: string } | null;
  records: ReviewRecord[];
  otherFiles: PlainFile[];
  checks: CheckWarning[];
  summary: ReturnType<typeof summarise>;
}

export async function loadReview(octokit: Octokit, number: number, viewer: string | null): Promise<PrReview> {
  const { owner, repo } = repoConfig();
  const pr = await getPull(octokit, number);
  const headSha = pr.head.sha;
  const baseSha = pr.base.sha;
  const blob = (ref: string, path: string) =>
    `https://github.com/${owner}/${repo}/blob/${ref}/${path.split("/").map(encodeURIComponent).join("/")}`;

  const [files, tree] = await Promise.all([
    listFiles(octokit, number),
    octokit.git.getTree({ owner, repo, tree_sha: pr.base.ref, recursive: "1" }),
  ]);

  // Record IDs on main, from file names.
  const mainIds = new Map<string, string[]>();
  for (const entry of tree.data.tree) {
    if (entry.type !== "blob" || !entry.path || fileRole(entry.path) !== "record") continue;
    const id = idFromPath(entry.path);
    if (id) mainIds.set(id, [...(mainIds.get(id) ?? []), entry.path]);
  }

  const plain = (f: (typeof files)[number]): PlainFile => ({
    path: f.filename,
    status: f.status,
    additions: f.additions,
    deletions: f.deletions,
    url: blob(f.status === "removed" ? baseSha : headSha, f.filename),
  });

  const recordFiles = files.filter((f) => fileRole(f.filename) === "record");
  const inputsAdded = files.filter((f) => fileRole(f.filename) === "input" && f.status !== "removed").map(plain);
  const otherFiles = files.filter((f) => fileRole(f.filename) === "other").map(plain);

  const changes = await Promise.all(
    recordFiles.map(async (f) => {
      const basePath = f.previous_filename ?? f.filename;
      const [baseText, headText] = await Promise.all([
        f.status === "added" ? null : readFile(octokit, basePath, baseSha),
        f.status === "removed" ? null : readFile(octokit, f.filename, headSha),
      ]);
      const base: ParsedRecord | null = baseText === null ? null : parseRecord(basePath, baseText);
      const head: ParsedRecord | null = headText === null ? null : parseRecord(f.filename, headText);
      return diffRecord(f.filename, f.status, base, head, f.previous_filename ?? null);
    }),
  );
  const sorted = sortForReview(changes);
  const checks = runChecks(sorted, mainIds);

  // Every citation the reviewer sees: the record's source and its new change history rows.
  const citationsOf = (c: RecordChange): Citation[] => {
    const r = c.head ?? c.base;
    const fromRows = c.newHistoryRows.flatMap((row) => parseCitations(row.source));
    return [...(r?.sources ?? []), ...fromRows];
  };
  const inputPaths = new Set(sorted.flatMap((c) => citationsOf(c).filter((x) => x.time).map((x) => x.path)));
  const inputTexts = new Map<string, string | null>();
  await Promise.all(
    [...inputPaths].map(async (p) => inputTexts.set(p, await readFile(octokit, p, headSha))),
  );

  const changedIds = new Set(sorted.map((c) => c.id).filter(Boolean));
  const linkTarget = (id: string): LinkTarget => {
    if (changedIds.has(id)) return { id, anchor: `rec-${id}`, url: null };
    const path = mainIds.get(id)?.[0];
    return { id, anchor: null, url: path ? blob(pr.base.ref, path) : null };
  };

  const records: ReviewRecord[] = sorted.map((c) => {
    const quotes: Record<string, Quote> = {};
    for (const cit of citationsOf(c)) {
      const text = inputTexts.get(cit.path);
      let line: string | null = null;
      let url = blob(headSha, cit.path);
      if (cit.time && text) {
        line = findTranscriptLine(text, cit.time);
        const n = line ? text.split(/\r?\n/).findIndex((l) => l.trim() === line) + 1 : 0;
        if (n > 0) url = `${url}?plain=1#L${n}`;
      }
      quotes[cit.raw] = { citation: cit, line, url };
    }
    const r = c.head ?? c.base;
    const links: Record<string, LinkTarget[]> = {};
    for (const [field, ids] of Object.entries(r?.links ?? {})) links[field] = ids.map(linkTarget);
    return {
      ...c,
      fileUrl: blob(c.action === "removed" ? baseSha : headSha, c.path),
      quotes,
      links,
      warnings: checks.filter((w) => w.path === c.path),
    };
  });

  // The input this PR came from: one it adds, or else the one its records cite most.
  let citedInput: string | null = null;
  if (!inputsAdded.length) {
    const counts = new Map<string, number>();
    for (const c of sorted) for (const cit of c.head?.sources ?? []) counts.set(cit.path, (counts.get(cit.path) ?? 0) + 1);
    citedInput = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }

  return {
    number: pr.number,
    title: pr.title,
    url: pr.html_url,
    author: pr.user?.login ?? "unknown",
    viewerIsAuthor: !!viewer && viewer.toLowerCase() === (pr.user?.login ?? "").toLowerCase(),
    createdAt: pr.created_at,
    closedAt: pr.merged_at ?? pr.closed_at,
    merge: mergeStatus(pr),
    mergeableState: pr.mergeable_state ?? null,
    headSha,
    baseRef: pr.base.ref,
    inputsAdded,
    citedInput: citedInput ? { path: citedInput, url: blob(headSha, citedInput) } : null,
    records,
    otherFiles,
    checks,
    summary: summarise(sorted),
  };
}

/**
 * Development only: read the repo with a personal token so the screens can be checked
 * without an OAuth app. Never used for writes: the actions call userOctokit only.
 */
export function devReadOctokit(): Octokit | null {
  if (process.env.NODE_ENV !== "development") return null;
  if (process.env.DEV_READ_TOKEN) return new Octokit({ auth: process.env.DEV_READ_TOKEN, userAgent: "po-review-app-dev" });
  // Anonymous reads work on a public repo, limited by GitHub to 60 requests an hour.
  if (process.env.DEV_PREVIEW === "1") return new Octokit({ userAgent: "po-review-app-dev" });
  return null;
}
