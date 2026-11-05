import { useEffect, useState } from 'react';
import { MOD } from '../../lib/platform';
import { Link } from '../../lib/router';
import { Button, IconButton } from '../ui/controls';
import { DownloadIcon, KeyboardIcon, MoonIcon, PrinterIcon, RedoIcon, SunIcon, UndoIcon } from '../ui/icons';
import { LogoMark } from '../ui/Logo';

const SAVE_LABELS = {
  saving: 'Saving',
  saved: 'Saved on this device',
  error: 'Not saved: browser storage is off',
};

function NameField({ value, onChange }) {
  const [draft, setDraft] = useState(value);

  useEffect(() => setDraft(value), [value]);

  const commit = () => {
    const next = draft.trim() || 'Untitled sheet';
    setDraft(next);

    if (next !== value) {
      onChange(next);
    }
  };

  return (
    <input
      aria-label="Sheet name"
      value={draft}
      maxLength={60}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          setDraft(value);
          event.currentTarget.blur();
        }
      }}
      className="h-8 min-w-0 max-w-[16rem] flex-1 truncate rounded-md bg-transparent px-2 text-[14px] font-medium text-ink outline-none transition-colors hover:bg-raised focus:bg-raised focus:ring-1 focus:ring-accent"
    />
  );
}

export function TopBar({ name, onRename, saveState, canUndo, canRedo, onUndo, onRedo, theme, onToggleTheme, onShowShortcuts, onPrint, onExport, printing, disabled }) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 sm:px-3">
      <Link to="/" className="flex h-9 shrink-0 items-center gap-2 rounded-lg px-2 hover:bg-raised" aria-label="Snapsheet home">
        <LogoMark size={20} />
        <span className="hidden text-[15px] font-semibold tracking-[-0.02em] text-ink md:inline" style={{ fontStretch: '92%' }}>Snapsheet</span>
      </Link>
      <span className="hidden h-5 w-px bg-line sm:block" aria-hidden="true" />
      <NameField value={name} onChange={onRename} />
      {SAVE_LABELS[saveState] && (
        <span className={`hidden whitespace-nowrap text-xs xl:inline ${saveState === 'error' ? 'text-warn' : 'text-ink-faint'}`}>
          {SAVE_LABELS[saveState]}
        </span>
      )}

      <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
        <IconButton label={`Undo (${MOD}Z)`} onClick={onUndo} disabled={!canUndo}><UndoIcon size={17} /></IconButton>
        <IconButton label={`Redo (${MOD}⇧Z)`} onClick={onRedo} disabled={!canRedo}><RedoIcon size={17} /></IconButton>
        <span className="mx-1 hidden h-5 w-px bg-line sm:block" aria-hidden="true" />
        <IconButton label="Keyboard shortcuts (?)" onClick={onShowShortcuts} className="hidden md:inline-flex"><KeyboardIcon size={17} /></IconButton>
        <IconButton label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} onClick={onToggleTheme}>
          {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
        </IconButton>
        <Button variant="secondary" onClick={onPrint} disabled={disabled || printing} className="ml-1 max-sm:w-9 max-sm:px-0" aria-label="Print">
          <PrinterIcon size={16} />
          <span className="max-sm:hidden">{printing ? 'Preparing' : 'Print'}</span>
        </Button>
        <Button variant="primary" onClick={onExport} disabled={disabled} className="ml-1">
          <DownloadIcon size={16} />
          Export
        </Button>
      </div>
    </header>
  );
}
