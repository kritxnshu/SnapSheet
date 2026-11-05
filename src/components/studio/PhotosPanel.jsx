import { useRef, useState } from 'react';
import { getAsset } from '../../lib/assets';
import { getGroups } from '../../lib/doc';
import { MOD } from '../../lib/platform';
import { Button, cx, MenuItem, Popover } from '../ui/controls';
import { CloseIcon, MoreIcon, ShuffleIcon, SortIcon, TrashIcon, UploadIcon } from '../ui/icons';

export function PhotosPanel({ doc, selection, pageCount, importing, onAddPhotos, onSelectGroup, onRemoveGroup, onSort, onSelectAll, onRemoveAll }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const groups = getGroups(doc.images);
  const selectedSet = new Set(selection);
  const runAndClose = (action) => () => {
    setMenuOpen(false);
    action();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 px-4 pb-3 pt-4">
        <Button variant="primary" className="w-full" onClick={onAddPhotos} disabled={Boolean(importing)}>
          <UploadIcon size={16} />
          Add photos
        </Button>

        {importing ? (
          <div className="space-y-1.5" role="status">
            <div className="flex justify-between text-xs text-ink-soft">
              <span>Adding photos</span>
              <span className="num">{Math.min(importing.done + 1, importing.total)} of {importing.total}</span>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(importing.done / Math.max(1, importing.total)) * 100}%` }} />
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <p className="num text-[13px] text-ink-soft">
              {doc.images.length === 0
                ? 'No photos yet'
                : `${doc.images.length} ${doc.images.length === 1 ? 'photo' : 'photos'} on ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`}
            </p>
            {doc.images.length > 0 && (
              <div className="relative">
                <button
                  ref={menuButtonRef}
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label="Arrange photos"
                  onClick={() => setMenuOpen((open) => !open)}
                  className="-mr-1.5 flex h-8 items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-ink-soft hover:bg-raised hover:text-ink"
                >
                  Arrange
                  <MoreIcon size={16} />
                </button>
                <Popover open={menuOpen} onClose={() => setMenuOpen(false)} anchorRef={menuButtonRef} align="end">
                  <MenuItem icon={<SortIcon size={16} />} onClick={runAndClose(() => onSort('name'))}>Sort by file name</MenuItem>
                  <MenuItem icon={<SortIcon size={16} />} onClick={runAndClose(() => onSort('date'))}>Sort by file date</MenuItem>
                  <MenuItem icon={<SortIcon size={16} className="rotate-180" />} onClick={runAndClose(() => onSort('reverse'))}>Reverse order</MenuItem>
                  <MenuItem icon={<ShuffleIcon size={16} />} onClick={runAndClose(() => onSort('shuffle'))}>Shuffle</MenuItem>
                  <div className="my-1 h-px bg-line" />
                  <MenuItem icon={<span className="block h-4 w-4 rounded border-[1.5px] border-current" />} onClick={runAndClose(onSelectAll)} hint={`${MOD}A`}>Select every photo</MenuItem>
                  <MenuItem icon={<TrashIcon size={16} />} onClick={runAndClose(onRemoveAll)}>Remove all photos</MenuItem>
                </Popover>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {groups.length === 0 ? (
          <button
            type="button"
            onClick={onAddPhotos}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line px-4 py-10 text-center text-[13px] text-ink-faint transition-colors hover:border-ink-faint hover:text-ink-soft"
          >
            <span className="grid grid-cols-2 gap-1 opacity-60" aria-hidden="true">
              {[0, 1, 2, 3].map((cell) => <span key={cell} className="h-4 w-4 rounded-[3px] bg-current opacity-40" />)}
            </span>
            Your photos will appear here
          </button>
        ) : (
          <ul className="grid grid-cols-3 gap-2">
            {groups.map(({ group, first, count, ids }) => {
              const asset = getAsset(first.assetId);
              const selected = ids.some((id) => selectedSet.has(id));

              return (
                <li key={group} className="group relative">
                  <button
                    type="button"
                    onClick={(event) => onSelectGroup(first.id, { additive: event.shiftKey || event.metaKey || event.ctrlKey })}
                    aria-pressed={selected}
                    aria-label={`${first.name}${count > 1 ? `, ${count} copies` : ''}`}
                    title={first.name}
                    className={cx(
                      'relative block aspect-square w-full overflow-hidden rounded-lg bg-raised ring-offset-2 ring-offset-surface transition-shadow',
                      selected ? 'ring-2 ring-accent' : 'ring-1 ring-line hover:ring-ink-faint/60',
                    )}
                  >
                    {asset?.thumbUrl ? (
                      <img src={asset.thumbUrl} alt="" draggable={false} className="h-full w-full object-cover" />
                    ) : (
                      <span className="block h-full w-full animate-pulse bg-line" />
                    )}
                    {count > 1 && (
                      <span className="num absolute bottom-1 left-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur">
                        {'×'}{count}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${first.name}`}
                    onClick={() => onRemoveGroup(first.id)}
                    className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-ink-soft opacity-0 shadow-sm transition-opacity hover:text-danger focus-visible:opacity-100 group-hover:opacity-100 max-lg:opacity-100"
                  >
                    <CloseIcon size={12} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
