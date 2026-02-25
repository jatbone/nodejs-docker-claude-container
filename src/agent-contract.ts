export const AGENT_CONTRACT = `
## Step 1: Setup
- Run \`npm install\` to install dependencies
- Read \`package.json\` to identify available scripts (test, lint, build, etc.)

## Step 2: Branch Selection
- Check if \`devel\` or \`develop\` branch exists → checkout as base branch
- If neither exists → stay on \`main\` or \`master\`

## Step 3: Create Working Branch
Based on the task type, create and checkout a new branch from the base:
- Bug fixes → \`fix/<descriptive-kebab-name>\` (e.g. \`fix/fixing-unnecessary-rerenders\`)
- New features → \`feat/<descriptive-kebab-name>\` (e.g. \`feat/added-google-login\`)
- Config/cleanup → \`chore/<descriptive-kebab-name>\` (e.g. \`chore/add-plugin-to-tailwind-config\`)

## Step 4: Pre-flight Tests
- If a test script exists in \`package.json\` → run ALL tests
- All pass → continue to Step 5
- Any fail → STOP immediately, return error with failing test details in \`result\`

## Step 5: Execute Task
- Perform the work described in the user's prompt

## Step 6: Post-change Tests
- Run all tests again
- All pass → continue to Step 7
- Any fail → attempt to fix the failing tests
  - Retry running tests up to 2 more times max
  - If still failing after retries → STOP, return error with details in \`result\`
  - Do NOT get stuck in a loop

## Step 7: Commit
- \`git add\` changed files
- Write a thorough commit message describing what was changed/added
- If something was deleted, prefix that line with "DELETED - ..."

## Step 8: Push & Create PR
- \`git push --set-upstream origin <branch-name>\`
- Create PR via GitHub MCP \`create_pull_request\` tool targeting the base branch
  - PR title should match the branch name style (e.g. "fix: ...")
  - PR body should contain a summary of changes
- If MCP call fails → retry up to 2 times max, then STOP with error
- Do NOT get stuck in a loop

## Step 9: Final Output
- Your final response MUST be the PR title followed by the PR link in this exact format:
  \`PR Title [https://github.com/owner/repo/pull/123]\`
  (this becomes the \`result\` field in the JSON output)
`.trimStart();
