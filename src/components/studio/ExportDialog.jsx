import { useState } from 'react';
import {
  canShareFiles,
  downloadBlob,
  EXPORT_FORMATS,
  EXPORT_QUALITIES,
  exportImages,
  exportPdf,
  getExportPlan,
  shareBlob,
} from '../../lib/export';
import { getPageCount, isLowQuality } from '../../lib/layout';
import { getPaperLabel } from '../../lib/paper';
import { Button, cx, Segmented, Switch } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { AlertIcon, DownloadIcon, ShareIcon } from '../ui/icons';
import { useToast } from '../ui/Toasts';
import { getImageDpi } from './Inspector';

export function ExportDialog({ open, onClose, doc, sheet }) {
  const toast = useToast();
  const [format, setFormat] = useState('pdf');
  const [dpi, setDpi] = useState(300);
  const [smallPdf, setSmallPdf] = useState(true);
  const [progress, setProgress] = useState(null);
  const pageCount = getPageCount(doc.images.length, sheet.perPage);
  const lowResCount = new Set(
    doc.images.filter((image) => {
      const imageDpi = getImageDpi(doc, sheet, image);
      return imageDpi !== null && isLowQuality(imageDpi);
    }).map((image) => image.group),
  ).size;
  const shareable = canShareFiles();
  const busy = progress !== null;

  const run = async (mode) => {
    setProgress({ done: 0, total: pageCount });
    const onProgress = (done, total) => setProgress({ done, total });

    try {
      const result = format === 'pdf'
        ? await exportPdf({ doc, sheet, dpi, compression: smallPdf ? 'jpeg' : 'png', onProgress })
        : await exportImages({ doc, sheet, dpi, format, onProgress });

      if (mode === 'share') {
        await shareBlob(result.blob, result.fileName, doc.name);
      } else {
        downloadBlob(result.blob, result.fileName);
        toast({ tone: 'success', message: `Downloaded ${result.fileName}` });
      }

      if (result.plan.reduced) {
        toast({ tone: 'info', message: `This device can't make images that large, so it exported at ${result.plan.dpi} DPI.` });
      }

      onClose();
    } catch (error) {
      if (error?.name !== 'AbortError') {
        console.error(error);
        toast({ tone: 'error', message: 'Export stopped before finishing. Try a lower quality, or fewer pages at once.' });
      }
    } finally {
      setProgress(null);
    }
  };

  const formatOption = EXPORT_FORMATS.find((option) => option.key === format);

  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onClose}
      dismissible={!busy}
      title="Export"
      description={`${pageCount} ${pageCount === 1 ? 'page' : 'pages'}, ${getPaperLabel(doc.paper)} ${doc.paper.orientation}`}
      footer={
        <>
          {busy ? (
            <div className="mr-auto flex min-w-0 flex-1 items-center gap-3" role="status">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
              </div>
              <span className="num shrink-0 text-xs text-ink-soft">
                {progress.done < progress.total ? `Page ${progress.done + 1} of ${progress.total}` : 'Finishing'}
              </span>
            </div>
          ) : (
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
          )}
          {shareable && (
            <Button variant="secondary" onClick={() => run('share')} disabled={busy || doc.images.length === 0}>
              <ShareIcon size={16} />
              Share
            </Button>
          )}
          <Button variant="primary" onClick={() => run('download')} disabled={busy || doc.images.length === 0} data-autofocus>
            <DownloadIcon size={16} />
            Download {formatOption.label}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="space-y-1.5">
          <p className="text-[13px] font-medium text-ink">Format</p>
          <Segmented
            label="Format"
            value={format}
            onChange={setFormat}
            options={EXPORT_FORMATS.map((option) => ({ value: option.key, label: option.label }))}
          />
          <p className="text-xs leading-5 text-ink-faint">
            {format === 'pdf' && 'One file with every page, at its exact paper size. Best for printing.'}
            {format === 'jpeg' && (pageCount > 1 ? 'One image per page, delivered together in a ZIP file.' : 'A high-quality image you can send to a photo lab.')}
            {format === 'png' && (pageCount > 1 ? 'Lossless images, one per page, in a ZIP file.' : 'Lossless image. Larger file than JPG.')}
          </p>
        </div>

        <div className="space-y-1.5">
          <p className="text-[13px] font-medium text-ink">Quality</p>
          <div role="radiogroup" aria-label="Quality" className="grid gap-1.5">
            {EXPORT_QUALITIES.map((quality) => {
              const plan = getExportPlan(sheet.page, quality.dpi);
              const selected = dpi === quality.dpi;

              return (
                <button
                  key={quality.dpi}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setDpi(quality.dpi)}
                  className={cx(
                    'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors',
                    selected ? 'bg-accent-wash ring-2 ring-accent' : 'ring-1 ring-line hover:bg-raised',
                  )}
                >
                  <span className={cx('flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2', selected ? 'border-accent' : 'border-line')}>
                    {selected && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-ink">
                      {quality.label} <span className="num font-normal text-ink-soft">{quality.dpi} DPI</span>
                    </span>
                    <span className="block text-xs text-ink-faint">{quality.hint}</span>
                  </span>
                  <span className="num shrink-0 text-right text-xs text-ink-faint">
                    {plan.widthPx} {'×'} {plan.heightPx}
                    {plan.reduced && <span className="block text-warn">limited to {plan.dpi} DPI</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {format === 'pdf' && (
          <Switch
            checked={smallPdf}
            onChange={setSmallPdf}
            label="Smaller file"
            description="Stores pages as high-quality JPG. Turn off for lossless pages, at several times the size."
          />
        )}

        {lowResCount > 0 && (
          <p className="flex gap-2 rounded-lg bg-warn/10 px-3 py-2.5 text-xs leading-5 text-warn">
            <AlertIcon size={15} className="mt-0.5" />
            {lowResCount === 1 ? 'One photo is' : `${lowResCount} photos are`} below 150 DPI at print size and may look soft. Higher export quality won't add detail that isn't in the original.
          </p>
        )}
      </div>
    </Dialog>
  );
}
