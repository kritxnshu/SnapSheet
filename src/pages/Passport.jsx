import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { SheetPreview, useElementSize } from '../components/SheetPreview';
import { ToolHeader } from '../components/ToolHeader';
import { Button, cx, Field, NumberInput, Segmented, Select, Slider, Stepper, Switch } from '../components/ui/controls';
import { Dialog } from '../components/ui/Dialog';
import {
  AlertIcon,
  CheckCircleIcon,
  CheckIcon,
  DownloadIcon,
  FileIcon,
  LayoutIcon,
  PrinterIcon,
  UploadIcon,
  WandIcon,
  XCircleIcon,
} from '../components/ui/icons';
import { useToast } from '../components/ui/Toasts';
import {
  createCanvas,
  decodeFullImage,
  getAsset,
  getAssetsVersion,
  getProcessedPreview,
  importBlob,
  importFile,
  isImageFile,
  releaseCanvas,
  subscribeAssets,
} from '../lib/assets';
import { createDefaultDoc } from '../lib/doc';
import { canvasToBlob } from '../lib/dpi-metadata';
import { downloadBlob, exportPdf, exportSinglePhoto, printSheets } from '../lib/export';
import { getEffectParams } from '../lib/filters';
import { applyPanDelta, computeSheet, getPlacement, ZOOM_MAX, ZOOM_MIN } from '../lib/layout';
import { runPhotoChecks, summarizeChecks } from '../lib/checks';
import { autoFrame, BACKGROUNDS, createCustomPreset, CUSTOM_PRESET_KEY, getPassportPreset, PASSPORT_PRESETS, SHEET_PAPERS } from '../lib/passport';
import { drawSheet } from '../lib/render';
import { navigate } from '../lib/router';
import { getProjectSummary, replaceProject } from '../lib/storage';
import { clamp, createId, formatMm, toSignedDegrees } from '../lib/units';
import { composeOnBackground, detectFace, isSegmenterCached, segmentPerson, SEGMENTER_MODEL_BYTES } from '../lib/vision';

const INITIAL_EDITS = {
  zoom: 1,
  rotation: 0,
  flipX: false,
  flipY: false,
  cropX: 0,
  cropY: 0,
  filter: 'none',
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
};

const scaleFace = (face, factor) => ({
  ...face,
  box: { x: face.box.x * factor, y: face.box.y * factor, w: face.box.w * factor, h: face.box.h * factor },
  keypoints: face.keypoints.map((point) => ({ x: point.x * factor, y: point.y * factor })),
});

const singleSlotSheet = (frame) => ({
  page: { widthMm: frame.w, heightMm: frame.h },
  perPage: 1,
  slots: [{ index: 0, x: 0, y: 0, w: frame.w, h: frame.h, photo: { x: 0, y: 0, w: frame.w, h: frame.h }, caption: null }],
});

function PhotoFramer({ doc, image, frame, spec, assetsVersion, onChange }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const gestureRef = useRef(null);
  const pointersRef = useRef(new Map());
  const imageRef = useRef(image);
  const { width } = useElementSize(containerRef);
  const displayWidth = Math.min(width, 340 * (frame.w / frame.h) * 1.25);
  const scale = displayWidth / frame.w;
  const displayHeight = frame.h * scale;
  const rect = useMemo(() => ({ x: 0, y: 0, w: frame.w, h: frame.h }), [frame.h, frame.w]);
  imageRef.current = image;

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas || !scale) {
      return undefined;
    }

    const frameId = requestAnimationFrame(() => {
      const ratio = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(displayWidth * ratio);
      canvas.height = Math.round(displayHeight * ratio);
      drawSheet(canvas.getContext('2d'), {
        doc: { ...doc, style: { ...doc.style, frame: 'none', captions: 'off', cutGuides: 'none', borderMm: 0, radiusMm: 0 }, images: [image] },
        sheet: singleSlotSheet(frame),
        pxPerMm: canvas.width / frame.w,
        getSource: (entry) => getProcessedPreview(getAsset(entry.assetId), getEffectParams(entry)),
      });
    });

    return () => cancelAnimationFrame(frameId);
  }, [assetsVersion, displayHeight, displayWidth, doc, frame, image, scale]);

  useEffect(() => {
    const element = canvasRef.current;
    const handleWheel = (event) => {
      event.preventDefault();
      const current = imageRef.current;
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.012 : 0.0018));
      onChange({ zoom: clamp(current.zoom * factor, ZOOM_MIN, ZOOM_MAX) });
    };

    element.addEventListener('wheel', handleWheel, { passive: false });
    return () => element.removeEventListener('wheel', handleWheel);
  }, [onChange]);

  const distance = () => {
    const [a, b] = [...pointersRef.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const headTop = spec.top * frame.h;
  const headHeight = spec.ratio * frame.h;
  const roomForLabels = width - displayWidth >= 180;

  return (
    <div ref={containerRef} className="flex w-full flex-col items-center">
      <div className="relative" style={{ width: displayWidth, height: displayHeight }}>
        <canvas
          ref={canvasRef}
          aria-label="Photo framing. Drag to move, scroll or pinch to zoom."
          className="block h-full w-full cursor-grab touch-none bg-white shadow-paper active:cursor-grabbing"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

            if (pointersRef.current.size === 2) {
              gestureRef.current = { type: 'pinch', distance: distance(), zoom: imageRef.current.zoom };
            } else {
              gestureRef.current = { type: 'pan', x: event.clientX, y: event.clientY };
            }
          }}
          onPointerMove={(event) => {
            if (!pointersRef.current.has(event.pointerId)) {
              return;
            }

            pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            const gesture = gestureRef.current;
            const current = imageRef.current;

            if (gesture?.type === 'pinch' && pointersRef.current.size === 2) {
              onChange({ zoom: clamp(gesture.zoom * (distance() / Math.max(1, gesture.distance)), ZOOM_MIN, ZOOM_MAX) });
            } else if (gesture?.type === 'pan') {
              const placement = getPlacement(current, rect, 'cover');
              onChange(applyPanDelta(current, placement, (event.clientX - gesture.x) / scale, (event.clientY - gesture.y) / scale));
              gesture.x = event.clientX;
              gesture.y = event.clientY;
            }
          }}
          onPointerUp={(event) => {
            pointersRef.current.delete(event.pointerId);
            gestureRef.current = pointersRef.current.size === 1
              ? { type: 'pan', ...[...pointersRef.current.values()][0] }
              : null;
          }}
          onPointerCancel={(event) => {
            pointersRef.current.delete(event.pointerId);
            gestureRef.current = null;
          }}
        />
        <svg
          viewBox={`0 0 ${frame.w} ${frame.h}`}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <g fill="none" strokeWidth={frame.w / 180}>
            <ellipse
              cx={frame.w / 2}
              cy={headTop + headHeight / 2}
              rx={headHeight * 0.37}
              ry={headHeight / 2}
              stroke="rgb(255 255 255 / 0.9)"
              strokeDasharray={`${frame.w / 60} ${frame.w / 80}`}
            />
            <ellipse cx={frame.w / 2} cy={headTop + headHeight / 2} rx={headHeight * 0.37} ry={headHeight / 2} stroke="rgb(0 119 194 / 0.55)" strokeWidth={frame.w / 400} />
            <path d={`M0 ${headTop} H${frame.w} M0 ${headTop + headHeight} H${frame.w}`} stroke="rgb(0 119 194 / 0.6)" strokeDasharray={`${frame.w / 90} ${frame.w / 90}`} />
          </g>
        </svg>
        {roomForLabels && (
          <>
            <span className="pointer-events-none absolute -right-2 translate-x-full text-[11px] text-ink-faint" style={{ top: headTop * scale - 8 }}>Top of head</span>
            <span className="pointer-events-none absolute -right-2 translate-x-full text-[11px] text-ink-faint" style={{ top: (headTop + headHeight) * scale - 8 }}>Chin</span>
          </>
        )}
      </div>
      <p className="num mt-4 text-center text-xs text-ink-faint">
        {formatMm(frame.w)} {'×'} {formatMm(frame.h)} mm, shown larger than actual size.
        {!roomForLabels && ' Dashed lines mark the top of the head and the chin.'}
      </p>
    </div>
  );
}

const CHECK_STYLES = {
  pass: { icon: CheckCircleIcon, tone: 'text-ok' },
  warn: { icon: AlertIcon, tone: 'text-warn' },
  fail: { icon: XCircleIcon, tone: 'text-danger' },
};

function PhotoCheck({ results }) {
  const summary = summarizeChecks(results);
  const passed = results.filter((result) => result.status === 'pass').length;

  return (
    <section aria-label="Photo check" className="w-full max-w-5xl rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[14px] font-semibold text-ink">Photo check</h2>
        <span
          className={cx(
            'num rounded-full px-2.5 py-0.5 text-xs font-semibold',
            summary === 'pass' ? 'bg-ok/12 text-ok' : summary === 'warn' ? 'bg-warn/12 text-warn' : 'bg-danger/12 text-danger',
          )}
        >
          {summary === 'pass' ? 'Looks good' : `${passed} of ${results.length} passed`}
        </span>
      </div>
      <ul className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
        {results.map((result) => {
          const { icon: Icon, tone } = CHECK_STYLES[result.status];

          return (
            <li key={result.key} className="flex gap-2.5">
              <Icon size={17} className={cx('mt-0.5', tone)} />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-ink">{result.label}</span>
                <span className="num block text-xs leading-5 text-ink-soft">{result.detail}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 border-t border-line pt-3 text-xs leading-5 text-ink-faint">
        Check these yourself too: neutral expression, both eyes open, no glare on glasses and no hair across the eyes.
      </p>
    </section>
  );
}

function Step({ number, title, children, aside }) {
  return (
    <section className="border-b border-line px-5 py-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2.5 text-[14px] font-semibold text-ink">
          <span className="num flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-surface">{number}</span>
          {title}
        </h2>
        {aside}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function PhotoPicker({ onFile, loading }) {
  const inputRef = useRef(null);
  const cameraRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:py-16">
      <div>
        <h1 className="text-[2.2rem] text-balance font-semibold leading-[1.05] tracking-[-0.03em] text-ink sm:text-[2.8rem]" style={{ fontStretch: '88%' }}>
          Passport photos at the right size.
        </h1>
        <p className="mt-4 max-w-md text-[16px] leading-7 text-ink-soft">
          Choose a portrait. Snapsheet finds your face, sizes it to the rules for your document, can swap the background for plain white, and lays out copies ready to cut.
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
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-raised text-ink-soft">
            <UploadIcon size={22} />
          </span>
          <p className="mt-4 text-[15px] font-semibold text-ink">{loading ? 'Opening photo' : 'Drop a portrait here'}</p>
          <p className="mt-1 text-[13px] text-ink-soft">JPG, PNG, WebP or iPhone HEIC. It stays on this device.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={loading}>Choose a photo</Button>
            {isTouch && (
              <Button variant="secondary" onClick={() => cameraRef.current?.click()} disabled={loading}>Take a photo</Button>
            )}
          </div>
          <input ref={inputRef} type="file" accept="image/*,.heic,.heif" className="hidden" onChange={(event) => onFile(event.target.files?.[0])} />
          <input ref={cameraRef} type="file" accept="image/*" capture="user" className="hidden" onChange={(event) => onFile(event.target.files?.[0])} />
        </div>
      </div>

      <div className="lg:pt-3">
        <h2 className="text-[15px] font-semibold text-ink">For a photo that gets accepted</h2>
        <ul className="mt-4 space-y-4">
          {[
            ['Face the camera', 'Look straight ahead with a neutral expression and both eyes open.'],
            ['Use even light', 'Daylight from a window in front of you works well. Avoid shadows on your face and behind you.'],
            ['Leave some room', 'Keep your whole head and the top of your shoulders in the shot, with space above your hair.'],
            ['Take it from arm’s length or further', 'Close-up phone selfies distort faces. Ask someone to take it from about 1.5 m away.'],
          ].map(([title, text]) => (
            <li key={title} className="flex gap-3">
              <CheckIcon size={18} className="mt-0.5 text-ok" />
              <span>
                <span className="block text-[14px] font-medium text-ink">{title}</span>
                <span className="block text-[13px] leading-5 text-ink-soft">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-6 rounded-xl bg-surface px-4 py-3 text-[13px] leading-5 text-ink-soft ring-1 ring-line">
          Photo rules differ by country and change over time. Check the latest requirements with the office that issues your document before you print.
        </p>
      </div>
    </div>
  );
}

export default function Passport() {
  const toast = useToast();
  const assetsVersion = useSyncExternalStore(subscribeAssets, getAssetsVersion);
  const [source, setSource] = useState(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [face, setFace] = useState(null);
  const [faceStatus, setFaceStatus] = useState('idle');
  const [presetKey, setPresetKey] = useState(PASSPORT_PRESETS[0].key);
  const [backgroundKey, setBackgroundKey] = useState('original');
  const [backgroundStatus, setBackgroundStatus] = useState({ state: 'idle' });
  const [processed, setProcessed] = useState({});
  const [edits, setEdits] = useState(INITIAL_EDITS);
  const [tooTight, setTooTight] = useState(false);
  const [paperSize, setPaperSize] = useState('4x6');
  const [copiesSetting, setCopiesSetting] = useState(null);
  const [cutLines, setCutLines] = useState(true);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [view, setView] = useState('photo');
  const [customSize, setCustomSize] = useState({ widthMm: 35, heightMm: 45 });
  const [checks, setChecks] = useState(null);
  const mattePromiseRef = useRef(null);
  const sourceRef = useRef(null);

  const preset = useMemo(
    () => (presetKey === CUSTOM_PRESET_KEY ? createCustomPreset(customSize.widthMm, customSize.heightMm) : getPassportPreset(presetKey)),
    [customSize, presetKey],
  );
  const frame = useMemo(() => ({ w: preset.widthMm, h: preset.heightMm }), [preset]);
  const countries = useMemo(() => [...new Set(PASSPORT_PRESETS.map((option) => option.country))], []);
  const workingAsset = (backgroundKey !== 'original' && processed[backgroundKey]) || source;
  const hasCaption = caption.trim().length > 0;

  const { sheet, baseDoc } = useMemo(() => {
    const defaults = createDefaultDoc();
    const make = (orientation) => ({
      ...defaults,
      name: `Passport photos ${formatMm(frame.w)}x${formatMm(frame.h)}`,
      paper: { ...defaults.paper, size: paperSize, orientation },
      layout: { ...defaults.layout, mode: 'size', photo: { key: 'custom', widthMm: frame.w, heightMm: frame.h }, gapMm: 1, marginMm: 4 },
      style: { ...defaults.style, cutGuides: cutLines ? 'lines' : 'none', captions: hasCaption ? 'custom' : 'off', captionPosition: 'inside', captionSizeMm: 2.2 },
    });
    const portrait = make('portrait');
    const landscape = make('landscape');
    const portraitSheet = computeSheet(portrait);
    const landscapeSheet = computeSheet(landscape);

    return landscapeSheet.perPage > portraitSheet.perPage
      ? { sheet: landscapeSheet, baseDoc: landscape }
      : { sheet: portraitSheet, baseDoc: portrait };
  }, [cutLines, frame, hasCaption, paperSize]);

  const maxCopies = Math.max(1, sheet.perPage);
  const copies = clamp(copiesSetting ?? maxCopies, 1, maxCopies);

  const image = useMemo(() => (workingAsset
    ? {
        id: 'passport-photo',
        assetId: workingAsset.id,
        name: workingAsset.name,
        width: workingAsset.width,
        height: workingAsset.height,
        lastModified: 0,
        group: 'passport',
        caption: caption.trim(),
        ...edits,
      }
    : null), [caption, edits, workingAsset]);

  const doc = useMemo(() => ({
    ...baseDoc,
    images: image ? Array.from({ length: copies }, (_, index) => ({ ...image, id: `passport-${index}` })) : [],
  }), [baseDoc, copies, image]);

  const align = useCallback((faceData, asset, targetPreset) => {
    if (!faceData || !asset) {
      return;
    }

    const result = autoFrame(
      faceData,
      { width: asset.width, height: asset.height },
      { w: targetPreset.widthMm, h: targetPreset.heightMm },
      targetPreset.head,
    );
    setEdits((current) => ({ ...current, rotation: result.rotation, zoom: result.zoom, cropX: result.cropX, cropY: result.cropY, flipX: false, flipY: false }));
    setTooTight(result.tooTight);
  }, []);

  useEffect(() => {
    if (face && source) {
      align(face, source, preset);
    }
    // Re-frame only when the document size changes.
  }, [preset]);

  // Automatic photo check, re-run shortly after each change.
  useEffect(() => {
    if (!image || !source || faceStatus === 'detecting' || faceStatus === 'idle') {
      setChecks(null);
      return undefined;
    }

    const timer = setTimeout(() => {
      const workingFace = face ? scaleFace(face, image.width / source.width) : null;
      const pxPerMm = 6;
      const canvas = createCanvas(frame.w * pxPerMm, frame.h * pxPerMm);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      drawSheet(context, {
        doc: { ...doc, style: { ...doc.style, captions: 'off', cutGuides: 'none' }, images: [image] },
        sheet: singleSlotSheet(frame),
        pxPerMm: canvas.width / frame.w,
        getSource: (entry) => getProcessedPreview(getAsset(entry.assetId), getEffectParams(entry)),
      });
      setChecks(runPhotoChecks({
        face: workingFace,
        image,
        frame,
        preset,
        backgroundReplaced: backgroundKey !== 'original' && Boolean(processed[backgroundKey]),
        pixels: context.getImageData(0, 0, canvas.width, canvas.height),
        pxPerMm: canvas.width / frame.w,
      }));
    }, 220);

    return () => clearTimeout(timer);
  }, [assetsVersion, backgroundKey, doc, face, faceStatus, frame, image, preset, processed, source]);

  const handleFile = async (file) => {
    if (!file) {
      return;
    }

    if (!isImageFile(file)) {
      toast({ tone: 'error', message: 'That file isn’t a photo. Choose a JPG, PNG, WebP or HEIC image.' });
      return;
    }

    setLoadingPhoto(true);

    try {
      const asset = await importFile(file);
      sourceRef.current = asset.id;
      mattePromiseRef.current = null;
      setSource(asset);
      setProcessed({});
      setBackgroundKey('original');
      setBackgroundStatus({ state: 'idle' });
      setEdits(INITIAL_EDITS);
      setTooTight(false);
      setFace(null);
      setFaceStatus('detecting');

      try {
        const found = await detectFace(asset.preview);

        if (sourceRef.current !== asset.id) {
          return;
        }

        if (!found) {
          setFaceStatus('none');
          return;
        }

        const scaled = scaleFace(found, asset.width / asset.preview.width);
        setFace(scaled);
        setFaceStatus('found');
        align(scaled, asset, preset);
      } catch (error) {
        console.error(error);
        setFaceStatus('error');
      }
    } catch {
      toast({ tone: 'error', message: 'That photo couldn’t be opened. Try another file.' });
    } finally {
      setLoadingPhoto(false);
    }
  };

  const chooseBackground = async (key) => {
    setBackgroundKey(key);

    if (key === 'original' || processed[key] || !source) {
      return;
    }

    const color = BACKGROUNDS.find((background) => background.key === key).color;
    const sourceId = source.id;

    try {
      if (!mattePromiseRef.current) {
        const cached = await isSegmenterCached();
        setBackgroundStatus(cached ? { state: 'working' } : { state: 'model', progress: 0 });
        mattePromiseRef.current = segmentPerson(source.preview, (progress) => setBackgroundStatus({ state: 'model', progress }));
        mattePromiseRef.current.catch(() => {
          mattePromiseRef.current = null;
        });
      }

      const matte = await mattePromiseRef.current;
      setBackgroundStatus({ state: 'working' });
      const full = await decodeFullImage(source);
      const composed = composeOnBackground(full, matte, color);
      const blob = await canvasToBlob(composed, 'image/jpeg', 0.95);
      releaseCanvas(composed);
      const asset = await importBlob(blob, `${source.name.replace(/\.[^.]+$/, '')}-${key}.jpg`);

      if (sourceRef.current !== sourceId) {
        return;
      }

      setProcessed((current) => ({ ...current, [key]: asset }));
      setBackgroundStatus({ state: 'ready' });
    } catch (error) {
      console.error(error);

      if (sourceRef.current === sourceId) {
        setBackgroundKey('original');
        setBackgroundStatus({ state: 'error' });
        toast({ tone: 'error', message: 'Background removal couldn’t run. It needs a one-time model download, so check your connection and try again.' });
      }
    }
  };

  const updateEdits = useCallback((patch) => setEdits((current) => ({ ...current, ...patch })), []);

  const run = async (kind, task) => {
    setBusy(kind);

    try {
      await task();
    } catch (error) {
      console.error(error);
      toast({ tone: 'error', message: 'That didn’t finish. Try again, or use a smaller paper size.' });
    } finally {
      setBusy(null);
    }
  };

  const downloadSheet = () => run('pdf', async () => {
    const result = await exportPdf({ doc, sheet, dpi: 300, compression: 'jpeg' });
    downloadBlob(result.blob, result.fileName);
    toast({ tone: 'success', message: `Downloaded ${result.fileName}. Print at 100% scale.` });
  });

  const downloadPhoto = () => run('photo', async () => {
    const result = await exportSinglePhoto({ doc, image: doc.images[0], widthMm: frame.w, heightMm: frame.h, dpi: 600 });
    downloadBlob(result.blob, result.fileName);
    toast({ tone: 'success', message: `Saved a ${result.widthPx} × ${result.heightPx} px photo for online forms` });
  });

  const print = () => run('print', async () => {
    await printSheets({ doc, sheet, dpi: 300 });
    toast({ message: 'In the print dialog, set the scale to 100% (Actual size).', duration: 8000 });
  });

  const openInStudio = (force = false) => run('studio', async () => {
    if (!force && await getProjectSummary()) {
      setConfirmReplace(true);
      return;
    }

    const group = createId();
    await replaceProject({
      ...doc,
      name: `Passport photos, ${preset.label}`,
      images: doc.images.map((entry) => ({ ...entry, id: createId(), group })),
    }, getAsset);
    navigate('/studio');
  });

  const signed = toSignedDegrees(edits.rotation);
  const quarter = Math.round(signed / 90) * 90;

  return (
    <div className={cx('flex min-h-dvh flex-col bg-desk', source && 'lg:h-dvh lg:overflow-hidden')}>
      <ToolHeader
        current="passport"
        actions={source && <Button variant="ghost" size="sm" onClick={() => setSource(null)}>New photo</Button>}
      />

      {!source || !image ? (
        <PhotoPicker onFile={handleFile} loading={loadingPhoto} />
      ) : (
        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_400px]">
          <main className="scroll-quiet flex flex-col items-center gap-6 px-4 py-6 sm:px-8 lg:overflow-y-auto lg:py-10">
            <Segmented
              label="Preview"
              className="w-full max-w-xs xl:hidden"
              value={view}
              onChange={setView}
              options={[{ value: 'photo', label: 'Photo' }, { value: 'sheet', label: 'Sheet' }]}
            />

            {(faceStatus === 'none' || faceStatus === 'error' || tooTight) && (
              <p className="flex w-full max-w-xl gap-2 rounded-xl bg-warn/10 px-4 py-3 text-[13px] leading-5 text-warn">
                <AlertIcon size={16} className="mt-0.5" />
                {faceStatus === 'none' && 'No face was found. Line up the head with the guide by dragging and zooming.'}
                {faceStatus === 'error' && 'Face detection couldn’t load. Line up the head with the guide by hand.'}
                {faceStatus === 'found' && tooTight && 'The face is too close to the edges of this photo to frame it to spec. A photo taken from further away will work better.'}
              </p>
            )}

            <div className="grid w-full max-w-5xl items-start gap-10 xl:grid-cols-2">
              <div className={cx('w-full', view !== 'photo' && 'max-xl:hidden')}>
                <PhotoFramer doc={doc} image={image} frame={frame} spec={preset.head} assetsVersion={assetsVersion} onChange={updateEdits} />
              </div>
              <div className={cx('w-full', view !== 'sheet' && 'max-xl:hidden')}>
                <SheetPreview doc={doc} sheet={sheet} assetsVersion={assetsVersion} />
                <p className="num mt-4 text-center text-xs text-ink-faint">
                  {copies} {copies === 1 ? 'photo' : 'photos'} on {SHEET_PAPERS.find((paper) => paper.size === paperSize)?.label}
                </p>
              </div>
            </div>

            {checks && <PhotoCheck results={checks} />}
          </main>

          <aside className="border-line bg-surface lg:flex lg:min-h-0 lg:flex-col lg:border-l">
            <div className="scroll-quiet lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
              <Step number={1} title="Document">
                <Select label="Document" value={presetKey} onChange={setPresetKey}>
                  {countries.map((country) => (
                    <optgroup key={country} label={country}>
                      {PASSPORT_PRESETS.filter((option) => option.country === country).map((option) => (
                        <option key={option.key} value={option.key}>
                          {option.label}, {formatMm(option.widthMm)} {'\u00D7'} {formatMm(option.heightMm)} mm
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  <optgroup label="Other">
                    <option value={CUSTOM_PRESET_KEY}>Custom size</option>
                  </optgroup>
                </Select>
                {presetKey === CUSTOM_PRESET_KEY && (
                  <div className="grid grid-cols-2 gap-2">
                    <NumberInput label="W" suffix="mm" min={15} max={120} value={customSize.widthMm} onChange={(widthMm) => setCustomSize((current) => ({ ...current, widthMm }))} />
                    <NumberInput label="H" suffix="mm" min={15} max={150} value={customSize.heightMm} onChange={(heightMm) => setCustomSize((current) => ({ ...current, heightMm }))} />
                  </div>
                )}
                <p className="text-xs leading-5 text-ink-soft">
                  {preset.headGuide}. Rules change, so check the latest requirements with the issuing office before printing.
                </p>
              </Step>

              <Step number={2} title="Background">
                <div role="radiogroup" aria-label="Background" className="flex flex-wrap gap-2">
                  {BACKGROUNDS.map((background) => {
                    const selected = backgroundKey === background.key;

                    return (
                      <button
                        key={background.key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => chooseBackground(background.key)}
                        disabled={backgroundStatus.state === 'model' || backgroundStatus.state === 'working'}
                        className={cx(
                          'flex items-center gap-2 rounded-lg py-1.5 pl-1.5 pr-3 text-[13px] transition-colors disabled:cursor-wait',
                          selected ? 'bg-accent-wash font-medium text-ink ring-2 ring-accent' : 'text-ink-soft ring-1 ring-line hover:bg-raised',
                        )}
                      >
                        <span
                          className="h-6 w-6 overflow-hidden rounded-md ring-1 ring-inset ring-black/10"
                          style={{ background: background.color ?? undefined }}
                        >
                          {!background.color && source.thumbUrl && <img src={source.thumbUrl} alt="" className="h-full w-full object-cover" />}
                        </span>
                        {background.label}
                      </button>
                    );
                  })}
                </div>
                {backgroundStatus.state === 'model' && (
                  <div className="space-y-1.5" role="status">
                    <p className="num text-xs text-ink-soft">
                      Downloading the background model, {Math.round(SEGMENTER_MODEL_BYTES / 1e6)} MB, one time only
                    </p>
                    <div className="h-1 overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round((backgroundStatus.progress ?? 0) * 100)}%` }} />
                    </div>
                  </div>
                )}
                {backgroundStatus.state === 'working' && <p className="text-xs text-ink-soft" role="status">Replacing the background on this device</p>}
                {backgroundKey === 'original' && backgroundStatus.state !== 'model' && backgroundStatus.state !== 'working' && (
                  <p className="text-xs leading-5 text-ink-faint">Most offices want a plain white or light background.</p>
                )}
              </Step>

              <Step
                number={3}
                title="Framing"
                aside={face && (
                  <Button size="sm" variant="ghost" onClick={() => align(face, source, preset)}>
                    <WandIcon size={15} />
                    Auto-align
                  </Button>
                )}
              >
                <p className={cx('flex items-center gap-1.5 text-xs', faceStatus === 'found' ? 'text-ok' : 'text-ink-soft')} role="status">
                  {faceStatus === 'detecting' && 'Finding the face'}
                  {faceStatus === 'found' && (
                    <>
                      <CheckIcon size={14} />
                      Face found, straightened and sized to the guide
                    </>
                  )}
                  {(faceStatus === 'none' || faceStatus === 'error') && 'Drag the photo and zoom until the head fits the oval.'}
                </p>
                <Slider
                  label="Zoom"
                  min={ZOOM_MIN}
                  max={ZOOM_MAX}
                  value={edits.zoom}
                  format={(value) => `${Math.round(value * 100)}%`}
                  onChange={(zoom) => updateEdits({ zoom })}
                />
                <Slider
                  label="Straighten"
                  min={-20}
                  max={20}
                  step={0.25}
                  value={clamp(signed - quarter, -20, 20)}
                  format={(value) => `${value > 0 ? '+' : ''}${value.toFixed(1)}°`}
                  onChange={(value) => updateEdits({ rotation: quarter + value })}
                />
                <Slider
                  label="Brightness"
                  min={-0.6}
                  max={0.6}
                  value={edits.brightness}
                  format={(value) => `${value > 0 ? '+' : ''}${Math.round(value * 100)}`}
                  onChange={(brightness) => updateEdits({ brightness })}
                />
              </Step>

              <Step number={4} title="Sheet">
                <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-2">
                  <Field label="Paper">
                    <Select label="Paper" value={paperSize} onChange={(size) => { setPaperSize(size); setCopiesSetting(null); }}>
                      {SHEET_PAPERS.map((paper) => <option key={paper.size} value={paper.size}>{paper.label}</option>)}
                    </Select>
                  </Field>
                  <Field label="Copies">
                    <Stepper label="copies" value={copies} min={1} max={maxCopies} onChange={setCopiesSetting} />
                  </Field>
                </div>
                <Switch checked={cutLines} onChange={setCutLines} label="Cut lines" description="Thin grey lines around each photo for trimming." />
                <Field label="Name or date on each photo" hint="Printed on a white strip at the bottom, like a studio print. Leave empty if your form doesn’t allow it.">
                  <input className="field" value={caption} maxLength={40} placeholder="e.g. Asha Verma, 28.10.2026" onChange={(event) => setCaption(event.target.value)} />
                </Field>
              </Step>
            </div>

            <div className="space-y-2 border-t border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <Button variant="primary" size="lg" className="w-full" onClick={downloadSheet} disabled={Boolean(busy)}>
                <DownloadIcon size={17} />
                {busy === 'pdf' ? 'Preparing PDF' : 'Download sheet as PDF'}
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={print} disabled={Boolean(busy)}>
                  <PrinterIcon size={16} />
                  {busy === 'print' ? 'Preparing' : 'Print'}
                </Button>
                <Button variant="secondary" onClick={downloadPhoto} disabled={Boolean(busy)} title="One photo at 600 DPI, for online applications">
                  <FileIcon size={16} />
                  {busy === 'photo' ? 'Saving' : 'Single photo'}
                </Button>
              </div>
              <Button variant="ghost" className="w-full" onClick={() => openInStudio(false)} disabled={Boolean(busy)}>
                <LayoutIcon size={16} />
                Edit the sheet in the studio
              </Button>
            </div>
          </aside>
        </div>
      )}

      <Dialog
        open={confirmReplace}
        onClose={() => setConfirmReplace(false)}
        title="Replace your studio sheet?"
        description="The studio keeps one sheet on this device. Opening these passport photos there replaces it."
        footer={(
          <>
            <Button variant="ghost" onClick={() => setConfirmReplace(false)}>Keep my sheet</Button>
            <Button
              variant="primary"
              onClick={() => {
                setConfirmReplace(false);
                openInStudio(true);
              }}
            >
              Replace and open
            </Button>
          </>
        )}
      >
        <p className="text-[13px] leading-5 text-ink-soft">Download the current studio sheet first if you want to keep a copy of it.</p>
      </Dialog>
    </div>
  );
}
