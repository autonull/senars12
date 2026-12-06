import type { InjectionToken } from './tokens.js';

export type Provider<T> =
  | { useClass: new (...args: any[]) => T }
  | { useFactory: (...args: any[]) => T | Promise<T>; deps?: InjectionToken<any>[] }
  | { useValue: T }
  | { useExisting: InjectionToken<T> };

export interface Registration<T> {
  token: InjectionToken<T>;
  provider: Provider<T>;
  scope: 'singleton' | 'transient';
}

export interface ResolvedRegistration<T> {
  token: InjectionToken<T>;
  instance: T;
}

export class Container {
  private readonly registrations = new Map<string, Registration<any>>();
  private readonly singletons = new Map<string, any>();
  private readonly resolving = new Set<string>();

  register<T>(
    token: InjectionToken<T>,
    provider: Provider<T>,
    scope: 'singleton' | 'transient' = 'singleton'
  ): this {
    this.registrations.set(token.name, { token, provider, scope });
    return this;
  }

  registerSingleton<T>(token: InjectionToken<T>, provider: Provider<T>): this {
    return this.register(token, provider, 'singleton');
  }

  registerTransient<T>(token: InjectionToken<T>, provider: Provider<T>): this {
    return this.register(token, provider, 'transient');
  }

  async resolve<T>(token: InjectionToken<T>): Promise<T> {
    const registration = this.registrations.get(token.name);
    if (!registration) {
      throw new Error(`No registration found for token: ${token.name}`);
    }

    // Check singletons FIRST - if already instantiated, return immediately
    // This allows re-entrant resolution of the same singleton during dependency resolution
    if (registration.scope === 'singleton') {
      const existing = this.singletons.get(token.name);
      if (existing !== undefined) {
        return existing;
      }
    }

    // Check for circular dependency (only if not already instantiated as singleton)
    if (this.resolving.has(token.name)) {
      throw new Error(`Circular dependency detected for token: ${token.name}`);
    }

    this.resolving.add(token.name);
    try {
      const instance = await this.createInstance(registration.provider);

      if (registration.scope === 'singleton') {
        this.singletons.set(token.name, instance);
      }

      return instance;
    } finally {
      this.resolving.delete(token.name);
    }
  }

  private async createInstance<T>(provider: Provider<T>): Promise<T> {
    if ('useValue' in provider) {
      return provider.useValue;
    }

    if ('useExisting' in provider) {
      return this.resolve(provider.useExisting);
    }

    if ('useClass' in provider) {
      const ctor = provider.useClass;
      // Without reflect-metadata, we can't auto-inject constructor params.
      // Users must use useFactory with explicit deps for constructor injection.
      return new ctor();
    }

    if ('useFactory' in provider) {
      const deps = provider.deps ?? [];
      // Resolve sequentially to ensure singletons are available for downstream dependencies
      const args: any[] = [];
      for (const dep of deps) {
        args.push(await this.resolve(dep));
      }
      return provider.useFactory(...args);
    }

    throw new Error('Invalid provider configuration');
  }

  has(token: InjectionToken<any>): boolean {
    return this.registrations.has(token.name);
  }

  clear(): void {
    this.registrations.clear();
    this.singletons.clear();
    this.resolving.clear();
  }

  createChild(): Container {
    const child = new Container();
    // Inherit singleton registrations
    for (const [name, reg] of this.registrations) {
      if (reg.scope === 'singleton') {
        child.registrations.set(name, reg);
      }
    }
    // Share singleton instances
    for (const [name, instance] of this.singletons) {
      child.singletons.set(name, instance);
    }
    return child;
  }
}

export const createContainer = (): Container => new Container();
