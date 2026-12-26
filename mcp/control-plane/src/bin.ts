#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { contextFromEnv, createServer } from "./server.js";

await createServer(contextFromEnv()).connect(new StdioServerTransport());
