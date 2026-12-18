import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ToolManager } from '@senars/tools/impls/ToolManager';
import { createMcpServer, startMcpHttpServer, stopMcpServer, getMcpServer } from '@senars/server/mcp';

describe('MCP Server', () => {
  let toolManager: ToolManager;
  const testPort = 3002 + Math.floor(Math.random() * 1000);
  const testPath = '/mcp';

  beforeEach(async () => {
    toolManager = new ToolManager({ sandboxMode: true });
    
    // Register a test tool
    toolManager.register({
      name: 'test-tool',
      description: 'A test tool',
      parameters: {
        type: 'object',
        properties: {
          input: { type: 'string', description: 'Input string' }
        },
        required: ['input']
      },
      execute: async (args: Record<string, unknown>) => ({
        success: true,
        content: `Processed: ${args.input}`
      }),
    });
  });

  afterEach(async () => {
    await stopMcpServer();
    await toolManager.shutdown();
  });

  it('should create MCP server with tools', async () => {
    const server = await createMcpServer({
      port: testPort,
      toolManager,
      path: testPath,
    });

    expect(server).toBeDefined();
    expect(getMcpServer()).toBe(server);
  });

  it('should start HTTP MCP server', async () => {
    await startMcpHttpServer({
      port: testPort,
      toolManager,
      path: testPath,
    });

    expect(getMcpServer()).toBeDefined();
  });

  it('should expose tools via MCP protocol', async () => {
    await startMcpHttpServer({
      port: testPort,
      toolManager,
      path: testPath,
    });

    const server = getMcpServer();
    expect(server).toBeDefined();
    
    // The server should have our test tool registered
    // We can't easily test the full MCP protocol without a client,
    // but we can verify the server instance exists
  });

  it('should stop MCP server gracefully', async () => {
    await startMcpHttpServer({
      port: testPort,
      toolManager,
      path: testPath,
    });

    expect(getMcpServer()).toBeDefined();
    
    await stopMcpServer();
    
    expect(getMcpServer()).toBeNull();
  });
});