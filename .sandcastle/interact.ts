import { interactive, claudeCode } from "@ai-hero/sandcastle";
import { noSandbox } from "@ai-hero/sandcastle/sandboxes/no-sandbox";
import { docker } from "@ai-hero/sandcastle/sandboxes/docker";

const prompt = process.argv.slice(2).join(" ");

await interactive({
  agent: claudeCode("claude-opus-4-6"),
  sandbox: docker({
    mounts: [
      {
        hostPath: ".sandcastle/credentials.json",
        sandboxPath: "/home/agent/.claude/.credentials.json",
      },
      {
        hostPath: ".sandcastle/claude.json",
        sandboxPath: "/home/agent/.claude.json",
      },
    ],
  }),
  ...(prompt && { prompt }),
});
