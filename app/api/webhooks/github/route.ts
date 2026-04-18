import { NextRequest, NextResponse } from 'next/server'
import { processFailure } from '@/lib/pipeline'

export async function POST(req: NextRequest) {
  const body = await req.json()
  const event = req.headers.get('x-github-event')

  // Ignore everything except workflow_run events
  if (event !== 'workflow_run') {
    return NextResponse.json({ ok: true })
  }

  const run = body.workflow_run

  if (body.action === 'completed' && run.conclusion === 'failure') {
    const [owner, repo] = run.repository.full_name.split('/')

    // Fire and forget — no await, responds to GitHub instantly
    // .catch() ensures errors are logged, not silently swallowed
    processFailure({
      owner,
      repo,
      runId:        run.id,
      headSha:      run.head_sha,
      branch:       run.head_branch,
      pullRequests: run.pull_requests ?? [],
      runUrl:       run.html_url,
      workflowPath: run.path,
    }).catch(console.error)

    console.log(`⚡ Pipeline fired for run ${run.id} — responding 200`)
  }

  // GitHub gets this in under 50ms — long before processFailure finishes
  return NextResponse.json({ ok: true })
}