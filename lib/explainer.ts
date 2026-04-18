import OpenAI from 'openai'
import { CommitContext } from './diff-fetcher'

console.log('API KEY:', process.env.OPENROUTER_API_KEY)

const client = new OpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENROUTER_API_KEY,
})

// Fix categories that are SAFE to auto-fix in Phase 2
export type FixCategory =
  | 'missing_env_var'      // env var in code but not in CI secrets
  | 'wrong_node_version'   // node version mismatch in workflow
  | 'missing_package'      // npm package used but not installed
  | 'outdated_action'      // GitHub Action using deprecated version
  | 'simple_import_error'  // wrong import path
  | 'complex_logic'        // never auto-fix — explain only
  | 'test_failure'         // never auto-fix — explain only
  | 'unknown'

export interface Explanation {
  // What happened
  root_cause_category: FixCategory
  summary: string              // plain English, 1-2 sentences

  // Commit blame — the key differentiator
  blamed_commit_sha: string | null   // which commit caused it
  blamed_file: string | null         // which file
  blamed_line: number | null         // which line number
  blamed_change: string | null       // what specifically changed

  // Fix
  fix_explanation: string      // what to do — always present
  can_auto_fix: boolean        // is this in the safe auto-fix category?
  auto_fix_description: string | null  // what the auto-fix would do

  // Quality signals
  is_likely_flaky: boolean
  confidence: 'high' | 'medium' | 'low'
}

const SYSTEM_PROMPT = `You are an expert CI/CD engineer. You receive three inputs:
1. The CI failure log (error output)
2. The commit diff (what code changed in this push)
3. The workflow file (CI configuration)

Your job: connect these three to find the EXACT root cause and which specific
code change caused it. Be surgical — not generic.

COMMIT BLAME RULES:
- Look at the diff for code that references env vars, imports, packages, config
- Cross-reference with the error log — what's the error? what change caused it?
- If a new line in the diff uses something that's not set up in CI, that's the cause
- blamed_commit_sha = the SHA provided (always the same commit, just confirm it)
- blamed_file = the specific file from the diff that introduced the issue
- blamed_change = describe the EXACT line or change that caused the break

FIX CATEGORY RULES:
- missing_env_var: code uses process.env.X but X not in workflow secrets
- wrong_node_version: error mentions node version, workflow has different version
- missing_package: import/require of package not in package.json
- outdated_action: uses deprecated GitHub Action version
- simple_import_error: wrong import path that's clearly visible in diff
- complex_logic: logic error, wrong algorithm, incorrect business logic
- test_failure: test assertions failing due to logic issues
- can_auto_fix = true ONLY for: missing_env_var, wrong_node_version, missing_package, outdated_action, simple_import_error

CONFIDENCE:
- high: cause is obvious and directly visible in the diff
- medium: cause is inferred from the combination of log + diff
- low: log doesn't match the diff clearly, best guess

Respond ONLY with valid JSON. No markdown. No explanation outside JSON.

{
  "root_cause_category": "missing_env_var",
  "summary": "1-2 sentences explaining what broke",
  "blamed_commit_sha": "the sha you were given",
  "blamed_file": "src/auth.ts or null",
  "blamed_line": 34,
  "blamed_change": "Added process.env.SUPABASE_URL on line 34 but this variable is not configured in the CI workflow secrets",
  "fix_explanation": "specific step by step fix",
  "can_auto_fix": true,
  "auto_fix_description": "Add SUPABASE_URL to your workflow env block and GitHub secrets",
  "is_likely_flaky": false,
  "confidence": "high"
}`

export async function explainFailure(
  cleanedLog: string,
  commitContext: CommitContext,
  commitSha: string
): Promise<Explanation> {

  const userMessage = `
=== CI FAILURE LOG ===
${cleanedLog}

=== COMMIT SHA ===
${commitSha}

=== COMMIT MESSAGE ===
${commitContext.commitMessage}

=== FILES CHANGED IN THIS COMMIT ===
${commitContext.filesChanged.join('\n')}

=== COMMIT DIFF (what changed) ===
${commitContext.diff}

=== WORKFLOW FILE (CI config) ===
${commitContext.workflowFile}
`

  const response = await client.chat.completions.create({
    model: 'anthropic/claude-haiku-4-5',
    max_tokens: 800,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userMessage },
    ],
  })

  const raw = response.choices[0]?.message?.content ?? ''

  try {
    const cleaned = raw.replace(/```json|```/g, '').trim()
    return JSON.parse(cleaned) as Explanation
  } catch {
    console.error('❌ AI parse failed:', raw)
    return {
      root_cause_category: 'unknown',
      summary: 'Could not analyze this failure. Review the log manually.',
      blamed_commit_sha: commitSha,
      blamed_file: null, blamed_line: null, blamed_change: null,
      fix_explanation: 'Review the full CI log manually.',
      can_auto_fix: false, auto_fix_description: null,
      is_likely_flaky: false, confidence: 'low',
    }
  }
}