/** Palette/composer entries for the logic workbench. */
import type { LogicOperation } from '@senars/protocol/index';
import { eventBus } from './events';
import { generateId } from '@senars/util/id';
import { registerCommand } from './commands';
import { send } from './ws-client';

export const LOGIC_OPERATION_DEFS: readonly { id: LogicOperation; label: string; keywords: string }[] = [
  { id: 'prove', label: 'Prove', keywords: 'proof sld derive goal' },
  { id: 'model', label: 'Model', keywords: 'satisfiable finite model' },
  { id: 'counterexample', label: 'Counterexample', keywords: 'countermodel refute' },
  { id: 'check', label: 'Check', keywords: 'certificate verify recheck' },
  { id: 'convert', label: 'Convert', keywords: 'notation narsese prolog tptp json' },
];

export const logicOperationLabel = (operation: LogicOperation): string =>
  LOGIC_OPERATION_DEFS.find((entry) => entry.id === operation)?.label ?? operation;

const runLogicCommand = (operation: LogicOperation, args: Record<string, unknown>): void => {
  switch (operation) {
    case 'prove':
      if (typeof args.program === 'string' && typeof args.goal === 'string') {
        send({
          type: 'logic.prove',
          id: generateId('logic'),
          program: args.program,
          goal: args.goal,
          ...(args.engine ? { engine: args.engine } : {}),
          ...(args.limits ? { limits: args.limits } : {}),
        });
        return;
      }
      break;
    case 'model':
    case 'counterexample':
      if (typeof args.formula === 'string') {
        send({
          type: `logic.${operation}`,
          id: generateId('logic'),
          formula: args.formula,
          ...(args.engine ? { engine: args.engine } : {}),
          ...(args.limits ? { limits: args.limits } : {}),
        });
        return;
      }
      break;
    case 'check':
      if (typeof args.certificate === 'string') {
        send({
          type: 'logic.check',
          id: generateId('logic'),
          certificate: args.certificate,
          ...(args.engine ? { engine: args.engine } : {}),
        });
        return;
      }
      break;
    case 'convert':
      if (typeof args.input === 'string' && args.input.length > 0) {
        send({
          type: 'logic.convert',
          id: generateId('logic'),
          input: args.input,
          to: typeof args.to === 'string' ? args.to : 'json',
          ...(args.engine ? { engine: args.engine } : {}),
        });
        return;
      }
      break;
  }
  eventBus.emit('logic:select', { operation });
};

for (const entry of LOGIC_OPERATION_DEFS) {
  registerCommand({
    id: `logic.${entry.id}`,
    title: `Logic: ${entry.label}`,
    group: 'Logic',
    keywords: `logic ${entry.id} ${entry.keywords}`,
    run: (args) => runLogicCommand(entry.id, args ?? {}),
  });
}
