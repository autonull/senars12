// Test setup: provide canvas-like shims for jsdom and stub missing DOM APIs
// Avoid requiring native 'canvas' so CI doesn't need system libs; try to use it when available.

// Polyfill TransformStream for jsdom (needed by eventsource-parser and ai SDK)
if (typeof (globalThis as any).TransformStream === 'undefined') {
  (globalThis as any).TransformStream = class TransformStream {
    readable: ReadableStream;
    writable: WritableStream;
    constructor() {
      this.readable = new ReadableStream();
      this.writable = new WritableStream();
    }
  } as any;
}

// Polyfill setInterval.unref for jsdom (needed by prometheus client)
// In jsdom, setInterval returns a number, so we wrap it to add unref
const originalSetInterval = (globalThis as any).setInterval;
(globalThis as any).setInterval = (callback: any, delay?: number, ...args: any[]) => {
  const timer = originalSetInterval(callback, delay, ...args);
  // In jsdom, timer is a number. Return an object that has unref method
  // but also can be used with clearInterval
  return {
    id: timer,
    unref() {
      return this;
    },
    ref() {
      return this;
    },
  };
};

// Override clearInterval to handle our wrapped timer
const originalClearInterval = (globalThis as any).clearInterval;
(globalThis as any).clearInterval = (timer: any) => {
  if (timer && typeof timer.id === 'number') {
    originalClearInterval(timer.id);
  } else if (typeof timer === 'number') {
    originalClearInterval(timer);
  }
};
let createCanvas: any = null;
let CanvasImage: any = null;
let hasNodeCanvas = false;

try {
  // Try CommonJS require if available
  if (typeof (globalThis as any).require === 'function') {
    const c = (globalThis as any).require('canvas');
    if (c) {
      createCanvas = c.createCanvas;
      CanvasImage = c.Image;
      hasNodeCanvas = true;
    }
  }
} catch (e) {
  hasNodeCanvas = false;
}

// If native canvas is present, expose Image
if (hasNodeCanvas && CanvasImage) {
  (globalThis as any).Image = CanvasImage;
}

// Minimal 2D context stub used when node-canvas is not available.
function makeMinimal2DContext() {
  const noop = () => {};
  return {
    fillRect: noop,
    clearRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    fill: noop,
    save: noop,
    restore: noop,
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createPattern: () => null,
    drawImage: noop,
    getImageData: () => ({ data: new Uint8ClampedArray(0), width: 0, height: 0 }),
    putImageData: noop,
    fillText: noop,
    strokeText: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    resetTransform: noop,
    // add other no-op methods as needed
  } as any;
}

// Patch HTMLCanvasElement.getContext to avoid jsdom warning and provide a usable context
const proto = (globalThis as any).HTMLCanvasElement?.prototype;
if (proto) {
  const orig = proto.getContext;
  proto.getContext = function (type: string, ...args: any[]) {
    try {
      const ctx = orig && orig.call(this, type, ...args);
      if (ctx) return ctx;
    } catch (e) {
      // fallthrough
    }

    if (hasNodeCanvas && createCanvas) {
      const canvas = createCanvas(this.width || 300, this.height || 150);
      return canvas.getContext(type, ...args);
    }

    // Fallback: return minimal stub for 2d contexts, null for others
    if (type === '2d') return makeMinimal2DContext();
    return null;
  };
}

// Provide OffscreenCanvas fallback (some libs check for it)
if (typeof (globalThis as any).OffscreenCanvas === 'undefined') {
  (globalThis as any).OffscreenCanvas = class {
    width: number;
    height: number;

    constructor(w = 0, h = 0) {
      this.width = w;
      this.height = h;
    }

    getContext(type: string) {
      if (hasNodeCanvas && createCanvas)
        return createCanvas(this.width || 1, this.height || 1).getContext(type);
      if (type === '2d') return makeMinimal2DContext();
      return null;
    }
  } as any;
}

// Stub HTMLMediaElement play/pause to avoid jsdom warnings
if (typeof (globalThis as any).HTMLMediaElement !== 'undefined') {
  (globalThis as any).HTMLMediaElement.prototype.play = async () => Promise.resolve();
  (globalThis as any).HTMLMediaElement.prototype.pause = () => {
    /* noop */
  };
}

// Silence specific jsdom/getContext and chart warnings that are noisy in CI
const IGNORED_WARNINGS = [
  "Not implemented: HTMLCanvasElement's getContext() method",
  "Failed to create chart: can't acquire context",
] as const;

const _origConsoleError = console.error.bind(console);
console.error = (...args: any[]) => {
  try {
    const s = args.map((a) => String(a)).join(' ');
    if (IGNORED_WARNINGS.some((warning) => s.includes(warning))) {
      return;
    }
  } catch (e) {
    // fallthrough
  }
  _origConsoleError(...args);
};

// Also filter direct writes to stderr (jsdom may write directly)
const _origStderrWrite = process.stderr.write.bind(process.stderr) as any;
process.stderr.write = (chunk: any, ...args: any[]) => {
  try {
    const s = String(chunk);
    if (IGNORED_WARNINGS.some((warning) => s.includes(warning))) {
      return true;
    }
  } catch (e) {
    // fallthrough
  }
  return _origStderrWrite(chunk, ...args);
};
