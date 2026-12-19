import { loadConfigFromEnv } from './config';
import { startServer, registerShutdownHandlers } from './lifecycle';

const config = loadConfigFromEnv();

const context = await startServer(config);
registerShutdownHandlers(context);