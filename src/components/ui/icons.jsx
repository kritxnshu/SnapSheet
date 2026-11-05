const Svg = ({ children, size = 18, className = '', strokeWidth = 1.6, ...props }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
    className={`shrink-0 ${className}`}
    {...props}
  >
    {children}
  </svg>
);

export const PlusIcon = (props) => <Svg {...props}><path d="M12 5v14M5 12h14" /></Svg>;
export const MinusIcon = (props) => <Svg {...props}><path d="M5 12h14" /></Svg>;
export const CloseIcon = (props) => <Svg {...props}><path d="M6 6l12 12M18 6L6 18" /></Svg>;
export const CheckIcon = (props) => <Svg {...props}><path d="M5 12.5l4.5 4.5L19 7.5" /></Svg>;
export const ChevronLeftIcon = (props) => <Svg {...props}><path d="M14.5 6l-6 6 6 6" /></Svg>;
export const ChevronRightIcon = (props) => <Svg {...props}><path d="M9.5 6l6 6-6 6" /></Svg>;
export const ChevronDownIcon = (props) => <Svg {...props}><path d="M6 9.5l6 6 6-6" /></Svg>;
export const ArrowLeftIcon = (props) => <Svg {...props}><path d="M19 12H5M11 6l-6 6 6 6" /></Svg>;
export const UndoIcon = (props) => <Svg {...props}><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 010 11H11" /></Svg>;
export const RedoIcon = (props) => <Svg {...props}><path d="M15 14l5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 000 11H13" /></Svg>;
export const SunIcon = (props) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
  </Svg>
);
export const MoonIcon = (props) => <Svg {...props}><path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" /></Svg>;
export const PrinterIcon = (props) => (
  <Svg {...props}>
    <path d="M7 9V3.5h10V9" />
    <rect x="3" y="9" width="18" height="8" rx="2" />
    <path d="M7 14h10v6.5H7z" />
  </Svg>
);
export const DownloadIcon = (props) => <Svg {...props}><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></Svg>;
export const UploadIcon = (props) => <Svg {...props}><path d="M12 15V4M7 8.5l5-5 5 5M5 20h14" /></Svg>;
export const ShareIcon = (props) => <Svg {...props}><path d="M12 15V3.5M8 7.5l4-4 4 4" /><path d="M7 11H5.5v9.5h13V11H17" /></Svg>;
export const ImagesIcon = (props) => (
  <Svg {...props}>
    <rect x="3" y="5" width="14" height="14" rx="2" />
    <path d="M7 3h12a2 2 0 012 2v12" />
    <path d="M3 15l4-4 4 4 2-2 4 4" />
  </Svg>
);
export const LayoutIcon = (props) => (
  <Svg {...props}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
    <path d="M3.5 13h17M12 3.5V13" />
  </Svg>
);
export const PaletteIcon = (props) => (
  <Svg {...props}>
    <path d="M12 3.5a8.5 8.5 0 100 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.5-1-2.6 0-.9.7-1.6 1.7-1.6H17a3.5 3.5 0 003.5-3.5C20.5 7 16.7 3.5 12 3.5z" />
    <circle cx="7.8" cy="11" r="1" fill="currentColor" />
    <circle cx="10.5" cy="7.5" r="1" fill="currentColor" />
    <circle cx="15" cy="8" r="1" fill="currentColor" />
  </Svg>
);
export const SlidersIcon = (props) => (
  <Svg {...props}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Svg>
);
export const RotateCwIcon = (props) => <Svg {...props}><path d="M20 5v5h-5" /><path d="M19.4 10A8 8 0 1012 20" /></Svg>;
export const RotateCcwIcon = (props) => <Svg {...props}><path d="M4 5v5h5" /><path d="M4.6 10A8 8 0 1112 20" /></Svg>;
export const FlipHIcon = (props) => (
  <Svg {...props}>
    <path d="M12 3v18" strokeDasharray="2 2.5" />
    <path d="M9 6L3.5 17H9zM15 6l5.5 11H15z" />
  </Svg>
);
export const FlipVIcon = (props) => (
  <Svg {...props}>
    <path d="M3 12h18" strokeDasharray="2 2.5" />
    <path d="M6 9L17 3.5V9zM6 15l11 5.5V15z" />
  </Svg>
);
export const MoveIcon = (props) => (
  <Svg {...props}>
    <path d="M12 3v18M3 12h18" />
    <path d="M9 5.5L12 3l3 2.5M9 18.5l3 2.5 3-2.5M5.5 9L3 12l2.5 3M18.5 9l2.5 3-2.5 3" />
  </Svg>
);
export const CopyIcon = (props) => (
  <Svg {...props}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V5.5A1.5 1.5 0 0014.5 4h-9A1.5 1.5 0 004 5.5v9A1.5 1.5 0 005.5 16H8" />
  </Svg>
);
export const TrashIcon = (props) => (
  <Svg {...props}>
    <path d="M4 7h16M10 11v6M14 11v6M9 7V4.5h6V7" />
    <path d="M6 7l1 13h10l1-13" />
  </Svg>
);
export const WandIcon = (props) => (
  <Svg {...props}>
    <path d="M4 20L15 9M13.5 6.5l4 4" />
    <path d="M18 3v3M16.5 4.5h3M20.5 9v2M19.5 10h2M9 3v2M8 4h2" />
  </Svg>
);
export const ShuffleIcon = (props) => (
  <Svg {...props}>
    <path d="M16 4h4v4M4 20L20 4M20 16v4h-4M14.5 14.5L20 20M4 4l5 5" />
  </Svg>
);
export const SortIcon = (props) => <Svg {...props}><path d="M7 4v16M3.5 16.5L7 20l3.5-3.5M13 6h8M13 11h6M13 16h4" /></Svg>;
export const LinkIcon = (props) => (
  <Svg {...props}>
    <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
  </Svg>
);
export const UnlinkIcon = (props) => (
  <Svg {...props}>
    <path d="M15.5 12.5l3.2-3.2a4 4 0 00-5.7-5.7l-1.3 1.3M8.5 11.5l-3.2 3.2a4 4 0 005.7 5.7l1.3-1.3" />
    <path d="M4 4l16 16" />
  </Svg>
);
export const KeyboardIcon = (props) => (
  <Svg {...props}>
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
    <path d="M6 10h1M10 10h1M14 10h1M18 10h0M7 14h10" />
  </Svg>
);
export const ScissorsIcon = (props) => (
  <Svg {...props}>
    <circle cx="6" cy="6.5" r="2.5" />
    <circle cx="6" cy="17.5" r="2.5" />
    <path d="M8 8l12 10M8 16L20 6" />
  </Svg>
);
export const IdCardIcon = (props) => (
  <Svg {...props}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="9" cy="11" r="2.2" />
    <path d="M5.8 16.2c.7-1.5 1.8-2.2 3.2-2.2s2.5.7 3.2 2.2M15 10h3.5M15 13.5h2.5" />
  </Svg>
);
export const AlertIcon = (props) => (
  <Svg {...props}>
    <path d="M12 4l9 15.5H3z" />
    <path d="M12 10v4M12 17h0" />
  </Svg>
);
export const InfoIcon = (props) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5.5M12 7.8h0" />
  </Svg>
);
export const MoreIcon = (props) => (
  <Svg {...props}>
    <circle cx="6" cy="12" r="1" fill="currentColor" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
    <circle cx="18" cy="12" r="1" fill="currentColor" />
  </Svg>
);
export const FileIcon = (props) => (
  <Svg {...props}>
    <path d="M14 3.5H7A1.5 1.5 0 005.5 5v14A1.5 1.5 0 007 20.5h10a1.5 1.5 0 001.5-1.5V8z" />
    <path d="M14 3.5V8h4.5" />
  </Svg>
);
export const ShieldIcon = (props) => (
  <Svg {...props}>
    <path d="M12 3.5l7 2.5v5.5c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6z" />
    <path d="M9 12l2 2 4-4" />
  </Svg>
);
export const RulerIcon = (props) => (
  <Svg {...props}>
    <path d="M3.5 15.5l12-12 5 5-12 12z" />
    <path d="M7 12l2 2M10 9l1.5 1.5M13 6l2 2" />
  </Svg>
);
export const WifiOffIcon = (props) => (
  <Svg {...props}>
    <path d="M3 3l18 18M8.5 16.5a5 5 0 017 0M5 13a10 10 0 015-2.7M14.5 10.3A10 10 0 0119 13M2 9.5a15 15 0 014.5-2.8M11 6a15 15 0 0111 3.5" />
    <path d="M12 20h0" />
  </Svg>
);
export const CropIcon = (props) => <Svg {...props}><path d="M6 2.5V18h15.5M2.5 6H18v15.5" /></Svg>;
export const SignatureIcon = (props) => (
  <Svg {...props}>
    <path d="M3 17c2.5 0 3.5-9 6-9 1.6 0 .5 6 2.2 6 1.4 0 2.2-3.5 3.6-3.5 1.2 0 1 2.5 2.2 2.5.8 0 1.5-.8 2-1.5" />
    <path d="M3 20.5h18" />
  </Svg>
);
export const CardsIcon = (props) => (
  <Svg {...props}>
    <rect x="2.5" y="7" width="15" height="10" rx="1.8" />
    <path d="M6.5 7V5.8A1.8 1.8 0 018.3 4h11.4a1.8 1.8 0 011.8 1.8v7.4a1.8 1.8 0 01-1.8 1.8h-2.2" />
    <path d="M5.5 13.5h4M5.5 10.5h6" />
  </Svg>
);
export const GaugeIcon = (props) => (
  <Svg {...props}>
    <path d="M4 17a8 8 0 1116 0" />
    <path d="M12 17l4-5" />
  </Svg>
);
export const MenuIcon = (props) => <Svg {...props}><path d="M4 7h16M4 12h16M4 17h16" /></Svg>;
export const XCircleIcon = (props) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.5 9.5l5 5M14.5 9.5l-5 5" />
  </Svg>
);
export const CheckCircleIcon = (props) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M8.5 12.3l2.4 2.4 4.6-4.9" />
  </Svg>
);
export const CameraIcon = (props) => (
  <Svg {...props}>
    <path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" />
    <circle cx="12" cy="13" r="3.5" />
  </Svg>
);
