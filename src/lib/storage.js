// Autosave in IndexedDB: one current project plus the original photo blobs it
// references. Everything stays on this device.

const DB_NAME = 'snapsheet';
const DB_VERSION = 1;
const ASSET_STORE = 'assets';
const META_STORE = 'meta';
const PROJECT_KEY = 'current-project';

let dbPromise = null;
const persistedAssetIds = new Set();

const requestToPromise = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const transactionDone = (transaction) =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error ?? new Error('aborted'));
  });

const openDb = () => {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('indexeddb-unavailable'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(ASSET_STORE)) {
          db.createObjectStore(ASSET_STORE, { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }

  return dbPromise;
};

export const saveProject = async (doc, getAsset) => {
  const db = await openDb();
  const referenced = new Set(doc.images.map((image) => image.assetId));
  const transaction = db.transaction([ASSET_STORE, META_STORE], 'readwrite');
  const assetStore = transaction.objectStore(ASSET_STORE);
  const written = [];

  referenced.forEach((assetId) => {
    if (persistedAssetIds.has(assetId)) {
      return;
    }

    const asset = getAsset(assetId);

    if (asset) {
      assetStore.put({
        id: asset.id,
        blob: asset.blob,
        name: asset.name,
        lastModified: asset.lastModified,
      });
      persistedAssetIds.add(assetId);
      written.push(assetId);
    }
  });

  const keysRequest = assetStore.getAllKeys();
  keysRequest.onsuccess = () => {
    keysRequest.result.forEach((key) => {
      if (!referenced.has(key)) {
        assetStore.delete(key);
        persistedAssetIds.delete(key);
      }
    });
  };

  transaction.objectStore(META_STORE).put(
    {
      doc,
      savedAt: Date.now(),
      imageCount: doc.images.length,
      name: doc.name,
      firstAssetId: doc.images[0]?.assetId ?? null,
    },
    PROJECT_KEY,
  );

  try {
    await transactionDone(transaction);
  } catch (error) {
    written.forEach((assetId) => persistedAssetIds.delete(assetId));
    throw error;
  }
};

export const loadProject = async () => {
  const db = await openDb();
  const transaction = db.transaction([ASSET_STORE, META_STORE], 'readonly');
  const project = await requestToPromise(transaction.objectStore(META_STORE).get(PROJECT_KEY));

  if (!project?.doc) {
    return null;
  }

  const assetIds = [...new Set(project.doc.images?.map((image) => image.assetId) ?? [])];
  const assetStore = transaction.objectStore(ASSET_STORE);
  const records = (await Promise.all(assetIds.map((id) => requestToPromise(assetStore.get(id))))).filter(Boolean);

  records.forEach((record) => persistedAssetIds.add(record.id));
  return { ...project, assets: records };
};

export const getProjectSummary = async () => {
  try {
    const db = await openDb();
    const transaction = db.transaction([ASSET_STORE, META_STORE], 'readonly');
    const project = await requestToPromise(transaction.objectStore(META_STORE).get(PROJECT_KEY));

    if (!project?.doc || !project.imageCount) {
      return null;
    }

    const cover = project.firstAssetId
      ? await requestToPromise(transaction.objectStore(ASSET_STORE).get(project.firstAssetId))
      : null;

    return {
      name: project.name,
      savedAt: project.savedAt,
      imageCount: project.imageCount,
      coverBlob: cover?.blob ?? null,
    };
  } catch {
    return null;
  }
};

export const replaceProject = async (doc, getAsset) => {
  persistedAssetIds.clear();
  await saveProject(doc, getAsset);
};
