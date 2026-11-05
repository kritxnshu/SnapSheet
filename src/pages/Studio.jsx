import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { ExportDialog } from '../components/studio/ExportDialog';
import { Inspector } from '../components/studio/Inspector';
import { LayoutPanel } from '../components/studio/LayoutPanel';
import { PhotosPanel } from '../components/studio/PhotosPanel';
import { SheetCanvas } from '../components/studio/SheetCanvas';
import { ShortcutsDialog } from '../components/studio/ShortcutsDialog';
import { StylePanel } from '../components/studio/StylePanel';
import { TopBar } from '../components/studio/TopBar';
import { cx, IconButton, Segmented } from '../components/ui/controls';
import { CloseIcon, ImagesIcon, LayoutIcon, PaletteIcon, SlidersIcon, UploadIcon } from '../components/ui/icons';
import { useToast } from '../components/ui/Toasts';
import { getAsset, getAssetsVersion, importFiles, isImageFile, restoreAsset, subscribeAssets } from '../lib/assets';
import {
  addImages,
  copyLookToAll,
  createDefaultDoc,
  createImageEntry,
  duplicateImages,
  fillPage,
  getGroupMembers,
  IMAGE_EDIT_DEFAULTS,
  moveImage,
  normalizeDoc,
  removeGroups,
  removeImages,
  setGroupCount,
  sortImages,
  swapImages,
  unlinkImage,
  updateImages,
} from '../lib/doc';
import { printSheets } from '../lib/export';
import { createHistory, historyReducer } from '../lib/history';
import { applyPanDelta, computeSheet, getPageCount, getPlacement, ZOOM_MAX, ZOOM_MIN } from '../lib/layout';
import { isTypingTarget } from '../lib/platform';
import { navigate, useLocation } from '../lib/router';
import { loadProject, saveProject } from '../lib/storage';
import { getTemplate, applyTemplate } from '../lib/templates';
import { useTheme } from '../lib/theme';
import { clamp, normalizeDegrees } from '../lib/units';

const PANELS = [
  { value: 'photos', label: 'Photos', icon: <ImagesIcon size={18} /> },
  { value: 'layout', label: 'Layout', icon: <LayoutIcon size={18} /> },
  { value: 'style', label: 'Style', icon: <PaletteIcon size={18} /> },
];

const SORT_LABELS = {
  name: 'Sorted by file name',
  date: 'Sorted by file date',
  reverse: 'Order reversed',
  shuffle: 'Photos shuffled',
};

export default function Studio() {
  const toast = useToast();
  const { theme, toggleTheme } = useTheme();
  const { query } = useLocation();
  const [history, dispatch] = useReducer(historyReducer, undefined, () => createHistory(createDefaultDoc()));
  const doc = history.present;
  const assetsVersion = useSyncExternalStore(subscribeAssets, getAssetsVersion);
  const sheet = useMemo(
    () => computeSheet({ paper: doc.paper, layout: doc.layout, style: doc.style }),
    [doc.paper, doc.layout, doc.style],
  );
  const pageCount = getPageCount(doc.images.length, sheet.perPage);

  const [status, setStatus] = useState('loading');
  const [saveState, setSaveState] = useState('idle');
  const [pageIndex, setPageIndex] = useState(0);
  const [selection, setSelection] = useState([]);
  const [cropId, setCropId] = useState(null);
  const [importing, setImporting] = useState(null);
  const [panel, setPanel] = useState('photos');
  const [mobilePanel, setMobilePanel] = useState(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [fileDragActive, setFileDragActive] = useState(false);

  const fileInputRef = useRef(null);
  const docRef = useRef(doc);
  const sheetRef = useRef(sheet);
  const keyCommitTimer = useRef(null);
  docRef.current = doc;
  sheetRef.current = sheet;

  const apply = useCallback((updater, options) => {
    dispatch({ type: 'apply', updater, transient: Boolean(options?.transient) });
  }, []);
  const commit = useCallback(() => dispatch({ type: 'commit' }), []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);

  const commitSoon = useCallback(() => {
    clearTimeout(keyCommitTimer.current);
    keyCommitTimer.current = setTimeout(commit, 450);
  }, [commit]);

  const showPageOf = useCallback((id) => {
    const index = docRef.current.images.findIndex((image) => image.id === id);
    const perPage = sheetRef.current.perPage;

    if (index >= 0 && perPage > 0) {
      setPageIndex(Math.floor(index / perPage));
    }
  }, []);

  // Restore the autosaved sheet, then apply a template if one was requested.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const project = await loadProject();

        if (project && !cancelled) {
          const restored = new Set();
          await Promise.all(project.assets.map(async (record) => {
            try {
              await restoreAsset(record);
              restored.add(record.id);
            } catch {
              // A photo that no longer decodes is dropped from the sheet below.
            }
          }));

          const loaded = normalizeDoc(project.doc);
          const missing = loaded.images.filter((image) => !restored.has(image.assetId)).length;
          loaded.images = loaded.images.filter((image) => restored.has(image.assetId));

          if (!cancelled) {
            dispatch({ type: 'reset', present: loaded });

            if (missing > 0) {
              toast({ tone: 'error', message: `${missing} saved ${missing === 1 ? 'photo' : 'photos'} could not be restored.` });
            }
          }
        }
      } catch {
        if (!cancelled) {
          setSaveState('error');
        }
      }

      if (cancelled) {
        return;
      }

      const template = getTemplate(query.get('template'));

      if (template) {
        dispatch({ type: 'apply', updater: (current) => applyTemplate(current, template) });
        setPanel('layout');
        toast({ tone: 'success', message: `Using the ${template.label.toLowerCase()} layout` });
        navigate('/studio', { replace: true });
      }

      setStatus('ready');
    })();

    return () => {
      cancelled = true;
    };
    // Runs once on mount; the template is read from the URL at that moment.
  }, []);

  // Autosave shortly after each change.
  useEffect(() => {
    if (status !== 'ready') {
      return undefined;
    }

    const timer = setTimeout(() => {
      setSaveState('saving');
      saveProject(doc, getAsset)
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('error'));
    }, 600);

    return () => clearTimeout(timer);
  }, [doc, status]);

  useEffect(() => {
    const flush = () => {
      if (status === 'ready') {
        saveProject(docRef.current, getAsset).catch(() => undefined);
      }
    };

    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [status]);

  useEffect(() => {
    setPageIndex((current) => Math.min(current, pageCount - 1));
  }, [pageCount]);

  useEffect(() => {
    const ids = new Set(doc.images.map((image) => image.id));
    setSelection((current) => (current.every((id) => ids.has(id)) ? current : current.filter((id) => ids.has(id))));
    setCropId((current) => (current && !ids.has(current) ? null : current));
  }, [doc.images]);

  useEffect(() => () => clearTimeout(keyCommitTimer.current), []);

  const addFiles = useCallback(async (fileList) => {
    const files = Array.from(fileList ?? []);
    const photos = files.filter(isImageFile);

    if (!photos.length) {
      if (files.length) {
        toast({ tone: 'error', message: "Those files aren't photos Snapsheet can open. Try JPG, PNG, WebP or HEIC." });
      }
      return;
    }

    setImporting({ done: 0, total: photos.length });
    const { imported, failed } = await importFiles(photos, (done, total) => setImporting({ done, total }));
    setImporting(null);

    if (imported.length) {
      const startIndex = docRef.current.images.length;
      const entries = imported.map((asset) => createImageEntry(asset));
      apply((current) => addImages(current, entries));

      if (sheetRef.current.perPage > 0) {
        setPageIndex(Math.floor(startIndex / sheetRef.current.perPage));
      }

      toast({ tone: 'success', message: `Added ${imported.length} ${imported.length === 1 ? 'photo' : 'photos'}` });
    }

    if (failed.length) {
      toast({
        tone: 'error',
        message: `${failed.length === 1 ? `${failed[0].name} couldn't` : `${failed.length} files couldn't`} be opened. The file may be damaged or in an unsupported format.`,
      });
    }
  }, [apply, toast]);

  const openFilePicker = useCallback(() => fileInputRef.current?.click(), []);

  const select = useCallback((id, { additive = false } = {}) => {
    setCropId((current) => (current && current !== id ? null : current));
    setSelection((current) => {
      if (!additive) {
        return [id];
      }

      return current.includes(id) ? current.filter((existing) => existing !== id) : [...current, id];
    });
  }, []);

  const removeWithUndo = useCallback((ids, message) => {
    apply((current) => removeImages(current, ids));
    setSelection([]);
    setCropId(null);
    toast({ message, action: { label: 'Undo', onClick: undo } });
  }, [apply, toast, undo]);

  const actions = useMemo(() => ({
    update: (ids, patch, options) => apply((current) => updateImages(current, ids, patch), options),
    commit,
    rotate: (ids, delta) => apply((current) => updateImages(current, ids, (image) => ({ rotation: normalizeDegrees((image.rotation ?? 0) + delta) }))),
    flip: (ids, axis) => apply((current) => updateImages(current, ids, (image) => (axis === 'x' ? { flipX: !image.flipX } : { flipY: !image.flipY }))),
    remove: (ids) => removeWithUndo(ids, ids.length === 1 ? 'Photo removed' : `${ids.length} photos removed`),
    setCopies: (id, count) => apply((current) => setGroupCount(current, id, count)),
    fillPage: (id) => {
      const preview = fillPage(docRef.current, id, sheetRef.current.perPage);

      if (!preview.added) {
        return;
      }

      apply((current) => fillPage(current, id, sheetRef.current.perPage).doc);
      toast({
        tone: 'success',
        message: preview.newPage ? `Added a new page with ${preview.added} copies` : `Filled the page with ${preview.added} more ${preview.added === 1 ? 'copy' : 'copies'}`,
        action: { label: 'Undo', onClick: undo },
      });
    },
    unlink: (id) => {
      apply((current) => unlinkImage(current, id));
      toast('This copy now has its own edits');
    },
    copyLook: (id) => {
      apply((current) => copyLookToAll(current, id));
      toast({ tone: 'success', message: 'Look applied to every photo', action: { label: 'Undo', onClick: undo } });
    },
    resetEdits: (ids) => apply((current) => updateImages(current, ids, { ...IMAGE_EDIT_DEFAULTS })),
    toggleCrop: (id) => {
      showPageOf(id);
      setSelection([id]);
      setCropId((current) => (current === id ? null : id));
    },
    selectOnly: (id) => {
      showPageOf(id);
      setSelection([id]);
    },
    clearSelection: () => {
      setSelection([]);
      setCropId(null);
    },
  }), [apply, commit, removeWithUndo, showPageOf, toast, undo]);

  const handlePrint = useCallback(async () => {
    if (!docRef.current.images.length || printing) {
      return;
    }

    setPrinting(true);

    try {
      await printSheets({ doc: docRef.current, sheet: sheetRef.current, dpi: 300 });
      toast({ message: 'In the print dialog, set the scale to 100% (Actual size) so photos print at their true size.', duration: 8000 });
    } catch (error) {
      console.error(error);
      toast({ tone: 'error', message: "The print dialog couldn't open. Export a PDF and print that instead." });
    } finally {
      setPrinting(false);
    }
  }, [printing, toast]);

  // Keyboard shortcuts.
  useEffect(() => {
    const zoomSelection = (factor) => {
      apply((current) => updateImages(current, selection, (image) => ({ zoom: clamp((image.zoom ?? 1) * factor, ZOOM_MIN, ZOOM_MAX) })), { transient: true });
      commitSoon();
    };

    const nudge = (dx, dy) => {
      const current = docRef.current;
      const index = current.images.findIndex((image) => image.id === selection[0]);
      const slot = sheetRef.current.slots[index - pageIndex * sheetRef.current.perPage];

      if (index < 0 || !slot) {
        return;
      }

      const image = current.images[index];
      const next = applyPanDelta(image, getPlacement(image, slot.photo, current.style.fit), dx, dy);
      apply((latest) => updateImages(latest, [image.id], next), { transient: true });
      commitSoon();
    };

    const handleKey = (event) => {
      if (exportOpen || shortcutsOpen) {
        return;
      }

      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      const typing = isTypingTarget(event.target);

      if (mod && key === 'z' && !typing) {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }

      if (mod && key === 'y' && !typing) {
        event.preventDefault();
        redo();
        return;
      }

      if (typing) {
        return;
      }

      if (mod) {
        if (key === 'a') {
          event.preventDefault();
          setSelection(docRef.current.images.map((image) => image.id));
        } else if (key === 'd' && selection.length) {
          event.preventDefault();
          apply((current) => duplicateImages(current, selection));
        } else if (key === 'e') {
          event.preventDefault();
          setExportOpen(true);
        } else if (key === 'p') {
          event.preventDefault();
          handlePrint();
        }
        return;
      }

      const onControl = event.target?.closest?.('button, a, [role="radio"], [role="switch"]');

      if (event.key === '?') {
        setShortcutsOpen(true);
      } else if (event.key === 'Escape') {
        if (cropId) setCropId(null);
        else setSelection([]);
      } else if (event.key === '[' || event.key === 'PageUp') {
        setPageIndex((current) => Math.max(0, current - 1));
      } else if (event.key === ']' || event.key === 'PageDown') {
        setPageIndex((current) => Math.min(pageCount - 1, current + 1));
      } else if (!selection.length) {
        return;
      } else if (event.key === 'Enter' && !onControl && selection.length === 1) {
        event.preventDefault();
        actions.toggleCrop(selection[0]);
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        actions.remove(selection);
      } else if (key === 'r') {
        actions.rotate(selection, event.shiftKey ? -90 : 90);
      } else if (key === 'h') {
        actions.flip(selection, 'x');
      } else if (key === 'v') {
        actions.flip(selection, 'y');
      } else if (event.key === '+' || event.key === '=') {
        zoomSelection(1.08);
      } else if (event.key === '-' || event.key === '_') {
        zoomSelection(1 / 1.08);
      } else if (event.key.startsWith('Arrow') && selection.length === 1) {
        event.preventDefault();
        const step = event.shiftKey ? 5 : 1;
        const deltas = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        nudge(...deltas[event.key]);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [actions, apply, commitSoon, cropId, exportOpen, handlePrint, pageCount, pageIndex, redo, selection, shortcutsOpen, undo]);

  // Paste and drop photos anywhere in the studio.
  useEffect(() => {
    const hasFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes('Files');
    const handlePaste = (event) => {
      if (isTypingTarget(event.target)) {
        return;
      }

      const files = [...(event.clipboardData?.files ?? [])];

      if (files.length) {
        event.preventDefault();
        addFiles(files);
      }
    };
    const handleDragOver = (event) => {
      if (hasFiles(event)) {
        event.preventDefault();
        setFileDragActive(true);
      }
    };
    const handleDragLeave = (event) => {
      if (!event.relatedTarget) {
        setFileDragActive(false);
      }
    };
    const handleDrop = (event) => {
      if (hasFiles(event)) {
        event.preventDefault();
        setFileDragActive(false);
        addFiles(event.dataTransfer.files);
      }
    };

    window.addEventListener('paste', handlePaste);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('paste', handlePaste);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [addFiles]);

  useEffect(() => {
    if (selection.length && mobilePanel && mobilePanel !== 'edit') {
      setMobilePanel('edit');
    }
    // Only react to new selections, not to the panel being switched by hand.
  }, [selection]);

  const changeDoc = useCallback((updater) => apply(updater), [apply]);

  const photosPanel = (
    <PhotosPanel
      doc={doc}
      selection={selection}
      pageCount={pageCount}
      importing={importing}
      onAddPhotos={openFilePicker}
      onSelectGroup={(id, options) => {
        showPageOf(id);
        select(id, options);
      }}
      onRemoveGroup={(id) => {
        const count = getGroupMembers(docRef.current.images, id).length;
        apply((current) => removeGroups(current, [id]));
        toast({ message: count > 1 ? `Removed the photo and its ${count - 1} copies` : 'Photo removed', action: { label: 'Undo', onClick: undo } });
      }}
      onSort={(mode) => {
        apply((current) => sortImages(current, mode));
        toast({ message: SORT_LABELS[mode], action: { label: 'Undo', onClick: undo } });
      }}
      onSelectAll={() => setSelection(doc.images.map((image) => image.id))}
      onRemoveAll={() => removeWithUndo(doc.images.map((image) => image.id), 'All photos removed')}
    />
  );

  const panels = {
    photos: photosPanel,
    layout: <LayoutPanel doc={doc} sheet={sheet} onChange={changeDoc} />,
    style: <StylePanel doc={doc} onChange={apply} onCommit={commit} />,
    edit: (
      <Inspector
        doc={doc}
        sheet={sheet}
        selection={selection}
        cropId={cropId}
        actions={actions}
        onShowShortcuts={() => setShortcutsOpen(true)}
      />
    ),
  };

  if (status === 'loading') {
    return (
      <div className="flex h-dvh items-center justify-center bg-desk" role="status">
        <div className="flex flex-col items-center gap-3 text-[13px] text-ink-soft">
          <div className="h-1 w-32 overflow-hidden rounded-full bg-line">
            <div className="h-full w-1/3 animate-[sheet-in_900ms_ease-in-out_infinite_alternate] rounded-full bg-ink-faint" />
          </div>
          Opening your sheet
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-desk">
      <TopBar
        name={doc.name}
        onRename={(name) => apply((current) => ({ ...current, name }))}
        saveState={saveState}
        canUndo={history.past.length > 0 || Boolean(history.base)}
        canRedo={history.future.length > 0}
        onUndo={undo}
        onRedo={redo}
        theme={theme}
        onToggleTheme={toggleTheme}
        onShowShortcuts={() => setShortcutsOpen(true)}
        onPrint={handlePrint}
        onExport={() => setExportOpen(true)}
        printing={printing}
        disabled={doc.images.length === 0 || sheet.perPage === 0}
      />

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[272px] shrink-0 flex-col border-r border-line bg-surface lg:flex xl:w-[288px]">
          <div className="border-b border-line p-3">
            <Segmented
              label="Panel"
              value={panel}
              onChange={setPanel}
              options={PANELS.map(({ value, label }) => ({ value, label }))}
            />
          </div>
          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto">{panels[panel]}</div>
        </aside>

        <main className="relative min-w-0 flex-1" aria-label="Sheet preview">
          <SheetCanvas
            doc={doc}
            sheet={sheet}
            pageIndex={Math.min(pageIndex, pageCount - 1)}
            pageCount={pageCount}
            selection={selection}
            cropId={cropId}
            assetsVersion={assetsVersion}
            importing={Boolean(importing)}
            onPageChange={setPageIndex}
            onSelect={select}
            onClearSelection={actions.clearSelection}
            onSwap={(from, to) => apply((current) => swapImages(current, from, to))}
            onMove={(from, to) => apply((current) => moveImage(current, from, to))}
            onPan={(id, cropX, cropY) => apply((current) => updateImages(current, [id], { cropX, cropY }), { transient: true })}
            onZoom={(id, zoom) => apply((current) => updateImages(current, [id], { zoom }), { transient: true })}
            onCommit={commit}
            onEnterCrop={(id) => {
              setSelection([id]);
              setCropId(id);
            }}
            onExitCrop={() => setCropId(null)}
            onAddPhotos={openFilePicker}
          />
        </main>

        <aside className="scroll-quiet hidden w-[288px] shrink-0 overflow-y-auto border-l border-line bg-surface lg:block xl:w-[304px]">
          {panels.edit}
        </aside>
      </div>

      {mobilePanel && (
        <section
          aria-label={mobilePanel === 'edit' ? 'Edit' : PANELS.find((item) => item.value === mobilePanel)?.label}
          className="flex max-h-[48dvh] min-h-[34dvh] shrink-0 animate-sheet-in flex-col border-t border-line bg-surface lg:hidden"
        >
          <div className="flex items-center justify-between px-4 pt-2">
            <span className="mx-auto h-1 w-10 rounded-full bg-line" aria-hidden="true" />
            <IconButton label="Close panel" size="sm" onClick={() => setMobilePanel(null)} className="absolute right-2">
              <CloseIcon size={16} />
            </IconButton>
          </div>
          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto">{panels[mobilePanel]}</div>
        </section>
      )}

      <nav aria-label="Studio panels" className="grid shrink-0 grid-cols-4 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {[...PANELS, { value: 'edit', label: selection.length > 1 ? `Edit ${selection.length}` : 'Edit', icon: <SlidersIcon size={18} /> }].map((item) => {
          const active = mobilePanel === item.value;

          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              onClick={() => setMobilePanel(active ? null : item.value)}
              className={cx(
                'relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
                active ? 'text-accent' : 'text-ink-soft',
              )}
            >
              {item.icon}
              {item.label}
              {item.value === 'edit' && selection.length > 0 && !active && (
                <span className="absolute right-[calc(50%-16px)] top-2.5 h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </nav>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={(event) => {
          addFiles(event.target.files);
          event.target.value = '';
        }}
      />

      {fileDragActive && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-accent/10 p-6 backdrop-blur-[1px]">
          <div className="flex animate-pop-in items-center gap-3 rounded-2xl border-2 border-dashed border-accent bg-surface px-6 py-5 text-[15px] font-semibold text-ink shadow-pop">
            <UploadIcon size={20} className="text-accent" />
            Drop to add photos
          </div>
        </div>
      )}

      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} doc={doc} sheet={sheet} />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
