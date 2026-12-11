/**
 * The MeTTa engine, wired where `nar` can no longer reach it.
 *
 * `metta` sits above `nar` in the layering, so the engine is injected by the
 * composition root rather than imported by its consumer. This is that root's
 * one decision: a single memoized port, because the MeTTa runtime holds spaces
 * and `bootstrapStdLib` mutates a process-global op table.
 */
import type { Agent } from '@senars/agent/index';
import type { MettaPort } from '@senars/metta/index';
import { createMettaPort, MettaEngine } from '@senars/metta/index';

let port: MettaPort | undefined;

export const mettaPort = (): MettaPort => (port ??= createMettaPort());

/**
 * N13-S3: put a MeTTa engine in the agent's reason sweep. Composition-root
 * wiring only — `agent` sits below `metta` and cannot import it. Agents are
 * already started by the time this runs, so initialize explicitly instead
 * of relying on `Agent.start`'s engine sweep.
 */
export const attachMettaEngine = async (agent: Agent): Promise<void> => {
  const engine = new MettaEngine();
  await engine.initialize();
  agent.registerEngine('metta', engine);
};
