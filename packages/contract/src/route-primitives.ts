/** Shared empty schema primitives for route definitions. */

import { z } from 'zod';

export const emptyQuery = z.object({});
export const emptyHeaders = z.object({});
