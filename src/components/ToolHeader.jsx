import { useRef, useState } from 'react';
import { Link, navigate } from '../lib/router';
import { useTheme } from '../lib/theme';
import { TOOLS } from '../lib/tools';
import { cx, IconButton, Popover } from './ui/controls';
import { CardsIcon, ChevronDownIcon, IdCardIcon, LayoutIcon, MoonIcon, SignatureIcon, SunIcon } from './ui/icons';
import { LogoMark } from './ui/Logo';

export const TOOL_ICONS = {
  passport: IdCardIcon,
  'form-photo': SignatureIcon,
  'id-copy': CardsIcon,
  studio: LayoutIcon,
};

// Header for the single-purpose tools, with a switcher to the others.
export function ToolHeader({ current, actions }) {
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const tool = TOOLS.find((item) => item.key === current);

  return (
    <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-line bg-surface px-2 sm:px-3">
      <Link to="/" className="flex h-9 items-center gap-2 rounded-lg px-2 hover:bg-raised" aria-label="Snapsheet home">
        <LogoMark size={20} />
        <span className="hidden text-[15px] font-semibold tracking-[-0.02em] text-ink md:inline" style={{ fontStretch: '92%' }}>Snapsheet</span>
      </Link>
      <span className="h-5 w-px bg-line" aria-hidden="true" />
      <div className="relative min-w-0">
        <button
          ref={buttonRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="flex h-9 min-w-0 items-center gap-1.5 rounded-lg px-2.5 text-[14px] font-semibold text-ink hover:bg-raised"
        >
          <span className="truncate">{tool?.short ?? 'Tools'}</span>
          <ChevronDownIcon size={15} className="text-ink-faint" />
        </button>
        <Popover open={open} onClose={() => setOpen(false)} anchorRef={buttonRef} className="w-[19rem] p-1.5">
          {TOOLS.map((item) => {
            const Icon = TOOL_ICONS[item.key];
            const active = item.key === current;

            return (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  navigate(item.to);
                }}
                className={cx('flex w-full gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors', active ? 'bg-accent-wash' : 'hover:bg-raised')}
              >
                <Icon size={18} className={cx('mt-0.5', active ? 'text-accent' : 'text-ink-soft')} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-ink">{item.label}</span>
                  <span className="block text-xs leading-5 text-ink-soft">{item.description}</span>
                </span>
              </button>
            );
          })}
        </Popover>
      </div>
      <div className="ml-auto flex items-center gap-1">
        {actions}
        <IconButton label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} onClick={toggleTheme}>
          {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
        </IconButton>
      </div>
    </header>
  );
}
