/**
 * Tour Controller - Browser automation for tour recording.
 *
 * Uses Playwright to control the browser, execute tour steps,
 * capture console/JS errors, and evaluate assertions.
 */

import { chromium, type Browser, type BrowserContext, type Page, type ConsoleMessage } from 'playwright-core';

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
}

export interface UIServerHandle {
  address: () => { port: number };
  close: () => Promise<void>;
}

export interface TourExecutionResult {
  consoleErrors: string[];
  jsErrors: string[];
  videoPath?: string;
  tracePath?: string;
  assertionResults: Record<string, { pass: boolean; details: string }>;
  marks: TourMark[];
}

export interface TourMark {
  id: string;
  label: string;
  timestamp: number; // epoch ms
  castTime?: number; // seconds in asciicast
  videoTime?: number; // seconds in video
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

    this.browser = await chromium.launch({
      headless: this.options.headless ?? true,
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
      if (msg.type() === 'error') {
        this.consoleErrors.push(`${msg.type()}: ${msg.text()}`);
      }
    });

    // Capture page errors
    this.page.on('pageerror', (error: Error) => {
      this.jsErrors.push(`${error.name}: ${error.message}\n${error.stack}`);
    });

    this.startTime = Date.now();
  }

  private async startUIServer(): Promise<void> {
    try {
      // Import from the UI package at workspace root
      const { startUI } = await import('../../../../ui/src/server/index');
      this.uiServerHandle = await startUI(undefined, { port: this.options.uiPort ?? 0 });
      const port = this.uiServerHandle.address().port;
      this.options.baseUrl = `http://localhost:${port}`;
      console.log(`[TourController] Auto-started UI server at ${this.options.baseUrl}`);
    } catch (error) {
      console.error('[TourController] Failed to auto-start UI server:', error);
      throw new Error(`UI server auto-start failed: ${error instanceof Error ? error.message : String(error)}`);
    }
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
    const fullUrl = this.options.baseUrl
      ? new URL(url, this.options.baseUrl).toString()
      : url;
    await this.page.goto(fullUrl, { waitUntil: 'networkidle', timeout: 60000 });
  }

  async executeStep(step: import('./tours').TourStep): Promise<void> {
    if (!this.page) throw new Error('Browser not launched');

    const markTime = Date.now();
    const castTime = (markTime - this.startTime) / 1000;

    this.marks.push({
      id: step.id,
      label: step.label,
      timestamp: markTime,
      castTime,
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
    }
  }

  async evaluateAssertions(assertions: import('./tours').TourAssertion[]): Promise<Record<string, { pass: boolean; details: string }>> {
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

  async stop(): Promise<TourExecutionResult> {
    if (!this.context || !this.browser) {
      throw new Error('Browser not launched');
    }

    // Stop tracing
    if (this.options.recordTrace && this.options.recordTrace.path) {
      await this.context.tracing.stop({ path: this.options.recordTrace.path });
      this.tracePath = this.options.recordTrace.path;
    }

    let videoPath: string | undefined;
    if (this.options.recordVideo && this.page) {
      const video = this.page.video();
      if (video) {
        console.log('[TourController] Video object exists, attempting to save...');
        // Close page first to trigger video saving
        await this.page.close();
        // Close context to finalize video saving
        await this.context.close();
        // Get video path after context is closed (with timeout)
        try {
          const videoPathPromise = video.path();
          const timeoutPromise = new Promise<string>((_, reject) => 
            setTimeout(() => reject(new Error('video.path() timeout')), 10000)
          );
          videoPath = await Promise.race([videoPathPromise, timeoutPromise]);
          console.log('[TourController] Video path from video.path():', videoPath);
          // Verify file exists
          const fs = await import('node:fs');
          if (!fs.existsSync(videoPath)) {
            console.warn('[TourController] Video file not found at path:', videoPath);
            videoPath = undefined;
          } else {
            console.log('[TourController] Video file found, size:', fs.statSync(videoPath).size);
          }
        } catch (error) {
          console.warn('[TourController] Failed to get video path (known headless limitation):', error instanceof Error ? error.message : String(error));
          videoPath = undefined;
        }
      } else {
        console.log('[TourController] No video object on page');
        await this.context.close();
      }
    } else {
      console.log('[TourController] No recordVideo option or no page');
      await this.context.close();
    }

    await this.browser.close();

    // Stop UI server if we started it
    await this.stopUIServer();

    this.browser = null;
    this.context = null;
    this.page = null;

    return {
      consoleErrors: this.consoleErrors,
      jsErrors: this.jsErrors,
      videoPath,
      tracePath: this.tracePath,
      assertionResults: {},
      marks: this.marks,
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
  tour: import('./tours').TourDefinition,
  options: BrowserControllerOptions = {}
): Promise<TourExecutionResult> {
  const controller = new TourController(options);

  try {
    await controller.launch();

    // Navigate to UI URL
    await controller.navigate(tour.uiUrl);

    // Execute all steps
    for (const step of tour.steps) {
      await controller.executeStep(step);
    }

    // Evaluate assertions
    const assertionResults = await controller.evaluateAssertions(tour.assertions);

    const result = await controller.stop();
    return { ...result, assertionResults };
  } catch (error) {
    await controller.stop();
    throw error;
  }
}