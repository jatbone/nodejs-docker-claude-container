# Claude Code Docker Runner

Run Claude Code CLI inside an isolated Docker container. Clones a GitHub repo, executes a prompt with full tool access, and creates a Pull Request with the changes — all automated via an [agent contract](#agent-contract).

Stderr is streamed in real-time so you can follow git clone, npm install, and Claude CLI progress as it happens.

## Prerequisites

- **Docker** — running and accessible
- **Node.js** >= 20
- **Anthropic API key** — from [console.anthropic.com](https://console.anthropic.com/)
- **GitHub PAT** — for repo cloning and GitHub API access (see [below](#generating-a-github-pat))

## Setup

```bash
git clone git@github.com:jatbone/nodejs-docker-claude-container.git
cd nodejs-docker-claude-container
cp .env.example .env
# Fill in your keys in .env
npm install
npm run build
```

## Usage

### CLI

```bash
node dist/index.js "Fix the broken login form validation"
```

### Programmatic

```typescript
import { buildImage, runClaude } from "nodejs-docker-claude-container";

await buildImage();
const result = await runClaude("Fix the broken login form validation", {
  apiKey: "sk-ant-...",
  ghToken: "github_pat_...",
  githubRepo: "acme-corp/my-app",
});
```

The result is the raw JSON output from Claude CLI, containing the final response and usage metadata.

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | — | Anthropic API key |
| `ANTHROPIC_MODEL` | No | `sonnet` | Claude model to use |
| `GH_TOKEN` | Yes | — | GitHub PAT for repo cloning and MCP server |
| `GITHUB_REPO` | Yes | — | Target repo in `owner/repo` format |

## Generating a GitHub PAT

1. Go to [github.com/settings/tokens](https://github.com/settings/tokens?type=beta) (fine-grained tokens)
2. Click **Generate new token**
3. Select the target repository (or all repositories if needed)
4. Required permissions: **Contents** (read/write), **Issues** (read/write), **Pull requests** (read/write)
5. Copy the token and add it to your `.env` as `GH_TOKEN`

## Agent Contract

Every run follows a strict workflow defined in [`src/agent-contract.ts`](src/agent-contract.ts):

1. **Setup** — fetches all remote branches, installs dependencies, reads `package.json`
2. **Branch selection** — checks out `devel`/`develop` if available, otherwise uses `main`
3. **Working branch** — creates a `feat/`, `fix/`, or `chore/` branch (never commits to base)
4. **Pre-flight tests** — runs existing tests, stops if any fail
5. **Execute task** — performs the work from the prompt
6. **Post-change tests** — re-runs tests, retries fixes up to 2 times
7. **Commit** — stages and commits with a descriptive message
8. **Push & PR** — pushes the branch and creates a Pull Request via GitHub MCP
9. **Output** — returns the PR title and link

The agent is **required** to always create a PR — it will never push directly to the base branch.

## How It Works

1. Builds (or reuses) a Docker image with Node.js and Claude CLI
2. Starts a container with network access
3. Clones the target repo, sets up GitHub MCP server config
4. Runs `claude -p` with the user's prompt and the agent contract as a system prompt
5. Streams stderr to the terminal in real-time for visibility
6. Returns the final JSON result from stdout
