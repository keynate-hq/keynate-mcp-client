// Call one tool on the Keynate MCP server.
// Usage: node examples/call-tool.mjs <tool-name> '<json-arguments>'
// Example: node examples/call-tool.mjs search '{"query": "example"}'
// Run examples/list-tools.mjs first to see the available tool names.

const [toolName, rawArgs = "{}"] = process.argv.slice(2);
if (!toolName) {
  console.error("Usage: node examples/call-tool.mjs <tool-name> '<json-arguments>'");
  process.exit(1);
}
let args;
try {
  args = JSON.parse(rawArgs);
} catch {
  console.error("Arguments must be valid JSON, for example: '{\"query\": \"example\"}'");
  process.exit(1);
}

const endpoint = process.env.KEYNATE_MCP_ENDPOINT ?? "https://api.keynate.com/mcp";
let sessionId = null;
let nextId = 1;

async function rpc(method, params) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (process.env.KEYNATE_API_KEY) {
    headers.Authorization = `Bearer ${process.env.KEYNATE_API_KEY}`;
  }
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;
  const isNotification = params === undefined;
  const body = { jsonrpc: "2.0", method };
  if (!isNotification) {
    body.id = nextId++;
    body.params = params;
  }
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  sessionId = response.headers.get("mcp-session-id") ?? sessionId;
  if (isNotification) return null;
  const text = await response.text();
  const messages = (response.headers.get("content-type") ?? "").includes("text/event-stream")
    ? text.split("\n").filter((l) => l.startsWith("data:")).map((l) => JSON.parse(l.slice(5)))
    : [JSON.parse(text)];
  const message = messages.find((m) => m.id === body.id) ?? messages[0];
  if (message?.error) throw new Error(message.error.message);
  return message?.result;
}

await rpc("initialize", {
  protocolVersion: "2025-03-26",
  capabilities: {},
  clientInfo: { name: "keynate-mcp-client-example", version: "0.1.0" },
});
await rpc("notifications/initialized");
const result = await rpc("tools/call", { name: toolName, arguments: args });
console.log(JSON.stringify(result, null, 2));
