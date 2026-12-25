import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import {
  COMPONENT_LIMITS,
  COMPONENT_ROLES,
  isComponentName,
  isToolSchema,
  runBoundedCode,
  validateComponent,
  type BoundedExecutorOptions,
  type CapabilityBridge,
  type ComponentRole,
  type ExecutionResult,
} from '@senars/capability';
import type { ToolSchema, ToolSpec } from '@senars/types/tools';
import { createWorkspaceBridge, type WorkspaceBridgeOptions } from './bridge';

export { COMPONENT_LIMITS, COMPONENT_ROLES, type ComponentRole } from '@senars/capability';

export interface ComponentVersion {
  readonly version: number;
  readonly hash: string;
  readonly source: string;
  readonly at: number;
}

export interface ComponentRecord {
  readonly id: string;
  readonly role: ComponentRole;
  readonly name: string;
  readonly source: string;
  readonly js: string;
  readonly hash: string;
  readonly version: number;
  readonly enabled: boolean;
  readonly description: string;
  readonly parameters?: ToolSchema;
  readonly declaredCapabilities: readonly string[];
  readonly order?: number;
  readonly error?: string;
  readonly history: readonly ComponentVersion[];
}

export interface ComponentSnapshot {
  readonly components: readonly ComponentRecord[];
  readonly tools: readonly ToolSpec[];
  readonly errors: readonly { id: string; error: string }[];
}

export interface WorkspaceOptions {
  readonly maxTools?: number;
  readonly maxDescriptionChars?: number;
  readonly maxTransformations?: number;
  readonly executor?: BoundedExecutorOptions;
  readonly bridge?: WorkspaceBridgeOptions;
}

const digest = (value: string): string => createHash('sha256').update(value).digest('hex').slice(0, 16);

const atomicWrite = async (path: string, content: string): Promise<void> => {
  const tmp = `${path}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(tmp, content, 'utf8');
  await rename(tmp, path);
};

/** Per-session workspace: deterministic component discovery, activation, diff, rollback. */
export class ComponentWorkspace {
  readonly root: string;
  readonly #options: WorkspaceOptions;

  constructor(root: string, options: WorkspaceOptions = {}) {
    this.root = resolve(root);
    this.#options = options;
  }

  private async readJson<T>(path: string, fallback: T): Promise<T> {
    try {
      return JSON.parse(await readFile(path, 'utf8')) as T;
    } catch {
      return fallback;
    }
  }

  private metaDir(): string {
    return join(this.root, '_meta');
  }

  private historyPath(id: string): string {
    return join(this.metaDir(), `${id.replace(/\//g, '__')}.history.json`);
  }

  private statePath(): string {
    return join(this.metaDir(), 'state.json');
  }

  async scan(): Promise<ComponentSnapshot> {
    const state = await this.readJson<Record<string, boolean>>(this.statePath(), {});
    const components: ComponentRecord[] = [];
    const errors: { id: string; error: string }[] = [];
    let toolCount = 0;
    let transformCount = 0;

    for (const role of COMPONENT_ROLES) {
      const dir = join(this.root, role);
      let entries: string[];
      try {
        entries = (await readdir(dir, { withFileTypes: true }))
          .filter((e) => e.isFile() && e.name.endsWith('.ts') && !e.name.startsWith('_'))
          .map((e) => e.name)
          .sort();
      } catch {
        continue;
      }
      for (const file of entries) {
        const name = basename(file, '.ts');
        const id = `${role}/${name}`;
        if (role === 'tools' && ++toolCount > (this.#options.maxTools ?? COMPONENT_LIMITS.maxTools)) {
          errors.push({ id, error: 'MAX_TOOLS exceeded' });
          continue;
        }
        if (role === 'transformations' && ++transformCount > (this.#options.maxTransformations ?? COMPONENT_LIMITS.maxTransformations)) {
          errors.push({ id, error: 'MAX_CONTEXT_TRANSFORMATIONS exceeded' });
          continue;
        }
        const source = await readFile(join(dir, file), 'utf8');
        const hash = digest(source);
        const history = await this.readJson<ComponentVersion[]>(this.historyPath(id), []);
        const version = history.length;
        const { js, descriptor, error } = await validateComponent(
          role, name, source, this.#options.maxDescriptionChars ?? COMPONENT_LIMITS.maxDescriptionChars
        );
        components.push({
          id, role, name, source, js, hash, version,
          enabled: state[id] ?? true,
          description: typeof descriptor.description === 'string' ? descriptor.description : `${role}/${name}`,
          parameters: isToolSchema(descriptor.parameters) ? descriptor.parameters : undefined,
          declaredCapabilities: Array.isArray(descriptor.capabilities)
            ? descriptor.capabilities.map(String)
            : [],
          order: typeof descriptor.order === 'number' ? descriptor.order : undefined,
          error,
          history,
        });
        if (error) errors.push({ id, error });
      }
    }
    return { components, tools: this.toolSnapshot({ components }), errors };
  }

  /** Immutable tool snapshot bound to this workspace's bounded executor. */
  toolSnapshot(snapshot: Pick<ComponentSnapshot, 'components'> = { components: [] }): ToolSpec[] {
    const bridge = this.#options.bridge ?? { workspaceRoot: this.root };
    const executor = this.#options.executor ?? {};
    return snapshot.components
      .filter((c) => c.role === 'tools' && c.enabled && !c.error && c.js)
      .map((component) => ({
        name: component.name,
        description: component.description.slice(0, this.#options.maxDescriptionChars ?? COMPONENT_LIMITS.maxDescriptionChars),
        parameters: component.parameters ?? { type: 'object', properties: {} },
        execute: async (args: Record<string, unknown>) =>
          runBoundedCode(component.js, args, {
            ...executor,
            bridge: component.declaredCapabilities.length
              ? this.selectBridge(createWorkspaceBridge(bridge), component.declaredCapabilities)
              : undefined,
          }).then((result) => result.value as never),
      }));
  }

  private selectBridge(bridge: CapabilityBridge, allowed: readonly string[]): CapabilityBridge {
    return Object.fromEntries(
      Object.entries(bridge).filter(([key, value]) => allowed.includes(key) && typeof value === 'function')
    ) as CapabilityBridge;
  }

  async write(role: ComponentRole, name: string, source: string): Promise<ComponentRecord> {
    if (!COMPONENT_ROLES.includes(role) || !isComponentName(name)) {
      throw new Error(`Invalid component '${role}/${name}'`);
    }
    const dir = join(this.root, role);
    await mkdir(dir, { recursive: true });
    const file = join(dir, `${name}.ts`);
    const id = `${role}/${name}`;
    const historyPath = this.historyPath(id);
    const history = await this.readJson<ComponentVersion[]>(historyPath, []);
    history.push({ version: history.length + 1, hash: digest(source), source, at: Date.now() });
    await atomicWrite(file, source);
    await mkdir(this.metaDir(), { recursive: true });
    await atomicWrite(historyPath, JSON.stringify(history, null, 2));
    const snapshot = await this.scan();
    const record = snapshot.components.find((c) => c.id === id);
    if (!record) throw new Error(`Component '${id}' was not discovered`);
    return record;
  }

  async setEnabled(id: string, enabled: boolean): Promise<void> {
    const state = await this.readJson<Record<string, boolean>>(this.statePath(), {});
    state[id] = enabled;
    await mkdir(this.metaDir(), { recursive: true });
    await atomicWrite(this.statePath(), JSON.stringify(state, null, 2));
  }

  async diff(id: string): Promise<{ previous?: string; current: string }> {
    const history = await this.readJson<ComponentVersion[]>(this.historyPath(id), []);
    return { previous: history.at(-2)?.source, current: history.at(-1)?.source ?? '' };
  }

  async rollback(id: string, version: number): Promise<ComponentRecord> {
    const history = await this.readJson<ComponentVersion[]>(this.historyPath(id), []);
    const entry = history.find((v) => v.version === version);
    if (!entry) throw new Error(`Unknown version ${version} for '${id}'`);
    const [role, name] = id.split('/') as [ComponentRole, string];
    return this.write(role, name, entry.source);
  }

  /** Enabled channels in deterministic name order (§5.4 slow-wait polling). */
  async channels(): Promise<readonly ComponentRecord[]> {
    const snapshot = await this.scan();
    return snapshot.components
      .filter((c) => c.role === 'channels' && c.enabled && !c.error && c.js)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async callChannel(
    id: string,
    method: 'receive' | 'send',
    input: unknown
  ): Promise<unknown> {
    const snapshot = await this.scan();
    const component = snapshot.components.find((c) => c.id === id);
    if (!component || component.role !== 'channels') throw new Error(`Unknown channel '${id}'`);
    if (component.error) throw new Error(component.error);
    const bridge = this.#options.bridge ?? { workspaceRoot: this.root };
    return runBoundedCode(component.js, input, {
      ...this.#options.executor,
      exportName: method,
      bridge: component.declaredCapabilities.length
        ? this.selectBridge(createWorkspaceBridge(bridge), component.declaredCapabilities)
        : undefined,
    }).then((result) => result.value);
  }

  /** Enabled transformations ordered by `(order, name)` (§5.4 prompt order). */
  async transformations(): Promise<readonly ComponentRecord[]> {
    const snapshot = await this.scan();
    return snapshot.components
      .filter((c) => c.role === 'transformations' && c.enabled && !c.error && c.js)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
  }

  async runTransform(
    id: string,
    messages: readonly unknown[],
    tools: readonly unknown[],
    ctx: Record<string, unknown> = {}
  ): Promise<{ messages: readonly unknown[]; tools?: readonly unknown[] }> {
    const snapshot = await this.scan();
    const component = snapshot.components.find((c) => c.id === id);
    if (!component || component.role !== 'transformations') {
      throw new Error(`Unknown transformation '${id}'`);
    }
    if (component.error) throw new Error(component.error);
    return runBoundedCode(component.js, {}, {
      ...this.#options.executor,
      exportName: 'transform',
      args: [messages, tools, ctx],
    }).then((result) => result.value as { messages: readonly unknown[]; tools?: readonly unknown[] });
  }

  async test(id: string, input: Record<string, unknown> = {}): Promise<ExecutionResult> {
    const snapshot = await this.scan();
    const component = snapshot.components.find((c) => c.id === id);
    if (!component) throw new Error(`Unknown component '${id}'`);
    if (component.error) throw new Error(component.error);
    const bridge = this.#options.bridge ?? { workspaceRoot: this.root };
    return runBoundedCode(component.js, input, {
      ...this.#options.executor,
      bridge: component.declaredCapabilities.length
        ? this.selectBridge(createWorkspaceBridge(bridge), component.declaredCapabilities)
        : undefined,
    });
  }
}
