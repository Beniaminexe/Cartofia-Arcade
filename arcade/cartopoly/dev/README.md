# Cartopoly development

Before every deploy commit, run `node arcade/cartopoly/dev/stamp-build.cjs` from the arcade worktree root and include the resulting changes in that commit. The script uses the current short Git commit, or a UTC timestamp in a source export without Git. It updates the build constant, local CSS and script references in the HTML, and local CSS asset URLs including the fonts. Use `cartopolyAssetUrl()` for game assets loaded from JavaScript so they use the same build version.

Run `node arcade/cartopoly/dev/stamp-build.cjs --check` to verify the stamps without changing files. Both browser check suites run this check too.

Run `node arcade/cartopoly/dev/check-site.cjs` for the shared navigation, installation and offline checks. The live game suite captures the landscape and desktop chat layouts under `shots/live/v4/game/`.

## Retiring the Cartofia service worker

`/sw.js` handles site navigations. Its Cache Storage contains only the self-contained `/offline.html` fallback. To retire the worker, stop registering it in `assets/site.js` and deploy the following replacement at the same `/sw.js` URL so existing installations receive the update.

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('cartofia-offline-')).map((key) => caches.delete(key)));
    await self.registration.unregister();
  })());
});
```
