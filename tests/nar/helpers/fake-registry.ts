import { SenarsError } from '@senars/errors';
import { MODEL_CAPABILITIES } from '@senars/lm/providers';
import { createMockModel } from '@senars/lm/providers/mock-model';
import type { SeNARSRegistry } from '@senars/lm/providers/model-factory';

/**
 * Registry seam for LMService routing/spend tests (ADR 0013): every known
 * model id resolves to the deterministic AI-SDK mock model; unknown ids throw
 * (no silent failover). Real provider factories are covered by the e2e
 * bin-lifecycle lane (embedded GGUF in child processes).
 */
export const fakeRegistry = (): SeNARSRegistry =>
  ({
    languageModel: (id: string) => {
      if (!(id in MODEL_CAPABILITIES)) {
        throw new SenarsError(`Unknown model id "${id}"`, 'VALIDATION_ERROR');
      }
      const [provider] = id.split(':');
      return createMockModel({ provider, modelId: id });
    },
  }) as unknown as SeNARSRegistry;
