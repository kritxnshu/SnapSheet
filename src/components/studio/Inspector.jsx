import { useEffect, useState } from 'react';
import { createCanvas, getAsset } from '../../lib/assets';
import { getGroupMembers } from '../../lib/doc';
import { applyEffectToCanvas, FILTER_PRESETS, getEffectParams } from '../../lib/filters';
import { getPlacement, getQuality, isLowQuality, ZOOM_MAX, ZOOM_MIN } from '../../lib/layout';
import { MOD } from '../../lib/platform';
import { toSignedDegrees } from '../../lib/units';
import { Button, cx, Field, IconButton, Kbd, Slider, Stepper } from '../ui/controls';
import {
  CheckIcon,
  CopyIcon,
  FlipHIcon,
  FlipVIcon,
  KeyboardIcon,
  MoveIcon,
  RotateCcwIcon,
  RotateCwIcon,
  TrashIcon,
  UnlinkIcon,
  WandIcon,
} from '../ui/icons';
import { Section } from './LayoutPanel';

const QUALITY_TONE = {
  great: 'text-ok',
  good: 'text-ok',
  soft: 'text-warn',
  poor: 'text-danger',
};

const percent = (value) => `${Math.round(value * 100)}%`;
const signedHundred = (value) => {
  const rounded = Math.round(value * 100);
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
};

export const getImageDpi = (doc, sheet, image) => {
  const index = doc.images.indexOf(image);

  if (index < 0 || sheet.perPage <= 0) {
    return null;
  }

  const slot = sheet.slots[index % sheet.perPage];
  return slot ? getPlacement(image, slot.photo, doc.style.fit).dpi : null;
};

function LookPresets({ image, onPick }) {
  const asset = getAsset(image.assetId);
  const [thumbs, setThumbs] = useState({});

  useEffect(() => {
    if (!asset?.preview) {
      return;
    }

    const side = 112;
    const base = createCanvas(side, side);
    const context = base.getContext('2d');
    const { width, height } = asset.preview;
    const crop = Math.min(width, height);
    context.drawImage(asset.preview, (width - crop) / 2, (height - crop) / 2, crop, crop, 0, 0, side, side);

    const next = {};
    FILTER_PRESETS.forEach((preset) => {
      const canvas = createCanvas(side, side);
      canvas.getContext('2d', { willReadFrequently: true }).drawImage(base, 0, 0);
      applyEffectToCanvas(canvas, getEffectParams({}, preset.key));
      next[preset.key] = canvas.toDataURL('image/jpeg', 0.8);
    });
    setThumbs(next);
  }, [asset]);

  return (
    <div role="radiogroup" aria-label="Look" className="grid grid-cols-5 gap-x-2 gap-y-3">
      {FILTER_PRESETS.map((preset) => {
        const selected = (image.filter ?? 'none') === preset.key;

        return (
          <button
            key={preset.key}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onPick(preset.key)}
            className="min-w-0 text-center"
          >
            <span
              className={cx(
                'block aspect-square w-full overflow-hidden rounded-lg bg-raised transition-shadow',
                selected ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : 'ring-1 ring-line',
              )}
            >
              {thumbs[preset.key] && <img src={thumbs[preset.key]} alt="" className="h-full w-full object-cover" />}
            </span>
            <span className={cx('mt-1 block truncate text-[11px]', selected ? 'font-semibold text-ink' : 'text-ink-soft')}>
              {preset.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function LookControls({ image, ids, actions, showApplyAll }) {
  const adjust = (key) => ({
    value: image[key] ?? 0,
    onChange: (value) => actions.update(ids, { [key]: value }, { transient: true }),
    onCommit: actions.commit,
    onReset: { defaultValue: 0, reset: () => actions.update(ids, { [key]: 0 }) },
  });
  const hasLook = (image.filter ?? 'none') !== 'none' || ['brightness', 'contrast', 'saturation', 'warmth'].some((key) => image[key]);

  return (
    <Section title="Look">
      <LookPresets image={image} onPick={(filter) => actions.update(ids, { filter })} />
      <div className="space-y-2.5 pt-1">
        <Slider label="Brightness" min={-1} max={1} step={0.01} format={signedHundred} {...adjust('brightness')} />
        <Slider label="Contrast" min={-1} max={1} step={0.01} format={signedHundred} {...adjust('contrast')} />
        <Slider label="Saturation" min={-1} max={1} step={0.01} format={signedHundred} {...adjust('saturation')} />
        <Slider label="Warmth" min={-1} max={1} step={0.01} format={signedHundred} {...adjust('warmth')} />
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        {hasLook && (
          <Button size="sm" variant="ghost" onClick={() => actions.update(ids, { filter: 'none', brightness: 0, contrast: 0, saturation: 0, warmth: 0 })}>
            Reset look
          </Button>
        )}
        {showApplyAll && (
          <Button size="sm" variant="ghost" onClick={() => actions.copyLook(image.id)}>
            <WandIcon size={15} />
            Use this look on all photos
          </Button>
        )}
      </div>
    </Section>
  );
}

function TransformRow({ ids, actions }) {
  return (
    <div className="flex gap-1">
      <IconButton label="Rotate left (Shift+R)" onClick={() => actions.rotate(ids, -90)}><RotateCcwIcon size={17} /></IconButton>
      <IconButton label="Rotate right (R)" onClick={() => actions.rotate(ids, 90)}><RotateCwIcon size={17} /></IconButton>
      <IconButton label="Flip horizontally (H)" onClick={() => actions.flip(ids, 'x')}><FlipHIcon size={17} /></IconButton>
      <IconButton label="Flip vertically (V)" onClick={() => actions.flip(ids, 'y')}><FlipVIcon size={17} /></IconButton>
    </div>
  );
}

function SheetOverview({ doc, sheet, onSelect, onShowShortcuts }) {
  const lowRes = doc.images
    .map((image) => ({ image, dpi: getImageDpi(doc, sheet, image) }))
    .filter(({ dpi }) => dpi !== null && isLowQuality(dpi));
  const uniqueLowRes = [...new Map(lowRes.map((entry) => [entry.image.group, entry])).values()];

  return (
    <div>
      <Section title="Print check">
        {doc.images.length === 0 ? (
          <p className="text-[13px] leading-5 text-ink-soft">Add photos and this will tell you whether each one has enough detail for its print size.</p>
        ) : uniqueLowRes.length === 0 ? (
          <p className="flex gap-2 text-[13px] leading-5 text-ink-soft">
            <CheckIcon size={16} className="mt-0.5 text-ok" />
            Every photo has enough detail to print sharp at its size.
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-[13px] leading-5 text-ink-soft">
              {uniqueLowRes.length === 1 ? 'One photo' : `${uniqueLowRes.length} photos`} may print soft. Use a smaller size or a higher-resolution original.
            </p>
            <ul className="space-y-1">
              {uniqueLowRes.slice(0, 6).map(({ image, dpi }) => (
                <li key={image.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(image.id)}
                    className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-raised"
                  >
                    <img src={getAsset(image.assetId)?.thumbUrl} alt="" className="h-8 w-8 rounded object-cover" />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{image.name}</span>
                    <span className="num text-xs text-warn">{Math.round(dpi)} DPI</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>
      <Section title="Tips">
        <ul className="space-y-2.5 text-[13px] leading-5 text-ink-soft">
          <li>Drag a photo onto another to swap them.</li>
          <li>Double-click a photo to move it inside its frame. Scroll or pinch to zoom.</li>
          <li>Hold <Kbd>Shift</Kbd> to select several photos and edit them together.</li>
          <li>Paste a screenshot with <Kbd>{MOD}V</Kbd> to add it.</li>
        </ul>
        <Button size="sm" variant="ghost" className="-ml-2.5" onClick={onShowShortcuts}>
          <KeyboardIcon size={16} />
          Keyboard shortcuts
        </Button>
      </Section>
    </div>
  );
}

export function Inspector({ doc, sheet, selection, cropId, actions, onShowShortcuts }) {
  const selectedImages = doc.images.filter((image) => selection.includes(image.id));
  const groupCount = new Set(selectedImages.map((image) => image.group)).size;

  if (selectedImages.length === 0) {
    return <SheetOverview doc={doc} sheet={sheet} onSelect={actions.selectOnly} onShowShortcuts={onShowShortcuts} />;
  }

  const ids = selectedImages.map((image) => image.id);
  const image = selectedImages[0];

  if (groupCount > 1) {
    return (
      <div>
        <Section>
          <div className="flex items-center justify-between">
            <p className="text-[15px] font-semibold text-ink">{groupCount} photos selected</p>
            <Button size="sm" variant="ghost" onClick={actions.clearSelection}>Clear</Button>
          </div>
          <p className="text-[13px] leading-5 text-ink-soft">Changes below apply to every selected photo.</p>
          <TransformRow ids={ids} actions={actions} />
        </Section>
        <LookControls image={image} ids={ids} actions={actions} showApplyAll={false} />
        <Section>
          <Button variant="danger" size="sm" className="-ml-2.5" onClick={() => actions.remove(ids)}>
            <TrashIcon size={16} />
            Remove selected photos
          </Button>
        </Section>
      </div>
    );
  }

  const asset = getAsset(image.assetId);
  const dpi = getImageDpi(doc, sheet, image);
  const quality = dpi ? getQuality(dpi) : null;
  const copies = getGroupMembers(doc.images, image.id).length;
  const signed = toSignedDegrees(image.rotation ?? 0);
  const quarter = Math.round(signed / 90) * 90;
  const straighten = signed - quarter;
  const isCropping = cropId === image.id;

  return (
    <div>
      <Section>
        <div className="flex items-center gap-3">
          {asset?.thumbUrl && <img src={asset.thumbUrl} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-line" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold text-ink" title={image.name}>{image.name}</p>
            <p className="num text-xs text-ink-faint">{image.width} {'×'} {image.height} px</p>
          </div>
        </div>
        {quality && (
          <p className={cx('num flex items-center gap-1.5 text-xs font-medium', QUALITY_TONE[quality.level])}>
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            {quality.label}, about {Math.round(dpi)} DPI at this size
          </p>
        )}
      </Section>

      <Section title="Framing">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={isCropping ? 'primary' : 'secondary'}
            onClick={() => actions.toggleCrop(image.id)}
            aria-pressed={isCropping}
          >
            <MoveIcon size={15} />
            {isCropping ? 'Done' : 'Reposition'}
          </Button>
          <TransformRow ids={ids} actions={actions} />
        </div>
        <Slider
          label="Zoom"
          min={ZOOM_MIN}
          max={ZOOM_MAX}
          step={0.01}
          value={image.zoom ?? 1}
          format={percent}
          onChange={(zoom) => actions.update(ids, { zoom }, { transient: true })}
          onCommit={actions.commit}
          onReset={{ defaultValue: 1, reset: () => actions.update(ids, { zoom: 1 }) }}
        />
        <Slider
          label="Straighten"
          min={-45}
          max={45}
          step={0.5}
          value={straighten}
          format={(value) => `${value > 0 ? '+' : ''}${value.toFixed(1)}°`}
          onChange={(value) => actions.update(ids, { rotation: quarter + value }, { transient: true })}
          onCommit={actions.commit}
          onReset={{ defaultValue: 0, reset: () => actions.update(ids, { rotation: quarter }) }}
        />
      </Section>

      <LookControls image={image} ids={ids} actions={actions} showApplyAll={doc.images.length > 1} />

      {doc.style.captions === 'custom' && (
        <Section title="Caption">
          <input
            className="field"
            placeholder="Name, date or place"
            value={image.caption ?? ''}
            maxLength={80}
            onChange={(event) => actions.update(ids, { caption: event.target.value }, { transient: true })}
            onBlur={actions.commit}
          />
        </Section>
      )}

      <Section title="Copies">
        <Field hint={copies > 1 ? 'Copies stay in sync: edit one and the rest follow.' : 'Make copies for passport sheets or gifts.'}>
          <div className="flex gap-2">
            <div className="w-32">
              <Stepper label="copies" value={copies} min={1} max={500} onChange={(count) => actions.setCopies(image.id, count)} />
            </div>
            <Button size="md" variant="secondary" className="flex-1" onClick={() => actions.fillPage(image.id)} disabled={sheet.perPage === 0}>
              <CopyIcon size={15} />
              Fill page
            </Button>
          </div>
        </Field>
        {copies > 1 && (
          <Button size="sm" variant="ghost" className="-ml-2.5" onClick={() => actions.unlink(image.id)}>
            <UnlinkIcon size={15} />
            Edit this copy separately
          </Button>
        )}
      </Section>

      <Section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button size="sm" variant="danger" className="-ml-2.5" onClick={() => actions.remove(ids)}>
            <TrashIcon size={15} />
            {copies > 1 ? 'Remove this copy' : 'Remove photo'}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => actions.resetEdits(ids)}>
            Reset all edits
          </Button>
        </div>
      </Section>
    </div>
  );
}
