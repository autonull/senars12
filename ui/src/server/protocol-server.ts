/**
 * Server protocol catalog — the server half of the wire protocol.
 *
 * Derived from `PROTOCOL_SPECS` (the one definition) plus the server handler
 * bodies in `handlers.ts`. Kept out of `client/core/protocol-defs.ts` so the
 * browser never imports a server handler (and, transitively, `@senars/nar`).
 */
import { PROTOCOL_SPECS } from '../client/core/protocol-defs';
import {
  createProtocolEntry,
  defineProtocolCatalog,
  type ProtocolCatalog,
  type ServerHandlerContext,
} from '../client/framework/protocol';
import * as arcadeHandlers from './arcade-handlers';
import * as artifactHandlers from './artifact-handlers';
import * as componentHandlers from './component-handlers';
import * as connectionHandlers from './connection-handlers';
import * as exceedanceHandlers from './exceedance-handlers';
import * as logicHandlers from './logic-handlers';
import * as oracleHandlers from './oracle-handlers';
import * as systemsHandlers from './systems-handlers';
import * as knowledgeHandlers from './knowledge-handlers';
import * as handlers from './handlers';
import * as replayHandlers from './replay-handlers';
import * as runsHandlers from './runs-handlers';

type ServerHandler = (ctx: ServerHandlerContext, msg: unknown) => void | Promise<void>;

const SERVER_HANDLERS: Readonly<Record<string, ServerHandler>> = {
  'arcade.catalog': arcadeHandlers.handleArcadeCatalog as ServerHandler,
  'arcade.run': arcadeHandlers.handleArcadeRun as ServerHandler,
  'artifacts.list': artifactHandlers.handleArtifactsList as ServerHandler,
  'artifacts.read': artifactHandlers.handleArtifactsRead as ServerHandler,
  'artifacts.export': artifactHandlers.handleArtifactsExport as ServerHandler,
  'share.create': artifactHandlers.handleShareCreate as ServerHandler,
  'components.list': componentHandlers.handleComponentsList as ServerHandler,
  'components.read': componentHandlers.handleComponentsRead as ServerHandler,
  'components.setEnabled': componentHandlers.handleComponentsSetEnabled as ServerHandler,
  'components.diff': componentHandlers.handleComponentsDiff as ServerHandler,
  'components.rollback': componentHandlers.handleComponentsRollback as ServerHandler,
  'components.test': componentHandlers.handleComponentsTest as ServerHandler,
  'agent.bootstrap': componentHandlers.handleAgentBootstrap as ServerHandler,
  'connections.list': connectionHandlers.handleConnectionsList as ServerHandler,
  'connections.configure': connectionHandlers.handleConnectionsConfigure as ServerHandler,
  'memory.list': knowledgeHandlers.handleMemoryList as ServerHandler,
  'memory.read': knowledgeHandlers.handleMemoryRead as ServerHandler,
  'memory.write': knowledgeHandlers.handleMemoryWrite as ServerHandler,
  'context.preview': knowledgeHandlers.handleContextPreview as ServerHandler,
  'knowledge.claims': knowledgeHandlers.handleKnowledgeClaims as ServerHandler,
  'knowledge.contradictions': knowledgeHandlers.handleKnowledgeContradictions as ServerHandler,
  'knowledge.claim': knowledgeHandlers.handleKnowledgeClaim as ServerHandler,
  'knowledge.act': knowledgeHandlers.handleKnowledgeAct as ServerHandler,
  'knowledge.audit': knowledgeHandlers.handleKnowledgeAudit as ServerHandler,
  'knowledge.undo': knowledgeHandlers.handleKnowledgeUndo as ServerHandler,
  'knowledge.redo': knowledgeHandlers.handleKnowledgeRedo as ServerHandler,
  'knowledge.metta.status': knowledgeHandlers.handleKnowledgeMettaStatus as ServerHandler,
  'knowledge.metta.query': knowledgeHandlers.handleKnowledgeMettaQuery as ServerHandler,
  'logic.engines': logicHandlers.handleLogicEngines as ServerHandler,
  'logic.prove': logicHandlers.handleLogicProve as ServerHandler,
  'logic.model': logicHandlers.handleLogicModel as ServerHandler,
  'logic.counterexample': logicHandlers.handleLogicCounterexample as ServerHandler,
  'logic.check': logicHandlers.handleLogicCheck as ServerHandler,
  'logic.convert': logicHandlers.handleLogicConvert as ServerHandler,
  'oracle.engines': oracleHandlers.handleOracleEngines as ServerHandler,
  'oracle.run': oracleHandlers.handleOracleRun as ServerHandler,
  'autonomy.status': systemsHandlers.handleAutonomyStatus as ServerHandler,
  'self.status': systemsHandlers.handleSelfStatus as ServerHandler,
  'learning.status': systemsHandlers.handleLearningStatus as ServerHandler,
  'rlfp.status': systemsHandlers.handleRlfpStatus as ServerHandler,
  'loop.status': systemsHandlers.handleLoopStatus as ServerHandler,
  'analysis.status': systemsHandlers.handleAnalysisStatus as ServerHandler,
  'rl.status': systemsHandlers.handleRlStatus as ServerHandler,
  'focus.status': systemsHandlers.handleFocusStatus as ServerHandler,
  'faculty.status': systemsHandlers.handleFacultyStatus as ServerHandler,
  'nl.status': systemsHandlers.handleNlStatus as ServerHandler,
  'premise.status': systemsHandlers.handlePremiseStatus as ServerHandler,
  'schema.status': systemsHandlers.handleSchemaStatus as ServerHandler,
  'transport.status': systemsHandlers.handleTransportStatus as ServerHandler,
  'agent.select': handlers.handleAgentSelect as ServerHandler,
  'agent.run.control': runsHandlers.handleAgentRunControl as ServerHandler,
  'agent.checkpoints': replayHandlers.handleAgentCheckpoints as ServerHandler,
  'agent.replay': replayHandlers.handleAgentReplay as ServerHandler,
  'agent.checkpoint.restore': replayHandlers.handleAgentCheckpointRestore as ServerHandler,
  'approvals.list': runsHandlers.handleApprovalsList as ServerHandler,
  'approvals.resolve': runsHandlers.handleApprovalsResolve as ServerHandler,
  'learning.feedback': exceedanceHandlers.handleLearningFeedback as ServerHandler,
  'learning.proposals': exceedanceHandlers.handleLearningProposals as ServerHandler,
  'learning.decide': exceedanceHandlers.handleLearningDecide as ServerHandler,
  'delegation.roles': exceedanceHandlers.handleDelegationRoles as ServerHandler,
  'delegation.list': exceedanceHandlers.handleDelegationList as ServerHandler,
  'delegation.dispatch': exceedanceHandlers.handleDelegationDispatch as ServerHandler,
  'cognition.metta.eval': exceedanceHandlers.handleCognitionMettaEval as ServerHandler,
  'cognition.nal.transform': exceedanceHandlers.handleCognitionNalTransform as ServerHandler,
  'governance.budget': exceedanceHandlers.handleGovernanceBudget as ServerHandler,
  'governance.decisions': exceedanceHandlers.handleGovernanceDecisions as ServerHandler,
  'selfmod.propose': exceedanceHandlers.handleSelfModPropose as ServerHandler,
  'selfmod.status': exceedanceHandlers.handleSelfModStatus as ServerHandler,
  'chat.user': handlers.handleChatUser as ServerHandler,
  'config.set': handlers.handleConfigSet as ServerHandler,
  'sync.request': handlers.handleSyncRequest as ServerHandler,
  'lens.set': handlers.handleLensSet as ServerHandler,
  'focus.set': handlers.handleFocusSet as ServerHandler,
  'object.set': handlers.handleObjectSet as ServerHandler,
  'lens.define': handlers.handleLensDefine as ServerHandler,
  'node.history.request': handlers.handleNodeHistoryRequest as ServerHandler,
  'lm.status.request': handlers.handleLMStatusRequest as ServerHandler,
  'lm.switch': handlers.handleLMSwitch as ServerHandler,
  'parser.translate': handlers.handleParserTranslate as ServerHandler,
  'reasoning.submit': handlers.handleReasoningSubmit as ServerHandler,
  'reasoning.ask': handlers.handleReasoningAsk as ServerHandler,
  'reasoning.step': handlers.handleReasoningStep as ServerHandler,
  'reasoning.run': handlers.handleReasoningRun as ServerHandler,
  'reasoning.abort': handlers.handleReasoningAbort as ServerHandler,
  'reasoning.retract': handlers.handleReasoningRetract as ServerHandler,
  'reasoning.revise': handlers.handleReasoningRevise as ServerHandler,
  'reasoning.add-goal': handlers.handleReasoningAddGoal as ServerHandler,
  'reasoning.adjust-budget': handlers.handleReasoningAdjustBudget as ServerHandler,
  'reasoning.adjust-provider': handlers.handleReasoningAdjustProvider as ServerHandler,
  'cycle.step': handlers.handleCycleStep as ServerHandler,
  'cycle.pause': handlers.handleCyclePause as ServerHandler,
  'cycle.resume': handlers.handleCycleResume as ServerHandler,
  'cycle.rewind': handlers.handleCycleRewind as ServerHandler,
};

/** Build the server protocol catalog from the shared specs + server handlers. */
export function createServerProtocolCatalog(): ProtocolCatalog<any> {
  const defs = Object.fromEntries(
    Object.entries(PROTOCOL_SPECS).map(([id, spec]) => [
      id,
      createProtocolEntry({
        type: spec.type,
        label: spec.label,
        direction: spec.direction,
        schema: spec.schema,
        handleServer: spec.direction === 'toServer' ? SERVER_HANDLERS[id] : undefined,
      }),
    ])
  );
  return defineProtocolCatalog(defs);
}

let serverProtocolCatalog: ProtocolCatalog<any> | null = null;

/** The server protocol catalog instance (singleton). */
export function getServerProtocolCatalog(): ProtocolCatalog<any> {
  if (!serverProtocolCatalog) serverProtocolCatalog = createServerProtocolCatalog();
  return serverProtocolCatalog;
}

/** Reset the server protocol catalog (for tests). */
export function resetServerProtocolCatalog(): void {
  serverProtocolCatalog = null;
}
