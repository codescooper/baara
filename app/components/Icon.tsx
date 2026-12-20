// One small set of line icons, drawn here: the former symbols (♙ ▣ ↗ …) depended on the
// phone's font and did not say what they opened.
const PATHS = {
  home: "M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-6h4v6",
  cart: "M3 4h2.5l2.2 11h10.6L21 7H6.4M9 20a1 1 0 1 0 0-.01M17 20a1 1 0 1 0 0-.01",
  wrench: "M14.5 6.5a4.5 4.5 0 0 1 5.7-1.2l-3 3 1.5 1.5 3-3a4.5 4.5 0 0 1-6.2 5.6L8 19.9a2 2 0 0 1-2.9-2.9l7.5-7.5a4.5 4.5 0 0 1 1.9-3Z",
  box: "M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9ZM3.5 7.5 12 12l8.5-4.5M12 12v9",
  wallet: "M4 7.5h15.5v12H4zM4 7.5l12-3.5v3.5M15.5 13.5h4",
  team: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.4-4 3-6 6.500-6s6.100 2 6.500 6M16 4.500a3.300 3.300 0 0 1 0 6.200M18 14.400c2 .8 3.200 2.700 3.500 5.600",
  more: "M4 6h16M4 12h16M4 18h16",
  chart: "M4 20V10M10 20V4M16 20v-8M21 20H3",
  alert: "M12 4 2.800 20h18.400L12 4ZM12 10v5M12 17.500v.1",
  plus: "M12 5v14M5 12h14",
  scan: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 12h8",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l5 5",
  sound: "M4 9.500v5h3.500L12 19V5L7.500 9.500H4ZM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5.500l3.500 2",
  check: "M4.500 12.500 10 18 20 6.500",
  phone: "M7 3h10v18H7zM11 18h2",
  laptop: "M5 5h14v10H5zM2.500 19h19",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg className="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>;
}
