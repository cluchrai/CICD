// Test: lib/pipeline.ts — processFailure()
// Runs the entire 6-step pipeline with real data from your repo
// No webhook needed — just a real failed run ID

import 'dotenv/config'
import { processFailure } from '../lib/pipeline'

async function main() {
  console.log('🧪 Running pipeline test with real data...\n')

  await processFailure({
    owner:        'cluchrai',
    repo:         'CICD',
    runId:        24290648046,           // ← your real failing run ID
    headSha:      '513db545bd53979e8472a19484591c1786cf494c',
    branch:       'main',
    pullRequests: [],                      // empty = will post commit comment
    runUrl:       'https://github.com/cluchrai/CICD/actions/runs/24290648046',
    workflowPath: '.github/workflows/test.yml',
  })

  console.log('Test complete. Check:')
  console.log('  1. Terminal above — all 6 steps should show ✓')
  console.log('  2. github.com/cluchrai/CICD/commits — comment should appear')
  console.log('  3. Supabase Table Editor → failures — new row should exist')
}

main().catch(err => {
  console.error('❌ Pipeline test failed:', err.message)
  // Common causes:
  // Step 1 fails → GITHUB_TOKEN missing or run ID not found
  // Step 2 fails → run ID's commit SHA doesn't match your repo
  // Step 3 fails → OPENROUTER_API_KEY missing
  // Step 5 fails → GitHub App permissions missing (Contents: write)
  // Step 6 fails → SUPABASE env vars missing or table not created
})