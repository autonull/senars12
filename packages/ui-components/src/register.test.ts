import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from './core/registry.js';
import { registerBuiltins } from './register.js';

describe('builtin registration', () => {
  it('registers every component, capability, and preset', () => {
    const registry = registerBuiltins(new ComponentRegistry());
    expect(registry.getAllComponents().length).toBe(29);
    expect(registry.getAllCapabilities().length).toBe(19);
    expect(registry.getAllPresets().length).toBe(4);
    expect(registry.getComponent('action')).toBeDefined();
    expect(registry.getCapability('testing')).toBeDefined();
    expect(registry.getCapability('rendering')).toBeDefined();
    expect(registry.getPreset('AgentDashboard')).toBeDefined();
  });

  it('is idempotent', () => {
    const registry = registerBuiltins(new ComponentRegistry());
    registerBuiltins(registry);
    expect(registry.getAllComponents().length).toBe(29);
  });

  it('validates the registry without errors', () => {
    const report = registerBuiltins(new ComponentRegistry()).validate();
    expect(report.valid).toBe(true);
    expect(report.errors).toEqual([]);
  });
});
