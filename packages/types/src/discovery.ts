export const ENVE_DISCOVERY_MODES = ["all", "read", "listen", "paired", "read-along"] as const;
export type EnveDiscoveryMode = (typeof ENVE_DISCOVERY_MODES)[number];

export interface EnveDiscoveryBook {
  id: number;
  title: string;
  authors: string[];
  narrators: string[];
  hasCover: boolean;
  seriesName: string | null;
  seriesIndex: string | null;
  readFileId: number | null;
  readFileFormat: string | null;
  readAlongFileId: number | null;
  audioFile: { id: number; format: string } | null;
  durationSeconds: number | null;
  readPercentage: number | null;
  audioPercentage: number | null;
  narrationPercentage: number | null;
}

export interface EnveDiscovery {
  books: EnveDiscoveryBook[];
  hasMore: boolean;
}
