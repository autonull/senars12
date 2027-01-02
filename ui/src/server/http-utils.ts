import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Agent } from '@senars/core';
import type { NarLike } from './server-utils';

export const narOf = (agent?: Agent): NarLike | undefined =>
  (agent?.engines.get('nar') as { nar?: NarLike } | undefined)?.nar;

export const sendJson = (res: ServerResponse, status: number, body: unknown): void => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(body));
};

export const readBody = (req: IncomingMessage): Promise<string> =>
  new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk: Buffer) => {
      body += chunk;
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });

export const readJson = async <T>(req: IncomingMessage): Promise<T> =>
  JSON.parse(await readBody(req)) as T;

export const pathOf = (req: IncomingMessage): string => (req.url ?? '/').split('?')[0] ?? '/';
