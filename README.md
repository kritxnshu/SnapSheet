# Snapsheet

Every photo, sized for where it's going. Passport and visa photos, exam form photos and signatures, ID card copies and print-ready photo sheets, all made in the browser. There is no account and no server: photos never leave the device.

**Live:** [snapsheet-kritanshu.vercel.app](https://snapsheet-kritanshu.vercel.app/)

## Tools

### Passport and visa photos (`/passport`)
- 13 document sizes across 11 countries (India passport-size, visa/OCI and stamp size, US, UK, Schengen, Canada, Australia, China, Japan, Malaysia, Pakistan, Singapore) plus a custom size
- Finds the face on-device, straightens it and sizes the head to each document's published range
- **Photo check:** head size in mm, position, tilt, background, lighting and sharpness, each marked pass, warn or fail
- Replaces the background with white, off-white, light blue or light grey (on-device segmentation)
- Lays out as many copies as fit on 4 × 6 in, A4, A5 or Letter, with cut lines and an optional name/date strip
- Exports the sheet as PDF, prints it directly, or saves a single 600 DPI photo for online forms

### Form photo and signature (`/form-photo`)
- Presets for SSC, IBPS/SBI, UPSC, NEET UG and PAN (photo, signature, thumb impression, declaration, postcard photo). Every number is editable because notices change
- Crops photos around the face and signatures around the ink automatically, with an aspect-locked crop box
- Cleans up phone photos of signatures (white paper, solid black or blue ink)
- Optional plain white background and name/date strip for photos
- Finds the highest JPEG quality that fits the maximum KB, and pads files that would be under the minimum without changing the picture

### ID card copy (`/id-copy`)
- Front and back from phone photos: drag four corners (with a magnifier) and the card is straightened with a perspective transform
- Places both sides at true size (85.6 × 54 mm or custom) on A4 or Letter, stacked or side by side, up to four sets
- Colour, greyscale or crisp-scan look, cut lines, and a diagonal purpose watermark ("Only for bank KYC, date") so copies can't be reused
- Card photos are never saved: they live only in the open tab

### Print studio (`/studio`)
- **Three arrangements:** a rows × columns grid, photos at an exact print size (passport, wallet, 4 × 6 in…), or six collage layouts
- **Real measurements:** margins, gaps, borders and corner radius in mm; standard and custom paper sizes
- **Per-photo editing:** reposition inside the frame, zoom, rotate, straighten, flip, 10 looks (Vivid, Mono, Sepia…) plus brightness, contrast, saturation and warmth
- **Copies that stay in sync:** set a copy count or fill the page; edit one copy and the rest follow
- **Print check:** flags photos whose effective resolution is too low for their print size
- **Finishing:** instant-print frames, captions below or on the photo, watermark text, page background, corner marks or cut lines
- **Export:** multi-page PDF (JPEG or lossless pages), JPG/PNG with print resolution embedded (multi-page exports come as a ZIP), direct printing, and the share sheet on phones
- **Comfort:** undo/redo, keyboard shortcuts (press `?`), drag to swap, paste from the clipboard, iPhone HEIC support, autosave to the device, dark mode, works offline once installed

## Tech

- React 18, Vite 5, Tailwind CSS 3
- One Canvas 2D renderer for both preview and export, so the preview matches the print
- jsPDF for PDF export, fflate for ZIP files, heic2any for HEIC decoding (loaded only when needed)
- MediaPipe Tasks Vision for face detection and person segmentation. The wasm runtime ships with the app; the two models (about 16 MB in total) download once from Google's model storage the first time background removal is used, then stay cached
- IndexedDB for autosave, a small service worker for offline use

## Getting started

```bash
git clone https://github.com/kritxnshu/SnapSheet.git
cd SnapSheet
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm test` | Run the unit tests (layout maths, filters, undo history, passport framing and checks, form file sizing, perspective, DPI metadata) |
| `npm run build` | Build to `dist/` |
| `npm run preview` | Serve the production build locally (service worker included) |

## Project layout

```
src/
  lib/          pure logic: layout engine, renderer, export, filters, history, storage, vision,
                photo checks, form presets and file sizing, perspective correction
  components/   ui/ primitives, studio/ panels, cropper, corner picker, sheet previews
  pages/        Home, Passport, FormPhoto, IdCopy, Studio
public/         manifest, service worker, icons
vercel.json     SPA rewrites and caching headers
```

## Deploying

Any static host works. On Vercel the included `vercel.json` routes `/passport`, `/form-photo`, `/id-copy` and `/studio` to the app and sets long-lived caching for hashed assets. On other hosts, configure a fallback to `index.html` for unknown paths.

Made with ♥ by Kritanshu.
