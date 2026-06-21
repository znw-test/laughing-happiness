#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

// Initialize MCP Server
const server = new McpServer({
  name: "html-markdown-designer",
  version: "0.1.0",
});

// TODO: Register MCP tools here (Phase 1)

// Start stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);
