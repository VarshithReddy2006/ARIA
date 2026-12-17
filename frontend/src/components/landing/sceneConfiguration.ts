export interface ChapterConfig {
  index: number;
  num: string;
  navLabel: string;
  chapterLabel: string;
  headingLines: [string, string] | [string];
  description: string;
  ctaLabel?: string;
  camera: { x: number; y: number; z: number };
}

export const TIMELINE = {
  TOTAL_MS: 1750,
  BRIGHTEN_END_MS: 120,
  FRAGMENT_END_MS: 480,
  SCATTER_END_MS: 750,
  RETRACT_END_MS: 900,
  REPOSITION_END_MS: 1150,
  BRANCH_DRAW_END_MS: 1350,
  RECONSTRUCT_END_MS: 1550,
  SETTLE_END_MS: 1750,
  WHEEL_COOLDOWN_MS: 950,
} as const;

export const CHAPTERS: ChapterConfig[] = [
  {
    index: 0,
    num: '01',
    navLabel: 'Architecture',
    chapterLabel: '01  /  05     ARCHITECTURE',
    headingLines: ['Understand your codebase.', 'See the bigger picture.'],
    description:
      'ARIA maps your files, functions and dependencies so you can see how they fit together.',
    ctaLabel: 'Explore ARIA ↓',
    camera: { x: 0, y: 0, z: 0 },
  },
  {
    index: 1,
    num: '02',
    navLabel: 'Intelligence',
    chapterLabel: '02  /  05     INTELLIGENCE',
    headingLines: ['Ask your codebase.', 'Trace every answer.'],
    description:
      'Follow answers back to the files, functions and source lines that support them.',
    camera: { x: 0.05, y: -0.02, z: 0.14 },
  },
  {
    index: 2,
    num: '03',
    navLabel: 'Discovery',
    chapterLabel: '03  /  05     DISCOVERY',
    headingLines: ['Find where to start.', 'Know what to fix.'],
    description:
      'Follow a guided reading path and trace issues back to the files that need attention.',
    camera: { x: -0.04, y: 0.03, z: 0.24 },
  },
  {
    index: 3,
    num: '04',
    navLabel: 'Impact',
    chapterLabel: '04  /  05     CHANGE IMPACT',
    headingLines: ['Change one line.', 'See what it affects.'],
    description:
      'Trace a pull request through dependencies and see which tests may need attention.',
    camera: { x: 0.03, y: 0.02, z: 0.34 },
  },
  {
    index: 4,
    num: '05',
    navLabel: 'Get Started',
    chapterLabel: '05  /  05     GET STARTED',
    headingLines: ['Your codebase awaits.'],
    description: 'Paste a public GitHub URL or upload a ZIP file to begin.',
    camera: { x: 0, y: 0, z: -0.06 },
  },
];
