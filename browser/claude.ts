// Claude, in the build that runs inside the browser (in place of server/ai/claude.ts):
// never connected. A key cannot be kept safe in a page anyone can open, so that build
// answers with the labelled examples only.

export async function connectClaude(): Promise<null> {
  return null;
}
