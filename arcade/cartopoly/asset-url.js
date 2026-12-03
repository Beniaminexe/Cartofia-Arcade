function cartopolyAssetUrl(path, base = document.baseURI) {
  const url = new URL(path, base);
  url.searchParams.set('v', window.CARTOPOLY_BUILD);
  return url.href;
}
