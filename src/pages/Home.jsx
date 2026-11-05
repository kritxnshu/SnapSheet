import { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutThumb } from '../components/LayoutThumb';
import { TOOL_ICONS } from '../components/ToolHeader';
import { Button, cx, IconButton, Popover } from '../components/ui/controls';
import {
  CheckCircleIcon,
  CheckIcon,
  ChevronDownIcon,
  IdCardIcon,
  MenuIcon,
  MoonIcon,
  RulerIcon,
  ShieldIcon,
  SignatureIcon,
  SunIcon,
  WifiOffIcon,
} from '../components/ui/icons';
import { Logo } from '../components/ui/Logo';
import { createDefaultDoc } from '../lib/doc';
import { FORM_PRESETS } from '../lib/forms';
import { computeSheet } from '../lib/layout';
import { PASSPORT_PRESETS } from '../lib/passport';
import { Link, navigate } from '../lib/router';
import { getProjectSummary } from '../lib/storage';
import { TEMPLATES } from '../lib/templates';
import { useTheme } from '../lib/theme';
import { TOOLS } from '../lib/tools';
import { formatMm } from '../lib/units';

const HERO_TEMPLATE = TEMPLATES.find((template) => template.key === 'passport');
const COUNTRY_COUNT = new Set(PASSPORT_PRESETS.map((preset) => preset.country)).size;

const formatRelative = (timestamp) => {
  const minutes = Math.round((Date.now() - timestamp) / 60000);

  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
};

// A simple head-and-shoulders figure for illustrations, drawn in a w x h box.
function Sitter({ w, h, background = '#d6e6f5' }) {
  return (
    <>
      <rect width={w} height={h} fill={background} />
      <path
        d={`M${w * 0.06} ${h} C ${w * 0.08} ${h * 0.74}, ${w * 0.3} ${h * 0.68}, ${w / 2} ${h * 0.68} S ${w * 0.92} ${h * 0.74}, ${w * 0.94} ${h} Z`}
        fill="#5b6b84"
      />
      <rect x={w * 0.42} y={h * 0.56} width={w * 0.16} height={h * 0.16} fill="#c9a58a" />
      <ellipse cx={w / 2} cy={h * 0.43} rx={w * 0.22} ry={h * 0.235} fill="#d8b497" />
      <path
        d={`M${w * 0.27} ${h * 0.42} C ${w * 0.25} ${h * 0.17}, ${w * 0.75} ${h * 0.13}, ${w * 0.73} ${h * 0.42} C ${w * 0.7} ${h * 0.27}, ${w * 0.32} ${h * 0.25}, ${w * 0.27} ${h * 0.42} Z`}
        fill="#2c2f36"
      />
    </>
  );
}

// To-scale passport sheet drawn like a print proof, with dimension lines.
function ProofSheet() {
  const sheet = useMemo(() => {
    const base = createDefaultDoc();
    return computeSheet({
      ...base,
      paper: { ...base.paper, ...HERO_TEMPLATE.paper },
      layout: { ...base.layout, ...HERO_TEMPLATE.layout },
      style: { ...base.style, ...HERO_TEMPLATE.style },
    });
  }, []);
  const { widthMm, heightMm } = sheet.page;
  const pad = 16;
  const first = sheet.slots[0];

  return (
    <svg
      viewBox={`${-pad} ${-pad} ${widthMm + pad * 2} ${heightMm + pad * 2}`}
      className="w-full overflow-visible text-ink-faint"
      role="img"
      aria-label="Eight 35 by 45 millimetre passport photos on 4 by 6 inch paper with cutting lines"
    >
      <defs>
        <filter id="paper-shadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="1.6" stdDeviation="2.4" floodColor="#0f1116" floodOpacity="0.16" />
        </filter>
        <clipPath id="photo-clip">
          <rect width={first.photo.w} height={first.photo.h} />
        </clipPath>
      </defs>
      <g stroke="currentColor" strokeWidth="0.25" fill="none">
        <path d={`M0 ${-8} H${widthMm} M0 ${-10} V${-6} M${widthMm} ${-10} V${-6}`} />
        <path d={`M${-8} 0 V${heightMm} M${-10} 0 H${-6} M${-10} ${heightMm} H${-6}`} />
      </g>
      <g fill="currentColor" fontSize="3.4" fontWeight="500" textAnchor="middle" className="num">
        <rect x={widthMm / 2 - 11} y={-10.5} width="22" height="5" fill="rgb(var(--desk))" />
        <text x={widthMm / 2} y={-6.9}>{formatMm(widthMm)} mm</text>
        <g transform={`translate(${-8} ${heightMm / 2}) rotate(-90)`}>
          <rect x="-11" y="-2.5" width="22" height="5" fill="rgb(var(--desk))" />
          <text y="1.2">{formatMm(heightMm)} mm</text>
        </g>
      </g>
      <rect width={widthMm} height={heightMm} fill="#ffffff" filter="url(#paper-shadow)" />
      {sheet.slots.map((slot, index) => (
        <g key={slot.index} transform={`translate(${slot.photo.x} ${slot.photo.y})`}>
          <g
            className="motion-safe:animate-[slot-in_420ms_cubic-bezier(0.2,0.8,0.2,1)_both]"
            style={{ animationDelay: `${160 + index * 60}ms`, transformBox: 'fill-box', transformOrigin: 'center' }}
          >
            <g clipPath="url(#photo-clip)">
              <Sitter w={slot.photo.w} h={slot.photo.h} />
            </g>
            <rect width={slot.photo.w} height={slot.photo.h} fill="none" stroke="#9ea2ab" strokeWidth="0.15" />
          </g>
        </g>
      ))}
      <g className="text-accent" stroke="currentColor" strokeWidth="0.3" fill="none">
        <path d={`M${first.photo.x} ${heightMm + 6} H${first.photo.x + first.photo.w} M${first.photo.x} ${heightMm + 4} V${heightMm + 8} M${first.photo.x + first.photo.w} ${heightMm + 4} V${heightMm + 8}`} />
      </g>
      <text x={first.photo.x + first.photo.w / 2} y={heightMm + 12} textAnchor="middle" fontSize="3.4" fontWeight="600" className="num fill-accent">
        35 {'×'} 45 mm
      </text>
    </svg>
  );
}

function UploadTicket({ className }) {
  return (
    <div className={cx('w-[13.5rem] rounded-xl border border-line bg-surface p-3 shadow-pop', className)} aria-hidden="true">
      <div className="flex items-center gap-2.5">
        <svg viewBox="0 0 20 23" className="h-11 w-[38px] shrink-0 overflow-hidden rounded-[3px]">
          <Sitter w={20} h={23} background="#ffffff" />
        </svg>
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-ink">IBPS photo</p>
          <p className="num text-[11px] text-ink-soft">200 {'×'} 230 px, JPG</p>
        </div>
      </div>
      <div className="relative mt-3 h-1.5 rounded-full bg-line">
        <div className="absolute inset-y-0 left-[32%] w-[48%] rounded-full bg-ok/35" />
        <div className="absolute top-1/2 h-3 w-[3px] -translate-y-1/2 rounded-full bg-ok" style={{ left: '61%' }} />
      </div>
      <div className="num mt-2 flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1 font-semibold text-ok"><CheckIcon size={12} strokeWidth={2.4} />38 KB</span>
        <span className="text-ink-faint">20 to 50 KB</span>
      </div>
    </div>
  );
}

function CardProof({ className }) {
  return (
    <div className={cx('rounded-xl border border-line bg-surface p-2.5 shadow-pop', className)} aria-hidden="true">
      <svg viewBox="0 0 85.6 54" className="block w-[9.5rem]">
        <rect width="85.6" height="54" rx="3.2" fill="#f4f6fa" stroke="#d5d9e0" strokeWidth="0.4" />
        <rect x="5" y="12" width="18" height="22" rx="1" fill="#d6e6f5" />
        <g transform="translate(5 12)"><Sitter w={18} h={22} /></g>
        <rect x="28" y="13" width="34" height="3" rx="1.5" fill="#c3c8d1" />
        <rect x="28" y="20" width="26" height="2.4" rx="1.2" fill="#d5d9e0" />
        <rect x="28" y="25.5" width="30" height="2.4" rx="1.2" fill="#d5d9e0" />
        <rect x="5" y="41" width="56" height="4" rx="2" fill="#c3c8d1" />
        <rect x="0" y="0" width="85.6" height="6" rx="3" fill="#e4007c" opacity="0.18" />
        <text x="42.8" y="33" textAnchor="middle" fontSize="5.4" fontWeight="600" fill="rgba(28,30,36,0.28)" transform="rotate(-14 42.8 30)">ONLY FOR KYC</text>
      </svg>
      <p className="num mt-1.5 text-center text-[11px] text-ink-soft">85.6 {'×'} 54 mm</p>
    </div>
  );
}

function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[36rem] pb-10 pt-6 sm:pb-6 lg:max-w-none">
      <ProofSheet />
      <UploadTicket className="absolute -bottom-2 left-0 origin-bottom-left scale-[0.82] motion-safe:animate-[sheet-in_500ms_cubic-bezier(0.2,0.8,0.2,1)_900ms_both] sm:left-[-1.5rem] sm:scale-100" />
      <CardProof className="absolute -top-4 right-0 origin-top-right scale-[0.8] motion-safe:animate-[sheet-in_500ms_cubic-bezier(0.2,0.8,0.2,1)_1100ms_both] sm:right-[-1rem] sm:scale-100" />
    </div>
  );
}

function ContinueCard() {
  const [summary, setSummary] = useState(null);
  const [coverUrl, setCoverUrl] = useState(null);

  useEffect(() => {
    let url = null;
    let active = true;

    getProjectSummary().then((result) => {
      if (!active || !result) return;

      if (result.coverBlob) {
        url = URL.createObjectURL(result.coverBlob);
        setCoverUrl(url);
      }

      setSummary(result);
    });

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  if (!summary) {
    return null;
  }

  return (
    <Link to="/studio" className="group mt-8 flex max-w-md items-center gap-3 rounded-xl border border-line bg-surface p-2.5 pr-4 transition-colors hover:border-ink-faint/50">
      <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-raised">
        {coverUrl && <img src={coverUrl} alt="" className="h-full w-full object-cover" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold text-ink">Continue {summary.name}</span>
        <span className="num block text-xs text-ink-soft">
          {summary.imageCount} {summary.imageCount === 1 ? 'photo' : 'photos'}, saved {formatRelative(summary.savedAt)}
        </span>
      </span>
      <span className="text-[13px] font-medium text-accent group-hover:underline">Open</span>
    </Link>
  );
}

function SiteNav() {
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  return (
    <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
      <Link to="/" aria-label="Snapsheet home" className="rounded-lg">
        <Logo />
      </Link>
      <nav aria-label="Tools" className="flex items-center gap-0.5">
        {TOOLS.map((tool) => (
          <Link
            key={tool.key}
            to={tool.to}
            className="hidden h-9 items-center rounded-lg px-3 text-[14px] font-medium text-ink-soft transition-colors hover:bg-surface hover:text-ink lg:inline-flex"
          >
            {tool.short}
          </Link>
        ))}
        <div className="relative lg:hidden">
          <IconButton ref={menuRef} label="Tools menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            <MenuIcon size={18} />
          </IconButton>
          <Popover open={open} onClose={() => setOpen(false)} anchorRef={menuRef} align="end" className="w-60">
            {TOOLS.map((tool) => {
              const Icon = TOOL_ICONS[tool.key];
              return (
                <button
                  key={tool.key}
                  type="button"
                  role="menuitem"
                  onClick={() => navigate(tool.to)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-[14px] font-medium text-ink hover:bg-raised"
                >
                  <Icon size={17} className="text-ink-soft" />
                  {tool.short}
                </button>
              );
            })}
          </Popover>
        </div>
        <IconButton label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} onClick={toggleTheme}>
          {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
        </IconButton>
      </nav>
    </header>
  );
}

function PassportTileVisual() {
  return (
    <div className="flex h-full items-center justify-center gap-6 px-6 py-8" aria-hidden="true">
      <div className="relative">
        <svg viewBox="0 0 35 45" className="block w-32 shadow-paper sm:w-36">
          <Sitter w={35} h={45} background="#ffffff" />
          <ellipse cx="17.5" cy="20" rx="12.4" ry="16.6" fill="none" stroke="rgb(0 119 194 / 0.7)" strokeWidth="0.35" strokeDasharray="1.2 0.9" />
          <path d="M0 3.4H35M0 36.6H35" stroke="rgb(0 119 194 / 0.6)" strokeWidth="0.3" strokeDasharray="0.9 0.9" />
        </svg>
      </div>
      <ul className="num hidden space-y-2 text-[12px] sm:block">
        {[['Face found', ''], ['Head', '33.8 mm'], ['Background', 'plain'], ['Sharpness', '412 DPI']].map(([label, value]) => (
          <li key={label} className="flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1.5 text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-line">
            <CheckCircleIcon size={14} className="text-ok" />
            {label}
            {value && <span className="text-ink-soft">{value}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FormTileVisual() {
  const rows = [['SSC photo', '20 to 50 KB', '41 KB', 0.62], ['SSC signature', '10 to 20 KB', '17 KB', 0.7], ['UPSC photo', '20 to 200 KB', '96 KB', 0.44]];

  return (
    <div className="space-y-2 px-6 py-7" aria-hidden="true">
      {rows.map(([label, range, size, position]) => (
        <div key={label} className="rounded-lg bg-surface px-3 py-2 ring-1 ring-line">
          <div className="num flex items-center justify-between text-[12px]">
            <span className="font-medium text-ink">{label}</span>
            <span className="flex items-center gap-1 font-semibold text-ok"><CheckIcon size={12} strokeWidth={2.4} />{size}</span>
          </div>
          <div className="relative mt-1.5 h-1 rounded-full bg-line">
            <div className="absolute inset-y-0 left-[25%] w-[55%] rounded-full bg-ok/30" />
            <div className="absolute top-1/2 h-2.5 w-[3px] -translate-y-1/2 rounded-full bg-ok" style={{ left: `${position * 100}%` }} />
          </div>
          <p className="num mt-1 text-[10.5px] text-ink-faint">{range}</p>
        </div>
      ))}
    </div>
  );
}

function IdTileVisual() {
  return (
    <div className="flex h-full items-center justify-center px-6 py-7" aria-hidden="true">
      <svg viewBox="0 0 105 148.5" className="block h-48 shadow-paper">
        <rect width="105" height="148.5" fill="#ffffff" />
        {[24, 80].map((y, index) => (
          <g key={y} transform={`translate(${(105 - 64) / 2} ${y})`}>
            <rect width="64" height="40.4" rx="2.4" fill="#f4f6fa" stroke="#9ea2ab" strokeWidth="0.25" />
            {index === 0 ? (
              <>
                <g transform="translate(4 8)"><Sitter w={14} h={17} /></g>
                <rect x="22" y="9" width="28" height="2.4" rx="1.2" fill="#c3c8d1" />
                <rect x="22" y="14.5" width="22" height="2" rx="1" fill="#d5d9e0" />
                <rect x="22" y="19" width="25" height="2" rx="1" fill="#d5d9e0" />
              </>
            ) : (
              <>
                <rect x="5" y="7" width="54" height="2.2" rx="1.1" fill="#d5d9e0" />
                <rect x="5" y="12" width="46" height="2.2" rx="1.1" fill="#d5d9e0" />
                <rect x="44" y="20" width="15" height="15" fill="#c3c8d1" />
              </>
            )}
            <text x="32" y="26" textAnchor="middle" fontSize="4" fontWeight="600" fill="rgba(28,30,36,0.26)" transform="rotate(-14 32 22)">ONLY FOR KYC</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function StudioTileVisual() {
  return (
    <div className="flex h-full items-center justify-center gap-4 px-6 py-7" aria-hidden="true">
      <LayoutThumb paper={{ size: 'A4' }} layout={{ mode: 'collage', collage: 'mosaic', gapMm: 4, marginMm: 10 }} style={{}} tone="accent" className="h-44 w-auto shadow-paper" />
      <LayoutThumb paper={{ size: 'A4' }} layout={{ mode: 'grid', rows: 3, columns: 2, gapMm: 8, marginMm: 12 }} style={{ frame: 'polaroid', captions: 'custom', captionSizeMm: 4 }} className="hidden h-44 w-auto shadow-paper sm:block" />
    </div>
  );
}

const TOOL_TILES = {
  passport: {
    visual: PassportTileVisual,
    points: [`${PASSPORT_PRESETS.length} document sizes across ${COUNTRY_COUNT} countries`, 'Face found and framed to the rules automatically', 'White or blue background, on your device'],
  },
  'form-photo': {
    visual: FormTileVisual,
    points: ['SSC, IBPS, UPSC, NEET and PAN presets', 'Fits the exact pixels and KB range', 'Cleans up phone photos of signatures'],
  },
  'id-copy': {
    visual: IdTileVisual,
    points: ['Straightens photos taken at an angle', 'Prints at true card size on A4', 'Adds a purpose watermark to stop misuse'],
  },
  studio: {
    visual: StudioTileVisual,
    points: ['Grids, exact sizes and collages', 'Frames, captions, borders and cut marks', 'PDF, JPG or PNG up to 600 DPI'],
  },
};

function ToolTiles() {
  return (
    <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {TOOLS.map((tool, index) => {
        const tile = TOOL_TILES[tool.key];
        const Visual = tile.visual;
        const Icon = TOOL_ICONS[tool.key];

        return (
          <Link
            key={tool.key}
            to={tool.to}
            className={cx(
              'group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-[border-color,box-shadow] hover:border-ink-faint/40 hover:shadow-pop',
              index === 0 && 'md:col-span-2 md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:col-span-3',
              index === TOOLS.length - 1 && 'md:col-span-2 lg:col-span-1',
            )}
          >
            <div className={cx('min-h-[13rem] bg-desk', index === 0 && 'md:order-2 md:min-h-full')}>
              <Visual />
            </div>
            <div className={cx('flex flex-1 flex-col p-6', index === 0 && 'md:justify-center md:p-10')}>
              <span className="flex items-center gap-2 text-accent">
                <Icon size={18} />
              </span>
              <h3 className={cx('mt-3 font-semibold tracking-[-0.02em] text-ink', index === 0 ? 'text-[1.5rem]' : 'text-[1.15rem]')} style={{ fontStretch: '92%' }}>
                {tool.label}
              </h3>
              <p className="mt-1.5 text-[14px] leading-6 text-ink-soft">{tool.description}</p>
              <ul className="mt-4 space-y-1.5">
                {tile.points.map((point) => (
                  <li key={point} className="flex gap-2 text-[13px] text-ink">
                    <CheckIcon size={15} className="mt-0.5 text-ok" />
                    {point}
                  </li>
                ))}
              </ul>
              <span className="mt-5 text-[14px] font-semibold text-accent group-hover:underline">Open {tool.short.toLowerCase()}</span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

function SpecTables() {
  return (
    <div className="mt-10 grid gap-8 lg:grid-cols-2">
      <div>
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink"><IdCardIcon size={17} className="text-accent" />Passport and visa photos</h3>
        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-raised text-xs text-ink-soft">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">Country</th>
                <th scope="col" className="px-4 py-2 font-medium">Document</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Size</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {PASSPORT_PRESETS.map((preset) => (
                <tr key={preset.key}>
                  <td className="px-4 py-2 font-medium text-ink">{preset.country}</td>
                  <td className="px-4 py-2 text-ink-soft">{preset.label.replace(/, 2 × 2 in$/, '')}</td>
                  <td className="num whitespace-nowrap px-4 py-2 text-right text-ink-soft">{formatMm(preset.widthMm)} {'×'} {formatMm(preset.heightMm)} mm</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink"><SignatureIcon size={17} className="text-accent" />Online application forms</h3>
        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-raised text-xs text-ink-soft">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">Form</th>
                <th scope="col" className="px-4 py-2 font-medium">Photo</th>
                <th scope="col" className="px-4 py-2 font-medium">Signature</th>
              </tr>
            </thead>
            <tbody className="num divide-y divide-line">
              {FORM_PRESETS.filter((preset) => preset.key !== 'custom').map((preset) => (
                <tr key={preset.key}>
                  <td className="px-4 py-2 font-medium text-ink">{preset.label}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-ink-soft">{preset.items.photo.widthPx}{'×'}{preset.items.photo.heightPx}, {preset.items.photo.minKB}–{preset.items.photo.maxKB} KB</td>
                  <td className="whitespace-nowrap px-4 py-2 text-ink-soft">{preset.items.signature.minKB}–{preset.items.signature.maxKB} KB</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[13px] leading-5 text-ink-faint">
          These are the commonly published values. Notices change, so every number stays editable in the tool.
        </p>
      </div>
    </div>
  );
}

const STEPS = [
  { title: 'Add a portrait', text: 'Any front-facing photo from your phone or camera, including iPhone HEIC.' },
  { title: 'Let it frame and check', text: 'Your face is found, straightened and sized to the rules, then checked for head size, background, lighting and sharpness.' },
  { title: 'Print or download', text: 'Get a sheet of copies on 4 × 6 in or A4 with cut lines, or a single file for online applications.' },
];

const FAQS = [
  {
    q: 'Is Snapsheet free?',
    a: 'Yes. There is no account, no watermark on your photos and nothing to pay.',
  },
  {
    q: 'Are my photos uploaded anywhere?',
    a: 'No. Photos are opened, edited and exported inside your browser. The only download is the background-removal model, about 16 MB, fetched once from Google’s model storage the first time you use it. Your photos never go with it.',
  },
  {
    q: 'Will my passport photo be accepted?',
    a: 'Snapsheet sizes and frames photos to each document’s published rules and checks head size, position, tilt, background, lighting and sharpness. Requirements change and the issuing office makes the final call, so check its latest rules before you print.',
  },
  {
    q: 'How do I print at the right size?',
    a: 'Download the PDF and print it at 100% or Actual size, not Fit to page. For photo paper, choose 4 × 6 in as the paper size in the print dialog.',
  },
  {
    q: 'The form says my file is too small. What do I do?',
    a: 'Many portals set a minimum file size. Form uploads pads small files up to the minimum without changing the picture, so they pass the check. Set the exact range from your notice before downloading.',
  },
  {
    q: 'Does it work on phones?',
    a: 'Yes. It runs in current mobile browsers, can take photos with the camera, opens iPhone HEIC photos and can be installed from the browser menu to work offline.',
  },
];

const FACTS = [
  { icon: <ShieldIcon size={20} />, title: 'Nothing gets uploaded', text: 'Opening, editing, background removal and export all happen on your device. ID card copies aren’t even saved.' },
  { icon: <RulerIcon size={20} />, title: 'Measured, not guessed', text: 'Layouts are in millimetres and files carry their print resolution, so labs and printers produce the right size.' },
  { icon: <WifiOffIcon size={20} />, title: 'Works offline', text: 'Install Snapsheet from your browser menu and keep using it without a connection.' },
];

function Faq() {
  return (
    <div className="mt-8 divide-y divide-line border-y border-line">
      {FAQS.map((item) => (
        <details key={item.q} className="group py-1">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[15px] font-medium text-ink [&::-webkit-details-marker]:hidden">
            {item.q}
            <ChevronDownIcon size={18} className="shrink-0 text-ink-faint transition-transform group-open:rotate-180" />
          </summary>
          <p className="max-w-2xl pb-5 text-[14px] leading-6 text-ink-soft">{item.a}</p>
        </details>
      ))}
    </div>
  );
}

function SectionHeading({ id, title, text, action }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h2 id={id} className="text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[2rem]" style={{ fontStretch: '90%' }}>
          {title}
        </h2>
        {text && <p className="mt-2 text-[15px] leading-6 text-ink-soft">{text}</p>}
      </div>
      {action}
    </div>
  );
}

export default function Home() {
  return (
    <div className="min-h-dvh bg-desk">
      <SiteNav />

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16 lg:pb-24 lg:pt-14">
          <div className="max-w-xl">
            <h1 className="text-balance text-[2.6rem] font-semibold leading-[1.02] tracking-[-0.035em] text-ink sm:text-[3.5rem]" style={{ fontStretch: '88%' }}>
              Every photo, sized for where it’s going.
            </h1>
            <p className="mt-5 max-w-[35rem] text-[17px] leading-7 text-ink-soft">
              Passport and visa photos for {COUNTRY_COUNT} countries, exam photos and signatures fitted to the exact KB, ID card copies at true size, and print sheets up to 600 DPI. It all runs in your browser, so your photos never leave your device.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button variant="primary" size="lg" onClick={() => navigate('/passport')}>
                <IdCardIcon size={18} />
                Make passport photos
              </Button>
              <Button variant="secondary" size="lg" onClick={() => navigate('/form-photo')}>
                <SignatureIcon size={18} />
                Resize for a form
              </Button>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ink-soft">
              {['Free, no sign-up', 'No uploads', 'Works offline'].map((item) => (
                <li key={item} className="flex items-center gap-1.5"><CheckIcon size={14} className="text-ok" />{item}</li>
              ))}
            </ul>
            <ContinueCard />
          </div>
          <HeroVisual />
        </section>

        <section aria-labelledby="tools-heading" id="tools" className="border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
            <SectionHeading
              id="tools-heading"
              title="One place for every photo you print or submit"
              text="Four focused tools that share the same exact-size engine, so what you see is what prints or uploads."
            />
            <ToolTiles />
          </div>
        </section>

        <section aria-labelledby="how-heading" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
            <SectionHeading id="how-heading" title="Passport photos in three steps" text="No studio visit, no cropping by hand." />
            <ol className="mt-10 grid gap-8 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="border-t-2 border-ink pt-5">
                  <span className="num text-[13px] font-semibold text-accent">Step {index + 1}</span>
                  <h3 className="mt-2 text-[17px] font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1.5 text-[14px] leading-6 text-ink-soft">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="specs-heading" className="border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
            <SectionHeading id="specs-heading" title="Sizes and limits built in" text="Pick a document or form and the size, framing and file limits are set for you." />
            <SpecTables />
          </div>
        </section>

        <section aria-labelledby="layouts-heading" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
            <SectionHeading
              id="layouts-heading"
              title="Print layouts"
              text="Start the print studio from a layout. Your photos stay put if you switch later."
              action={<Link to="/studio" className="text-[14px] font-medium text-accent hover:underline">Start with a blank sheet</Link>}
            />
            <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
              {TEMPLATES.map((template) => (
                <li key={template.key}>
                  <Link to={template.route ?? `/studio?template=${template.key}`} className="group block rounded-xl focus-visible:outline-offset-4">
                    <span className="flex aspect-[4/3] items-center justify-center rounded-xl bg-surface p-5 ring-1 ring-line transition-colors group-hover:bg-raised">
                      <LayoutThumb
                        paper={template.paper}
                        layout={template.layout}
                        style={template.style}
                        className="h-full max-h-full w-auto max-w-full drop-shadow-[0_2px_6px_rgb(15_17_22/0.14)] transition-transform duration-300 group-hover:-translate-y-0.5"
                      />
                    </span>
                    <span className="mt-3 block text-[14px] font-semibold text-ink">{template.label}</span>
                    <span className="mt-0.5 block text-[13px] leading-5 text-ink-soft">{template.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="privacy-heading" className="border-t border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:py-20">
            <SectionHeading
              id="privacy-heading"
              title="Your photos stay with you"
              text="Passport photos and ID cards are personal. Snapsheet is built so they never have to leave your device."
            />
            <div className="grid gap-6 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {FACTS.map((fact) => (
                <div key={fact.title}>
                  <span className="text-accent">{fact.icon}</span>
                  <h3 className="mt-3 text-[15px] font-semibold text-ink">{fact.title}</h3>
                  <p className="mt-1.5 text-[14px] leading-6 text-ink-soft">{fact.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="faq-heading" className="border-t border-line">
          <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:py-20">
            <SectionHeading id="faq-heading" title="Questions" />
            <Faq />
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))] sm:px-6">
          <div>
            <Logo />
            <p className="mt-3 max-w-xs text-[13px] leading-5 text-ink-soft">Passport photos, form uploads, ID card copies and print sheets, made on your device.</p>
          </div>
          <div>
            <h2 className="text-[13px] font-semibold text-ink">Tools</h2>
            <ul className="mt-3 space-y-2 text-[13px]">
              {TOOLS.map((tool) => (
                <li key={tool.key}><Link to={tool.to} className="text-ink-soft hover:text-ink">{tool.short}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-[13px] font-semibold text-ink">Project</h2>
            <ul className="mt-3 space-y-2 text-[13px]">
              <li><a href="https://github.com/kritxnshu/SnapSheet" target="_blank" rel="noreferrer" className="text-ink-soft hover:text-ink">Source on GitHub</a></li>
              <li><a href="#faq-heading" className="text-ink-soft hover:text-ink">Questions</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line">
          <p className="mx-auto max-w-6xl px-4 py-5 text-[13px] text-ink-faint sm:px-6">Made with {'♥'} by Kritanshu</p>
        </div>
      </footer>
    </div>
  );
}
