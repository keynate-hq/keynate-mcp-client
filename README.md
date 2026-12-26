# keynate-mcp-client

A small, dependency-free TypeScript client and runnable examples for connecting AI tools and applications to the Keynate Model Context Protocol (MCP) server at `https://api.keynate.com/mcp`.

This is a new open-source project. It exists so developers can inspect exactly how a client talks to the server, copy a working starting point, and contribute improvements in the open. It does not claim any adoption, users, or usage figures.

## What is included

- `src/index.ts` — a typed client for MCP `initialize`, `tools/list`, and `tools/call` over Streamable HTTP (JSON-RPC 2.0), built on the standard `fetch` API.
- `examples/list-tools.mjs` — a runnable Node.js example that initializes a session and lists the tools the server advertises.
- `examples/call-tool.mjs` — a runnable example that calls a tool by name with JSON arguments.

## Quick start

Requirements: Node.js 18 or newer (for the built-in `fetch`).

```bash
git clone https://github.com/keynate-hq/keynate-mcp-client.git
cd keynate-mcp-client
node examples/list-tools.mjs
```

If your Keynate account requires an API key, pass it through the environment — never commit secrets to source control:

```bash
KEYNATE_API_KEY=your-key node examples/list-tools.mjs
```

Call a tool (use a tool name returned by `list-tools`):

```bash
node examples/call-tool.mjs <tool-name> '{"example": "value"}'
```

## Using the TypeScript client

```ts
import { KeynateMcpClient } from "./src/index.js";

const client = new KeynateMcpClient({
  apiKey: process.env.KEYNATE_API_KEY,
});

await client.initialize();
const tools = await client.listTools();
console.log(tools.map((tool) => tool.name));

const result = await client.callTool("tool-name", { example: "value" });
console.log(result);
```

The endpoint defaults to `https://api.keynate.com/mcp` and can be overridden with the `endpoint` option or the `KEYNATE_MCP_ENDPOINT` environment variable in the examples, which is useful for local or staging servers.

## How it works

The client sends JSON-RPC 2.0 requests with `Content-Type: application/json` and an `Accept` header covering both JSON and server-sent events, as required by the MCP Streamable HTTP transport. It preserves the `Mcp-Session-Id` header returned by `initialize` and sends it on later requests, and it understands both plain JSON responses and `text/event-stream` responses.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md), then open an issue or a pull request. Bug reports that include the Node.js version, the exact command, and the full error output are especially helpful.

## Disclosure

This project is maintained by Kanhaiya Kumar, the founder of Keynate. Keynate's website is https://keynate.com — that is the only promotional link in this README. The code in this repository is open source under the MIT License; the Keynate service itself is a separate product.

## License

[MIT](LICENSE)
