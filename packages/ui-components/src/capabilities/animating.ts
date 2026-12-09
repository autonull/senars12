import type { ZodSchema } from 'zod';
import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';
import { createSignal, type Signal } from '../core/signal.js';

export interface AnimatingConfig {
  readonly spring: SpringConfig;
  readonly keyframe: KeyframeConfig;
  readonly stagger: StaggerConfig;
  readonly reducedMotion: boolean;
}

export interface SpringConfig {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  readonly velocity: number;
}

export interface KeyframeConfig {
  readonly duration: number;
  readonly easing: string;
  readonly iterations: number;
  readonly direction: 'normal' | 'reverse' | 'alternate' | 'alternate-reverse';
  readonly fill: 'none' | 'forwards' | 'backwards' | 'both' | 'auto';
}

export interface StaggerConfig {
  readonly delay: number;
  readonly maxDelay: number;
}

export interface AnimatingApi {
  readonly animate: (
    element: HTMLElement,
    keyframes: Keyframe[],
    options?: KeyframeAnimationOptions
  ) => Animation;
  readonly transition: (
    element: HTMLElement,
    property: string,
    from: string,
    to: string,
    options?: TransitionOptions
  ) => Animation;
  readonly stagger: (
    elements: HTMLElement[],
    keyframes: Keyframe[],
    options?: StaggerOptions
  ) => Animation[];
  readonly spring: (
    element: HTMLElement,
    property: string,
    to: number,
    config?: SpringConfig
  ) => Animation;
  readonly reducedMotion: Signal<boolean>;
}

export interface TransitionOptions {
  readonly duration?: number;
  readonly easing?: string;
  readonly delay?: number;
}

export interface StaggerOptions {
  readonly delay?: number;
  readonly maxDelay?: number;
  readonly start?: number;
}

export const AnimatingCapability = createCapability<AnimatingConfig, AnimatingApi>({
  name: 'animating',
  version: '1.0.0',
  configSchema: z.object({
    spring: z
      .object({
        stiffness: z.number().default(300),
        damping: z.number().default(30),
        mass: z.number().default(1),
        velocity: z.number().default(0),
      })
      .default({ stiffness: 300, damping: 30, mass: 1, velocity: 0 }),
    keyframe: z
      .object({
        duration: z.number().default(200),
        easing: z.string().default('ease'),
        iterations: z.union([z.number(), z.literal('infinite')]).default(1),
        direction: z
          .enum(['normal', 'reverse', 'alternate', 'alternate-reverse'])
          .default('normal'),
        fill: z.enum(['none', 'forwards', 'backwards', 'both', 'auto']).default('forwards'),
      })
      .default({
        duration: 200,
        easing: 'ease',
        iterations: 1,
        direction: 'normal',
        fill: 'forwards',
      }),
    stagger: z
      .object({
        delay: z.number().default(50),
        maxDelay: z.number().default(500),
      })
      .default({ delay: 50, maxDelay: 500 }),
    reducedMotion: z.boolean().default(false),
  }) as unknown as ZodSchema<AnimatingConfig>,
  defaultConfig: {
    spring: { stiffness: 300, damping: 30, mass: 1, velocity: 0 },
    keyframe: {
      duration: 200,
      easing: 'ease',
      iterations: 1,
      direction: 'normal',
      fill: 'forwards',
    },
    stagger: { delay: 50, maxDelay: 500 },
    reducedMotion: false,
  },
  api: {} as AnimatingApi,
  defaultImpl: (config, emit) => {
    const reducedMotionSignal = createSignal(config.reducedMotion);
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionSignal.value = mediaQuery.matches;
    const handleChange = (e: MediaQueryListEvent) => (reducedMotionSignal.value = e.matches);
    mediaQuery.addEventListener('change', handleChange);

    const createAnimation = (
      element: HTMLElement,
      keyframes: Keyframe[],
      options: KeyframeAnimationOptions = {}
    ) => {
      if (reducedMotionSignal.value) {
        const anim = element.animate(keyframes, { ...options, duration: 0 });
        return anim;
      }
      return element.animate(keyframes, options);
    };

    return {
      animate: (element: HTMLElement, keyframes: Keyframe[], options?: KeyframeAnimationOptions) =>
        createAnimation(element, keyframes, { ...config.keyframe, ...options }),

      transition: (
        element: HTMLElement,
        property: string,
        from: string,
        to: string,
        options?: TransitionOptions
      ) =>
        createAnimation(element, [{ [property]: from }, { [property]: to }], {
          ...config.keyframe,
          ...options,
        }),

      stagger: (elements: HTMLElement[], keyframes: Keyframe[], options?: StaggerOptions) => {
        const { delay = config.stagger.delay, maxDelay = config.stagger.maxDelay } = options ?? {};
        return elements.map((el, i) => {
          const staggerDelay = Math.min(delay * i, maxDelay);
          return createAnimation(el, keyframes, { ...config.keyframe, delay: staggerDelay });
        });
      },

      spring: (element: HTMLElement, property: string, to: number, springConfig?: SpringConfig) => {
        const cfg = { ...config.spring, ...springConfig };
        return createAnimation(element, [{ [property]: 0 }, { [property]: to }], {
          duration: 300,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
        });
      },

      reducedMotion: reducedMotionSignal,
    };
  },
  dependencies: ['theming'],
});

export function createAnimatingConfig(overrides: Partial<AnimatingConfig> = {}): AnimatingConfig {
  return {
    spring: { stiffness: 300, damping: 30, mass: 1, velocity: 0 },
    keyframe: {
      duration: 200,
      easing: 'ease',
      iterations: 1,
      direction: 'normal',
      fill: 'forwards',
    },
    stagger: { delay: 50, maxDelay: 500 },
    reducedMotion: false,
    ...overrides,
  };
}

export const presetAnimations = {
  press: { scale: [1, 0.95, 1] },
  loading: { opacity: [1, 0.5, 1] },
  pulse: { transform: ['scale(1)', 'scale(1.05)', 'scale(1)'] },
  shake: {
    transform: [
      'translateX(0)',
      'translateX(-4px)',
      'translateX(4px)',
      'translateX(-4px)',
      'translateX(0)',
    ],
  },
  fadeIn: { opacity: [0, 1] },
  fadeOut: { opacity: [1, 0] },
  slideUp: { transform: ['translateY(10px)', 'translateY(0)'], opacity: [0, 1] },
  slideDown: { transform: ['translateY(-10px)', 'translateY(0)'], opacity: [0, 1] },
  zoomIn: { transform: ['scale(0.9)', 'scale(1)'], opacity: [0, 1] },
  zoomOut: { transform: ['scale(1)', 'scale(0.9)'], opacity: [1, 0] },
} as const;
