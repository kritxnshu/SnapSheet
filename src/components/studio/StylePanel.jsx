import { Field, NumberInput, Segmented, Swatches } from '../ui/controls';
import { Section } from './LayoutPanel';

const BORDER_COLORS = [
  { value: '#ffffff', label: 'White' },
  { value: '#1f2025', label: 'Black' },
  { value: '#c9b99a', label: 'Sand' },
  { value: '#8a96a8', label: 'Slate' },
];

const PAGE_COLORS = [
  { value: '#ffffff', label: 'White' },
  { value: '#f4f1ea', label: 'Ivory' },
  { value: '#e9ebef', label: 'Mist' },
  { value: '#1f2025', label: 'Black' },
  { value: '#26324a', label: 'Navy' },
];

export function StylePanel({ doc, onChange, onCommit }) {
  const { style } = doc;
  const setStyle = (patch) => onChange((current) => ({ ...current, style: { ...current.style, ...patch } }));

  return (
    <div>
      <Section title="Photos">
        <Field label="Fit" hint={style.fit === 'contain' ? 'The whole photo shows, with space around it if the shape differs.' : 'Photos fill their frame; edges may be trimmed. Double-click a photo to reposition it.'}>
          <Segmented
            label="Photo fit"
            value={style.fit}
            onChange={(fit) => setStyle({ fit })}
            options={[
              { value: 'cover', label: 'Fill frame' },
              { value: 'contain', label: 'Whole photo' },
            ]}
          />
        </Field>

        <Field label="Frame">
          <Segmented
            label="Frame"
            value={style.frame}
            onChange={(frame) => setStyle({ frame })}
            options={[
              { value: 'none', label: 'None' },
              { value: 'polaroid', label: 'Instant print' },
            ]}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Border">
            <NumberInput suffix="mm" min={0} max={15} step={0.5} value={style.borderMm} onChange={(borderMm) => setStyle({ borderMm })} />
          </Field>
          <Field label="Corners">
            <NumberInput suffix="mm" min={0} max={40} step={0.5} value={style.radiusMm} onChange={(radiusMm) => setStyle({ radiusMm })} />
          </Field>
        </div>

        {style.borderMm > 0 && (
          <Field label="Border colour">
            <Swatches label="Border colour" colors={BORDER_COLORS} value={style.borderColor} onChange={(borderColor) => setStyle({ borderColor })} />
          </Field>
        )}
      </Section>

      <Section title="Page">
        <Field label="Background">
          <Swatches label="Page background" colors={PAGE_COLORS} value={style.background} onChange={(background) => setStyle({ background })} />
        </Field>
      </Section>

      <Section title="Captions">
        <Segmented
          label="Captions"
          value={style.captions}
          onChange={(captions) => setStyle({ captions })}
          options={[
            { value: 'off', label: 'Off' },
            { value: 'custom', label: 'Your text' },
            { value: 'filename', label: 'File name' },
          ]}
        />
        {style.captions !== 'off' && (
          <>
            {style.frame !== 'polaroid' && (
              <Field label="Position">
                <Segmented
                  label="Caption position"
                  value={style.captionPosition ?? 'below'}
                  onChange={(captionPosition) => setStyle({ captionPosition })}
                  options={[
                    { value: 'below', label: 'Below photo' },
                    { value: 'inside', label: 'On the photo' },
                  ]}
                />
              </Field>
            )}
            <Field label="Text size">
              <NumberInput suffix="mm" min={1.5} max={12} step={0.2} value={style.captionSizeMm} onChange={(captionSizeMm) => setStyle({ captionSizeMm })} />
            </Field>
            {style.captions === 'custom' && (
              <p className="text-xs leading-5 text-ink-faint">Select a photo to type its caption. Copies share the same caption.</p>
            )}
          </>
        )}
      </Section>

      <Section title="Watermark">
        <input
          className="field"
          aria-label="Watermark text"
          placeholder="e.g. Proof copy, or your name"
          value={style.watermark ?? ''}
          maxLength={60}
          onChange={(event) => onChange((current) => ({ ...current, style: { ...current.style, watermark: event.target.value } }), { transient: true })}
          onBlur={onCommit}
        />
        <p className="text-xs leading-5 text-ink-faint">Repeated across every photo. Leave empty for none.</p>
      </Section>

      <Section title="Cutting guides">
        <Segmented
          label="Cutting guides"
          value={style.cutGuides}
          onChange={(cutGuides) => setStyle({ cutGuides })}
          options={[
            { value: 'none', label: 'None' },
            { value: 'marks', label: 'Marks', title: 'Corner marks in the margin' },
            { value: 'lines', label: 'Lines', title: 'Lines around every photo' },
          ]}
        />
        <p className="text-xs leading-5 text-ink-faint">
          {style.cutGuides === 'marks' && 'Short marks in the margin show where to trim. They need a margin to print in.'}
          {style.cutGuides === 'lines' && 'Thin grey lines trace every photo. Handy when photos touch, like passport sheets.'}
          {style.cutGuides === 'none' && 'Add guides if you plan to trim the prints by hand.'}
        </p>
      </Section>
    </div>
  );
}
