/**
 * Codec — serialization backends and registry.
 */

export * from './CborCodec';
export * from './Codec';
export * from './MsgpackCodec';
export {
  type CodecFormat,
  type CodecRegistry as UnifiedCodecRegistry,
  DefaultCodecRegistry,
  decode,
  encode,
  getDefaultCodecRegistry,
  setDefaultCodecRegistry,
  transcode,
} from './registry';
