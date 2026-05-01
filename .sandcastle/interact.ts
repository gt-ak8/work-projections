import { interactive, claudeCode } from "@ai-hero/sandcastle";
import { noSandbox } from "@ai-hero/sandcastle/sandboxes/no-sandbox";

const prompt = process.argv.slice(2).join(" ");

await interactive({
  agent: claudeCode("claude-opus-4-6"),
  sandbox: noSandbox(),
  ...(prompt && { prompt }),
});
