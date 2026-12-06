import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';
import { createSignal, type Signal } from '../core/signal.js';

export interface A11yConfig {
  readonly announceByDefault: boolean;
  readonly trapFocus: boolean;
  readonly focusVisible: boolean;
  readonly reducedMotion: boolean;
}

export interface A11yApi {
  readonly announce: (message: string, priority?: 'polite' | 'assertive') => void;
  readonly trapFocus: (element: HTMLElement) => () => void;
  readonly setRole: (element: HTMLElement, role: string) => void;
  readonly setAriaAttribute: (element: HTMLElement, attribute: string, value: string) => void;
  readonly removeAriaAttribute: (element: HTMLElement, attribute: string) => void;
  readonly getFocusableElements: (container: HTMLElement) => HTMLElement[];
  readonly focusFirst: (container: HTMLElement) => boolean;
  readonly focusLast: (container: HTMLElement) => boolean;
  readonly onFocusVisible: (callback: (visible: boolean) => void) => () => void;
  readonly reducedMotion: Signal<boolean>;
}

export const AccessibilizingCapability = createCapability<A11yConfig, A11yApi>({
  name: 'accessibilizing',
  version: '1.0.0',
  configSchema: z.object({
    announceByDefault: z.boolean().default(true),
    trapFocus: z.boolean().default(false),
    focusVisible: z.boolean().default(true),
    reducedMotion: z.boolean().default(false),
  }),
  defaultConfig: {
    announceByDefault: true,
    trapFocus: false,
    focusVisible: true,
    reducedMotion: false,
  },
  api: {} as A11yApi,
  defaultImpl: (config, emit) => {
    const reducedMotionSignal = createSignal(config.reducedMotion);
    const announcer = createAnnouncer();
    const focusVisible = config.focusVisible;
    const focusVisibleCallbacks = new Set<(visible: boolean) => void>();

    if (config.focusVisible) {
      setupFocusVisibleDetection();
    }

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionSignal.value = mediaQuery.matches;
    const handleChange = (e: MediaQueryListEvent) => {
      reducedMotionSignal.value = e.matches;
    };
    mediaQuery.addEventListener('change', handleChange);

    return {
      announce: (message: string, priority: 'polite' | 'assertive' = 'polite') => {
        announcer.announce(message, priority);
        emit('announce', { message, priority });
      },
      trapFocus: (element: HTMLElement) => {
        const focusableElements = getFocusableElements(element);
        if (focusableElements.length === 0) return () => {};

        const firstElement = focusableElements[0]!;
        const lastElement = focusableElements[focusableElements.length - 1]!;

        const handleTab = (e: KeyboardEvent) => {
          if (e.key !== 'Tab') return;
          if (e.shiftKey) {
            if (document.activeElement === firstElement) {
              e.preventDefault();
              lastElement.focus();
            }
          } else {
            if (document.activeElement === lastElement) {
              e.preventDefault();
              firstElement.focus();
            }
          }
        };

        element.addEventListener('keydown', handleTab);
        firstElement.focus();

        return () => {
          element.removeEventListener('keydown', handleTab);
        };
      },
      setRole: (element: HTMLElement, role: string) => {
        element.setAttribute('role', role);
      },
      setAriaAttribute: (element: HTMLElement, attribute: string, value: string) => {
        element.setAttribute(`aria-${attribute}`, value);
      },
      removeAriaAttribute: (element: HTMLElement, attribute: string) => {
        element.removeAttribute(`aria-${attribute}`);
      },
      getFocusableElements: (container: HTMLElement) => getFocusableElements(container),
      focusFirst: (container: HTMLElement) => {
        const elements = getFocusableElements(container);
        if (elements.length > 0) {
          elements[0]!.focus();
          return true;
        }
        return false;
      },
      focusLast: (container: HTMLElement) => {
        const elements = getFocusableElements(container);
        if (elements.length > 0) {
          elements[elements.length - 1]!.focus();
          return true;
        }
        return false;
      },
      onFocusVisible: (callback: (visible: boolean) => void) => {
        focusVisibleCallbacks.add(callback);
        return () => focusVisibleCallbacks.delete(callback);
      },
      reducedMotion: reducedMotionSignal,
    };
  },
  dependencies: [],
});

function createAnnouncer() {
  const polite = document.createElement('div');
  polite.setAttribute('aria-live', 'polite');
  polite.setAttribute('aria-atomic', 'true');
  polite.style.position = 'absolute';
  polite.style.left = '-9999px';
  polite.style.width = '1px';
  polite.style.height = '1px';
  polite.style.overflow = 'hidden';

  const assertive = document.createElement('div');
  assertive.setAttribute('aria-live', 'assertive');
  assertive.setAttribute('aria-atomic', 'true');
  assertive.style.position = 'absolute';
  assertive.style.left = '-9999px';
  assertive.style.width = '1px';
  assertive.style.height = '1px';
  assertive.style.overflow = 'hidden';

  document.body.appendChild(polite);
  document.body.appendChild(assertive);

  return {
    announce: (message: string, priority: 'polite' | 'assertive') => {
      const target = priority === 'assertive' ? assertive : polite;
      target.textContent = '';
      target.textContent = message;
    },
  };
}

function setupFocusVisibleDetection() {
  let hadKeyboardEvent = true;
  const keyboardEvents = ['keydown', 'keyup'];
  const pointerEvents = ['mousedown', 'mouseup', 'touchstart', 'touchend'];

  const handleKeyboard = () => {
    hadKeyboardEvent = true;
  };

  const handlePointer = () => {
    hadKeyboardEvent = false;
  };

  for (const event of keyboardEvents) {
    document.addEventListener(event, handleKeyboard, true);
  }
  for (const event of pointerEvents) {
    document.addEventListener(event, handlePointer, true);
  }

  document.addEventListener(
    'focus',
    (e) => {
      const target = e.target as HTMLElement;
      if (target && hadKeyboardEvent) {
        target.classList.add('focus-visible');
      }
    },
    true
  );

  document.addEventListener(
    'blur',
    (e) => {
      const target = e.target as HTMLElement;
      if (target) {
        target.classList.remove('focus-visible');
      }
    },
    true
  );
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
    '[contenteditable="true"]',
  ].join(',');

  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter((el) => {
    const style = window.getComputedStyle(el);
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      el.offsetWidth > 0 &&
      el.offsetHeight > 0
    );
  });
}

export function createA11yConfig(overrides: Partial<A11yConfig> = {}): A11yConfig {
  return {
    announceByDefault: true,
    trapFocus: false,
    focusVisible: true,
    reducedMotion: false,
    ...overrides,
  };
}

export const commonAriaRoles = {
  button: 'button',
  link: 'link',
  menu: 'menu',
  menuitem: 'menuitem',
  tab: 'tab',
  tabpanel: 'tabpanel',
  dialog: 'dialog',
  alertdialog: 'alertdialog',
  tooltip: 'tooltip',
  status: 'status',
  alert: 'alert',
  progressbar: 'progressbar',
  slider: 'slider',
  spinbutton: 'spinbutton',
  combobox: 'combobox',
  listbox: 'listbox',
  option: 'option',
  tree: 'tree',
  treeitem: 'treeitem',
  grid: 'grid',
  row: 'row',
  cell: 'cell',
  columnheader: 'columnheader',
  rowheader: 'rowheader',
} as const;
