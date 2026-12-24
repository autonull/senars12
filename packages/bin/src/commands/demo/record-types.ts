/** Demo record command options. */

import type { TourId, VideoMode, VideoOnFailure } from './lib/types';

export interface RecordOptions {
  tour: TourId | 'all';
  baseline?: string;
  compare?: string;
  outputDir?: string;
  draft?: boolean;
  final?: boolean;
  headless?: boolean;
  noVideo?: boolean;
  noTrace?: boolean;
  baseUrl?: string;
  metrics?: boolean;
  metricsFilter?: string;
  videoMode?: VideoMode;
  videoOnFailure?: VideoOnFailure;
  waitForCanvas?: boolean;
  reuseExistingServer?: boolean;
}
