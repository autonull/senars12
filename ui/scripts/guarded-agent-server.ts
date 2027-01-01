import { assertPortFree } from '../tests/framework/port-guard';

assertPortFree(Number(process.argv[2] ?? 3456));
await import('./agent-server');
