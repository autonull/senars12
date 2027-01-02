import { WebSocket } from 'ws';
import type { ServerHandlerContext } from '../client/framework/protocol';
import {
  SYSTEMS_STATUS_CHANNELS,
  systemsRequestType,
  type SystemsStatusId,
} from '../shared/systems-status';
import type { ConnectionReader } from './connection-bridge';
import { getBackend } from './runs-handlers';
import {
  systemsService,
  type SystemsExtras,
  type SystemsRuntime,
} from './systems-service';

const reply = (ctx: ServerHandlerContext, frame: unknown): void => {
  const ws = ctx.ws as WebSocket;
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(frame));
};

const runtimeOf = (ctx: ServerHandlerContext): SystemsRuntime | undefined =>
  (ctx.nar as (() => SystemsRuntime | undefined) | undefined)?.();

const collectExtras = async (ctx: ServerHandlerContext): Promise<SystemsExtras> => {
  const backend = getBackend(ctx);
  const supports = backend?.capabilities.supports;
  const exceedance = backend?.exceedance?.();
  if (!backend || !exceedance) {
    return {
      proposals: {
        availability: { available: false, reason: 'No exceedance service is active for this backend.' },
        items: [],
        stats: null,
      },
      selfMod: {
        availability: { available: false, reason: 'Self-modification status is unavailable for this backend.' },
        enabled: false,
        allowedPaths: [],
      },
    };
  }
  const extras: SystemsExtras = {};
  if (supports?.learning) {
    try {
      const snapshot = await exceedance.learning.proposals();
      extras.proposals = {
        availability: { available: true },
        items: [...snapshot.proposals],
        stats: snapshot.stats,
      };
    } catch (error) {
      extras.proposals = {
        availability: {
          available: false,
          reason: `Learning proposals failed: ${error instanceof Error ? error.message : String(error)}`,
        },
        items: [],
        stats: null,
      };
    }
  } else {
    extras.proposals = {
      availability: { available: false, reason: 'Learning capability is unavailable for this backend.' },
      items: [],
      stats: null,
    };
  }
  if (supports?.selfMod) {
    try {
      const status = exceedance.selfMod.status();
      extras.selfMod = {
        availability: { available: true },
        enabled: status.enabled,
        allowedPaths: [...status.allowedPaths],
      };
    } catch (error) {
      extras.selfMod = {
        availability: {
          available: false,
          reason: `Self-mod status failed: ${error instanceof Error ? error.message : String(error)}`,
        },
        enabled: false,
        allowedPaths: [],
      };
    }
  } else {
    extras.selfMod = {
      availability: { available: false, reason: 'Self-mod capability is unavailable for this backend.' },
      enabled: false,
      allowedPaths: [],
    };
  }
  return extras;
};

export async function handleAutonomyStatus(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, { type: 'autonomy.statusListed', status: systemsService.autonomy(runtimeOf(ctx)) });
}

export async function handleSelfStatus(ctx: ServerHandlerContext): Promise<void> {
  const extras = await collectExtras(ctx);
  reply(ctx, { type: 'self.statusListed', status: systemsService.self(runtimeOf(ctx), extras) });
}

export async function handleLearningStatus(ctx: ServerHandlerContext): Promise<void> {
  const extras = await collectExtras(ctx);
  reply(ctx, { type: 'learning.statusListed', status: systemsService.learning(runtimeOf(ctx), extras) });
}

export async function handleRlfpStatus(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, { type: 'rlfp.statusListed', status: systemsService.rlfp(runtimeOf(ctx)) });
}

export async function handleLoopStatus(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, { type: 'loop.statusListed', status: systemsService.loop(runtimeOf(ctx)) });
}

export async function handleAnalysisStatus(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, {
    type: 'analysis.statusListed',
    status: await systemsService.analysis(runtimeOf(ctx)),
  });
}

export async function handleRlStatus(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, { type: 'rl.statusListed', status: systemsService.rl() });
}

export async function handleFocusStatus(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, { type: 'focus.statusListed', status: systemsService.focus(runtimeOf(ctx)) });
}

export async function handleFacultyStatus(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, { type: 'faculty.statusListed', status: systemsService.faculty(runtimeOf(ctx)) });
}

export async function handleNlStatus(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, { type: 'nl.statusListed', status: systemsService.nl(runtimeOf(ctx)) });
}

export async function handlePremiseStatus(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, { type: 'premise.statusListed', status: systemsService.premise() });
}

export async function handleSchemaStatus(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, { type: 'schema.statusListed', status: systemsService.schema() });
}

export async function handleTransportStatus(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, {
    type: 'transport.statusListed',
    status: systemsService.transport(ctx.connections as ConnectionReader | undefined),
  });
}

type SystemsStatusHandler = (ctx: ServerHandlerContext) => void | Promise<void>;

const STATUS_HANDLERS = {
  autonomy: handleAutonomyStatus,
  self: handleSelfStatus,
  learning: handleLearningStatus,
  rlfp: handleRlfpStatus,
  loop: handleLoopStatus,
  analysis: handleAnalysisStatus,
  rl: handleRlStatus,
  focus: handleFocusStatus,
  faculty: handleFacultyStatus,
  nl: handleNlStatus,
  premise: handlePremiseStatus,
  schema: handleSchemaStatus,
  transport: handleTransportStatus,
} satisfies Record<SystemsStatusId, SystemsStatusHandler>;

/** Server request type -> handler, derived from the shared status descriptors. */
export const SYSTEMS_SERVER_HANDLERS: Readonly<Record<string, SystemsStatusHandler>> =
  Object.fromEntries(
    SYSTEMS_STATUS_CHANNELS.map((channel) => [
      systemsRequestType(channel),
      STATUS_HANDLERS[channel.id],
    ])
  );
