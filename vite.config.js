import { createReadStream, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const VISION_WASM_DIR = path.resolve('node_modules/@mediapipe/tasks-vision/wasm');
const VISION_PUBLIC_PATH = 'mediapipe';

// Serves the MediaPipe wasm runtime from our own origin (dev) and copies it into
// the build, so face detection and background removal never depend on a CDN.
function mediapipeWasm() {
  return {
    name: 'snapsheet-mediapipe-wasm',
    configureServer(server) {
      server.middlewares.use(`/${VISION_PUBLIC_PATH}/`, (request, response, next) => {
        const fileName = path.basename((request.url ?? '').split('?')[0]);
        const filePath = path.join(VISION_WASM_DIR, fileName);

        if (!fileName || !readdirSync(VISION_WASM_DIR).includes(fileName)) {
          next();
          return;
        }

        response.setHeader(
          'Content-Type',
          fileName.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
        );
        createReadStream(filePath).pipe(response);
      });
    },
    generateBundle() {
      readdirSync(VISION_WASM_DIR)
        .filter((fileName) => fileName.startsWith('vision_wasm_internal') || fileName.startsWith('vision_wasm_nosimd_internal'))
        .forEach((fileName) => {
          this.emitFile({
            type: 'asset',
            fileName: `${VISION_PUBLIC_PATH}/${fileName}`,
            source: readFileSync(path.join(VISION_WASM_DIR, fileName)),
          });
        });
    },
  };
}

export default defineConfig({
  plugins: [react(), mediapipeWasm()],
  build: {
    // heic2any (1.3 MB) only loads when someone opens an iPhone HEIC photo.
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
});
