import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CornerPicker } from '../components/CornerPicker';
import { SheetPreview } from '../components/SheetPreview';
import { ToolHeader } from '../components/ToolHeader';
import { Button, cx, Field, NumberInput, Segmented, Select, Slider, Stepper, Switch } from '../components/ui/controls';
import { CameraIcon, DownloadIcon, PrinterIcon, RotateCwIcon, ShieldIcon, UploadIcon } from '../components/ui/icons';
import { useToast } from '../components/ui/Toasts';
import { createCanvas, getAssetsVersion, importBlob, importFile, isImageFile, subscribeAssets } from '../lib/assets';
import { createDefaultDoc, createImageEntry } from '../lib/doc';
import { canvasToBlob } from '../lib/dpi-metadata';
import { downloadBlob, exportImages, exportPdf, printSheets } from '../lib/export';
import { loadSourceCanvas, rotateCanvas } from '../lib/imaging';
import { getPageSizeMm } from '../lib/paper';
import { orderCorners, warpQuad } from '../lib/perspective';
import { formatMm } from '../lib/units';

const CARD_SIZES = [
  { key: 'id1', label: 'Standard card, 85.6 × 54 mm', hint: 'Aadhaar PVC, PAN, driving licence, voter ID, bank and office cards', widthMm: 85.6, heightMm: 54 },
  { key: 'custom', label: 'Custom size', hint: 'Enter the size of your card', widthMm: 90, heightMm: 60 },
];

const TONES = {
  color: {},
  gray: { saturation: -1 },
  scan: { saturation: -1, contrast: 0.4, brightness: 0.1 },
};

const SIDES = [
  { key: 'front', label: 'Front' },
  { key: 'back', label: 'Back' },
];

const WARP_DPI = 300;
const PAGE_MARGIN = 12;
const CARD_GAP = 10;

const initialCorners = (source, cardAspect) => {
  const aspect = source.width / source.height;
  const inset = Math.abs(aspect - cardAspect) / cardAspect < 0.08 ? 0 : 0.1;
  const x = source.width * inset;
  const y = source.height * inset;
  return [
    { x, y },
    { x: source.width - x, y },
    { x: source.width - x, y: source.height - y },
    { x, y: source.height - y },
  ];
};

const buildSheet = (paper, card, layout, copies) => {
  const page = getPageSizeMm({ size: paper, orientation: 'portrait' });
  const rects = [];

  if (layout === 'stacked') {
    const blockHeight = card.heightMm * 2 + CARD_GAP;
    const x = (page.widthMm - card.widthMm) / 2;
    const y = Math.max(PAGE_MARGIN, (page.heightMm - blockHeight) / 2);
    rects.push({ x, y, w: card.widthMm, h: card.heightMm });
    rects.push({ x, y: y + card.heightMm + CARD_GAP, w: card.widthMm, h: card.heightMm });
  } else {
    const rowWidth = card.widthMm * 2 + CARD_GAP;
    const rows = Math.max(1, copies);
    const blockHeight = rows * card.heightMm + (rows - 1) * CARD_GAP;
    const x = (page.widthMm - rowWidth) / 2;
    const y = Math.max(PAGE_MARGIN, (page.heightMm - blockHeight) / 2);

    for (let row = 0; row < rows; row += 1) {
      const top = y + row * (card.heightMm + CARD_GAP);
      rects.push({ x, y: top, w: card.widthMm, h: card.heightMm });
      rects.push({ x: x + card.widthMm + CARD_GAP, y: top, w: card.widthMm, h: card.heightMm });
    }
  }

  return {
    page,
    perPage: rects.length,
    slots: rects.map((rect, index) => ({ index, ...rect, photo: { ...rect }, caption: null })),
  };
};

const maxRowsFor = (paper, card) => {
  const page = getPageSizeMm({ size: paper, orientation: 'portrait' });
  const fitsSideBySide = card.widthMm * 2 + CARD_GAP <= page.widthMm - PAGE_MARGIN * 2;
  return fitsSideBySide ? Math.max(1, Math.floor((page.heightMm - PAGE_MARGIN * 2 + CARD_GAP) / (card.heightMm + CARD_GAP))) : 0;
};

function SideDrop({ side, onFile, loading }) {
  const inputRef = useRef(null);
  const cameraRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        onFile(event.dataTransfer.files?.[0]);
      }}
      className={cx(
        'flex w-full max-w-xl flex-col items-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors',
        dragging ? 'border-accent bg-accent-wash' : 'border-line bg-surface',
      )}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-raised text-ink-soft"><UploadIcon size={22} /></span>
      <p className="mt-4 text-[15px] font-semibold text-ink">{loading ? 'Opening photo' : `Add a photo of the ${side}`}</p>
      <p className="mt-1 max-w-sm text-[13px] leading-5 text-ink-soft">Lay the card on a dark, plain surface and shoot from straight above. A scan works too.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={loading}>Choose a photo</Button>
        <Button variant="secondary" onClick={() => cameraRef.current?.click()} disabled={loading} className="lg:hidden">
          <CameraIcon size={16} />
          Use camera
        </Button>
      </div>
      <input ref={inputRef} type="file" accept="image/*,.heic,.heif" className="hidden" onChange={(event) => onFile(event.target.files?.[0])} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => onFile(event.target.files?.[0])} />
    </div>
  );
}

export default function IdCopy() {
  const toast = useToast();
  const assetsVersion = useSyncExternalStore(subscribeAssets, getAssetsVersion);
  const [activeSide, setActiveSide] = useState('front');
  const [sources, setSources] = useState({ front: null, back: null });
  const [corners, setCorners] = useState({ front: null, back: null });
  const [cards, setCards] = useState({ front: null, back: null });
  const [loading, setLoading] = useState(false);
  const [cardKey, setCardKey] = useState('id1');
  const [customCard, setCustomCard] = useState({ widthMm: 90, heightMm: 60 });
  const [tone, setTone] = useState('color');
  const [brightness, setBrightness] = useState(0);
  const [paper, setPaper] = useState('A4');
  const [layout, setLayout] = useState('stacked');
  const [copies, setCopies] = useState(1);
  const [cutLines, setCutLines] = useState(true);
  const [watermark, setWatermark] = useState('');
  const [busy, setBusy] = useState(null);
  const pixelsRef = useRef({ front: null, back: null });
  const cornersRef = useRef(corners);
  const warpTimer = useRef(null);
  cornersRef.current = corners;

  const card = cardKey === 'custom'
    ? { widthMm: customCard.widthMm, heightMm: customCard.heightMm }
    : CARD_SIZES[0];
  const cardAspect = card.widthMm / card.heightMm;
  const maxRows = maxRowsFor(paper, card);
  const effectiveLayout = maxRows === 0 ? 'stacked' : layout;
  const rows = Math.min(copies, Math.max(1, maxRows));

  const warp = async (side, sideCorners = cornersRef.current[side]) => {
    const source = sources[side];

    if (!source || !sideCorners) {
      return;
    }

    if (!pixelsRef.current[side] || pixelsRef.current[side].canvas !== source) {
      pixelsRef.current[side] = {
        canvas: source,
        data: source.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, source.width, source.height),
      };
    }

    const width = Math.round((card.widthMm / 25.4) * WARP_DPI);
    const height = Math.round((card.heightMm / 25.4) * WARP_DPI);
    const warped = warpQuad(pixelsRef.current[side].data, orderCorners(sideCorners), width, height);
    const canvas = createCanvas(width, height);
    canvas.getContext('2d').putImageData(warped, 0, 0);
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.95);
    const asset = await importBlob(blob, `card-${side}.jpg`);
    setCards((current) => ({ ...current, [side]: asset }));
  };

  // Re-straighten when the source, corners or card shape change.
  useEffect(() => {
    clearTimeout(warpTimer.current);
    warpTimer.current = setTimeout(() => {
      SIDES.forEach(({ key }) => warp(key));
    }, 120);
    return () => clearTimeout(warpTimer.current);
    // Corner drags commit through onCommit; this covers the other inputs.
  }, [sources, card.widthMm, card.heightMm]);

  const handleFile = async (file) => {
    if (!file) {
      return;
    }

    if (!isImageFile(file)) {
      toast({ tone: 'error', message: 'That file isn’t a photo. Choose a JPG, PNG, WebP or HEIC image.' });
      return;
    }

    setLoading(true);

    try {
      const asset = await importFile(file);
      const source = await loadSourceCanvas(asset, 2400);
      setSources((current) => ({ ...current, [activeSide]: source }));
      setCorners((current) => ({ ...current, [activeSide]: initialCorners(source, cardAspect) }));
    } catch {
      toast({ tone: 'error', message: 'That photo couldn’t be opened. Try another file.' });
    } finally {
      setLoading(false);
    }
  };

  const rotateSide = () => {
    const source = sources[activeSide];
    const rotated = rotateCanvas(source, 1);
    setSources((current) => ({ ...current, [activeSide]: rotated }));
    setCorners((current) => ({ ...current, [activeSide]: initialCorners(rotated, cardAspect) }));
  };

  const sheet = useMemo(() => buildSheet(paper, card, effectiveLayout, rows), [card, effectiveLayout, paper, rows]);

  const doc = useMemo(() => {
    const defaults = createDefaultDoc();
    const look = { ...TONES[tone], brightness: (TONES[tone].brightness ?? 0) + brightness };
    const entry = (asset) => (asset ? createImageEntry(asset, look) : null);
    const pair = [entry(cards.front), entry(cards.back)];
    const images = effectiveLayout === 'stacked'
      ? pair
      : Array.from({ length: rows }, (_, row) => pair.map((image) => (image ? { ...image, id: `${image.id}-${row}` } : null))).flat();

    return {
      ...defaults,
      name: 'ID card copy',
      paper: { ...defaults.paper, size: paper, orientation: 'portrait' },
      style: {
        ...defaults.style,
        radiusMm: 3.2,
        cutGuides: cutLines ? 'lines' : 'none',
        watermark,
        watermarkOpacity: 0.3,
      },
      images,
    };
  }, [brightness, cards.back, cards.front, cutLines, effectiveLayout, paper, rows, tone, watermark]);

  const hasCard = Boolean(cards.front || cards.back);

  const run = async (kind, task) => {
    setBusy(kind);

    try {
      await task();
    } catch (error) {
      console.error(error);
      toast({ tone: 'error', message: 'That didn’t finish. Try again.' });
    } finally {
      setBusy(null);
    }
  };

  const source = sources[activeSide];

  return (
    <div className={cx('flex min-h-dvh flex-col bg-desk', 'lg:h-dvh lg:overflow-hidden')}>
      <ToolHeader
        current="id-copy"
        actions={hasCard && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSources({ front: null, back: null });
              setCorners({ front: null, back: null });
              setCards({ front: null, back: null });
              setActiveSide('front');
            }}
          >
            Start over
          </Button>
        )}
      />

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_380px]">
        <main className="scroll-quiet flex flex-col items-center gap-6 px-4 py-6 sm:px-8 lg:overflow-y-auto lg:py-8">
          {!hasCard && !source && (
            <div className="w-full max-w-xl text-center">
              <h1 className="text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[2.4rem]" style={{ fontStretch: '88%' }}>
                Copy both sides of a card onto one page.
              </h1>
              <p className="mt-3 text-[15px] leading-6 text-ink-soft">
                Photograph the front and back, mark the corners, and print them at true size for KYC, forms and applications.
              </p>
            </div>
          )}

          <Segmented
            label="Card side"
            className="w-full max-w-xs"
            value={activeSide}
            onChange={setActiveSide}
            options={SIDES.map((side) => ({
              value: side.key,
              label: side.label,
              icon: cards[side.key] ? <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" /> : null,
            }))}
          />

          {!source ? (
            <SideDrop side={activeSide} onFile={handleFile} loading={loading} />
          ) : (
            <div className="w-full max-w-3xl">
              <CornerPicker
                source={source}
                corners={corners[activeSide]}
                onChange={(next) => setCorners((current) => ({ ...current, [activeSide]: next }))}
                onCommit={() => warp(activeSide)}
              />
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <p className="w-full text-center text-xs text-ink-faint">Drag the four dots onto the card’s corners. The card is straightened automatically.</p>
                <Button size="sm" variant="secondary" onClick={rotateSide}>
                  <RotateCwIcon size={15} />
                  Rotate
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const full = [{ x: 0, y: 0 }, { x: source.width, y: 0 }, { x: source.width, y: source.height }, { x: 0, y: source.height }];
                    setCorners((current) => ({ ...current, [activeSide]: full }));
                    warp(activeSide, full);
                  }}
                >
                  Use whole photo
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSources((current) => ({ ...current, [activeSide]: null }));
                    setCards((current) => ({ ...current, [activeSide]: null }));
                  }}
                >
                  Replace photo
                </Button>
                {activeSide === 'front' && !sources.back && cards.front && (
                  <Button size="sm" variant="primary" onClick={() => setActiveSide('back')}>Next: the back</Button>
                )}
              </div>
            </div>
          )}

          {hasCard && (
            <section aria-label="Page preview" className="w-full max-w-md">
              <SheetPreview doc={doc} sheet={sheet} assetsVersion={assetsVersion} maxHeight={380} />
              <p className="num mt-3 text-center text-xs text-ink-faint">
                {paper === 'A4' ? 'A4' : 'US Letter'}, cards at {formatMm(card.widthMm)} {'×'} {formatMm(card.heightMm)} mm
              </p>
            </section>
          )}
        </main>

        <aside className="border-line bg-surface lg:flex lg:min-h-0 lg:flex-col lg:border-l">
          <div className="scroll-quiet lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <section className="space-y-3 border-b border-line px-5 py-5">
              <h2 className="text-[14px] font-semibold text-ink">Card</h2>
              <Select label="Card size" value={cardKey} onChange={setCardKey}>
                {CARD_SIZES.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
              </Select>
              {cardKey === 'custom' ? (
                <div className="grid grid-cols-2 gap-2">
                  <NumberInput label="W" suffix="mm" min={30} max={200} value={customCard.widthMm} onChange={(widthMm) => setCustomCard((current) => ({ ...current, widthMm }))} />
                  <NumberInput label="H" suffix="mm" min={20} max={200} value={customCard.heightMm} onChange={(heightMm) => setCustomCard((current) => ({ ...current, heightMm }))} />
                </div>
              ) : (
                <p className="text-xs leading-5 text-ink-faint">{CARD_SIZES[0].hint}.</p>
              )}
            </section>

            <section className="space-y-3 border-b border-line px-5 py-5">
              <h2 className="text-[14px] font-semibold text-ink">Look</h2>
              <Segmented
                label="Colour"
                size="sm"
                value={tone}
                onChange={setTone}
                options={[{ value: 'color', label: 'Colour' }, { value: 'gray', label: 'Greyscale' }, { value: 'scan', label: 'Crisp scan' }]}
              />
              <Slider label="Brightness" min={-0.5} max={0.5} value={brightness} format={(value) => `${Math.round(value * 100)}`} onChange={setBrightness} />
            </section>

            <section className="space-y-3 border-b border-line px-5 py-5">
              <h2 className="text-[14px] font-semibold text-ink">Page</h2>
              <Select label="Paper" value={paper} onChange={setPaper}>
                <option value="A4">A4</option>
                <option value="Letter">US Letter</option>
              </Select>
              <Segmented
                label="Layout"
                value={effectiveLayout}
                onChange={setLayout}
                options={[{ value: 'stacked', label: 'Front above back' }, { value: 'side', label: 'Side by side', title: maxRows === 0 ? 'Too wide for this paper' : undefined }]}
              />
              {effectiveLayout === 'side' && (
                <Field label="Sets on the page">
                  <div className="w-32"><Stepper label="sets" value={rows} min={1} max={maxRows} onChange={setCopies} /></div>
                </Field>
              )}
              <Switch checked={cutLines} onChange={setCutLines} label="Cut lines" description="A thin outline around each side for trimming." />
            </section>

            <section className="space-y-3 border-b border-line px-5 py-5">
              <h2 className="text-[14px] font-semibold text-ink">Purpose watermark</h2>
              <input
                className="field"
                aria-label="Watermark text"
                placeholder="e.g. Only for bank KYC, 28.10.2026"
                maxLength={60}
                value={watermark}
                onChange={(event) => setWatermark(event.target.value)}
              />
              <p className="flex gap-2 text-xs leading-5 text-ink-faint">
                <ShieldIcon size={15} className="mt-0.5 shrink-0" />
                Writing the purpose and date across a copy makes it hard to reuse for anything else. These photos stay in this tab and are never saved.
              </p>
            </section>
          </div>

          <div className="space-y-2 border-t border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              disabled={!hasCard || Boolean(busy)}
              onClick={() => run('pdf', async () => {
                const result = await exportPdf({ doc, sheet, dpi: 300, compression: 'jpeg' });
                downloadBlob(result.blob, result.fileName);
                toast({ tone: 'success', message: `Downloaded ${result.fileName}. Print at 100% scale.` });
              })}
            >
              <DownloadIcon size={17} />
              {busy === 'pdf' ? 'Preparing PDF' : 'Download PDF'}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                disabled={!hasCard || Boolean(busy)}
                onClick={() => run('print', async () => {
                  await printSheets({ doc, sheet, dpi: 300 });
                  toast({ message: 'In the print dialog, set the scale to 100% (Actual size).', duration: 8000 });
                })}
              >
                <PrinterIcon size={16} />
                {busy === 'print' ? 'Preparing' : 'Print'}
              </Button>
              <Button
                variant="secondary"
                disabled={!hasCard || Boolean(busy)}
                onClick={() => run('jpg', async () => {
                  const result = await exportImages({ doc, sheet, dpi: 300, format: 'jpeg' });
                  downloadBlob(result.blob, result.fileName);
                })}
              >
                <DownloadIcon size={16} />
                JPG
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
