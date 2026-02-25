import Docker from "dockerode";
import path from "node:path";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import "dotenv/config";
import { AGENT_CONTRACT } from "./agent-contract.js";
import type { TRunClaudeOptions } from "./types.js";
export type { TRunClaudeOptions } from "./types.js";

const docker = new Docker();
const IMAGE_NAME = "claude-code-runner";

export async function buildImage(): Promise<void> {
  const images = await docker.listImages({
    filters: { reference: [IMAGE_NAME] },
  });

  if (images.length > 0) {
    console.log(`Image "${IMAGE_NAME}" already exists, skipping build.`);
    return;
  }

  console.log(`Building Docker image "${IMAGE_NAME}"...`);

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const contextPath = path.resolve(__dirname, "..");
  const stream = await docker.buildImage(
    { context: contextPath, src: ["Dockerfile", ".dockerignore"] },
    { t: IMAGE_NAME },
  );

  await new Promise<void>((resolve, reject) => {
    docker.modem.followProgress(
      stream,
      (err: Error | null) => {
        if (err) return reject(err);
        resolve();
      },
      (event: { stream?: string }) => {
        if (event.stream) process.stderr.write(event.stream);
      },
    );
  });

  console.log("Image built successfully.");
}

export async function testNetworkConnectivity(
  container: Docker.Container,
): Promise<void> {
  console.log("Testing container network connectivity...");

  const exec = await container.exec({
    Cmd: ["curl", "-sf", "--max-time", "10", "https://httpbin.org/ip"],
    AttachStdout: true,
    AttachStderr: true,
  });

  const stream = await exec.start({});
  await new Promise<void>((resolve) => {
    stream.on("end", resolve);
    stream.resume();
  });

  const { ExitCode } = await exec.inspect();

  if (ExitCode !== 0) {
    throw new Error(
      "Network connectivity test failed — container cannot reach the internet.",
    );
  }

  console.log("Network connectivity OK.");
}

export async function runClaude(
  prompt: string,
  options: TRunClaudeOptions,
): Promise<string> {
  const apiKey = options.apiKey || process.env.ANTHROPIC_API_KEY;
  const model = options.model || process.env.ANTHROPIC_MODEL || "sonnet";
  const ghToken = options.ghToken || process.env.GH_TOKEN;
  const githubRepo = options.githubRepo || process.env.GITHUB_REPO;

  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY is required. Set it in .env or pass via options.",
    );
  }

  if (!ghToken) {
    throw new Error(
      "GH_TOKEN is required. Set it in .env or pass via options.",
    );
  }

  if (!githubRepo) {
    throw new Error(
      "GITHUB_REPO is required. Set it in .env or pass via options.",
    );
  }

  const env = [`ANTHROPIC_API_KEY=${apiKey}`, `ANTHROPIC_MODEL=${model}`];

  // Build the shell command to run inside the container
  const shellParts: string[] = [];

  // Always clone the repo
  const cloneUrl = `https://x-access-token:${ghToken}@github.com/${githubRepo}.git`;
  shellParts.push(
    `git clone ${cloneUrl} /workspace/repo && builtin cd /workspace/repo`,
  );

  // Write .mcp.json for GitHub MCP server
  const mcpConfig = JSON.stringify({
    mcpServers: {
      github: {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-github"],
        env: {
          GITHUB_PERSONAL_ACCESS_TOKEN: ghToken,
        },
      },
    },
  });
  const escapedMcpConfig = mcpConfig.replace(/'/g, "'\\''");
  shellParts.push(`echo '${escapedMcpConfig}' > /workspace/.mcp.json`);

  // Write the agent contract system prompt
  const escapedContract = AGENT_CONTRACT.replace(/'/g, "'\\''");
  shellParts.push(`echo '${escapedContract}' > /workspace/.agent-contract.md`);

  // Escape single quotes in the prompt for the shell
  const escapedPrompt = prompt.replace(/'/g, "'\\''");

  shellParts.push(
    `claude -p '${escapedPrompt}' --append-system-prompt-file /workspace/.agent-contract.md --allowedTools 'Bash,Read,Edit,Write,mcp' --output-format json --dangerously-skip-permissions`,
  );

  const cmd = ["bash", "-c", shellParts.join(" && ")];

  console.log("Creating container...");

  const containerName = `claude-runner-${Date.now()}`;
  const container = await docker.createContainer({
    name: containerName,
    Image: IMAGE_NAME,
    Cmd: ["sleep", "infinity"],
    Env: env,
    AttachStdout: true,
    AttachStderr: true,
    HostConfig: {
      NetworkMode: "bridge",
    },
    WorkingDir: "/workspace",
  });

  await container.start();
  console.log("Container started.");

  await testNetworkConnectivity(container);

  console.log("Executing agent...");

  // Run the Claude command via exec
  const exec = await container.exec({
    Cmd: cmd,
    AttachStdout: true,
    AttachStderr: true,
  });

  const execStream = await exec.start({});

  // Demux Docker multiplexed stream into separate stdout/stderr
  const stdoutChunks: Buffer[] = [];
  const stderrChunks: Buffer[] = [];
  const stdout = new PassThrough();
  const stderr = new PassThrough();

  stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
  stderr.on("data", (chunk: Buffer) => {
    stderrChunks.push(chunk);
    process.stderr.write(chunk);
  });

  await new Promise<void>((resolve) => {
    execStream.on("end", resolve);
    docker.modem.demuxStream(execStream, stdout, stderr);
  });

  const { ExitCode: StatusCode } = await exec.inspect();
  console.log("Agent finished.");

  await container.stop();
  await container.remove();
  console.log("Container stopped and removed.");

  const output = Buffer.concat(stdoutChunks).toString("utf-8").trim();

  if (StatusCode !== 0) {
    throw new Error(`Claude exited with code ${StatusCode}:\n${output}`);
  }

  return output;
}

function checkEnv(): void {
  const required = ["ANTHROPIC_API_KEY", "GH_TOKEN", "GITHUB_REPO"];
  const missing = required.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    console.error(
      `Missing required environment variable(s): ${missing.join(", ")}`,
    );
    console.error("Set them in .env or export them in your shell.");
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const prompt = process.argv.slice(2).join(" ");

  if (!prompt) {
    console.error("Usage: node dist/index.js <prompt>");
    console.error('Example: node dist/index.js "What is 2+2?"');
    process.exit(1);
  }

  checkEnv();

  await buildImage();

  console.log(`\nRunning Claude with prompt: "${prompt}"\n`);

  const result = await runClaude(prompt, {
    apiKey: process.env.ANTHROPIC_API_KEY!,
    ghToken: process.env.GH_TOKEN!,
    githubRepo: process.env.GITHUB_REPO!,
  });
  console.log(result);
}

// CLI entry point
const isMainModule =
  path.resolve(fileURLToPath(import.meta.url)) ===
  path.resolve(process.argv[1]);

if (isMainModule) {
  main().catch((err: Error) => {
    console.error("Error:", err.message);
    process.exit(1);
  });
}
