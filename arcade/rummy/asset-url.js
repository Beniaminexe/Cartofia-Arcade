function rummyAssetUrl(path, base = document.baseURI) {
  const url = new URL(path, base);
  url.searchParams.set('v', window.RUMMY_BUILD);
  return url.href;
}
