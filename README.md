# TQ IMA Sign-off

A web app for a product owner to review pull requests on an engagement repo in plain language. It shows each record the pull request adds or changes, what changed, where it came from and what is still open. The product owner then approves and merges, asks for changes, or comments on a record. Every action is taken in their own GitHub name.

It reads one repo, set by `GITHUB_REPO_OWNER` and `GITHUB_REPO_NAME`.

## 1. Create the GitHub OAuth app

In GitHub, go to Settings, Developer settings, OAuth Apps, New OAuth App.

| Field | Value |
| --- | --- |
| Application name | TQ IMA Sign-off |
| Homepage URL | `http://localhost:3000` (change to the production address once deployed) |
| Redirect URI | `http://localhost:3000/api/auth/callback/github` |

After saving, copy the Client ID and generate a client secret. When you deploy, use **Add redirect URI** to add `https://<your-app>.vercel.app/api/auth/callback/github` to the same app. One OAuth app can hold up to 10 redirect URIs, so local and production can share it. Two separate apps also work, if you want separate secrets.

Type redirect URIs by hand rather than pasting them. A pasted URI can carry an invisible character (a zero-width space). GitHub then rejects every sign-in with "The redirect_uri is not associated with this application", although the URI looks correct on screen.

The app asks for the `public_repo` scope at sign-in, so it can review and merge on public repos as the signed-in person. If the repo becomes private, change the scope in `auth.ts` to `repo`.

If the organisation that owns the repo restricts OAuth apps, an owner must approve the app before reviews and merges will work.

## 2. Environment variables

Copy `.env.example` to `.env.local` and fill it in.

| Variable | What it is |
| --- | --- |
| `AUTH_GITHUB_ID` | Client ID of the OAuth app |
| `AUTH_GITHUB_SECRET` | Client secret of the OAuth app |
| `AUTH_SECRET` | Random secret that encrypts the session cookie. Generate with `npx auth secret` or `openssl rand -base64 33` |
| `GITHUB_REPO_OWNER` | Owner of the engagement repo, for example `joshuasparkestq` |
| `GITHUB_REPO_NAME` | Name of the engagement repo, for example `mock-ptp` |
| `DEV_READ_TOKEN` | Optional, development only. A personal token for a read-only preview without signing in |
| `DEV_PREVIEW` | Optional, development only. Set to `1` to read a public repo anonymously (60 GitHub requests an hour) |

The GitHub access token stays in the encrypted session cookie and is read on the server only. It is never sent to the browser. The two development options never work in production, and actions (approve, merge, comment) always need a signed-in person.

## 3. Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 and sign in with GitHub.

Other commands:

```bash
npm test         # parser, diff and check unit tests (Vitest)
npm run build    # production build with type checks
npm run lint
```

In development, http://localhost:3000/fixture shows a made-up pull request that breaks every check, so the Checks panel can be seen without a real pull request.

## 4. Deploy to Vercel

1. Push this project to a GitHub repo of its own.
2. In Vercel, import the repo. The framework is detected as Next.js. No database or long-running server is needed.
3. Add the environment variables from section 2 for Production. Do not set `DEV_READ_TOKEN` or `DEV_PREVIEW`.
4. Deploy, then add the deployed address's redirect URI to the OAuth app, as in section 1.

## The review, as the product owner sees it

The app calls each pull request an "update" and each record in it an "item", so a product owner needs no Git words.

1. The home page lists the updates waiting for sign-off, in plain titles, with the meeting or note each came from.
2. Opening one shows a start screen: what the team wrote up, how many items there are, and the three steps of the job.
3. The review then walks through one item at a time. Each step says what kind of item it is, shows what it says or what changed, and asks one question: "Does this match what was agreed?" The answers are "Yes, looks right", "No, something is wrong" (with a note that posts as a comment on that item) and "Not sure, skip for now".
4. The finish screen lists every answer and recommends the next step: send back for changes if anything was flagged, otherwise approve. Approving merges the update.
5. Answers are kept in that browser only, and reset when the update changes. "See everything on one page" gives the full single-page view for people who know the method.

## How it works

- `lib/records/` holds the record parser, the record comparison and the checks. They are pure functions with unit tests. The screens only render their output.
- `lib/github.ts` loads pull requests with Octokit, as the signed-in person. Each changed record is read at both the base and the head of the pull request and compared as parsed records, not as a line diff.
- `app/pr/[number]/actions.ts` holds the server actions: approve and merge, merge only, ask for changes, and comment on a record.
- No pull request data is cached. Every page load shows the live state.

### What the GitHub errors mean in the app

| Error | When | What the app does |
| --- | --- | --- |
| 422 on approve | The signed-in person opened the pull request | Explains that GitHub does not allow self-approval, and offers Merge instead |
| 405 on merge | Conflicts, or repository rules block merging | Explains in plain words |
| 409 | The pull request changed during the review | Reloads and shows the new state |
| 403 or 404 | No access to the repo, or the request limit was reached | Explains in plain words |

### Comments on records

A record comment is posted as a review comment on line 1 of the record's file. If line 1 is not part of the changed lines, GitHub refuses that, and the app posts it as a comment on the whole file instead. Each comment starts with the record ID.
