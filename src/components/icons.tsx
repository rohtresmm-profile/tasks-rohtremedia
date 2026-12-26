// Rohtrello interface icons: our own drawings on one 20 px grid,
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

// Card sections and board tools (same grid and stroke).
export const IconArrowRight = (p: P) => (
  <Svg {...p}><path d="M4 10h11.5M11 5.5l4.5 4.5-4.5 4.5" /></Svg>
);
export const IconTitle = (p: P) => (
  <Svg {...p}><path d="M4 5h12M10 5v11M7.5 16h5" /></Svg>
);
export const IconImage = (p: P) => (
  <Svg {...p}><rect x="2.75" y="4.25" width="14.5" height="11.5" rx="2" /><circle cx="7.25" cy="8.25" r="1.25" /><path d="m3.5 14 4.25-3.75 3 2.5 2.5-2 3.5 3" /></Svg>
);
export const IconText = (p: P) => (
  <Svg {...p}><path d="M4 5.5h12M4 9h12M4 12.5h12M4 16h7" /></Svg>
);
export const IconScript = (p: P) => (
  <Svg {...p}><path d="M6 3.25h6.5l3.5 3.5v10a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-12.5a1 1 0 0 1 1-1Z" /><path d="M12.25 3.5V7H16M7.75 10.5h5M7.75 13.5h3.5" /></Svg>
);
export const IconAudio = (p: P) => (
  <Svg {...p}><path d="M3.5 9v2M6.5 6.5v7M9.5 4v12M12.5 7v6M15.5 8.5v3" /></Svg>
);
export const IconSpark = (p: P) => (
  <Svg {...p}><path d="M9 3.25c.45 3.1 1.9 4.75 5 5.25-3.1.5-4.55 2.15-5 5.25-.45-3.1-1.9-4.75-5-5.25 3.1-.5 4.55-2.15 5-5.25Z" /><path d="M15 12.75c.2 1.3.8 1.95 2 2.15-1.2.2-1.8.85-2 2.1-.2-1.25-.8-1.9-2-2.1 1.2-.2 1.8-.85 2-2.15Z" /></Svg>
);
export const IconReplace = (p: P) => (
  <Svg {...p}><path d="M15.75 8.25A6 6 0 0 0 5 6.1M4.25 11.75A6 6 0 0 0 15 13.9" /><path d="M15.9 4.5v3.9H12M4.1 15.5v-3.9H8" /></Svg>
);
export const IconPlay = (p: P) => (
  <Svg {...p}><path d="M6.5 4.6v10.8a.6.6 0 0 0 .9.5l8.4-5.4a.6.6 0 0 0 0-1L7.4 4.1a.6.6 0 0 0-.9.5Z" fill="currentColor" /></Svg>
);
export const IconPause = (p: P) => (
  <Svg {...p}><rect x="5.25" y="4.25" width="3" height="11.5" rx="1" fill="currentColor" /><rect x="11.75" y="4.25" width="3" height="11.5" rx="1" fill="currentColor" /></Svg>
);
export const IconVolume = (p: P) => (
  <Svg {...p}><path d="M3.25 8v4h3l4 3.25V4.75l-4 3.25h-3Z" /><path d="M13.25 7.5a3.5 3.5 0 0 1 0 5M15.5 5.5a6.4 6.4 0 0 1 0 9" /></Svg>
);
export const IconVolumeOff = (p: P) => (
  <Svg {...p}><path d="M3.25 8v4h3l4 3.25V4.75l-4 3.25h-3Z" /><path d="m13.5 8 4 4M17.5 8l-4 4" /></Svg>
);
export const IconFilm = (p: P) => (
  <Svg {...p}><rect x="2.75" y="4.75" width="10.5" height="10.5" rx="2" /><path d="m13.25 8.25 4-2.25v8l-4-2.25" /></Svg>
);
export const IconShield = (p: P) => (
  <Svg {...p}><path d="M10 2.75 4 5v4.75c0 3.5 2.5 6.2 6 7.5 3.5-1.3 6-4 6-7.5V5l-6-2.25Z" /><path d="m7.25 10 2 2 3.5-3.75" /></Svg>
);
export const IconClock = (p: P) => (
  <Svg {...p}><circle cx="10" cy="10" r="7.25" /><path d="M10 6v4.25l2.75 1.75" /></Svg>
);
export const IconLink = (p: P) => (
  <Svg {...p}><path d="M8.5 11.5a3 3 0 0 0 4.25 0l2.5-2.5a3 3 0 0 0-4.25-4.25l-.75.75" /><path d="M11.5 8.5a3 3 0 0 0-4.25 0l-2.5 2.5a3 3 0 0 0 4.25 4.25l.75-.75" /></Svg>
);
export const IconMore = (p: P) => (
  <Svg {...p}><path d="M5 10h.01M10 10h.01M15 10h.01" strokeWidth={2.5} /></Svg>
);
export const IconFilter = (p: P) => (
  <Svg {...p}><path d="M3.5 5.5h13M6 10h8M8.5 14.5h3" /></Svg>
);
export const IconClose = (p: P) => (
  <Svg {...p}><path d="m5.5 5.5 9 9M14.5 5.5l-9 9" /></Svg>
);
export const IconArchive = (p: P) => (
  <Svg {...p}><rect x="3" y="4" width="14" height="3.5" rx="1" /><path d="M4.25 7.5v7.25a1.25 1.25 0 0 0 1.25 1.25h9a1.25 1.25 0 0 0 1.25-1.25V7.5M8 11h4" /></Svg>
);
export const IconKeep = (p: P) => (
  <Svg {...p}><path d="M6 3.25h8v13.5l-4-3-4 3V3.25Z" /></Svg>
);
export const IconMove = (p: P) => (
  <Svg {...p}><path d="M3.5 10h13M13 6.5l3.5 3.5-3.5 3.5M7 6.5 3.5 10 7 13.5" /></Svg>
);
export const IconZip = (p: P) => (
  <Svg {...p}><path d="M5.5 2.75h9a1 1 0 0 1 1 1v12.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V3.75a1 1 0 0 1 1-1Z" /><path d="M9.5 3v1.5h1V6h-1v1.5h1V9h-1v2.5h1V9" /></Svg>
);
export const IconPalette = (p: P) => (
  <Svg {...p}><rect x="2.75" y="2.75" width="6" height="6" rx="1.5" /><rect x="11.25" y="2.75" width="6" height="6" rx="1.5" /><rect x="2.75" y="11.25" width="6" height="6" rx="1.5" /><rect x="11.25" y="11.25" width="6" height="6" rx="1.5" /></Svg>
);
export const IconBulb = (p: P) => (
  <Svg {...p}><path d="M7.25 13.5c-1.6-1.1-2.5-2.8-2.5-4.75a5.25 5.25 0 0 1 10.5 0c0 1.95-.9 3.65-2.5 4.75v1.75h-5.5V13.5Z" /><path d="M8 17.5h4" /></Svg>
);
export const IconEye = (p: P) => (
  <Svg {...p}><path d="M2.25 10s2.75-5.25 7.75-5.25S17.75 10 17.75 10 15 15.25 10 15.25 2.25 10 2.25 10Z" /><circle cx="10" cy="10" r="2.5" /></Svg>
);
export const IconEyeOff = (p: P) => (
  <Svg {...p}><path d="M8.2 4.95A7.4 7.4 0 0 1 10 4.75c5 0 7.75 5.25 7.75 5.25a13 13 0 0 1-2.2 2.85M12.6 14.6A7 7 0 0 1 10 15.25C5 15.25 2.25 10 2.25 10a13.3 13.3 0 0 1 3.1-3.6" /><path d="M8.25 8.25a2.5 2.5 0 0 0 3.5 3.5M3 3l14 14" /></Svg>
);
export const IconMenu = (p: P) => (
  <Svg {...p}><path d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13" /></Svg>
);
export const IconApps = (p: P) => (
  <Svg {...p}><rect x="3.5" y="3.5" width="5" height="5" rx="1.25" /><rect x="11.5" y="3.5" width="5" height="5" rx="1.25" /><rect x="3.5" y="11.5" width="5" height="5" rx="1.25" /><rect x="11.5" y="11.5" width="5" height="5" rx="1.25" /></Svg>
);
export const IconExternal = (p: P) => (
  <Svg {...p}><path d="M11 4.25h4.75V9M15.5 4.5 9 11" /><path d="M14.5 12v3a1.25 1.25 0 0 1-1.25 1.25h-8A1.25 1.25 0 0 1 4 15V7a1.25 1.25 0 0 1 1.25-1.25h3" /></Svg>
);
export const IconStar = (p: P & { filled?: boolean }) => {
  const { filled, ...rest } = p;
  return (
    <Svg {...rest}><path d="m10 3 2.1 4.4 4.8.6-3.5 3.3.9 4.7L10 13.7 5.7 16l.9-4.7L3.1 8l4.8-.6L10 3Z" fill={filled ? "currentColor" : "none"} /></Svg>
  );
};
export const IconInbox = (p: P) => (
  <Svg {...p}><path d="M3.25 11.25 5 4.75A1.5 1.5 0 0 1 6.45 3.75h7.1A1.5 1.5 0 0 1 15 4.75l1.75 6.5v3.5a1.5 1.5 0 0 1-1.5 1.5H4.75a1.5 1.5 0 0 1-1.5-1.5v-3.5Z" /><path d="M3.5 11.25h3.75l1 2h3.5l1-2h3.75" /></Svg>
);
export const IconCalendar = (p: P) => (
  <Svg {...p}><rect x="3" y="4.25" width="14" height="12.5" rx="2" /><path d="M3 8.25h14M7 2.75v3M13 2.75v3" /></Svg>
);
export const IconSwitch = (p: P) => (
  <Svg {...p}><rect x="2.75" y="5.75" width="10.5" height="10.5" rx="2" /><path d="M6.75 3.75h8a2 2 0 0 1 2 2v8" /></Svg>
);
export const IconListView = (p: P) => (
  <Svg {...p}><path d="M7 5.5h9.5M7 10h9.5M7 14.5h9.5M3.5 5.5h.01M3.5 10h.01M3.5 14.5h.01" strokeWidth={1.75} /></Svg>
);
export const IconGridView = (p: P) => (
  <Svg {...p}><rect x="3" y="3" width="6" height="6" rx="1.25" /><rect x="11" y="3" width="6" height="6" rx="1.25" /><rect x="3" y="11" width="6" height="6" rx="1.25" /><rect x="11" y="11" width="6" height="6" rx="1.25" /></Svg>
);
export const IconBack = (p: P) => (
  <Svg {...p}><path d="m12.5 5-5 5 5 5" /></Svg>
);
export const IconPrint = (p: P) => (
  <Svg {...p}><path d="M6.5 7V3.75h7V7M6.5 14H5a1.5 1.5 0 0 1-1.5-1.5v-4A1.5 1.5 0 0 1 5 7h10a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 15 14h-1.5M6.5 11.75h7v4.5h-7z" /></Svg>
);
export const IconArrowLeft = (p: P) => (
  <Svg {...p}><path d="M16 10H4M9 5l-5 5 5 5" /></Svg>
);
export const IconTag = (p: P) => (
  <Svg {...p}><path d="M3.25 9.6V4.25a1 1 0 0 1 1-1H9.6a1 1 0 0 1 .7.3l6.4 6.4a1 1 0 0 1 0 1.4l-5.35 5.35a1 1 0 0 1-1.4 0l-6.4-6.4a1 1 0 0 1-.3-.7Z" /><circle cx="6.75" cy="6.75" r="1.1" /></Svg>
);
export const IconPencil = (p: P) => (
  <Svg {...p}><path d="M12.75 4.25 15.75 7.25 7.5 15.5H4.5v-3l8.25-8.25Z" /><path d="m11 6 3 3" /></Svg>
);
export const IconCollapse = (p: P) => (
  <Svg {...p}><path d="m4 5.5 4.5 4.5L4 14.5M16 5.5 11.5 10l4.5 4.5" /></Svg>
);
export const IconCheckBox = (p: P) => (
  <Svg {...p}><rect x="3.25" y="3.25" width="13.5" height="13.5" rx="2.5" /><path d="m6.75 10.25 2.25 2.25 4.25-4.75" /></Svg>
);
export const IconShort = (p: P) => (
  <Svg {...p}><rect x="6" y="2.75" width="8" height="14.5" rx="2" /><path d="m9 8 3 2-3 2V8Z" /></Svg>
);
export const IconUpload = (p: P) => (
  <Svg {...p}><path d="M10 13V3.75M6.25 7.5 10 3.75l3.75 3.75" /><path d="M3.75 12.5v2.75a1.5 1.5 0 0 0 1.5 1.5h9.5a1.5 1.5 0 0 0 1.5-1.5V12.5" /></Svg>
);
export const IconDownload = (p: P) => (
  <Svg {...p}><path d="M10 3.75V13M6.25 9.25 10 13l3.75-3.75" /><path d="M3.75 12.5v2.75a1.5 1.5 0 0 0 1.5 1.5h9.5a1.5 1.5 0 0 0 1.5-1.5V12.5" /></Svg>
);
export const IconCopy = (p: P) => (
  <Svg {...p}><rect x="6.75" y="6.75" width="10" height="10" rx="2" /><path d="M13.25 6.75v-1.5a2 2 0 0 0-2-2h-6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h1.5" /></Svg>
);
export const IconShare = (p: P) => (
  <Svg {...p}><circle cx="14.5" cy="5" r="2.25" /><circle cx="5.5" cy="10" r="2.25" /><circle cx="14.5" cy="15" r="2.25" /><path d="m7.5 8.9 5-2.8M7.5 11.1l5 2.8" /></Svg>
);
export const IconPaperclip = (p: P) => (
  <Svg {...p}><path d="m15.5 9.25-5.6 5.6a3.25 3.25 0 0 1-4.6-4.6l6.1-6.1a2.25 2.25 0 0 1 3.2 3.2l-6 6a1.25 1.25 0 0 1-1.77-1.77l5.42-5.42" /></Svg>
);
// phase 4.7: custom field types, drag grip, comments
export const IconComment = (p: P) => (
  <Svg {...p}><path d="M4.75 4.25h10.5a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 2.75v-2.75h-.75a1.5 1.5 0 0 1-1.5-1.5v-6.5a1.5 1.5 0 0 1 1.5-1.5Z" /><path d="M7 8h6M7 10.5h4" /></Svg>
);
export const IconDropdown = (p: P) => (
  <Svg {...p}><rect x="3.25" y="5.25" width="13.5" height="9.5" rx="2" /><path d="m11.5 9 1.25 1.25L14 9" /><path d="M6 10h3" /></Svg>
);
export const IconHash = (p: P) => (
  <Svg {...p}><path d="M8 4 6.75 16M13.25 4 12 16M4.5 7.75h11.5M4 12.25h11.5" /></Svg>
);
export const IconGrip = (p: P) => (
  <Svg {...p}><circle cx="7.5" cy="5.5" r=".9" /><circle cx="12.5" cy="5.5" r=".9" /><circle cx="7.5" cy="10" r=".9" /><circle cx="12.5" cy="10" r=".9" /><circle cx="7.5" cy="14.5" r=".9" /><circle cx="12.5" cy="14.5" r=".9" /></Svg>
);
export const IconFields = (p: P) => (
  <Svg {...p}><rect x="3.25" y="4.25" width="13.5" height="4.5" rx="1.25" /><rect x="3.25" y="11.25" width="13.5" height="4.5" rx="1.25" /><path d="M6 6.5h4M6 13.5h2.5" /></Svg>
);
// card editing: description toolbar, delete
export const IconTrash = (p: P) => (
  <Svg {...p}><path d="M4.25 5.75h11.5M8 5.75V4.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.25M6 5.75l.6 9.6a1.5 1.5 0 0 0 1.5 1.4h3.8a1.5 1.5 0 0 0 1.5-1.4l.6-9.6M8.75 9v4.5M11.25 9v4.5" /></Svg>
);
export const IconBullets = (p: P) => (
  <Svg {...p}><circle cx="4.75" cy="6" r=".9" /><circle cx="4.75" cy="10" r=".9" /><circle cx="4.75" cy="14" r=".9" /><path d="M8 6h8M8 10h8M8 14h8" /></Svg>
);
export const IconNumbers = (p: P) => (
  <Svg {...p}><path d="M4 4.75h1v3.5M4 8.25h2M4 12.25c0-.6.45-1 1-1s1 .4 1 .95c0 .7-2 1.45-2 2.55h2M9 6h7M9 10h7M9 14h7" /></Svg>
);
export const IconBell = (p: P) => (
  <Svg {...p}><path d="M5.25 13.75V9a4.75 4.75 0 0 1 9.5 0v4.75l1.25 1.5H4l1.25-1.5ZM8.25 16.75a1.9 1.9 0 0 0 3.5 0" /></Svg>
);
export const IconBolt = (p: P) => (
  <Svg {...p}><path d="M11 2.75 4.75 11.25H10l-1 6 6.25-8.5H10l1-6Z" /></Svg>
);
export const IconSettings = (p: P) => (
  <Svg {...p}><circle cx="10" cy="10" r="2.5" /><path d="M10 2.75v1.6M10 15.65v1.6M17.25 10h-1.6M4.35 10h-1.6M15.13 4.87l-1.13 1.13M6 14l-1.13 1.13M15.13 15.13 14 14M6 6 4.87 4.87" /><circle cx="10" cy="10" r="5.25" /></Svg>
);

// Power-Ups (2026-12-23)
export const IconPlug = (p: P) => (
  <Svg {...p}><path d="M7 2.75v3.5M13 2.75v3.5" /><path d="M4.75 6.25h10.5v2.5a5.25 5.25 0 0 1-10.5 0z" /><path d="M10 14v3.25" /></Svg>
);
export const IconRepeat = (p: P) => (
  <Svg {...p}><path d="M3.25 9.25V8a3 3 0 0 1 3-3h10" /><path d="m13.75 2.5 2.5 2.5-2.5 2.5" /><path d="M16.75 10.75V12a3 3 0 0 1-3 3h-10" /><path d="m6.25 17.5-2.5-2.5 2.5-2.5" /></Svg>
);
export const IconHourglass = (p: P) => (
  <Svg {...p}><path d="M5.25 2.75h9.5M5.25 17.25h9.5" /><path d="M6.25 2.75c0 3.5 3.75 4.5 3.75 7.25S6.25 13.75 6.25 17.25M13.75 2.75c0 3.5-3.75 4.5-3.75 7.25s3.75 3.75 3.75 7.25" /></Svg>
);
/** Speech bubble for chat-app alerts (our own drawing, not Discord's logo). */
export const IconChat = (p: P) => (
  <Svg {...p}><path d="M4.75 3.75h10.5a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2H9.5l-3.75 2.5v-2.5h-1a2 2 0 0 1-2-2v-6.5a2 2 0 0 1 2-2z" /><circle cx="7.5" cy="9" r=".6" fill="currentColor" /><circle cx="12.5" cy="9" r=".6" fill="currentColor" /></Svg>
);
export const IconThumb = (p: P) => (
  <Svg {...p}><path d="M6.25 8.75v8.5h-2.5a1 1 0 0 1-1-1v-6.5a1 1 0 0 1 1-1z" /><path d="M6.25 8.75 9.5 2.75c1.35 0 2.25 1 2 2.4l-.5 2.6h4.4a1.75 1.75 0 0 1 1.72 2.07l-1.1 5.9a1.75 1.75 0 0 1-1.72 1.43H6.25" /></Svg>
);
/** Dubbing / languages (2026-12-25): a letter and a glyph with a swap. */
export const IconLanguage = (p: P) => (
  <Svg {...p}><g transform="scale(0.8333)"><path d="m5 8 6 6" /><path d="m4 14 6-6 2-3" /><path d="M2 5h12" /><path d="M7 2h1" /><path d="m22 22-5-10-5 10" /><path d="M14 18h6" /></g></Svg>
);
