import type { Component } from './types.js';

let componentRegistry: Component[] = [];

export function registerComponentForAI(component: Component): void {
  componentRegistry.push(component);
}

export function getRegisteredComponents(): Component[] {
  return [...componentRegistry];
}