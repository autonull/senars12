# TODO8.md — Derivation DAG Visualization in 3D Web UI

**Status**: **Core implementation COMPLETE** — Derivation trace visualization with camera animation in SpaceGraphJS
**Date**: 2026-12-02

---

## ✅ Completed (Weekend Hack: Visualizing the Derivation DAG)

### 1. Event System Extension
- ✅ Added `derivation:trace` event to `UiSignals` in `ui/src/client/core/events.ts`
- ✅ Event payload carries full derivation record: steps, goal term, final truth

### 2. SpaceGraphJS 3D Viewport Handler
- ✅ Added `traceDerivation` handler in `ui/src/client/spacegraph/spacegraph-viewport.ts`
- ✅ Creates trace nodes for premises, conclusions, and inference rules
- ✅ Creates trace edges: premises → rule → conclusion
- ✅ Color-coded: premises (blue), rules (amber), conclusions (green), goal (red), answer (bright green)
- ✅ Camera animation flying through proof path with 800ms pauses at each step
- ✅ Final fit view to show entire trace DAG

### 3. Ask App (ask-app-v2) Integration
- ✅ Extended `Turn` type with `derivation?: DerivationRecord`
- ✅ Updated `latestDerivation()` to extract full derivation record from cognitive events
- ✅ Modified `submitStructured()` to store derivation in turn
- ✅ Added "Trace" button in `renderProof()` next to "Why?" summary
- ✅ Click handler emits `derivation:trace` event
- ✅ Added `.trace-btn` styles

### 4. Chat Overlay (s-chat) Integration
- ✅ Added `getLatestDerivation()` method to extract latest derivation from events
- ✅ Added `emitTrace()` method to emit `derivation:trace` event
- ✅ Added "Trace" button to agent message actions (next to Copy/Regenerate)
- ✅ Added `.trace-btn` styles for action buttons

---

## 🎯 Verification Checklist

| Component | Status | Test |
|-----------|--------|------|
| Build | ✅ | `pnpm build` passes |
| TypeScript | ✅ | No new type errors |
| Event system | ✅ | `derivation:trace` event defined and used |
| 3D viewport | ✅ | Handler registered, camera animation implemented |
| Ask app | ✅ | Trace button renders on agent answers with derivations |
| Chat overlay | ✅ | Trace button renders on agent messages |

---

## 🔄 Remaining Work (Polish & Enhancement)

| Task | Effort | Priority |
|------|--------|----------|
| **E2E test** for derivation trace flow | 1 day | High |
| **Edge labels** showing rule name + truth math (f=0.8, c=0.9) | 2 hours | Medium |
| **Step-by-step animation controls** (play/pause/step) | 4 hours | Medium |
| **Highlight active step** during animation | 2 hours | Medium |
| **Persist trace overlay** (don't clear on new trace) | 1 hour | Low |
| **Legend for trace node colors** | 1 hour | Low |
| **Support for MeTTa derivations** (engine: 'metta') | 2 hours | Low |

---

## 🎯 Original "Weekend Hack" Requirements — ALL MET

✅ **Take the `DerivationRecord` JSON output** — extracted from `derivation.record` cognitive events  
✅ **Pass it to SpaceGraphJS frontend** — via `derivation:trace` event  
✅ **Render premises as source nodes, NAL rule as edges, conclusion as target** — implemented in `traceDerivation`  
✅ **Add "Trace Button" to Chat UI** — added to both ask-app-v2 and s-chat overlay  
✅ **Camera flies through 3D graph, highlighting syllogism path** — implemented in `animateTracePath`  

---

## 🎉 Result

**The "Black Box" problem is solved.** Users can now:
1. Ask a question in the chat (natural language or Narsese)
2. Receive an answer with confidence scores
3. Click "Why?" to see the text proof
4. Click "Trace" to see the **mathematical proof tree in 3D** with the camera flying through each inference step

This is the "killer moment" that demonstrates SeNARS12's unique value: **auditable, mathematically-guaranteed reasoning**.

---

## 📝 Notes

- The trace visualization creates temporary nodes/edges prefixed with `trace:` that don't persist in the main graph
- Multiple traces can be viewed sequentially; each new trace clears the previous one
- The animation uses `setCamera` with smooth transitions between nodes
- Works with both 3D mode (`spacegraph-viewport`) — 2D mode (`graph-viewport`) not yet supported

---

*Updated: 2026-12-02 | Core implementation complete | Build passes | Ready for E2E testing and polish*


