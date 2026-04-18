// Test: lib/diff-fetcher.ts — fetchCommitContext()
// What this proves: your GitHub token works, the API calls work,
// and you're getting real diff + workflow data back

import 'dotenv/config'   // loads .env.local values
import { fetchCommitContext } from '../lib/diff-fetcher'

async function main() {
  console.log('🔍 Fetching commit context...\n')

  const result = await fetchCommitContext(
    'cluchrai',                                     // your GitHub username
    'CICD',                                          // your repo name
    '513db545bd53979e8472a19484591c1786cf494c',    // real SHA from your logs
    '.github/workflows/test.yml'                   // your workflow file path
  )

  // ── Print each part so you can see exactly what the AI will receive

  console.log('📝 COMMIT MESSAGE:')
  console.log(result.commitMessage)
  console.log()

  console.log('📁 FILES CHANGED:')
  result.filesChanged.forEach(f => console.log('  •', f))
  console.log()

  console.log('⚙️  WORKFLOW FILE (first 300 chars):')
  console.log(result.workflowFile.slice(0, 300))
  console.log()

  console.log('📊 DIFF (first 500 chars):')
  console.log(result.diff.slice(0, 500))
  console.log()

  console.log('✅ SUMMARY:')
  console.log('  Diff length    :', result.diff.length, 'chars')
  console.log('  Files changed  :', result.filesChanged.length)
  console.log('  Workflow length:', result.workflowFile.length, 'chars')
}

main().catch(err => {
  console.error('❌ FAILED:', err.message)
  // Common errors:
  // "Bad credentials"  → GITHUB_TOKEN is wrong or missing in .env.local
  // "Not Found"        → wrong SHA, username, or repo name
  // "Cannot find module" → run: npm install dotenv
})