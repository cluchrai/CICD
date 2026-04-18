import { Octokit } from '@octokit/rest'
import AdmZip from 'adm-zip'
import { fetchCommitContext } from './diff-fetcher'
import { explainFailure } from './explainer'
import { postPRComment, postCommitComment } from './commenter'
import { saveFailure, getRecurringCount, checkFlakyPattern } from './db'
import createOctokit from './githubAuth'


// The data shape coming from the webhook
export interface PipelineInput {
  owner: string
  repo: string
  runId: number
  headSha: string
  branch: string
  pullRequests: { number: number }[]
  runUrl: string
  workflowPath: string
}

// Strips timestamps + noise, keeps error-relevant lines
function preprocessLog(raw: string): string {
  const keep = [
    'error', 'failed', 'failure', 'exception',
    'cannot find', 'not found', 'exit code',
    'syntax error', 'module not found', 'enoent',
    'process completed with exit code',
  ]
  return [...new Set(
    raw.split('\n')
      .filter(l => keep.some(k => l.toLowerCase().includes(k)))
      .map(l => l.replace(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+Z\s/, ''))
  )].slice(0, 120).join('\n')
}

// ─────────────────────────────────────────────────────────
// THE MAIN PIPELINE — runs in background after webhook fires
// Each step is wrapped so one failure doesn't kill the rest
// ─────────────────────────────────────────────────────────
export async function processFailure(input: PipelineInput): Promise<void> {
  const { owner, repo, runId, headSha, branch, pullRequests, runUrl, workflowPath } = input
  const repoFull = `${owner}/${repo}`

  console.log(`\n🚀 Pipeline started for run ${runId}`)
  console.log(`   Repo  : ${repoFull}`)
  console.log(`   Branch: ${branch}`)
  console.log(`   SHA   : ${headSha.slice(0, 7)}\n`)

  // ── STEP 1: Fetch + clean CI logs ──────────────────────
  let cleanedLog = ''
  try {
    console.log('[1/6] Fetching CI logs...')

    const octokit = await createOctokit(owner, repo) // ✅ correct place

    const res = await octokit.actions.downloadWorkflowRunLogs({
      owner,
      repo,
      run_id: runId,
    })

    const zip = new AdmZip(Buffer.from(res.data as ArrayBuffer))
    let raw = ''

    for (const entry of zip.getEntries()) {
      if (entry.entryName.endsWith('.txt')) {
        raw += entry.getData().toString('utf8') + '\n'
      }
    }

    cleanedLog = preprocessLog(raw)

    console.log(`   ✓ Log cleaned — ${cleanedLog.split('\n').length} relevant lines`)
  } catch (err) {
    console.error('   ✗ Failed to fetch logs:', err)
    return
  }
  // ── STEP 2: Fetch commit diff + workflow file ───────────
  let commitContext
  try {
    console.log('[2/6] Fetching commit context...')
    commitContext = await fetchCommitContext(owner, repo, headSha, workflowPath)
    console.log(`   ✓ Diff fetched — ${commitContext.filesChanged.length} files changed`)
  } catch (err) {
    console.error('   ✗ Failed to fetch commit context:', err)
    return // Can't blame without diff
  }

  // ── STEP 3: AI explanation ──────────────────────────────
  let explanation
  try {
    console.log('[3/6] Calling AI explainer...')
    explanation = await explainFailure(cleanedLog, commitContext, headSha)
    console.log(`   ✓ Explained — category: ${explanation.root_cause_category} (${explanation.confidence})`)
    console.log(`   ✓ Blamed file: ${explanation.blamed_file ?? 'not detected'}`)
    console.log(`   ✓ Can auto-fix: ${explanation.can_auto_fix}`)
  } catch (err) {
    console.error('   ✗ AI explainer failed:', err)
    return // Can't comment without explanation
  }

  // ── STEP 4: Pattern detection ───────────────────────────
  let recurringCount = 0
  let isFlaky = false
  try {
    console.log('[4/6] Checking failure patterns...')
      ;[recurringCount, isFlaky] = await Promise.all([
        getRecurringCount(repoFull, explanation.root_cause_category),
        checkFlakyPattern(repoFull, explanation.root_cause_category),
      ])
    console.log(`   ✓ Recurring this week: ${recurringCount} | Flaky: ${isFlaky}`)
  } catch (err) {
    // Pattern check failure is non-fatal — comment still posts without pattern data
    console.error('   ⚠ Pattern check failed (non-fatal):', err)
  }

  // ── STEP 5: Post PR comment ─────────────────────────────
  try {
    console.log('[5/6] Posting GitHub comment...')
    const commentOpts = { explanation, runUrl, recurringCount, isFlaky }

    if (pullRequests?.length > 0) {
      await postPRComment(owner, repo, pullRequests[0].number, commentOpts)
      console.log(`   ✓ PR comment posted on #${pullRequests[0].number}`)
    } else {
      await postCommitComment(owner, repo, headSha, commentOpts)
      console.log(`   ✓ Commit comment posted on ${headSha.slice(0, 7)}`)
    }
  } catch (err) {
    console.error('   ✗ Failed to post comment:', err)
    // Non-fatal — still save to DB even if comment fails
  }

  // ── STEP 6: Save to database ────────────────────────────
  try {
    console.log('[6/6] Saving to database...')
    await saveFailure(repoFull, branch, headSha, runId, runUrl, explanation)
    console.log('   ✓ Saved to DB')
  } catch (err) {
    console.error('   ✗ DB save failed:', err)
  }

  console.log(`\n✅ Pipeline complete for run ${runId}\n`)
}