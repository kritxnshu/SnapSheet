import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { constrainCrop, Cropper, fullCrop } from '../components/Cropper';
import { ToolHeader } from '../components/ToolHeader';
import { Button, cx, Field, IconButton, NumberInput, Segmented, Select, Slider, Switch } from '../components/ui/controls';
import { AlertIcon, CameraIcon, CheckCircleIcon, DownloadIcon, RotateCcwIcon, RotateCwIcon, UploadIcon, XCircleIcon } from '../components/ui/icons';
import { useToast } from '../components/ui/Toasts';
import { importFile, isImageFile, releaseCanvas } from '../lib/assets';
import { canvasToBlob } from '../lib/dpi-metadata';
import { downloadBlob } from '../lib/export';
import { applyEffectToCanvas, getEffectParams } from '../lib/filters';
import { cleanInk, fitToSizeRange, FORM_PRESETS, formatKB, getFormPreset, INK_ITEMS, ITEM_LABELS, KB } from '../lib/forms';
import { findInkBounds, loadSourceCanvas, resample, rotateCanvas } from '../lib/imaging';
import { estimateHead } from '../lib/passport';
import { composeOnBackground, detectFace, segmentPerson } from '../lib/vision';

const SHORT_LABELS = { photo: 'Photo', signature: 'Signature', thumb: 'Thumb', declaration: 'Declaration', postcard: 'Postcard' };

const todayLabel = () => {
  const now = new Date();
  return `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`;
};

const autoCrop = (source, item, aspect, face) => {
  if (item === 'photo' && face) {
    const head = estimateHead(face);
    const height = head.head / 0.6;
    const width = height * aspect;
    const crop = { x: head.eyes.x - width / 2, y: head.crown.y - height * 0.11, w: width, h: height };

    if (width <= source.width && height <= source.height) {
      return constrainCrop(crop, source.width, source.height, aspect);
    }
  }

  if (INK_ITEMS.has(item)) {
    const bounds = findInkBounds(source);

    if (bounds) {
      const pad = Math.max(bounds.w, bounds.h) * 0.1;
      let w = bounds.w + pad * 2;
      let h = bounds.h + pad * 2;

      if (w / h < aspect) w = h * aspect;
      else h = w / aspect;

      return constrainCrop({ x: bounds.x + bounds.w / 2 - w / 2, y: bounds.y + bounds.h / 2 - h / 2, w, h }, source.width, source.height, aspect);
    }
  }

  return fullCrop(source.width, source.height, aspect);
};

function SizeMeter({ bytes, minKB, maxKB }) {
  const scaleMax = maxKB * 1.25;
  const position = Math.min(1, bytes / KB / scaleMax);
  const inRange = bytes >= minKB * KB && bytes <= maxKB * KB;

  return (
    <div className="space-y-1.5" aria-hidden="true">
      <div className="relative h-2 rounded-full bg-line">
        <div
          className="absolute inset-y-0 rounded-full bg-ok/30"
          style={{ left: `${(minKB / scaleMax) * 100}%`, width: `${((maxKB - minKB) / scaleMax) * 100}%` }}
        />
        <div
          className={cx('absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full', inRange ? 'bg-ok' : 'bg-danger')}
          style={{ left: `${position * 100}%` }}
        />
      </div>
      <div className="num flex justify-between text-[11px] text-ink-faint">
        <span>0</span>
        <span>{minKB} to {maxKB} KB allowed</span>
        <span>{Math.round(scaleMax)} KB</span>
      </div>
    </div>
  );
}

function Intro({ onFile, loading }) {
  const inputRef = useRef(null);
  const cameraRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:py-16">
      <div>
        <h1 className="text-balance text-[2.2rem] font-semibold leading-[1.05] tracking-[-0.03em] text-ink sm:text-[2.8rem]" style={{ fontStretch: '88%' }}>
          Form photos and signatures that upload first time.
        </h1>
        <p className="mt-4 max-w-md text-[16px] leading-7 text-ink-soft">
          Pick your exam or form. Snapsheet crops to the right shape, cleans up signatures and squeezes the file into the exact size range the portal accepts.
        </p>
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
            'mt-8 flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors',
            dragging ? 'border-accent bg-accent-wash' : 'border-line bg-surface',
          )}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-raised text-ink-soft"><UploadIcon size={22} /></span>
          <p className="mt-4 text-[15px] font-semibold text-ink">{loading ? 'Opening file' : 'Drop a photo or a scan of your signature'}</p>
          <p className="mt-1 text-[13px] text-ink-soft">JPG, PNG, WebP or HEIC. Nothing is uploaded.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={loading}>Choose a file</Button>
            <Button variant="secondary" onClick={() => cameraRef.current?.click()} disabled={loading} className="lg:hidden">
              <CameraIcon size={16} />
              Use camera
            </Button>
          </div>
          <input ref={inputRef} type="file" accept="image/*,.heic,.heif" className="hidden" onChange={(event) => onFile(event.target.files?.[0])} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => onFile(event.target.files?.[0])} />
        </div>
      </div>

      <div className="lg:pt-2">
        <h2 className="text-[15px] font-semibold text-ink">Presets included</h2>
        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-raised text-xs text-ink-soft">
              <tr>
                <th scope="col" className="px-3.5 py-2 font-medium">Form</th>
                <th scope="col" className="px-3.5 py-2 font-medium">Photo</th>
                <th scope="col" className="px-3.5 py-2 font-medium">Signature</th>
              </tr>
            </thead>
            <tbody className="num divide-y divide-line">
              {FORM_PRESETS.filter((preset) => preset.key !== 'custom').map((preset) => (
                <tr key={preset.key}>
                  <th scope="row" className="px-3.5 py-2.5 font-medium text-ink">{preset.label}</th>
                  <td className="px-3.5 py-2.5 text-ink-soft">{preset.items.photo.minKB}–{preset.items.photo.maxKB} KB</td>
                  <td className="px-3.5 py-2.5 text-ink-soft">{preset.items.signature.minKB}–{preset.items.signature.maxKB} KB</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[13px] leading-5 text-ink-soft">
          Limits can change between notifications. Every number is editable, so match it to the notice for your exam before you upload.
        </p>
      </div>
    </div>
  );
}

export default function FormPhoto() {
  const toast = useToast();
  const [presetKey, setPresetKey] = useState('ssc');
  const [itemKey, setItemKey] = useState('photo');
  const [spec, setSpec] = useState(getFormPreset('ssc').items.photo);
  const [original, setOriginal] = useState(null);
  const [turns, setTurns] = useState(0);
  const [loading, setLoading] = useState(false);
  const [face, setFace] = useState(null);
  const [crop, setCrop] = useState(null);
  const [whiteBackground, setWhiteBackground] = useState(false);
  const [backgroundState, setBackgroundState] = useState('idle');
  const [composed, setComposed] = useState(null);
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [cleanup, setCleanup] = useState(true);
  const [inkColor, setInkColor] = useState('black');
  const [stamp, setStamp] = useState({ enabled: false, name: '', date: todayLabel() });
  const [result, setResult] = useState(null);
  const resultUrlRef = useRef(null);

  const preset = getFormPreset(presetKey);
  const isInk = INK_ITEMS.has(itemKey);
  const aspect = spec.widthPx / spec.heightPx;
  const source = useMemo(() => (original ? rotateCanvas(original, turns) : null), [original, turns]);

  // Detect the face once per orientation so photos can be cropped around it.
  useEffect(() => {
    let cancelled = false;
    setFace(null);
    setComposed(null);

    if (!source || isInk) {
      return undefined;
    }

    detectFace(source).then((found) => {
      if (!cancelled) setFace(found);
    }).catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [isInk, source]);

  useEffect(() => {
    if (source) {
      setCrop(autoCrop(source, itemKey, aspect, face));
    }
  }, [aspect, face, itemKey, source]);

  useEffect(() => {
    if (!whiteBackground || !source || composed || isInk) {
      return undefined;
    }

    let cancelled = false;
    setBackgroundState('working');
    segmentPerson(source)
      .then((matte) => {
        if (!cancelled) {
          setComposed(composeOnBackground(source, matte, '#ffffff', Math.max(source.width, source.height)));
          setBackgroundState('idle');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setWhiteBackground(false);
          setBackgroundState('idle');
          toast({ tone: 'error', message: 'Background removal needs a one-time model download. Check your connection and try again.' });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [composed, isInk, source, toast, whiteBackground]);

  // Render the output and fit it into the allowed file size.
  useEffect(() => {
    if (!source || !crop) {
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      const base = whiteBackground && composed && !isInk ? composed : source;
      const output = resample(base, crop, Math.round(spec.widthPx), Math.round(spec.heightPx));
      const context = output.getContext('2d', { willReadFrequently: true });

      if (isInk && cleanup) {
        const pixels = context.getImageData(0, 0, output.width, output.height);
        cleanInk(pixels.data, { inkColor });
        context.putImageData(pixels, 0, 0);
      } else {
        applyEffectToCanvas(output, getEffectParams({ brightness, contrast }, 'none'));
      }

      if (!isInk && stamp.enabled && (stamp.name.trim() || stamp.date.trim())) {
        const band = Math.round(output.height * 0.17);
        const lines = [stamp.name.trim(), stamp.date.trim()].filter(Boolean);
        context.fillStyle = '#ffffff';
        context.fillRect(0, output.height - band, output.width, band);
        context.fillStyle = '#111111';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        const lineHeight = band / lines.length;
        const size = Math.max(8, Math.min(lineHeight * 0.72, output.width / 12));
        context.font = `600 ${size}px "Instrument Sans Variable", Arial, sans-serif`;
        lines.forEach((line, index) => {
          context.fillText(line.toUpperCase(), output.width / 2, output.height - band + lineHeight * (index + 0.5), output.width * 0.94);
        });
      }

      const encode = async (quality) => new Uint8Array(await (await canvasToBlob(output, 'image/jpeg', quality)).arrayBuffer());
      const fitted = await fitToSizeRange(encode, { minBytes: spec.minKB * KB, maxBytes: spec.maxKB * KB });
      releaseCanvas(output);

      if (cancelled) {
        return;
      }

      const blob = new Blob([fitted.bytes], { type: 'image/jpeg' });

      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
      }

      resultUrlRef.current = URL.createObjectURL(blob);
      setResult({ ...fitted, blob, url: resultUrlRef.current, width: Math.round(spec.widthPx), height: Math.round(spec.heightPx) });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [brightness, cleanup, composed, contrast, crop, inkColor, isInk, source, spec, stamp, whiteBackground]);

  useEffect(() => () => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
    }
  }, []);

  const selectPreset = (key) => {
    const next = getFormPreset(key);
    const item = next.items[itemKey] ? itemKey : 'photo';
    setPresetKey(key);
    setItemKey(item);
    setSpec(next.items[item]);
  };

  const selectItem = (item) => {
    setItemKey(item);
    setSpec(preset.items[item]);
    setWhiteBackground(false);
  };

  const handleFile = async (file) => {
    if (!file) {
      return;
    }

    if (!isImageFile(file)) {
      toast({ tone: 'error', message: 'That file isn’t an image. Choose a JPG, PNG, WebP or HEIC file.' });
      return;
    }

    setLoading(true);

    try {
      const asset = await importFile(file);
      setOriginal(await loadSourceCanvas(asset));
      setTurns(0);
      setComposed(null);
      setWhiteBackground(false);
      setResult(null);
    } catch {
      toast({ tone: 'error', message: 'That image couldn’t be opened. Try another file.' });
    } finally {
      setLoading(false);
    }
  };

  const fileName = `${presetKey}-${itemKey}-${Math.round(spec.widthPx)}x${Math.round(spec.heightPx)}.jpg`;
  const inRange = result && result.bytes.length >= spec.minKB * KB && result.bytes.length <= spec.maxKB * KB;
  const updateSpec = useCallback((patch) => setSpec((current) => ({ ...current, ...patch })), []);

  return (
    <div className={cx('flex min-h-dvh flex-col bg-desk', source && 'lg:h-dvh lg:overflow-hidden')}>
      <ToolHeader
        current="form-photo"
        actions={source && <Button variant="ghost" size="sm" onClick={() => setOriginal(null)}>New file</Button>}
      />

      {!source ? (
        <Intro onFile={handleFile} loading={loading} />
      ) : (
        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_380px]">
          <main className="scroll-quiet flex flex-col items-center gap-6 px-4 py-6 sm:px-8 lg:overflow-y-auto lg:py-10">
            <div className="w-full max-w-3xl">
              {crop && <Cropper source={source} aspect={aspect} crop={crop} onChange={setCrop} maxHeight={440} label={`${ITEM_LABELS[itemKey]} crop`} />}
              <p className="mt-3 text-center text-xs text-ink-faint">
                Drag the box to move it, drag a corner to resize. {itemKey === 'photo' && face ? 'Centred on the face automatically.' : ''}
                {isInk ? 'Fitted around the ink automatically.' : ''}
              </p>
            </div>

            {result && (
              <section aria-label="Result" className="grid w-full max-w-3xl gap-5 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-[auto_minmax(0,1fr)]">
                <div className="flex items-center justify-center rounded-xl bg-raised p-4 [background-image:linear-gradient(45deg,rgb(var(--line))_25%,transparent_25%,transparent_75%,rgb(var(--line))_75%),linear-gradient(45deg,rgb(var(--line))_25%,transparent_25%,transparent_75%,rgb(var(--line))_75%)] [background-position:0_0,6px_6px] [background-size:12px_12px]">
                  <img
                    src={result.url}
                    alt={`${ITEM_LABELS[itemKey]} result`}
                    className="block max-h-56 max-w-[14rem] shadow-paper"
                    style={{ width: Math.min(result.width * 1.2, 224), aspectRatio: `${result.width} / ${result.height}` }}
                  />
                </div>
                <div className="min-w-0 space-y-3">
                  <div className="flex items-center gap-2">
                    {result.tooLarge || !inRange
                      ? <XCircleIcon size={20} className="text-danger" />
                      : <CheckCircleIcon size={20} className="text-ok" />}
                    <p className="text-[15px] font-semibold text-ink">
                      {result.tooLarge ? 'Too large for this limit' : inRange ? 'Ready to upload' : 'Outside the size range'}
                    </p>
                  </div>
                  <dl className="num grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
                    <dt className="text-ink-soft">Dimensions</dt>
                    <dd className="text-ink">{result.width} {'×'} {result.height} px</dd>
                    <dt className="text-ink-soft">File size</dt>
                    <dd className="text-ink">{formatKB(result.bytes.length)}</dd>
                    <dt className="text-ink-soft">Format</dt>
                    <dd className="text-ink">JPG, quality {Math.round(result.quality * 100)}</dd>
                  </dl>
                  <SizeMeter bytes={result.bytes.length} minKB={spec.minKB} maxKB={spec.maxKB} />
                  {result.padded && (
                    <p className="text-xs leading-5 text-ink-faint">The image alone was under the minimum, so the file was padded up to it. The picture itself is unchanged.</p>
                  )}
                  {result.tooLarge && (
                    <p className="flex gap-2 text-xs leading-5 text-danger">
                      <AlertIcon size={14} className="mt-0.5" />
                      Even at the lowest quality this is over {spec.maxKB} KB. Reduce the pixel size or raise the limit.
                    </p>
                  )}
                </div>
              </section>
            )}
          </main>

          <aside className="border-line bg-surface lg:flex lg:min-h-0 lg:flex-col lg:border-l">
            <div className="scroll-quiet lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
              <section className="space-y-3 border-b border-line px-5 py-5">
                <h2 className="text-[14px] font-semibold text-ink">Form</h2>
                <Select label="Form" value={presetKey} onChange={selectPreset}>
                  {FORM_PRESETS.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
                </Select>
                <Segmented
                  label="Upload type"
                  size="sm"
                  value={itemKey}
                  onChange={selectItem}
                  options={Object.keys(preset.items).map((key) => ({ value: key, label: SHORT_LABELS[key], title: ITEM_LABELS[key] }))}
                />
              </section>

              <section className="space-y-3 border-b border-line px-5 py-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[14px] font-semibold text-ink">Required size</h2>
                  <Button size="sm" variant="ghost" onClick={() => setSpec(preset.items[itemKey])}>Reset</Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <NumberInput label="W" suffix="px" min={20} max={4000} decimals={0} value={spec.widthPx} onChange={(widthPx) => updateSpec({ widthPx })} />
                  <NumberInput label="H" suffix="px" min={20} max={4000} decimals={0} value={spec.heightPx} onChange={(heightPx) => updateSpec({ heightPx })} />
                  <NumberInput label="Min" suffix="KB" min={1} max={spec.maxKB} decimals={0} value={spec.minKB} onChange={(minKB) => updateSpec({ minKB })} />
                  <NumberInput label="Max" suffix="KB" min={spec.minKB} max={5000} decimals={0} value={spec.maxKB} onChange={(maxKB) => updateSpec({ maxKB })} />
                </div>
                <p className="text-xs leading-5 text-ink-faint">
                  {spec.note ? `${spec.note}. ` : ''}Commonly published values. Check your notification and adjust if it differs.
                </p>
              </section>

              <section className="space-y-3 border-b border-line px-5 py-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[14px] font-semibold text-ink">Adjust</h2>
                  <div className="flex gap-0.5">
                    <IconButton label="Rotate left" size="sm" onClick={() => setTurns((value) => value - 1)}><RotateCcwIcon size={16} /></IconButton>
                    <IconButton label="Rotate right" size="sm" onClick={() => setTurns((value) => value + 1)}><RotateCwIcon size={16} /></IconButton>
                  </div>
                </div>

                {isInk ? (
                  <>
                    <Switch checked={cleanup} onChange={setCleanup} label="Clean up the scan" description="Makes the paper white and the ink solid, removing shadows from phone photos." />
                    {cleanup && (
                      <Field label="Ink">
                        <Segmented
                          label="Ink colour"
                          size="sm"
                          value={inkColor}
                          onChange={setInkColor}
                          options={[{ value: 'black', label: 'Black' }, { value: 'blue', label: 'Blue' }, { value: 'original', label: 'As scanned' }]}
                        />
                      </Field>
                    )}
                  </>
                ) : (
                  <>
                    {itemKey === 'photo' && (
                      <Switch
                        checked={whiteBackground}
                        onChange={setWhiteBackground}
                        label="Plain white background"
                        description={backgroundState === 'working' ? 'Replacing the background on this device' : 'Most portals reject busy or coloured backgrounds.'}
                      />
                    )}
                    <Slider label="Brightness" min={-0.6} max={0.6} value={brightness} format={(value) => `${Math.round(value * 100)}`} onChange={setBrightness} />
                    <Slider label="Contrast" min={-0.6} max={0.6} value={contrast} format={(value) => `${Math.round(value * 100)}`} onChange={setContrast} />
                    {itemKey === 'photo' && (
                      <>
                        <Switch
                          checked={stamp.enabled}
                          onChange={(enabled) => setStamp((current) => ({ ...current, enabled }))}
                          label="Name and date on the photo"
                          description="Some forms ask for them printed at the bottom."
                        />
                        {stamp.enabled && (
                          <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
                            <input className="field" aria-label="Name" placeholder="Your name" value={stamp.name} maxLength={32} onChange={(event) => setStamp((current) => ({ ...current, name: event.target.value }))} />
                            <input className="field num" aria-label="Date" value={stamp.date} maxLength={14} onChange={(event) => setStamp((current) => ({ ...current, date: event.target.value }))} />
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
              </section>
            </div>

            <div className="space-y-2 border-t border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <Button
                variant="primary"
                size="lg"
                className="w-full"
                disabled={!result || result.tooLarge}
                onClick={() => {
                  downloadBlob(result.blob, fileName);
                  toast({ tone: 'success', message: `Saved ${fileName}, ${formatKB(result.bytes.length)}` });
                }}
              >
                <DownloadIcon size={17} />
                Download {ITEM_LABELS[itemKey].toLowerCase()}
              </Button>
              <p className="num text-center text-xs text-ink-faint">{fileName}</p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
