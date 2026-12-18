/**
 * Removes one shop's copy of its data from this phone, so the next shop to
 * sign in never sees it and queued writes can never reach the wrong shop.
 */
export async function clearShopData(): Promise<void> {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith('boss')) localStorage.removeItem(key);
    sessionStorage.clear();
  } catch {}
  try {
    await new Promise<void>((resolve) => {
      const request = indexedDB.deleteDatabase('boss_pos_db');
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
  } catch {}
  try {
    // Saved API answers only; the app's own files stay for offline use.
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        if (/\/(api|uploads)\//.test(request.url)) await cache.delete(request);
      }
    }
  } catch {}
}
