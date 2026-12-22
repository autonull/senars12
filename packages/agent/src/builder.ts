import type { SystemOneConfig, DialogueConfig } from '@senars/config';
import type { DialogueCapture } from '@senars/dialogue';
import type { ExchangeCapture, MacroPhase } from './pipeline';
import { createCapturePhase } from './pipeline';
import { DEFAULT_MACRO_PIPELINE } from './phases';
import type { PromptBuilder } from '@senars/cortex';
import { BaseBuilder, type BuilderStepRecord } from '@senars/util/builder';
import { entryKey, keyedBy } from '@senars/util/collections';
import { errMsg } from '@senars/util/error';
import { CognitiveRegistry } from '@senars/cognitive/impls/CognitiveRegistry';
import {
  type CognitiveParameters,
  DEFAULT_COGNITIVE_PARAMETERS,
} from '@senars/config/cognitive-parameters';
import { BuilderError } from '@senars/errors/index';
import type { GateRegistry, GateRegistryInit } from '@senars/governance/gates/GateRegistry';
import { createGateRegistry } from '@senars/governance/gates/GateRegistry';
import type { ThreadScope } from '@senars/kernel/thread-scope';
import type { LMService } from '@senars/lm';
import type { LoadedHeadBundle } from '@senars/lm/system-one/wasi-head-bundle';
import { loadHeadBundle } from '@senars/lm/system-one/wasi-head-bundle';
import type { EpisodicMemory } from '@senars/memory/EpisodicMemory';
import { withSpan } from '@senars/otel/index';
import type { Agent } from './Agent';
import type { MettaPort } from './metta-port';
import type { CapabilityTier } from './profiles';
import { resolveProfile } from './profiles';

export type { CapabilityTier, NARProfileName, NARProfileSpec } from './profiles';
export { NAR_PROFILES, resolveProfile } from './profiles';

import type { NARConfig } from '@senars/nar/config';
import { NAR } from '@senars/nar/core';
import type { CreateAgentConfig } from './config';

export interface CapabilitySpec {
  enabled?: boolean;
  tier?: CapabilityTier;
  params?: Record<string, unknown>;
}

export interface CapabilitySurface {
  self?: CapabilitySpec;
  systemOne?: CapabilitySpec & { params?: Partial<SystemOneConfig> };
  lmRules?: CapabilitySpec;
  rlfp?: CapabilitySpec;
  nar?: CapabilitySpec;
}

export interface SystemOneSpec {
  tier: CapabilityTier;
  params?: Partial<SystemOneConfig>;
}

export { BuilderError };

/** The assembled artifact: agent + NAR + the gates instance that scopes it. */
export interface WiredNAR {
  agent: Agent & Record<string, unknown>;
  nar: NAR;
  gates: GateRegistry;
  lmService?: LMService;
  /** P7: tier-0 sandboxed reflex-value head (zero-import WASM, digest-pinned). */
  deviceHead?: LoadedHeadBundle;
  /** Phase E: CapabilityOntology for tool/rule/skill inventory with provenance. */
  capabilityOntology?: import('@senars/capability/ontology').CapabilityOntology;
  describe(): { steps: BuilderStepRecord[]; subsystems: string[] };
}

/**
 * TODO19 F1: the single assembly path for NAR-backed agents. Fluent steps
 * validate and record; a step not called ⇒ subsystem absent, never stubbed.
 */
export class NARBuilder extends BaseBuilder<WiredNAR, BuilderStepRecord> {
  // Subsystem fields
  private lm?: LMService;
  private systemOne?: SystemOneSpec;
  private capabilities: CapabilitySurface = {};
  private cognitiveParams?: CognitiveParameters;
  private gates?: GateRegistry;
  private gateConfig?: GateRegistryInit;
  private persistence?: { path: string };
  private episodicMemory?: EpisodicMemory;
  private metta?: MettaPort;
  private sessionManager?: CreateAgentConfig['sessionManager'];
  private profile?: CreateAgentConfig['profile'];
  private skills?: CreateAgentConfig['skills'];
  private conversation?: CreateAgentConfig['conversation'];
  private engines?: CreateAgentConfig['engines'];
  private promptBuilder?: PromptBuilder;
  private narConfigOverrides: Partial<NARConfig> & { macroPipeline?: MacroPhase[] } = {};
  private trajectoryStorePath?: string;
  private consolidation?: CreateAgentConfig['consolidation'];
  private deviceHeadSpec?: { wasmPath: string; modelDigest: string; dimension: number };
  private threadScope?: ThreadScope;
  private capabilityOntologyEnabled = false;
  private dialogueConfig?: Partial<DialogueConfig>;

  /** Helper: set field and record step. */
  private setAndRecord<T>(
    field: string,
    value: T,
    stepName: string,
    present = true,
    detail?: Record<string, unknown>
  ): this {
    (this as Record<string, unknown>)[field] = value;
    return this.recordStep(stepName, present, detail);
  }

  /** TODO19 F3: seed the builder from a named profile preset (profiles are data). */
  static fromProfile(name: string): NARBuilder {
    const spec = resolveProfile(name);
    const b = new NARBuilder();
    if (spec.tier > 0)
      b.withSystemOne({ tier: spec.tier, params: { enabled: true, ...spec.systemOneParams } });
    const caps: CapabilitySurface = keyedBy(
      Object.entries(spec.capabilities ?? {}),
      entryKey,
      ([, enabled]) => ({ enabled })
    );
    if (Object.keys(caps).length > 0) b.withCapabilities(caps);
    if (spec.deviceHead) b.withDeviceHead(spec.deviceHead);
    return b;
  }

  withLM(lmService: LMService): this {
    return this.setAndRecord('lm', lmService, 'lm');
  }

  /** System One cortex; `{ tier: 0 }` ⇒ absent (no LM-bound heads, no cortex import path). */
  withSystemOne(spec: { tier: CapabilityTier; params?: Partial<SystemOneConfig> }): this {
    return this.setAndRecord('systemOne', spec, 'systemOne', spec.tier > 0, { tier: spec.tier });
  }

  withCapabilities(capabilities: CapabilitySurface): this {
    return this.setAndRecord('capabilities', capabilities, 'capabilities', true, {
      self: capabilities.self?.enabled ?? false,
      rlfp: capabilities.rlfp?.enabled ?? false,
    });
  }

  /** Partial parameters merge over defaults (ParameterTable seeds, F5 substrate). */
  withParameters(cognitiveParams: CognitiveParameters): this {
    return this.setAndRecord(
      'cognitiveParams',
      { ...DEFAULT_COGNITIVE_PARAMETERS, ...cognitiveParams },
      'parameters'
    );
  }

  /** Per-instance kernel gates (F2) — a fresh `createGateRegistry()` (isolation) or init config. */
  withGates(spec?: GateRegistry | GateRegistryInit): this {
    const gates =
      spec instanceof Object && 'initialize' in spec
        ? (spec as GateRegistry)
        : createGateRegistry();
    const gateConfig =
      spec instanceof Object && 'initialize' in spec ? undefined : (spec as GateRegistryInit);
    (this as Record<string, unknown>).gates = gates;
    (this as Record<string, unknown>).gateConfig = gateConfig;
    return this.recordStep('gates', true);
  }

  withPersistence(persistence: { path: string }): this {
    return this.setAndRecord('persistence', persistence, 'persistence', true, persistence);
  }

  withMemory(episodicMemory: EpisodicMemory): this {
    return this.setAndRecord('episodicMemory', episodicMemory, 'memory');
  }

  /** MeTTa engine seam — `metta` is above `nar`, so the engine is injected. */
  withMetta(metta: MettaPort): this {
    return this.setAndRecord('metta', metta, 'metta');
  }

  withSessionManager(sessionManager: CreateAgentConfig['sessionManager']): this {
    return this.setAndRecord(
      'sessionManager',
      sessionManager,
      'sessionManager',
      Boolean(sessionManager)
    );
  }

  withProfile(profile: CreateAgentConfig['profile']): this {
    return this.setAndRecord('profile', profile, 'profile', Boolean(profile));
  }

  withSkills(skills: CreateAgentConfig['skills']): this {
    return this.setAndRecord('skills', skills, 'skills', Boolean(skills?.length));
  }

  withConversation(conversation: CreateAgentConfig['conversation']): this {
    return this.setAndRecord('conversation', conversation, 'conversation', Boolean(conversation));
  }

  withPromptBuilder(promptBuilder: PromptBuilder): this {
    return this.setAndRecord(
      'promptBuilder',
      promptBuilder,
      'promptBuilder',
      Boolean(promptBuilder)
    );
  }

  withEngines(engines: CreateAgentConfig['engines']): this {
    return this.setAndRecord('engines', engines, 'engines', Boolean(engines));
  }

  /** Escape hatch for raw NARConfig fields (gateRegistry is always owned by the builder). */
  withNarConfig(partial: Partial<NARConfig>): this {
    this.narConfigOverrides = { ...this.narConfigOverrides, ...partial };
    return this.recordStep('narConfig', true);
  }

  withTrajectoryStorePath(path: string | undefined): this {
    if (path) {
      this.trajectoryStorePath = path;
      this.recordStep('trajectoryStore', true, { path });
    }
    return this;
  }

  /** Phase A (REFACTOR.todo2): macro-cycle learning consolidation config. */
  withConsolidation(consolidation: CreateAgentConfig['consolidation']): this {
    return this.setAndRecord(
      'consolidation',
      consolidation,
      'consolidation',
      consolidation?.enabled !== false
    );
  }

  /** Phase A (REFACTOR.todo4): per-correlationId scope for ContrastiveMemory isolation. */
  withThreadScope(threadScope: ThreadScope): this {
    return this.setAndRecord('threadScope', threadScope, 'threadScope');
  }

  /** P7: the tier-0 head, compiled to a zero-import WASM bundle and loaded sandboxed. */
  withDeviceHead(spec: { wasmPath: string; modelDigest: string; dimension: number }): this {
    return this.setAndRecord('deviceHeadSpec', spec, 'deviceHead', true, {
      wasmPath: spec.wasmPath,
    });
  }

  /** Phase E: enable CapabilityOntology — registers tools, rules, skills into CapabilitySpace. */
  withCapabilityOntology(enabled = true): this {
    return this.setAndRecord('capabilityOntologyEnabled', enabled, 'capabilityOntology', enabled);
  }

  /** Dialogue Flywheel (TODO24): opt-in capture of chat exchanges for distillation. */
  withDialogueCapture(config?: Partial<DialogueConfig>): this {
    return this.setAndRecord('dialogueConfig', config, 'dialogue', Boolean(config?.enabled));
  }

  /** Validate the spec and assemble: NAR (kernel) + Agent (transport). */
  override async build(): Promise<WiredNAR> {
    return withSpan(
      'nar.builder.build',
      {
        'builder.profile': this.profile?.name ?? 'default',
        'builder.capabilities': Object.keys(this.capabilities).join(','),
        'builder.system_one_tier': this.systemOne?.tier ?? 0,
        'builder.gates_injected': this.gates !== undefined,
      },
      (span) =>
        this.buildInner().then((wired) => {
          span.setAttribute('builder.subsystems', wired.describe().subsystems.join(','));
          return wired;
        })
    );
  }

  private async buildInner(): Promise<WiredNAR> {
    const systemOneEnabled = (this.systemOne?.tier ?? 0) > 0;
    const selfEnabled = this.capabilities.self?.enabled === true;
    const modelRulesEnabled = this.capabilities.lmRules?.enabled === true;

    if (
      (systemOneEnabled && (this.systemOne?.tier ?? 0) >= 2 && !this.lm) ||
      (selfEnabled && !this.lm) ||
      (modelRulesEnabled && !this.lm)
    )
      throw new BuilderError(
        `${
          systemOneEnabled && (this.systemOne?.tier ?? 0) >= 2
            ? `tier-${this.systemOne?.tier} systemOne`
            : selfEnabled
              ? 'self'
              : 'lmRules'
        } capability requires an LM — call withLM() first`,
        'capabilities'
      );

    const narConfig = {
      ...this.narConfigOverrides,
      ...(this.lm ? { lmService: this.lm } : {}),
      ...(this.cognitiveParams ? { cognitiveParams: this.cognitiveParams } : {}),
      ...(this.capabilities.self?.enabled ? { enableSelf: true } : {}),
      ...(this.capabilities.rlfp?.enabled
        ? { enableRLFP: true, rlfp: this.capabilities.rlfp.params as NARConfig['rlfp'] }
        : {}),
      ...(this.metta ? { metta: this.metta } : {}),
      ...(this.narConfigOverrides.systemOne
        ? {}
        : systemOneEnabled
          ? { systemOne: this.systemOne?.params }
          : {}),
      ...(this.dialogueConfig ? { dialogue: this.dialogueConfig } : {}),
    } as NARConfig;

    // Create and initialize strategy registry if cognitive params are provided
    const strategyRegistry = new CognitiveRegistry();
    strategyRegistry.initializeDefaults();
    narConfig.strategyRegistry = strategyRegistry;

    const gates = this.gates ?? createGateRegistry();
    gates.initialize(this.gateConfig);
    const nar = new NAR({ ...narConfig, gateRegistry: gates } as NARConfig);

    // Dialogue Flywheel (TODO24): create capture and add phase if configured
    let dialogueCapture: DialogueCapture | undefined;
    if (this.dialogueConfig?.enabled) {
      const { DialogueCapture } = await import('@senars/dialogue');
      dialogueCapture = new DialogueCapture({
        config: this.dialogueConfig,
        // dataset and embeddingCache are optional deps - provided if System One distillation is enabled
        // dataset: this.systemOne?.params?.distillation?.datasetPath ? ... : undefined,
        // embeddingCache: this.systemOne?.params?.manifold ? ... : undefined,
        episodic: this.episodicMemory,
        // contrastive and enrich would be wired if System One is enabled
      });

      // Add capture phase to macro pipeline (append to default pipeline)
      const capturePhase = createCapturePhase(dialogueCapture as ExchangeCapture);
      this.narConfigOverrides.macroPipeline = [
        ...DEFAULT_MACRO_PIPELINE,
        capturePhase,
      ];
    }

    const agentConfig: CreateAgentConfig = {
      nar,
      ...(this.lm ? { lmService: this.lm } : {}),
      ...(this.episodicMemory ? { episodicMemory: this.episodicMemory } : {}),
      ...(this.metta ? { metta: this.metta } : {}),
      ...(this.persistence ? { persistence: this.persistence } : {}),
      ...(this.sessionManager ? { sessionManager: this.sessionManager } : {}),
      ...(this.profile ? { profile: this.profile } : {}),
      ...(this.skills ? { skills: this.skills } : {}),
      ...(this.conversation ? { conversation: this.conversation } : {}),
      ...(this.engines ? { engines: this.engines } : {}),
      ...(this.promptBuilder ? { promptBuilder: this.promptBuilder } : {}),
      ...(this.trajectoryStorePath ? { trajectoryStorePath: this.trajectoryStorePath } : {}),
      ...(this.consolidation ? { consolidation: this.consolidation } : {}),
      ...(this.threadScope ? { threadScope: this.threadScope } : {}),
      ...(this.narConfigOverrides.macroPipeline ? { macroPipeline: this.narConfigOverrides.macroPipeline } : {}),
    };

    const { createAgent } = await import('./index');
    const agent = (await createAgent(agentConfig)) as unknown as WiredNAR['agent'];

    const deviceHead = this.deviceHeadSpec
      ? await loadHeadBundle(this.deviceHeadSpec).catch((cause: unknown) => {
          throw new BuilderError(errMsg(cause, 'sandboxed head load failed'), 'deviceHead');
        })
      : undefined;

    // Phase E: CapabilityOntology — register tools into CapabilitySpace
    let capabilityOntology: import('@senars/capability/ontology').CapabilityOntology | undefined;
    if (this.capabilityOntologyEnabled) {
      const { createCapabilityOntology } = await import('@senars/capability/ontology');
      // Derivation ids resolve against this NAR's governance ledger (A7).
      capabilityOntology = createCapabilityOntology({
        adaptationResolver: (id) => nar.getGovernanceResolver().hasAdaptation(id),
      });
      // Register all tools from NAR's ToolManager
      const tools = nar.listTools();
      for (const tool of tools) {
        capabilityOntology.registerTool(tool);
      }
      // Register built-in MeTTa skill if available
      // (The metta tool is registered as a tool above)
    }

    return {
      agent,
      nar,
      gates,
      ...(this.lm ? { lmService: this.lm } : {}),
      ...(deviceHead ? { deviceHead } : {}),
      ...(capabilityOntology ? { capabilityOntology } : {}),
      describe: () => ({
        steps: [...this.getSteps()],
        subsystems: [
          ...(this.lm ? ['lm'] : []),
          ...(systemOneEnabled ? ['systemOne'] : []),
          ...(selfEnabled ? ['self'] : []),
          ...(this.capabilities.rlfp?.enabled ? ['rlfp'] : []),
          ...(this.lm ? ['lmRules'] : []),
          ...(this.dialogueConfig?.enabled ? ['dialogue'] : []),
          ...(this.cognitiveParams ? ['cognitiveParameters'] : []),
          ...(this.episodicMemory ? ['memory'] : []),
          ...(this.persistence ? ['persistence'] : []),
          ...(this.deviceHeadSpec ? ['deviceHead'] : []),
          ...(this.capabilityOntologyEnabled ? ['capabilityOntology'] : []),
        ],
      }),
    };
  }
}
