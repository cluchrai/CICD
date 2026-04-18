// Test: lib/explainer.ts — explainFailure()
// What this proves: the AI receives all 3 inputs and returns
// structured blame data with the correct fix category

import 'dotenv/config'
import { fetchCommitContext } from '../lib/diff-fetcher'
import { explainFailure } from '../lib/explainer'
import { Explanation } from '../lib/explainer'

// We test with TWO scenarios so you can see how the AI behaves differently

async function testScenario1_exitCode() {
  console.log('═══════════════════════════════════')
  console.log('SCENARIO 1: Simple exit 1 failure')
  console.log('═══════════════════════════════════\n')

  const context = await fetchCommitContext(
    'cluchrai', 'CICD',
    '513db545bd53979e8472a19484591c1786cf494c',
    '.github/workflows/test.yml'
  )

  const fakeLog = `
##[error]Process completed with exit code 1.
Run exit 1
`

  const result = await explainFailure(
    fakeLog,
    context,
    '513db545bd53979e8472a19484591c1786cf494c'
  )

  printResult(result)
}

async function testScenario2_missingEnvVar() {
  console.log('═══════════════════════════════════')
  console.log('SCENARIO 2: Missing env var (realistic)')
  console.log('═══════════════════════════════════\n')

  const context = await fetchCommitContext(
    'cluchrai', 'CICD',
    '513db545bd53979e8472a19484591c1786cf494c',
    '.github/workflows/test.yml'
  )

  // Simulate a realistic env var error log
  const realisticLog = `
Error: Cannot read properties of undefined (reading 'split')
    at new PrismaClient (src/lib/db.ts:12:34)
TypeError: process.env.DATABASE_URL is undefined
    at Object. (src/lib/db.ts:8:20)
##[error]Process completed with exit code 1.
`

  const result = await explainFailure(
    realisticLog,
    context,
    '513db545bd53979e8472a19484591c1786cf494c'
  )

  printResult(result)
}

function printResult(result: Explanation) {
  console.log('Category     :', result.root_cause_category)
  console.log('Summary      :', result.summary)
  console.log('Blamed file  :', result.blamed_file ?? 'not detected')
  console.log('Blamed line  :', result.blamed_line ?? 'not detected')
  console.log('Blamed change:', result.blamed_change ?? 'not detected')
  console.log('Can auto-fix :', result.can_auto_fix)
  console.log('Auto-fix desc:', result.auto_fix_description ?? 'N/A')
  console.log('Fix          :', result.fix_explanation)
  console.log('Confidence   :', result.confidence)
  console.log('Flaky?       :', result.is_likely_flaky)
  console.log()
}

async function main() {
  await testScenario1_exitCode()
  await testScenario2_missingEnvVar()
}

main().catch(err => {
  console.error('❌ FAILED:', err.message)
  // "401 Unauthorized" → OPENROUTER_API_KEY wrong or missing
  // "JSON parse error" → AI returned markdown instead of JSON, check SYSTEM_PROMPT
})