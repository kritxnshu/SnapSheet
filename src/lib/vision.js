import { createCanvas, drawScaled } from './assets';

// On-device face detection and person segmentation with MediaPipe. The wasm
// runtime is served from our own origin; the two models are fetched once from
// Google's model storage and kept in the Cache API. Photos never leave the
// browser.

const WASM_PATH = `${import.meta.env.BASE_URL}mediapipe`;
const MODEL_CACHE = 'snapsheet-models-v1';
const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
const SEGMENTER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';
export const SEGMENTER_MODEL_BYTES = 16_371_837;
const DETECTION_MAX_SIDE = 1280;
const SEGMENTATION_MAX_SIDE = 1024;

let visionModulePromise = null;
let filesetPromise = null;
let faceDetectorPromise = null;
let segmenterPromise = null;

const loadVisionModule = () => {
  visionModulePromise ??= import('@mediapipe/tasks-vision');
  return visionModulePromise;
};

const loadFileset = async () => {
  filesetPromise ??= loadVisionModule().then(({ FilesetResolver }) => FilesetResolver.forVisionTasks(WASM_PATH));
  return filesetPromise;
};

const readWithProgress = async (response, total, onProgress) => {
  if (!response.body || !onProgress) {
    return new Uint8Array(await response.arrayBuffer());
  }

  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;

  for (;;) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    chunks.push(value);
    received += value.length;
    onProgress(Math.min(1, received / total));
  }

  const bytes = new Uint8Array(received);
  let offset = 0;
  chunks.forEach((chunk) => {
    bytes.set(chunk, offset);
    offset += chunk.length;
  });
  return bytes;
};

const fetchModel = async (url, expectedBytes, onProgress) => {
  const cache = typeof caches !== 'undefined' ? await caches.open(MODEL_CACHE).catch(() => null) : null;
  const cached = await cache?.match(url);

  if (cached) {
    onProgress?.(1);
    return new Uint8Array(await cached.arrayBuffer());
  }

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error('model-download-failed');
  }

  const total = Number(response.headers.get('content-length')) || expectedBytes;
  const bytes = await readWithProgress(response, total, onProgress);
  await cache?.put(url, new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } })).catch(() => undefined);
  return bytes;
};

const getFaceDetector = () => {
  faceDetectorPromise ??= (async () => {
    const [{ FaceDetector }, fileset, model] = await Promise.all([
      loadVisionModule(),
      loadFileset(),
      fetchModel(FACE_MODEL_URL, 229_746),
    ]);
    return FaceDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
      runningMode: 'IMAGE',
      minDetectionConfidence: 0.5,
    });
  })().catch((error) => {
    faceDetectorPromise = null;
    throw error;
  });

  return faceDetectorPromise;
};

const getSegmenter = (onProgress) => {
  segmenterPromise ??= (async () => {
    const [{ ImageSegmenter }, fileset, model] = await Promise.all([
      loadVisionModule(),
      loadFileset(),
      fetchModel(SEGMENTER_MODEL_URL, SEGMENTER_MODEL_BYTES, onProgress),
    ]);
    return ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
      runningMode: 'IMAGE',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
  })().catch((error) => {
    segmenterPromise = null;
    throw error;
  });

  return segmenterPromise;
};

export const isSegmenterCached = async () => {
  try {
    const cache = await caches.open(MODEL_CACHE);
    return Boolean(await cache.match(SEGMENTER_MODEL_URL));
  } catch {
    return false;
  }
};

// Returns the most prominent face in source pixel coordinates, or null.
export const detectFace = async (source) => {
  const detector = await getFaceDetector();
  const input = drawScaled(source, DETECTION_MAX_SIDE);
  const ratio = (source.naturalWidth ?? source.width) / input.width;
  const { detections } = detector.detect(input);

  const faces = detections
    .filter((detection) => detection.boundingBox && detection.keypoints?.length >= 4)
    .map((detection) => {
      const box = detection.boundingBox;
      return {
        score: detection.categories?.[0]?.score ?? 0,
        box: {
          x: box.originX * ratio,
          y: box.originY * ratio,
          w: box.width * ratio,
          h: box.height * ratio,
        },
        keypoints: detection.keypoints.map((point) => ({
          x: point.x * input.width * ratio,
          y: point.y * input.height * ratio,
        })),
      };
    })
    .sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h);

  return faces[0] ?? null;
};

// Person probability per pixel, as a canvas whose alpha channel is the matte.
export const segmentPerson = async (source, onProgress) => {
  const segmenter = await getSegmenter(onProgress);
  const input = drawScaled(source, SEGMENTATION_MAX_SIDE);
  const result = segmenter.segment(input);
  const background = result.confidenceMasks?.[0];

  if (!background) {
    result.close?.();
    throw new Error('segmentation-failed');
  }

  const values = background.getAsFloat32Array();
  const matte = createCanvas(background.width, background.height);
  const context = matte.getContext('2d');
  const imageData = context.createImageData(background.width, background.height);

  for (let index = 0; index < values.length; index += 1) {
    // Tighten the soft edge a little so the old background doesn't halo.
    const person = 1 - values[index];
    const t = Math.min(1, Math.max(0, (person - 0.3) / 0.45));
    const alpha = t * t * (3 - 2 * t);
    const offset = index * 4;
    imageData.data[offset] = 255;
    imageData.data[offset + 1] = 255;
    imageData.data[offset + 2] = 255;
    imageData.data[offset + 3] = Math.round(alpha * 255);
  }

  context.putImageData(imageData, 0, 0);
  result.close?.();
  return matte;
};

// Puts the person on a flat colour. Output keeps the source resolution (capped).
export const composeOnBackground = (source, matte, color, maxSide = 2400) => {
  const base = drawScaled(source, maxSide);
  const person = createCanvas(base.width, base.height);
  const personContext = person.getContext('2d');
  personContext.drawImage(base, 0, 0);
  personContext.globalCompositeOperation = 'destination-in';
  personContext.imageSmoothingEnabled = true;
  personContext.imageSmoothingQuality = 'high';
  personContext.filter = 'blur(0.6px)';
  personContext.drawImage(matte, 0, 0, base.width, base.height);
  personContext.filter = 'none';

  const output = createCanvas(base.width, base.height);
  const outputContext = output.getContext('2d');
  outputContext.fillStyle = color;
  outputContext.fillRect(0, 0, output.width, output.height);
  outputContext.drawImage(person, 0, 0);
  return output;
};
