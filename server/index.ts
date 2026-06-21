#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerTools } from './tools.js';

// ── MCP Server ───────────────────────────────────────────────

const server = new McpServer({
  name: 'html-markdown-designer',
  version: '0.1.0',
});

// Register all MCP tools
registerTools(server);

// Start stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);
