/** Setup sections in the left rail, in the order an artist sets up a game (architecture.md §10.1). */
export interface NavSection {
  id: string;
  label: string;
  hint: string;
  /** Implementation plan phase in which this panel becomes usable. */
  phase: number;
  /** SVG path data, 24×24 viewBox. */
  icon: string;
}

export const NAV_SECTIONS: readonly NavSection[] = [
  {
    id: "basics",
    label: "Basics",
    hint: "Name, bets and max win",
    phase: 2,
    icon: "M4 6h16M4 12h16M4 18h10",
  },
  {
    id: "grid",
    label: "Grid",
    hint: "Reels, rows, and lines or ways",
    phase: 2,
    icon: "M4 4h16v16H4zM4 10h16M4 15h16M9 4v16M15 4v16",
  },
  {
    id: "symbols",
    label: "Symbols",
    hint: "Add, rename and style symbols",
    phase: 2,
    icon: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z",
  },
  {
    id: "paytable",
    label: "Paytable",
    hint: "What each symbol pays",
    phase: 2,
    icon: "M4 5h16v14H4zM4 10h16M10 5v14",
  },
  {
    id: "maths",
    label: "Maths",
    hint: "How often symbols appear, and a quick estimate",
    phase: 2,
    icon: "M5 19V9M10 19V5M15 19v-7M20 19v-4",
  },
  {
    id: "spin",
    label: "Spin",
    hint: "Normal or tumbling, stop order and timings",
    phase: 2,
    icon: "M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5",
  },
  {
    id: "features",
    label: "Features",
    hint: "Free spins now; more modules in Phase 3",
    phase: 2,
    icon: "M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.8 5.5 21l2-7.5L2 9h7z",
  },
  {
    id: "look",
    label: "Look",
    hint: "Placeholders, win display, tiers and layout",
    phase: 2,
    icon: "M12 3a9 9 0 1 0 0 18c1 0 1.5-.7 1.5-1.5 0-1.4-1.2-1.6-1.2-2.8 0-.9.7-1.7 1.7-1.7H17a4 4 0 0 0 4-4C21 6.3 17 3 12 3z",
  },
  {
    id: "assets",
    label: "Assets",
    hint: "Drop in your own art",
    phase: 2,
    icon: "M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4",
  },
];
