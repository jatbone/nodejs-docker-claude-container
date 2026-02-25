# Claude Code Docker Runner

Run Claude Code CLI inside an isolated Docker container. Clones a GitHub repo and gives Claude full GitHub API access via the [GitHub MCP server](https://github.com/modelcontextprotocol/servers/tree/main/src/github) — enabling code edits, PR creation, issue management, and more.

## Prerequisites

- **Docker** — running and accessible
- **Node.js** >= 20
- **Anthropic API key** — from [console.anthropic.com](https://console.anthropic.com/)
- **GitHub PAT** — for repo cloning and GitHub API access

### Generating a GitHub PAT

1. Go to [github.com/settings/tokens](https://github.com/settings/tokens?type=beta) (fine-grained tokens)
2. Click **Generate new token**
3. Select the target repository
4. Select permissions: `Contents` (read/write), `Issues` (read/write), `Pull requests` (read/write)
5. Copy the token and add it to your `.env` as `GH_TOKEN`

## Setup

```bash
git clone <this-repo> && cd claude-code-docker-runner
cp .env.example .env
# Fill in your keys in .env
npm install
npm run build
```

## Usage

```bash
# Set in .env or export:
export ANTHROPIC_API_KEY=sk-ant-...
export GH_TOKEN=github_pat_...
export GITHUB_REPO=acme-corp/my-app

node dist/index.js "List the open issues in this repo"
```

`GITHUB_REPO` uses the `owner/repo` format, for example:

- `facebook/react`
- `vercel/next.js`
- `your-org/private-repo`

**Programmatic usage:**

```typescript
import { buildImage, runClaude } from "./dist/index.js";

await buildImage();
const result = await runClaude("Summarize this codebase", {
  apiKey: "sk-ant-...",
  ghToken: "github_pat_...",
  githubRepo: "acme-corp/my-app",
});
```

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | Anthropic API key |
| `ANTHROPIC_MODEL` | No | Model to use (default: `sonnet`) |
| `GH_TOKEN` | Yes | GitHub PAT for repo cloning and MCP server |
| `GITHUB_REPO` | Yes | GitHub repo to clone (`owner/repo`) |
