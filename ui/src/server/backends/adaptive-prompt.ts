import {
  buildContextPreview,
  type ComponentWorkspace,
  type ExperienceMessage,
  type MemoryDocs,
} from '@senars/agent/capabilities';
import type { ToolSpec } from '@senars/protocol/index';
import { collectAdaptiveChannels } from './adaptive-channels';
import type { AdaptiveChannel } from './adaptive-runtime-support';
import { createBuiltinTools } from './adaptive-tools';

export interface AdaptivePromptDeps {
  readonly channelsEnabled: boolean;
  readonly injectedChannels: readonly AdaptiveChannel[];
  readonly workspace?: ComponentWorkspace;
  readonly memory?: MemoryDocs;
  readonly delegationEnabled: boolean;
  readonly maxTools: number;
}

export interface AdaptivePrompt {
  channels(): Promise<readonly AdaptiveChannel[]>;
  buildPrompt(
    experience: readonly ExperienceMessage[],
    temporary: readonly string[]
  ): Promise<readonly ExperienceMessage[]>;
  toolSnapshot(): Promise<readonly ToolSpec[]>;
}

export const createAdaptivePrompt = (deps: AdaptivePromptDeps): AdaptivePrompt => {
  const channels = (): Promise<readonly AdaptiveChannel[]> =>
    collectAdaptiveChannels({
      enabled: deps.channelsEnabled,
      injected: deps.injectedChannels,
      workspace: deps.workspace,
    });

  const buildPrompt = async (
    experience: readonly ExperienceMessage[],
    temporary: readonly string[]
  ): Promise<readonly ExperienceMessage[]> => {
    const availableChannels = await channels();
    const workspace = deps.workspace;
    const transforms = workspace ? await workspace.transformations() : [];
    const memory = deps.memory ? await deps.memory.project() : undefined;
    const preview = await buildContextPreview({
      channels: availableChannels.map((channel) => ({
        name: channel.name,
        description: channel.description,
      })),
      transforms: transforms.map((transform) => ({
        name: transform.name,
        order: transform.order,
        transform: (messages, tools, context) =>
          workspace!.runTransform(transform.id, messages, tools, context) as never,
      })),
      memory,
      experience,
      temporary: [...temporary],
    });
    const prefix = preview.sections
      .filter((section) => section.kind !== 'experience' && section.kind !== 'temporary')
      .map((section) => ({ role: 'system' as const, content: section.content }));
    const control = preview.sections
      .filter((section) => section.kind === 'temporary')
      .map((section) => ({ role: 'system' as const, content: section.content }));
    return [...prefix, ...preview.messages, ...control];
  };

  const toolSnapshot = async (): Promise<readonly ToolSpec[]> => {
    const builtins = createBuiltinTools({ delegationEnabled: deps.delegationEnabled });
    const workspaceTools = deps.workspace ? (await deps.workspace.scan()).tools : [];
    return [...builtins, ...workspaceTools].slice(0, deps.maxTools);
  };

  return { channels, buildPrompt, toolSnapshot };
};
