// Test: lib/commenter.ts — buildComment() + postCommitComment()
// Part A: test comment FORMAT (no GitHub API call)
// Part B: post a real comment to GitHub to verify it looks right

import 'dotenv/config'
import { postCommitComment } from '../lib/commenter'
import type { Explanation } from '@/lib/explainer'


// ── PART A: Test the comment markdown without hitting GitHub
// Import the internal buildComment function temporarily for testing
// (you'll need to export it temporarily from commenter.ts, then un-export after)

const autoFixableExplanation : Explanation = {
  root_cause_category: 'missing_env_var',
  summary: 'SUPABASE_URL is used in the code but not configured as a CI secret.',
  blamed_commit_sha: '513db545bd53979e8472a19484591c1786cf494c',
  blamed_file: 'src/lib/db.ts',
  blamed_line: 12,
  blamed_change: 'Added process.env.SUPABASE_URL on line 12 without adding it to CI workflow',
  fix_explanation: 'Go to repo Settings → Secrets → Actions → Add SUPABASE_URL → paste the value from .env.local',
  can_auto_fix: true,
  auto_fix_description: 'Add SUPABASE_URL to the workflow env block',
  is_likely_flaky: false,
  confidence: 'high' as const,
}

const complexExplanation : Explanation = {
  root_cause_category: 'complex_logic',
  summary: 'JWT token validation is failing because token.decode() was used instead of token.verify().',
  blamed_commit_sha: '513db545bd53979e8472a19484591c1786cf494c',
  blamed_file: 'src/middleware/auth.ts',
  blamed_line: 67,
  blamed_change: 'Changed token.verify() to token.decode() — decode does not validate signature',
  fix_explanation: 'Revert line 67: change token.decode() back to token.verify(jwt, process.env.JWT_SECRET)',
  can_auto_fix: false,
  auto_fix_description: null,
  is_likely_flaky: false,
  confidence: 'high' as const,
}

async function main() {

  // ── PART B: Post real comments to GitHub
  // This posts to a real commit so you can see the actual rendered comment

  console.log('📝 Posting SCENARIO 1: auto-fixable failure comment...')
  await postCommitComment (
    'cluchrai',
    'CICD',
    '513db545bd53979e8472a19484591c1786cf494c',
    {
      explanation: autoFixableExplanation,
      runUrl: 'https://github.com/cluchrai/CICD/actions',
      recurringCount: 0,
      isFlaky: false,
    }
  )
  console.log('  ✓ Posted. Check: github.com/cluchrai/CICD/commits\n')

  console.log('📝 Posting SCENARIO 2: complex failure + recurring pattern...')
  await postCommitComment(
  'cluchrai',
  'CICD',
  '513db545bd53979e8472a19484591c1786cf494c',
  {
    explanation: autoFixableExplanation,
    runUrl: 'https://github.com/cluchrai/CICD/actions',
    recurringCount: 0,
    isFlaky: false,
  },
    123208355
  )
  console.log('  ✓ Posted. You should see "Recurring failure 4x this week" warning\n')

  console.log('Go to github.com/cluchrai/CICD/commits to see both comments')
  console.log('Compare: Scenario 1 should show "Auto-Fix Available"')
  console.log('         Scenario 2 should show "Manual fix required" + recurring warning')
}

main().catch(err => {
  console.error('❌ FAILED:', err.message)
  // "Resource not accessible" → GitHub App missing "Contents: write" permission
  // "Not Found"              → wrong SHA or repo
  // "Bad credentials"        → GITHUB_TOKEN wrong
})