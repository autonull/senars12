/**
 * Tour Controller - Browser automation for tour recording.
 *
 * Uses Playwright to control the browser, execute tour steps,
 * capture console/JS errors, and evaluate assertions.
 */

import { existsSync, statSync } from 'node:fs';
import net from 'node:net';
import {
  type Browser,
  type BrowserContext,
  type ConsoleMessage,
  chromium,
  type Page,
  type Video,
} from 'playwright-core';
import type {
  TourAssertion,
  TourDefinition,
  TourExecutionResult,
  TourMark,
  TourStep,
  VideoMode,
  VideoOnFailure,
  VideoStatus,
} from './lib/types';

export interface BrowserControllerOptions {
  headless?: boolean;
  viewport?: { width: number; height: number };
  recordVideo?: { dir: string; size: { width: number; height: number } };
  recordTrace?: { path: string; screenshots: boolean; snapshots: boolean };
  baseUrl?: string;
  /** Auto-start UI server if baseUrl is 'auto' or not provided with UI recording enabled */
  autoStartUI?: boolean;
  /** Port for auto-started UI server (default: 0 for random available port) */
  uiPort?: number;
  /** Reuse existing UI server if running on the port (spacegraphjs7 pattern) */
  reuseExistingServer?: boolean;
  /** Video recording mode */
  videoMode?: VideoMode;
  /** Behavior on video recording failure */
  videoOnFailure?: VideoOnFailure;
  /** Wait for canvas/WebGL to be ready before recording */
  waitForCanvas?: boolean;
}

/**
 * The dev client's HMR socket is not the app. The capture server serves the
 * client through Vite's middleware on a random port, so Vite's client dials its
 * own ws port and fails the handshake before any app code runs. A take must not
 * fail — or carry a stack trace — on that.
 */
const DEV_CLIENT_NOISE = [
  /\[vite\] failed to connect to websocket/,
  /WebSocket connection to '?ws:\/\//,
  /WebSocket closed without opened/,
];

const isDevClientNoise = (text: string): boolean =>
  DEV_CLIENT_NOISE.some((pattern) => pattern.test(text));

export interface UIServerHandle {
  address: () => { port: number };
  close: () => Promise<void>;
}

export class TourController {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private consoleErrors: string[] = [];
  private jsErrors: string[] = [];
  private marks: TourMark[] = [];
  private startTime: number = 0;
  private videoPath?: string;
  private tracePath?: string;
  private uiServerHandle: UIServerHandle | null = null;

  constructor(private options: BrowserControllerOptions = {}) {}

  async launch(): Promise<void> {
    // Auto-start UI server if requested
    if (this.options.autoStartUI && !this.options.baseUrl) {
      await this.startUIServer();
    }

    const isHeadless = this.options.headless ?? true;
    const launchArgs: string[] = [];

    // Add GL flags for headless video recording (spacegraphjs7 pattern)
    if (isHeadless) {
      launchArgs.push('--use-gl=angle', '--use-gl=swiftshader', '--disable-gpu-sandbox');
    }

    this.browser = await chromium.launch({
      headless: isHeadless,
      args: launchArgs.length > 0 ? launchArgs : undefined,
    });

    this.context = await this.browser.newContext({
      viewport: this.options.viewport ?? { width: 1280, height: 720 },
      recordVideo: this.options.recordVideo,
    });

    // Start tracing if configured
    if (this.options.recordTrace) {
      await this.context.tracing.start({
        screenshots: this.options.recordTrace.screenshots ?? true,
        snapshots: this.options.recordTrace.snapshots ?? true,
      });
    }

    this.page = await this.context.newPage();

    // Capture console errors
    this.page.on('console', (msg: ConsoleMessage) => {
      if (msg.type() !== 'error' || isDevClientNoise(msg.text())) return;
      this.consoleErrors.push(`${msg.type()}: ${msg.text()}`);
    });

    // Capture page errors
    this.page.on('pageerror', (error: Error) => {
      if (isDevClientNoise(`${error.name}: ${error.message}`)) return;
      this.jsErrors.push(`${error.name}: ${error.message}\n${error.stack}`);
    });

    this.startTime = Date.now();
  }

  /**
   * Wait for the graph to paint before the tour starts. The viewport renders its
   * canvas inside its own shadow root, so a light-DOM `querySelector` never saw
   * it; Playwright's locator pierces open shadow roots. This has to run after
   * `navigate()` — the canvas does not exist on `about:blank`.
   */
  async waitForCanvasReady(): Promise<void> {
    if (!this.page) return;

    try {
      await this.page.locator('canvas').first().waitFor({ state: 'visible', timeout: 30000 });
      console.log('[TourController] Canvas ready');
    } catch (error) {
      console.warn(
        '[TourController] Canvas ready wait timed out:',
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  private async startUIServer(): Promise<void> {
    const targetPort = this.options.uiPort && this.options.uiPort > 0 ? this.options.uiPort : 5173;

    // Check if server is already running on the target port (reuseExistingServer pattern)
    if (this.options.reuseExistingServer) {
      const isPortInUse = await this.checkPortInUse(targetPort);
      if (isPortInUse) {
        this.options.baseUrl = `http://localhost:${targetPort}`;
        console.log(`[TourController] Reusing existing UI server at ${this.options.baseUrl}`);
        return;
      }
    }

    try {
      // Import from the UI package at workspace root
      const { startUI } = await import('@senars/ui/server');
      this.uiServerHandle = await startUI(undefined, { port: this.options.uiPort ?? 0 });
      const port = this.uiServerHandle.address().port;
      this.options.baseUrl = `http://localhost:${port}`;
      console.log(`[TourController] Auto-started UI server at ${this.options.baseUrl}`);
    } catch (error) {
      console.error('[TourController] Failed to auto-start UI server:', error);
      throw new Error(
        `UI server auto-start failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private async checkPortInUse(port: number): Promise<boolean> {
    return new Promise((resolve) => {
      const tester = net.createServer()
        .once('error', () => resolve(true))
        .once('listening', () => {
          tester.once('close', () => resolve(false)).close();
        })
        .listen(port);
    });
  }

  private async stopUIServer(): Promise<void> {
    if (this.uiServerHandle) {
      try {
        await this.uiServerHandle.close();
        console.log('[TourController] UI server stopped');
      } catch (error) {
        console.error('[TourController] Error stopping UI server:', error);
      }
      this.uiServerHandle = null;
    }
  }

  async navigate(url: string): Promise<void> {
    if (!this.page) throw new Error('Browser not launched');
    const fullUrl = this.options.baseUrl ? new URL(url, this.options.baseUrl).toString() : url;
    await this.page.goto(fullUrl, { waitUntil: 'networkidle', timeout: 60000 });
  }

  async executeStep(step: TourStep): Promise<void> {
    if (!this.page) throw new Error('Browser not launched');

    const markTime = Date.now();
    const castTime = (markTime - this.startTime) / 1000;

    this.marks.push({
      id: step.id,
      label: step.label,
      timestamp: markTime,
      castTime,
      videoTime: this.options.recordVideo ? castTime : undefined,
    });

    switch (step.action) {
      case 'mark':
        // Just record a mark
        break;
      case 'wait':
        if (step.durationSec) {
          await this.page.waitForTimeout(step.durationSec * 1000);
        }
        break;
      case 'click':
        if (step.selector) {
          await this.page.click(step.selector, { timeout: 10000 });
        }
        break;
      case 'type':
        if (step.selector && step.text) {
          await this.page.fill(step.selector, step.text);
          await this.page.press(step.selector, 'Enter');
        }
        break;
      case 'navigate':
        if (step.url) {
          await this.page.goto(step.url, { waitUntil: 'networkidle', timeout: 60000 });
        }
        break;
      case 'evaluate':
        if (step.expression) {
          await this.page.evaluate(step.expression);
        }
        break;
    }
  }

  async evaluateAssertions(
    assertions: TourAssertion[]
  ): Promise<Record<string, { pass: boolean; details: string }>> {
    if (!this.page) throw new Error('Browser not launched');

    const results: Record<string, { pass: boolean; details: string }> = {};

    for (const assertion of assertions) {
      try {
        const pass = await assertion.check(this.page, this.consoleErrors, this.jsErrors);
        results[assertion.id] = {
          pass,
          details: pass ? 'Passed' : `Failed: ${assertion.description}`,
        };
      } catch (error) {
        results[assertion.id] = {
          pass: false,
          details: `Error: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
    }

    return results;
  }

  private async saveVideo(
    video: Video
  ): Promise<{ path: string | undefined; status: VideoStatus }> {
    const videoMode = this.options.videoMode ?? 'on';

    if (videoMode === 'off' || !this.options.recordVideo) {
      return { path: undefined, status: 'skipped' };
    }

    console.log('[TourController] Video object exists, attempting to save...');
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const videoPathPromise = video.path();
      const timeoutPromise = new Promise<string>((_, reject) => {
        timer = setTimeout(() => reject(new Error('video.path() timeout')), 10000);
      });
      const videoPath = await Promise.race([videoPathPromise, timeoutPromise]).finally(() =>
        clearTimeout(timer)
      );
      if (!existsSync(videoPath)) {
        console.warn('[TourController] Video file not found at path:', videoPath);
        return { path: undefined, status: 'failed' };
      }
      console.log(
        '[TourController] Video saved:',
        videoPath,
        `(${statSync(videoPath).size} bytes)`
      );
      return { path: videoPath, status: 'recorded' };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.warn(
        '[TourController] Failed to get video path (known headless limitation):',
        errorMsg
      );

      // Handle videoOnFailure option
      const onFailure = this.options.videoOnFailure ?? 'warn';
      if (onFailure === 'error') {
        throw new Error(`Video recording failed: ${errorMsg}`);
      } else if (onFailure === 'warn') {
        console.warn('[TourController] Video recording failed, continuing without video');
      }
      // 'ignore' silently continues

      return { path: undefined, status: 'failed' };
    }
  }

  async stop(): Promise<TourExecutionResult & { videoStatus: VideoStatus }> {
    if (!this.context || !this.browser) {
      return {
        consoleErrors: this.consoleErrors,
        jsErrors: this.jsErrors,
        videoPath: undefined,
        tracePath: this.tracePath,
        assertionResults: {},
        marks: this.marks,
        videoStatus: 'unsupported' as VideoStatus,
      };
    }

    const video = this.page?.video();

    // Stop tracing
    if (this.options.recordTrace && this.options.recordTrace.path) {
      try {
        await this.context.tracing.stop({ path: this.options.recordTrace.path });
        this.tracePath = this.options.recordTrace.path;
      } catch (error) {
        console.warn(
          '[TourController] Failed to stop tracing:',
          error instanceof Error ? error.message : String(error)
        );
      }
    }

    // Playwright writes the video when the context closes, so the path only
    // resolves to a file after that — saving it first always missed.
    try {
      await this.context.close();
    } catch {}
    const videoResult = video
      ? await this.saveVideo(video)
      : { path: undefined, status: 'unsupported' as VideoStatus };
    this.videoPath = videoResult.path;

    try {
      await this.browser.close();
    } catch {}
    try {
      await this.stopUIServer();
    } catch {}

    this.browser = null;
    this.context = null;
    this.page = null;

    return {
      consoleErrors: this.consoleErrors,
      jsErrors: this.jsErrors,
      videoPath: this.videoPath,
      tracePath: this.tracePath,
      assertionResults: {},
      marks: this.marks,
      videoStatus: videoResult.status,
    };
  }

  getConsoleErrors(): string[] {
    return this.consoleErrors;
  }

  getJsErrors(): string[] {
    return this.jsErrors;
  }

  getMarks(): TourMark[] {
    return this.marks;
  }

  getPage(): Page | null {
    return this.page;
  }
}

export async function runTour(
  tour: TourDefinition,
  options: BrowserControllerOptions = {}
): Promise<TourExecutionResult> {
  const controller = new TourController(options);

  try {
    await controller.launch();

    // Navigate to UI URL, then wait for the graph to paint.
    await controller.navigate(tour.uiUrl);
    if (options.waitForCanvas) await controller.waitForCanvasReady();

    // Execute all steps
    for (const step of tour.steps) {
      await controller.executeStep(step);
    }

    // Evaluate assertions
    const assertionResults = await controller.evaluateAssertions(tour.assertions);
    for (const error of controller.getConsoleErrors()) console.warn('[console]', error);
    for (const error of controller.getJsErrors()) console.warn('[pageerror]', error);

    const result = await controller.stop();
    return { ...result, assertionResults };
  } catch (error) {
    await controller.stop();
    throw error;
  }
}
