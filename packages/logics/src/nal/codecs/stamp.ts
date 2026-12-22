/** Default empty stamp for decoded beliefs. */
export const emptyStamp = () => ({
  id: '',
  ts: Date.now(),
  parents: [],
  derivation: [],
  height: 0,
  evidenceRefs: [],
});
