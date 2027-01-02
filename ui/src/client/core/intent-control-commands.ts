import { command } from '../framework/intent';
import { capabilityGate } from './capabilities';
import { $controlMode } from './store';

export const controlModeToggle = command(
  'control.mode.toggle',
  'Toggle control mode',
  'Control',
  () => $controlMode.set(!$controlMode.get()),
  {
    available: () => capabilityGate('reasoning'),
    disabledReason: 'Enable the Reasoning capability to expose engine controls',
    capability: 'reasoning',
    keywords: 'control mode toggle reasoning execute',
  }
);
