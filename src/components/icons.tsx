// RohTre Tasks interface icons: our own drawings on one 20 px grid,
// 1.5 px stroke, round joins. Not copied from Trello or any icon pack.
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...rest }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor"
      strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export const IconBoards = (p: P) => (
  <Svg {...p}><rect x="2.75" y="3.25" width="14.5" height="13.5" rx="2.5" /><path d="M7.5 6.5v5.5M12.5 6.5v3" /></Svg>
);
export const IconPeople = (p: P) => (
  <Svg {...p}><circle cx="7.5" cy="7" r="2.75" /><path d="M2.75 16.25c.6-2.6 2.4-4 4.75-4s4.15 1.4 4.75 4" /><path d="M13 4.6a2.6 2.6 0 0 1 0 4.8M14.6 12.4c1.3.5 2.2 1.7 2.6 3.85" /></Svg>
);
export const IconKey = (p: P) => (
  <Svg {...p}><circle cx="6.75" cy="10" r="3.5" /><path d="M10.25 10h7M14.5 10v2.75M17.25 10v2" /></Svg>
);
export const IconUser = (p: P) => (
  <Svg {...p}><circle cx="10" cy="7" r="3.25" /><path d="M3.75 17c.75-3 3.2-4.75 6.25-4.75S15.5 14 16.25 17" /></Svg>
);
export const IconPlus = (p: P) => (
  <Svg {...p}><path d="M10 4.25v11.5M4.25 10h11.5" /></Svg>
);
export const IconLogout = (p: P) => (
  <Svg {...p}><path d="M8 3.75H5.25a1.5 1.5 0 0 0-1.5 1.5v9.5a1.5 1.5 0 0 0 1.5 1.5H8" /><path d="M12.5 6.5 16 10l-3.5 3.5M16 10H8" /></Svg>
);
export const IconChevron = (p: P) => (
  <Svg {...p}><path d="m7.5 5 5 5-5 5" /></Svg>
);
export const IconSearch = (p: P) => (
  <Svg {...p}><circle cx="8.75" cy="8.75" r="5" /><path d="m12.5 12.5 4 4" /></Svg>
);
export const IconLock = (p: P) => (
  <Svg {...p}><rect x="4" y="8.75" width="12" height="8.5" rx="2" /><path d="M6.75 8.75V6.5a3.25 3.25 0 0 1 6.5 0v2.25" /></Svg>
);
export const IconCheck = (p: P) => (
  <Svg {...p}><path d="m4.5 10.5 3.5 3.5 7.5-8" /></Svg>
);
export const IconAlert = (p: P) => (
  <Svg {...p}><circle cx="10" cy="10" r="7.25" /><path d="M10 6.25v4.5M10 13.5v.25" /></Svg>
);
export const IconSlate = (p: P) => (
  <Svg {...p}><rect x="3" y="7.5" width="14" height="9.5" rx="1.75" /><path d="M3.4 7.4 15.8 4l.6 2.2L4 9.6" /><path d="m7 5.6 1.6 2.4M11 4.5l1.6 2.4" /></Svg>
);
