const RummyTiles = (() => {
  const base = new URL('art/', document.currentScript.src);
  const url = path => rummyAssetUrl(path, base);
  let art;
  const ready = fetch(url('manifest.json')).then(response => {
    if (!response.ok) throw new Error('Cannot load the Rummy art manifest');
    return response.json();
  }).then(data => { art = data; });

  function image(file, alt = '', className = '') {
    const img = new Image();
    img.draggable = false;
    img.alt = alt;
    img.className = className;
    img.src = url(file);
    return img;
  }
  const face = id => id.split('.')[0];
  function label(id) {
    if (!id) return 'Face down';
    if (face(id) === 'JK') return 'Joker';
    return ({ R: 'Red', Y: 'Yellow', B: 'Blue', K: 'Black' })[id[0]] + ' ' + face(id).slice(1);
  }
  function tile(id, scheme = RummyThemes.get('scheme')) {
    const files = scheme === 'symbols' ? art.schemes.symbols : art.schemes.classic;
    const img = image(id ? files[face(id)] : art.back, label(id), 'rt-tile');
    [img.width, img.height] = art.tile_size;
    if (id) img.dataset.tile = id;
    return img;
  }
  return { ready, url, image, tile, face, label, get art() { return art; } };
})();
