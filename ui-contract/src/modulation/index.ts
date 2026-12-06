/**
 * Modulation — the neutral visual channel contract (§5).
 */

export {
  type ChannelSpec,
  CORE_CHANNELS,
  channelFallback,
  channelIds,
  channelsFor,
  getChannel,
  getChannels,
  hasChannel,
  type RegisteredChannel,
  registerChannel,
  registerCoreChannels,
  resetChannels,
} from './channel-registry.js';

export type {
  Channel,
  ChannelValue,
  Delta,
  Item,
  Lens,
  Modulation,
  View,
  ViewFlags,
} from './types.js';

export { asChannel, CHANNELS, isChannel } from './types.js';
