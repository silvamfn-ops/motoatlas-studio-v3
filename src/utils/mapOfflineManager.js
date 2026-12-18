import JSZip from 'jszip';

const DB_NAME = 'MotoAtlasOfflineMaps';
const STORE_NAME = 'tiles';
const DB_VERSION = 1;

function openTilesDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveTileBlob(z, x, y, blob) {
  const db = await openTilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({
      key: `${z}/${x}/${y}`,
      blob,
      size: blob.size,
      updatedAt: Date.now()
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getTileBlob(z, x, y) {
  const db = await openTilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(`${z}/${x}/${y}`);
    req.onsuccess = () => resolve(req.result?.blob || null);
    req.onerror = () => reject(req.error);
  });
}

export async function getOfflineMapStats() {
  const db = await openTilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const items = req.result || [];
      const totalBytes = items.reduce((acc, item) => acc + (item.size || 0), 0);
      resolve({
        tileCount: items.length,
        sizeMB: Number((totalBytes / (1024 * 1024)).toFixed(2))
      });
    };
    req.onerror = () => reject(req.error);
  });
}

export async function importLocalTileArchive(zipFile, onProgress) {
  const zip = await JSZip.loadAsync(zipFile);
  const entries = Object.values(zip.files).filter(
    (f) => !f.dir && /\d+\/\d+\/\d+\.(png|jpg|jpeg|webp)$/i.test(f.name)
  );

  let imported = 0;
  for (const entry of entries) {
    const match = entry.name.match(/(\d+)\/(\d+)\/(\d+)\.(png|jpg|jpeg|webp)$/i);
    if (match) {
      const [, z, x, y] = match;
      const blob = await entry.async('blob');
      await saveTileBlob(z, x, y, blob);
      imported++;
      if (onProgress) onProgress(imported, entries.length);
    }
  }
  return imported;
}

export async function cacheCorridorTiles(
  coordinates = [],
  zoomLevels = [8, 10, 12],
  tileTemplate = 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
  onProgress
) {
  const uniqueTiles = new Map();

  zoomLevels.forEach((z) => {
    coordinates.forEach(([lat, lng]) => {
      const { x, y } = latLngToTile(lat, lng, z);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          uniqueTiles.set(`${z}/${x + dx}/${y + dy}`, { z, x: x + dx, y: y + dy });
        }
      }
    });
  });

  const list = Array.from(uniqueTiles.values());
  const subdomains = ['a', 'b', 'c'];
  let done = 0;

  for (const { z, x, y } of list) {
    const existing = await getTileBlob(z, x, y);
    if (!existing) {
      const s = subdomains[(x + y) % subdomains.length];
      const url = tileTemplate.replace('{s}', s).replace('{z}', z).replace('{x}', x).replace('{y}', y);
      try {
        const res = await fetch(url);
        if (res.ok) {
          const blob = await res.blob();
          await saveTileBlob(z, x, y, blob);
        }
      } catch {
        // Ignore single tile fetch failure
      }
    }
    done++;
    if (onProgress) onProgress(done, list.length);
  }

  return done;
}

function latLngToTile(lat, lng, zoom) {
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { x, y };
}
