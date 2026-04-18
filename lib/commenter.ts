import { Octokit } from '@octokit/rest'
import createOctokit from './githubAuth'
import { Explanation } from './explainer'

interface CommentOptions {
  explanation: Explanation
  runUrl: string
  recurringCount: number   // how many times this week
  isFlaky: boolean         // from DB pattern check
}

function buildComment(opts: CommentOptions): string {
  const { explanation: e, runUrl, recurringCount, isFlaky } = opts
  const conf = { high: '🟢', medium: '🟡', low: '🔴' }[e.confidence]
  const sha7 = e.blamed_commit_sha?.slice(0, 7) ?? 'unknown'

  // ── Flaky / recurring warnings ──
  let patternWarning = ''
  if (isFlaky) {
    patternWarning = `
> ⚠️ **Possible flaky test** — this pattern has appeared and resolved itself recently.
> Try re-running before making code changes.
`
  } else if (recurringCount >= 3) {
    patternWarning = `
> 🔁 **Recurring failure** — this same issue has triggered **${recurringCount} times this week**.
> A one-time fix won't be enough. This needs a permanent solution.
`
  }

  // ── Commit blame section ──
  const blameSection = e.blamed_file ? `
### 📍 Likely Caused By
| | |
|---|---|
| **Commit** | \`${sha7}\` |
| **File** | \`${e.blamed_file}\`${e.blamed_line ? ` line ${e.blamed_line}` : ''} |
| **Change** | ${e.blamed_change} |
` : `
### 📍 Commit Blame
Could not pinpoint a specific change — review the diff manually.
`

  // ── Fix section — differs for safe vs complex ──
  const fixSection = e.can_auto_fix ? `
### 🔧 Fix
${e.fix_explanation}

### ✨ Auto-Fix Available *(Phase 2 — coming soon)*
\`${e.auto_fix_description}\`
> This is a safe, automatable fix. In the next version, clicking a button here will open a PR with the fix applied.
` : `
### 🔧 Fix
${e.fix_explanation}

> ⚙️ **Manual fix required** — this is a logic/test issue that requires your judgment. No auto-fix applied.
`

  return `## 🔴 CI Failure Explained ${conf}

**${e.summary}**
${patternWarning}${blameSection}${fixSection}
---
🤖 Analyzed by FixLens · Confidence: ${e.confidence} · [View full log](${runUrl})`
}

export async function postPRComment(
  owner: string,
  repo: string,
  prNumber: number,
  opts: CommentOptions,
) {
  const octokit = await createOctokit(owner, repo)

  await octokit.issues.createComment({
    owner,
    repo,
    issue_number: prNumber,
    body: buildComment(opts),
  })

  console.log(`💬 PR comment posted on #${prNumber}`)
}

export async function postCommitComment(
  owner: string,
  repo: string,
  commitSha: string,
  opts: CommentOptions,
) {
  const octokit = await createOctokit(owner, repo)

  await octokit.repos.createCommitComment({
    owner,
    repo,
    commit_sha: commitSha,
    body: buildComment(opts),
  })

  console.log(`💬 Commit comment posted on ${commitSha.slice(0,7)}`)
}