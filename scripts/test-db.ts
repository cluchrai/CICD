// Test: lib/db.ts — saveFailure(), getRecurringCount(), checkFlakyPattern()
// What this proves: rows save correctly, and pattern detection counts work

import 'dotenv/config'
import { saveFailure, getRecurringCount, checkFlakyPattern } from '../lib/db'
import { Explanation } from '@/lib/explainer'

// A fake explanation object matching the Explanation type
const fakeExplanation: Explanation = {
  root_cause_category: 'missing_env_var',
  summary: 'DATABASE_URL is used in code but not set in CI secrets.',
  blamed_commit_sha: 'abc123def456',
  blamed_file: 'src/lib/db.ts',
  blamed_line: 12,
  blamed_change: 'Added process.env.DATABASE_URL without CI config',
  fix_explanation: 'Add DATABASE_URL to GitHub repo secrets.',
  can_auto_fix: true,
  auto_fix_description: 'Add DATABASE_URL to workflow env block',
  is_likely_flaky: false,
  confidence: 'high',
}
async function main() {

  // ── TEST 1: Save a row and confirm it went in
  console.log('📝 Test 1: Saving failure to DB...')
  await saveFailure(
    'cluchrai/CICD',
    'main',
    'abc123def456',
    99999001,
    'https://github.com/cluchrai/CICD/actions/runs/99999001',
    fakeExplanation
  )
  console.log('  ✓ Saved. Check Supabase → Table Editor → failures table\n')

  // ── TEST 2: Save 2 more to simulate recurring pattern
  console.log('📝 Test 2: Saving 2 more same-category failures...')
  await saveFailure('cluchrai/CICD', 'main', 'abc124', 99999002, 'https://github.com', fakeExplanation)
  await saveFailure('cluchrai/CICD', 'main', 'abc125', 99999003, 'https://github.com', fakeExplanation)
  console.log('  ✓ Saved 2 more\n')

  // ── TEST 3: Check recurring count — should be 3 now
  console.log('🔄 Test 3: Checking recurring count...')
  const count = await getRecurringCount('cluchrai/CICD', 'missing_env_var')
  console.log('  Recurring count this week:', count)
  console.log('  Expected: 3 or more')
  console.log('  Will show warning in PR comment:', count >= 3 ? 'YES ✓' : 'NO — need 3+')
  console.log()

  // ── TEST 4: Check flaky pattern — should be false (we saved is_flaky: false)
  console.log('🧊 Test 4: Checking flaky pattern...')
  const isFlaky = await checkFlakyPattern('cluchrai/CICD', 'missing_env_var')
  console.log('  Is flaky pattern:', isFlaky)
  console.log('  Expected: false (we saved is_flaky: false)\n')

  console.log('═══════════════════════════════════')
  console.log('All tests done. Now check Supabase:')
  console.log('Table Editor → failures → you should see 3 new rows')
  console.log('═══════════════════════════════════')
}

main().catch(err => {
  console.error('❌ FAILED:', err.message)
  // "Invalid API key" → SUPABASE_SERVICE_ROLE_KEY wrong
  // "relation failures does not exist" → table not created yet, run SQL
  // "column X does not exist" → table schema mismatch, check CREATE TABLE
})