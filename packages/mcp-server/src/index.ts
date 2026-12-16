#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { JsonFileStore } from "@czech-legal-ai/core";
import { createServer } from "./server.js";

const server = createServer(new JsonFileStore());
await server.connect(new StdioServerTransport());
// stdout carries the protocol, so log to stderr only.
console.error("czech-legal-ai MCP server running on stdio");
