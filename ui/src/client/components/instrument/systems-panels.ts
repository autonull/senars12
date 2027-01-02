import {
  $analysisStatus,
  $autonomyStatus,
  $facultyStatus,
  $focusStatus,
  $knowledgeAudit,
  $learningStatus,
  $loopStatus,
  $nlStatus,
  $premiseStatus,
  $rlfpStatus,
  $rlStatus,
  $schemaStatus,
  $selfStatus,
  $transportStatus,
} from '../../core/index';
import { $agentBudget, $agentDelegations } from '../../core/store';
import { defineSurface } from '../../core/surface';
import {
  SAutonomyPanel,
  SLearningPanel,
  SRlfpPanel,
  SSelfPanel,
} from './systems/autonomy-self-learning';
import {
  SAnalysisPanel,
  SLoopPanel,
  SRlPanel,
} from './systems/loop-analysis-rl';
import {
  SFacultyPanel,
  SFocusPanel,
  SNlPanel,
} from './systems/focus-faculty-nl';
import {
  SPremisePanel,
  SSchemaPanel,
  STransportPanel,
} from './systems/premise-schema-transport';

export {
  SAutonomyPanel,
  SSelfPanel,
  SLearningPanel,
  SRlfpPanel,
} from './systems/autonomy-self-learning';
export { SLoopPanel, SAnalysisPanel, SRlPanel } from './systems/loop-analysis-rl';
export { SFocusPanel, SFacultyPanel, SNlPanel } from './systems/focus-faculty-nl';
export {
  SPremisePanel,
  SSchemaPanel,
  STransportPanel,
} from './systems/premise-schema-transport';

defineSurface(
  { id: 'autonomy-panel', title: 'Autonomy', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $autonomyStatus } },
  SAutonomyPanel
);
defineSurface(
  { id: 'self-panel', title: 'Self Reasoning', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $selfStatus, audit: $knowledgeAudit } },
  SSelfPanel
);
defineSurface(
  { id: 'learning-panel', title: 'Learning & Mining', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $learningStatus } },
  SLearningPanel
);
defineSurface(
  { id: 'rlfp-panel', title: 'RLFP', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $rlfpStatus } },
  SRlfpPanel
);
defineSurface(
  { id: 'loop-panel', title: 'Loop & Decision', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $loopStatus, agentBudget: $agentBudget, agentDelegations: $agentDelegations } },
  SLoopPanel
);
defineSurface(
  { id: 'analysis-panel', title: 'Analysis', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $analysisStatus } },
  SAnalysisPanel
);
defineSurface(
  { id: 'rl-panel', title: 'RL Baselines', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $rlStatus } },
  SRlPanel
);
defineSurface(
  { id: 'focus-panel', title: 'Focus', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $focusStatus } },
  SFocusPanel
);
defineSurface(
  { id: 'faculty-panel', title: 'Faculties', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $facultyStatus } },
  SFacultyPanel
);
defineSurface(
  { id: 'nl-panel', title: 'Natural Language', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $nlStatus } },
  SNlPanel
);
defineSurface(
  { id: 'premise-panel', title: 'Premise Strategies', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $premiseStatus } },
  SPremisePanel
);
defineSurface(
  { id: 'schema-panel', title: 'Schema Contracts', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $schemaStatus } },
  SSchemaPanel
);
defineSurface(
  { id: 'transport-panel', title: 'Transports', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel', bindings: { status: $transportStatus } },
  STransportPanel
);

declare global {
  interface HTMLElementTagNameMap {
    's-autonomy-panel': SAutonomyPanel;
    's-self-panel': SSelfPanel;
    's-learning-panel': SLearningPanel;
    's-rlfp-panel': SRlfpPanel;
    's-loop-panel': SLoopPanel;
    's-analysis-panel': SAnalysisPanel;
    's-rl-panel': SRlPanel;
    's-focus-panel': SFocusPanel;
    's-faculty-panel': SFacultyPanel;
    's-nl-panel': SNlPanel;
    's-premise-panel': SPremisePanel;
    's-schema-panel': SSchemaPanel;
    's-transport-panel': STransportPanel;
  }
}
