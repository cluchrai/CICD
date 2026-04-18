import { createClient } from '@supabase/supabase-js'
import { Explanation } from './explainer'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Save a failure record to the database
export async function saveFailure(
  repo: string, branch: string, commitSha: string,
  runId: number, runUrl: string, explanation: Explanation
) {
  const { error } = await supabase.from('failures').insert({
    repo, branch, commit_sha: commitSha, run_id: runId, run_url: runUrl,
    category:        explanation.root_cause_category,
    summary:         explanation.summary,
    blamed_file:     explanation.blamed_file,
    blamed_line:     explanation.blamed_line,
    blamed_change:   explanation.blamed_change,
    fix_explanation: explanation.fix_explanation,
    can_auto_fix:    explanation.can_auto_fix,
    is_flaky:        explanation.is_likely_flaky,
    confidence:      explanation.confidence,
  })
  if (error) console.error('DB save failed:', error.message)
  else console.log('💾 Saved to DB')
}

// Pattern detection — has this category fired 3+ times this week?
export async function getRecurringCount(
  repo: string,
  category: string
): Promise<number> {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  const { count } = await supabase
    .from('failures')
    .select('*', { count: 'exact', head: true })
    .eq('repo', repo)
    .eq('category', category)
    .gte('created_at', weekAgo)

  return count ?? 0
}

// Flaky detection — same category passed AND failed in last 48 hours?
export async function checkFlakyPattern(
  repo: string,
  category: string
): Promise<boolean> {
  const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()

  const { count } = await supabase
    .from('failures')
    .select('*', { count: 'exact', head: true })
    .eq('repo', repo)
    .eq('category', category)
    .eq('is_flaky', true)
    .gte('created_at', fortyEightHoursAgo)

  return (count ?? 0) >= 2
}