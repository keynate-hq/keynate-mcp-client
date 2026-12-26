// List the tools advertised by the Keynate MCP server.
// Usage: node examples/list-tools.mjs
// Optional: KEYNATE_API_KEY=... KEYNATE_MCP_ENDPOINT=... node examples/list-tools.mjs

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
const { tools = [] } = await rpc("tools/list", {});
for (const tool of tools) {
  console.log(`- ${tool.name}${tool.description ? `: ${tool.description}` : ""}`);
}
console.log(`\n${tools.length} tool(s) advertised by ${endpoint}`);
