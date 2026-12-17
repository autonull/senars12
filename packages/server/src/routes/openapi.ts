import { Hono } from 'hono';
import type { CapabilityRoutes } from '../index';

interface OpenAPISpec {
  openapi: string;
  info: {
    title: string;
    version: string;
    description: string;
  };
  servers: Array<{ url: string; description: string }>;
  paths: Record<string, any>;
  components: {
    schemas: Record<string, any>;
    securitySchemes: Record<string, any>;
  };
  security: Array<Record<string, string[]>>;
}

const openapiSpec: OpenAPISpec = {
  openapi: '3.1.0',
  info: {
    title: 'Senars Unified API',
    version: '0.1.0',
    description: 'Unified REST, WebSocket, and MCP API for Senars cognitive architecture'
  },
  servers: [
    { url: 'http://localhost:3000', description: 'Development server' }
  ],
  paths: {},
  components: {
    schemas: {},
    securitySchemes: {
      ApiKeyAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'Authorization',
        description: 'API key authentication. Format: Bearer <apiKey>'
      }
    }
  },
  security: [{ ApiKeyAuth: [] }]
};

function addPath(path: string, method: string, operation: any): void {
  if (!openapiSpec.paths[path]) openapiSpec.paths[path] = {};
  openapiSpec.paths[path][method.toLowerCase()] = operation;
}

function addSchema(name: string, schema: any): void {
  openapiSpec.components.schemas[name] = schema;
}

addPath('/health', 'get', { summary: 'Health check', responses: { '200': { description: 'OK' } } });
addPath('/ready', 'get', { summary: 'Readiness check', responses: { '200': { description: 'Ready' } } });
addPath('/v1/capabilities', 'get', { summary: 'List all mounted capabilities', responses: { '200': { description: 'OK' } } });
addPath('/v1/chat', 'post', { summary: 'Chat completion', requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { messages: { type: 'array' } } } } } }, responses: { '200': { description: 'Chat response' } } });
addPath('/v1/tool/{name}', 'post', { summary: 'Execute a tool', parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }], requestBody: { content: { 'application/json': { schema: { type: 'object' } } } }, responses: { '200': { description: 'Tool result' } } });
addPath('/v1/state/save', 'post', { summary: 'Save cognitive state', requestBody: { content: { 'application/json': { schema: { type: 'object' } } } }, responses: { '200': { description: 'Saved state' } } });
addPath('/v1/state/load', 'post', { summary: 'Load cognitive state', requestBody: { content: { 'application/json': { schema: { type: 'object' } } } }, responses: { '200': { description: 'Success' } } });
addPath('/v1/admin/tenants', 'get', { summary: 'List all tenants', responses: { '200': { description: 'Tenant list' } } });
addPath('/v1/admin/tenants', 'post', { summary: 'Create a tenant', requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { id: { type: 'string' }, profile: { type: 'string' } } } } } }, responses: { '201': { description: 'Created tenant' } } });

addSchema('ChatMessage', { type: 'object', properties: { role: { type: 'string' }, content: { type: 'string' } } });
addSchema('CognitiveState', { type: 'object', properties: { version: { type: 'number' }, timestamp: { type: 'number' }, tenantId: { type: 'string' }, sessionId: { type: 'string' } } });
addSchema('TenantConfig', { type: 'object', properties: { id: { type: 'string' }, profile: { type: 'string' }, quotas: { type: 'object' } } });

export function createOpenAPIRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const openapi = new Hono();

      openapi.get('/openapi.json', async (c) => c.json(openapiSpec));
      openapi.get('/openapi.yaml', async (c) => c.text(jsonToYaml(openapiSpec), 200, { 'Content-Type': 'application/yaml' }));
      openapi.get('/openapi', async (c) => c.html(swaggerUIHtml()));

      app.route('/v1/openapi', openapi);
    }
  };
}

function swaggerUIHtml(): string {
  return `<!DOCTYPE html>
<html>
<head>
  <title>Senars API - OpenAPI</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => { window.ui = SwaggerUIBundle({ url: '/v1/openapi/openapi.json', dom_id: '#swagger-ui', deepLinking: true, presets: [SwaggerUIBundle.presets.apis, SwaggerUIBundle.presets.standalone] }); };
  </script>
</body>
</html>`;
}

function jsonToYaml(obj: any, indent = 0): string {
  const spaces = '  '.repeat(indent);
  if (obj === null) return 'null';
  if (Array.isArray(obj)) {
    if (obj.length === 0) return '[]';
    return obj.map(item => spaces + '- ' + jsonToYaml(item, indent + 1).trimStart()).join('\n');
  }
  if (typeof obj === 'object') {
    const keys = Object.keys(obj);
    if (keys.length === 0) return '{}';
    return keys.map(key => {
      const value = obj[key];
      if (typeof value === 'object' && value !== null) {
        return spaces + key + ':\n' + jsonToYaml(value, indent + 1);
      }
      return spaces + key + ': ' + JSON.stringify(value);
    }).join('\n');
  }
  return JSON.stringify(obj);
}