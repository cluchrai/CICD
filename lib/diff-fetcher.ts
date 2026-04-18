import { Octokit } from '@octokit/rest'

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN })

export interface CommitContext {
  diff: string           // the actual code changes
  filesChanged: string[]  // list of file paths changed
  commitMessage: string   // the commit message
  workflowFile: string    // contents of the CI yml
}

export async function fetchCommitContext(
  owner: string,
  repo: string,
  commitSha: string,
  workflowPath: string  // e.g. ".github/workflows/ci.yml"
): Promise<CommitContext> {

  // 1. Get the commit diff — what lines actually changed
  const commitData = await octokit.repos.getCommit({
    owner, repo,
    ref: commitSha,
    headers: { accept: 'application/vnd.github.v3.diff' }
  })

  // The diff is in the response — trim to 3000 chars to stay within token limits
  const rawDiff = (commitData.data as unknown as string).slice(0, 3000)

  // 2. Get file list from commit (standard JSON response)
  const commitMeta = await octokit.repos.getCommit({ owner, repo, ref: commitSha })
  const filesChanged = commitMeta.data.files?.map(f => f.filename) ?? []
  const commitMessage = commitMeta.data.commit.message

  // 3. Fetch the workflow file content so AI can see CI config
  let workflowFile = ''
  try {
    const wf = await octokit.repos.getContent({
      owner, repo,
      path: workflowPath,
      ref: commitSha,
    })
    if ('content' in wf.data) {
      workflowFile = Buffer.from(wf.data.content, 'base64').toString('utf8')
    }
  } catch {
    workflowFile = 'Could not fetch workflow file'
  }

  return { diff: rawDiff, filesChanged, commitMessage, workflowFile }
}