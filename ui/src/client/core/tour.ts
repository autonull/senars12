/** Contextual 3-step first-run tour: ask → Why? → open the capability drawer. */

export interface TourStep {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'ask',
    title: 'Ask a question',
    detail: 'Type a Narsese question in the composer, or run the labeled offline demo — no credentials needed.',
  },
  {
    id: 'why',
    title: 'Follow Why? to its proof',
    detail: 'Every answer carries its derivation. Open Why? to see the beliefs behind it.',
  },
  {
    id: 'drawer',
    title: 'Open the capability drawer',
    detail: 'Chat · Knowledge · Agent · Operate live in one drawer. Press ⌘K to search every action.',
  },
];

export interface TourState {
  readonly index: number;
  readonly active: boolean;
}

export const TOUR_INITIAL: TourState = { index: 0, active: true };

export function advanceTour(state: TourState): TourState {
  const index = state.index + 1;
  return index >= TOUR_STEPS.length ? { index, active: false } : { index, active: true };
}

export function dismissTour(): TourState {
  return { index: TOUR_STEPS.length, active: false };
}
