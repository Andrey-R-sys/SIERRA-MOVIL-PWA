// C7: Wrapper compartido de IndexedDB para cliente (app.js) y Service Worker (sw.js)
(function (global) {
  const DB_NAME = 'sierra-movil-db';
  const DB_VERSION = 1;

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('catalog')) {
          db.createObjectStore('catalog', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('favorites')) {
          db.createObjectStore('favorites', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('sync_queue')) {
          db.createObjectStore('sync_queue', { keyPath: 'idempotencyKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function withStore(storeName, mode, fn) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const result = fn(store);
      tx.oncomplete = () => { db.close(); resolve(result?.result !== undefined ? result.result : result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    });
  }

  async function getAll(storeName) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      tx.oncomplete = () => db.close();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function getByKey(storeName, key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      tx.oncomplete = () => db.close();
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  global.SierraDB = {
    saveCatalog: (key, data) => withStore('catalog', 'readwrite', (s) => s.put({ key, data, updatedAt: Date.now() })),
    getCatalog: async (key) => (await getByKey('catalog', key))?.data || null,
    getFavorites: () => getAll('favorites'),
    toggleFavorite: async (item) => {
      const existing = await getByKey('favorites', item.id);
      if (existing) {
        await withStore('favorites', 'readwrite', (s) => s.delete(item.id));
        return false;
      }
      await withStore('favorites', 'readwrite', (s) => s.put({ ...item, savedAt: Date.now() }));
      return true;
    },
    enqueueSync: (entry) => withStore('sync_queue', 'readwrite', (s) => s.put(entry)),
    getSyncQueue: () => getAll('sync_queue'),
    removeSyncItem: (idempotencyKey) => withStore('sync_queue', 'readwrite', (s) => s.delete(idempotencyKey))
  };
})(typeof self !== 'undefined' ? self : window);
