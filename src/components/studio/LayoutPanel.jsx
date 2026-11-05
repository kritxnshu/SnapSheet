import { COLLAGES } from '../../lib/collages';
import { GAP_MAX_MM, GRID_MAX, MARGIN_MAX_MM, PHOTO_SIZES } from '../../lib/layout';
import { CUSTOM_PAPER, MAX_PAPER_MM, MIN_PAPER_MM, PAPER_GROUPS, PAPER_SIZES } from '../../lib/paper';
import { formatMm, formatSize } from '../../lib/units';
import { LayoutThumb } from '../LayoutThumb';
import { cx, Field, NumberInput, Segmented, Select, Stepper } from '../ui/controls';
import { AlertIcon } from '../ui/icons';

const PortraitGlyph = () => <span aria-hidden="true" className="inline-block h-3.5 w-2.5 rounded-[2px] border-[1.5px] border-current" />;
const LandscapeGlyph = () => <span aria-hidden="true" className="inline-block h-2.5 w-3.5 rounded-[2px] border-[1.5px] border-current" />;

export function Section({ title, children, className }) {
  return (
    <section className={cx('space-y-3 border-b border-line px-4 py-4 last:border-b-0', className)}>
      {title && <h3 className="text-[13px] font-semibold text-ink">{title}</h3>}
      {children}
    </section>
  );
}

export function LayoutPanel({ doc, sheet, onChange }) {
  const { paper, layout } = doc;
  const setPaper = (patch) => onChange((current) => ({ ...current, paper: { ...current.paper, ...patch } }));
  const setLayout = (patch) => onChange((current) => ({ ...current, layout: { ...current.layout, ...patch } }));
  const photoKey = PHOTO_SIZES.some((size) => size.key === layout.photo?.key) ? layout.photo.key : 'custom';
  const firstSlot = sheet.slots[0];

  return (
    <div>
      <Section title="Paper">
        <Select label="Paper size" value={paper.size} onChange={(size) => setPaper({ size })}>
          {PAPER_GROUPS.map((group) => (
            <optgroup key={group} label={group}>
              {Object.entries(PAPER_SIZES)
                .filter(([, option]) => option.group === group)
                .map(([key, option]) => (
                  <option key={key} value={key}>{option.label}</option>
                ))}
            </optgroup>
          ))}
        </Select>

        {paper.size === CUSTOM_PAPER && (
          <div className="grid grid-cols-2 gap-2">
            <NumberInput
              label="W"
              suffix="mm"
              min={MIN_PAPER_MM}
              max={MAX_PAPER_MM}
              value={paper.custom.widthMm}
              onChange={(widthMm) => setPaper({ custom: { ...paper.custom, widthMm } })}
            />
            <NumberInput
              label="H"
              suffix="mm"
              min={MIN_PAPER_MM}
              max={MAX_PAPER_MM}
              value={paper.custom.heightMm}
              onChange={(heightMm) => setPaper({ custom: { ...paper.custom, heightMm } })}
            />
          </div>
        )}

        <Segmented
          label="Orientation"
          value={paper.orientation}
          onChange={(orientation) => setPaper({ orientation })}
          options={[
            { value: 'portrait', label: 'Portrait', icon: <PortraitGlyph /> },
            { value: 'landscape', label: 'Landscape', icon: <LandscapeGlyph /> },
          ]}
        />
      </Section>

      <Section title="Arrangement">
        <Segmented
          label="Arrangement"
          value={layout.mode}
          onChange={(mode) => setLayout({ mode })}
          options={[
            { value: 'grid', label: 'Grid', title: 'Rows and columns that fill the page' },
            { value: 'size', label: 'Exact size', title: 'Photos at a fixed print size' },
            { value: 'collage', label: 'Collage', title: 'Mixed photo sizes' },
          ]}
        />

        {layout.mode === 'grid' && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Rows">
              <Stepper label="rows" value={layout.rows} min={1} max={GRID_MAX} onChange={(rows) => setLayout({ rows })} />
            </Field>
            <Field label="Columns">
              <Stepper label="columns" value={layout.columns} min={1} max={GRID_MAX} onChange={(columns) => setLayout({ columns })} />
            </Field>
          </div>
        )}

        {layout.mode === 'size' && (
          <div className="space-y-2">
            <Select
              label="Photo size"
              value={photoKey}
              onChange={(key) => {
                const preset = PHOTO_SIZES.find((size) => size.key === key);
                setLayout({ photo: preset ? { key, widthMm: preset.widthMm, heightMm: preset.heightMm } : { ...layout.photo, key: 'custom' } });
              }}
            >
              {PHOTO_SIZES.map((size) => (
                <option key={size.key} value={size.key}>
                  {size.label}, {formatSize(size.widthMm, size.heightMm)}
                </option>
              ))}
              <option value="custom">Custom size</option>
            </Select>
            <div className="grid grid-cols-2 gap-2">
              <NumberInput
                label="W"
                suffix="mm"
                min={5}
                max={MAX_PAPER_MM}
                value={layout.photo.widthMm}
                onChange={(widthMm) => setLayout({ photo: { ...layout.photo, key: 'custom', widthMm } })}
              />
              <NumberInput
                label="H"
                suffix="mm"
                min={5}
                max={MAX_PAPER_MM}
                value={layout.photo.heightMm}
                onChange={(heightMm) => setLayout({ photo: { ...layout.photo, key: 'custom', heightMm } })}
              />
            </div>
            {sheet.error ? (
              <p className="flex gap-2 rounded-lg bg-danger/10 px-3 py-2 text-xs leading-5 text-danger">
                <AlertIcon size={15} className="mt-0.5" />
                This size is bigger than the printable area. Use smaller margins, larger paper or turn the page.
              </p>
            ) : (
              <p className="num text-xs text-ink-soft">
                {sheet.perPage} fit on each page, {sheet.fit.columns} across and {sheet.fit.rows} down.
              </p>
            )}
          </div>
        )}

        {layout.mode === 'collage' && (
          <div role="radiogroup" aria-label="Collage layout" className="grid grid-cols-3 gap-2">
            {COLLAGES.map((collage) => {
              const selected = layout.collage === collage.key;

              return (
                <button
                  key={collage.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  title={collage.label}
                  onClick={() => setLayout({ collage: collage.key })}
                  className={cx(
                    'rounded-lg p-1.5 transition-colors',
                    selected ? 'bg-accent-wash ring-2 ring-accent' : 'bg-raised ring-1 ring-line hover:ring-ink-faint/60',
                  )}
                >
                  <LayoutThumb
                    paper={paper}
                    layout={{ mode: 'collage', collage: collage.key, gapMm: 6, marginMm: 8 }}
                    tone={selected ? 'accent' : 'neutral'}
                    className="mx-auto block aspect-square w-full"
                  />
                  <span className="sr-only">{collage.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="Spacing">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Margin">
            <NumberInput suffix="mm" min={0} max={MARGIN_MAX_MM} step={0.5} value={layout.marginMm} onChange={(marginMm) => setLayout({ marginMm })} />
          </Field>
          <Field label="Gap">
            <NumberInput suffix="mm" min={0} max={GAP_MAX_MM} step={0.5} value={layout.gapMm} onChange={(gapMm) => setLayout({ gapMm })} />
          </Field>
        </div>
        {layout.marginMm < 4 && (
          <p className="text-xs leading-5 text-ink-faint">
            Most home printers leave the outer 3 to 5 mm blank. Keep a margin unless you print borderless.
          </p>
        )}
        {layout.mode !== 'size' && firstSlot && (
          <p className="num text-xs text-ink-soft">
            {layout.mode === 'grid' ? 'Each photo prints at' : 'First photo prints at'} {formatMm(firstSlot.photo.w)} {'×'} {formatMm(firstSlot.photo.h)} mm.
          </p>
        )}
      </Section>
    </div>
  );
}
