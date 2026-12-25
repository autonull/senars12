import { dispatchCommand } from './commands';
import { $demoMode } from './store';
import { addAgentMessage, addUserMessage } from './store-bindings';
import { $focusStack, setWorkspaceFocus } from '../kernel/state';
import { focus } from '../framework/coordinates';

export const DEMO_QUESTION = 'Is robin a bird?';
export const DEMO_ANSWER =
  'Yes — (robin --> bird) %0.90;0.90%. Evidence: demo belief (robin --> bird) admitted from the offline scenario.';
export const DEMO_REF = 'robin --> bird';

const setDemoHashFlag = (enabled: boolean): void => {
  if (typeof location === 'undefined') return;
  const params = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (enabled) params.set('demo', '1');
  else params.delete('demo');
  const hash = params.toString();
  history.replaceState(null, '', `${location.pathname}${location.search}${hash ? `#${hash}` : ''}`);
};

/** Labeled offline demo: scripted answer + Why? provenance, no credentials. */
export function startOfflineDemo(): void {
  $demoMode.set(true);
  setDemoHashFlag(true);
  addUserMessage(DEMO_QUESTION, 'Ask');
  addAgentMessage(DEMO_ANSWER, 'Ask');
  setWorkspaceFocus(DEMO_REF);
  $focusStack.set(focus.concept(DEMO_REF));
}

/** Leave the labeled demo and move to live provider setup. */
export function exitOfflineDemo(): void {
  $demoMode.set(false);
  setDemoHashFlag(false);
  dispatchCommand('overlay.provider');
}
