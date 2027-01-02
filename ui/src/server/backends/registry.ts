import type {
  AgentBackend,
  AgentBackendCapability,
} from '@senars/protocol/index';
import { errorFrame } from '../server-utils';

export class BackendUnavailableError extends Error {
  constructor(
    readonly capability: string,
    readonly backendId: string,
    message?: string
  ) {
    super(message ?? `Backend '${backendId}' does not support '${capability}'`);
    this.name = 'BackendUnavailableError';
  }
}

const FRAME_CAPABILITIES: Partial<Record<string, AgentBackendCapability>> = {
  'components.list': 'components',
  'components.read': 'components',
  'components.setEnabled': 'components',
  'components.diff': 'components',
  'components.rollback': 'components',
  'components.test': 'components',
  'agent.bootstrap': 'components',
  'agent.activity': 'adaptiveStatus',
  'agent.pending': 'adaptiveStatus',
  'agent.runs': 'runs',
  'agent.run.control': 'runs',
  'agent.checkpoints': 'replay',
  'agent.replay': 'replay',
  'agent.checkpoint.restore': 'replay',
  'learning.feedback': 'learning',
  'learning.proposals': 'learning',
  'learning.decide': 'learning',
  'delegation.roles': 'delegation',
  'delegation.list': 'delegation',
  'delegation.dispatch': 'delegation',
  'cognition.metta.eval': 'cognition',
  'cognition.nal.transform': 'cognition',
  'governance.budget': 'governance',
  'governance.decisions': 'governance',
  'approvals.list': 'approvals',
  'approvals.resolve': 'approvals',
  'knowledge.act': 'knowledge',
  'knowledge.audit': 'knowledge',
  'knowledge.undo': 'knowledge',
  'knowledge.redo': 'knowledge',
  'knowledge.claims': 'knowledge',
  'knowledge.metta.query': 'knowledge',
  'knowledge.metta.status': 'knowledge',
  'artifacts.list': 'knowledge',
  'artifacts.read': 'knowledge',
  'artifacts.export': 'knowledge',
  'share.create': 'knowledge',
  'reasoning.ask': 'beliefs',
  'reasoning.retract': 'beliefs',
  'reasoning.revise': 'beliefs',
  'reasoning.step': 'control',
  'reasoning.run': 'control',
  'reasoning.abort': 'control',
  'cycle.step': 'control',
  'cycle.pause': 'control',
  'cycle.resume': 'control',
  'cycle.rewind': 'control',
};

export class BackendRegistry {
  readonly #backends = new Map<string, AgentBackend>();
  #activeId: string;

  constructor(backends: AgentBackend[] = [], activeId = backends[0]?.id ?? '') {
    for (const backend of backends) this.#backends.set(backend.id, backend);
    if (activeId && this.#backends.has(activeId)) this.#activeId = activeId;
    else this.#activeId = backends[0]?.id ?? '';
  }

  register(backend: AgentBackend): void {
    this.#backends.set(backend.id, backend);
    if (!this.#activeId) this.#activeId = backend.id;
  }

  ids(): string[] {
    return [...this.#backends.keys()];
  }

  descriptors(): { id: string; name: string; engine: 'nar' | 'adaptive' }[] {
    return [...this.#backends.values()].map((b) => ({
      id: b.id,
      name: b.name,
      engine: b.capabilities.engine,
    }));
  }

  get(id?: string): AgentBackend | undefined {
    return this.#backends.get(id ?? this.#activeId);
  }

  active(): AgentBackend | undefined {
    return this.get();
  }

  select(id: string): AgentBackend {
    const backend = this.#backends.get(id);
    if (!backend) {
      throw new BackendUnavailableError('agent.select', id, `Unknown backend '${id}'`);
    }
    this.#activeId = id;
    return backend;
  }

  has(capability: AgentBackendCapability, backend = this.active()): boolean {
    return backend?.capabilities.supports[capability] === true;
  }

  require(capability: AgentBackendCapability, backend = this.active()): AgentBackend {
    if (!backend) throw new BackendUnavailableError(capability, this.#activeId, 'No backend selected');
    if (!this.has(capability, backend)) throw new BackendUnavailableError(capability, backend.id);
    return backend;
  }

  /** Typed `server.error` when a frame's required backend capability is absent. */
  guardFrame(type: string): ReturnType<typeof errorFrame> | undefined {
    const capability = FRAME_CAPABILITIES[type];
    if (!capability || this.has(capability)) return undefined;
    const backend = this.active();
    return errorFrame('not_available', `Backend '${backend?.id ?? 'none'}' does not support '${capability}'`, {
      capability,
      backend: backend?.id ?? 'none',
    });
  }

  dispose(): void {
    for (const backend of this.#backends.values()) backend.dispose?.();
    this.#backends.clear();
  }
}
