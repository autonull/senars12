import type { CognitiveParameters } from '@senars/config/cognitive-parameters';
import { getModelWithFallback, initializeLMRules, initializeTools } from '@senars/facade/index';
import type { LMService } from '@senars/lm';
import { LMRules } from '@senars/lm';
import type { RLFPLearner } from '@senars/rlfp';
import { ReasoningAboutReasoning } from '@senars/self';
import type { Tool, ToolResult } from '@senars/tools';
import { type Task } from '@senars/types';
import { NARServices } from './nar-services';

export abstract class NAROperations extends NARServices {

  /**
   * Replace the whole parameter graph. The live `CognitiveController` and its
   * `InferenceController` are reconfigured in place — nothing is rebuilt, so
   * every holder of a reference (this NAR, `NARExecution`, the stream pipeline)
   * sees the new strategies on its next cycle rather than after a swap.
   */
  reconfigure(params: CognitiveParameters): void {
    this.cognitiveController.reconfigure(params);
    this.io.setCognitiveParams(params);
  }

  setRLFP(rlfp: RLFPLearner): void {
    this.rlfp = rlfp;
  }

  /**
   * Provide external reward feedback to update policy.
   * Goes through the RewardGate (epistemic firewall) and if accepted, updates the RLFPLearner.
   * @param reward - Reward value between -1 and 1
   * @param context - Optional context about what the reward is for
   */
  async reward(
    reward: number,
    context?: string
  ): Promise<import('@senars/schemas/gate-io').RewardGateOutput> {
    return this.io.reward(reward, context);
  }

  inputTask(task: Task): void {
    const gate = this.gates.getPerceptionGate();
    const result = gate.admitTask(task.term, task.type, task.truth, 'nar-api', task.stamp.id);

    if (!result.admitted) {
      this.logger?.warn('Perception gate rejected task', {
        reason: result.rejectionReason,
        term: task.term.toString(),
      });
      return;
    }

    this.taskManager.addTask(task);
  }

  getLMClientStats() {
    return this._lmService?.getStats?.();
  }

  getModelRuleExecutionLog() {
    return this.processor.getModelRuleExecutionLog();
  }

  clearModelRuleExecutionLog() {
    this.processor.clearModelRuleExecutionLog();
  }

  getQualityModel() {
    return this.getModelWithFallback('quality');
  }

  getFastModel() {
    return this.getModelWithFallback('fast');
  }

  recordDerivations(count?: number) {
    this._metricsCollector.recordDerivations(count);
  }

  recordSteps(count?: number) {
    this._metricsCollector.recordSteps(count);
  }

  getMetrics() {
    return this._metricsCollector.getSummary();
  }

  async initializeLM(): Promise<void> {
    if (this._lmInitialized || !this._lmService) return;
    this.initializeLMRules(this._lmService);
  }

  async executeTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    return this.tools.execute(name, args);
  }

  listTools(): Tool[] {
    return this.tools.list();
  }

  export() {
    return this.io.export();
  }

  import(data: any) {
    return this.io.import(data);
  }

  async saveToFile(filename: string): Promise<void> {
    await this.io.saveToFile(filename);
  }

  async loadFromFile(filename: string): Promise<void> {
    await this.io.loadFromFile(filename);
  }

  async getMemoryState(): Promise<any> {
    return this.io.getMemoryState();
  }

  async loadMemoryState(state: any): Promise<void> {
    await this.io.loadMemoryState(state);
  }

  async processHypothesisWithFeedback(hypothesis: Task): Promise<boolean> {
    return this.lm.processHypothesisWithFeedback(hypothesis);
  }

  async enrichMemoryWithLM(): Promise<void> {
    await this.lm.enrichMemory();
  }

  getEnrichmentStats() {
    return this.lm.getEnrichmentStats();
  }

  getFeedbackStats() {
    return this.lm.getFeedbackStats();
  }
  private getModelWithFallback(prefix: string) {
    return getModelWithFallback(this.facade, prefix);
  }
  protected override initializeOptionalFeatures(): void {
    if (this.config.lmService) this.initializeLMRules(this.config.lmService);
    if (this.config.enableTools) this.initializeTools();
    if (this.config.enableSelf) this.self = new ReasoningAboutReasoning(this, {});
  }
  private initializeLMRules(lmService: LMService): void {
    initializeLMRules(
      this,
      LMRules.createAll(lmService as never, {
        callTimeoutMs: this.cognitiveController.getParams().lm.callTimeoutMs,
      })
    );
    this._lmInitialized = true;
  }
  private initializeTools(): void {
    initializeTools(this.facade);
  }
}
