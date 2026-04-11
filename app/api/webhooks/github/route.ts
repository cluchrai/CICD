import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  const body = await req.json()
  const event = req.headers.get('x-github-event')

  // Only handle workflow_run events (not check_run — ignore those)
  if (event !== 'workflow_run') {
    return NextResponse.json({ ok: true })
  }

  const run = body.workflow_run

  if (body.action === 'completed' && run.conclusion === 'failure') {
    console.log('🔴 FAILURE DETECTED')
    console.log('Repo   :', run.repository.full_name)
    console.log('Branch :', run.head_branch)
    console.log('Run ID :', run.id)
    console.log('Author :', run.triggering_actor.login)
    console.log('Logs   :', run.logs_url)
  }

  return NextResponse.json({ ok: true })
}