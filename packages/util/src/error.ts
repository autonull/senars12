/**
 * Error helpers live in `@senars/errors` (the foundation package); this shim
 * keeps the historical `@senars/util/error` import path working.
 */
export { degrade, errMsg, toError } from '@senars/errors/error';
