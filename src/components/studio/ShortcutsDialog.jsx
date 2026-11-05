import { MOD } from '../../lib/platform';
import { Kbd } from '../ui/controls';
import { Dialog } from '../ui/Dialog';

const GROUPS = [
  {
    title: 'Sheet',
    items: [
      ['Undo', [`${MOD}Z`]],
      ['Redo', [`${MOD}⇧Z`]],
      ['Select every photo', [`${MOD}A`]],
      ['Previous or next page', ['[', ']']],
      ['Export', [`${MOD}E`]],
      ['Print', [`${MOD}P`]],
      ['Show shortcuts', ['?']],
    ],
  },
  {
    title: 'Selected photos',
    items: [
      ['Reposition inside frame', ['Enter']],
      ['Nudge inside its frame', ['←', '↑', '→', '↓']],
      ['Zoom in or out', ['+', '−']],
      ['Rotate right or left', ['R', '⇧R']],
      ['Flip horizontally or vertically', ['H', 'V']],
      ['Add a copy', [`${MOD}D`]],
      ['Remove', ['⌫']],
      ['Deselect or stop repositioning', ['Esc']],
    ],
  },
];

export function ShortcutsDialog({ open, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts" width="max-w-xl">
      <div className="grid gap-6 sm:grid-cols-2">
        {GROUPS.map((group) => (
          <section key={group.title}>
            <h3 className="mb-2 text-[13px] font-semibold text-ink">{group.title}</h3>
            <dl className="space-y-2">
              {group.items.map(([label, keys]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-[13px] text-ink-soft">{label}</dt>
                  <dd className="flex shrink-0 gap-1">
                    {keys.map((key) => <Kbd key={key}>{key}</Kbd>)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
