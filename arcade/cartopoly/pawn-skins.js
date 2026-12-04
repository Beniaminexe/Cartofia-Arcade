const cartopolyPawnSkins = (() => {
  const assetBase = new URL('art/pawns-v3/', document.currentScript.src);
  const storageKey = 'cartopoly-pawn-style';
  const defaultSkinId = 'crew';
  const altText = (pawnId) => pawnId[0].toUpperCase() + pawnId.slice(1) + ' pawn';

  function svgSkin(label, id, { ratio = 5 / 6, visibleHeight = 1 } = {}) {
    return {
      label,
      heightRatio(pawnId) {
        return typeof visibleHeight === 'number' ? visibleHeight : visibleHeight[pawnId] ?? 1;
      },
      render(pawnId, size = 72) {
        const image = new Image(Math.round(size * ratio), size);
        image.className = 'pawn-image';
        image.dataset.pawnArt = pawnId;
        image.dataset.pawnSkin = id;
        image.alt = altText(pawnId);
        image.src = cartopolyAssetUrl(`${id}/${pawnId}.svg`, assetBase);
        return image;
      },
    };
  }

  // Visible height fractions from the painted SVG bounds, excluding translucent shadows.
  const skins = {
    crew: svgSkin('Spud crew', 'crew', {
      visibleHeight: { sprout: .906, wedge: .812, fries: .965, sack: .770, tractor: .868, crown: .958 },
    }),
    figurines: svgSkin('Figurines', 'figurines', {
      visibleHeight: { sprout: .937, wedge: .729, fries: .951, sack: .788, tractor: .767, crown: .861 },
    }),
    classic: svgSkin('Classic', 'classic', { visibleHeight: .927 }),
    counters: svgSkin('Counters', 'counters', { ratio: 1 }),
    // The first pawn art (2 Dec 2026), brought back by request. Square 96x96 drawings.
    original: svgSkin('Original', 'original', {
      ratio: 1,
      visibleHeight: { sprout: .965, wedge: .956, fries: .994, sack: .981, tractor: .887, crown: .983 },
    }),
  };
  const isSkin = (id) => Object.hasOwn(skins, id);
  const preview = new URLSearchParams(location.search).get('pawns');
  let saved;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {}
  let current = isSkin(preview) ? preview : isSkin(saved) ? saved : defaultSkinId;
  let ratio;

  function render(pawnId, size) {
    return skins[current].render(pawnId, size);
  }

  function heightRatio(pawnId) {
    return skins[current].heightRatio(pawnId);
  }

  function markup(pawnId, className = '', fixedSkin) {
    const image = skins[fixedSkin ?? current].render(pawnId);
    if (className) image.classList.add(className);
    if (fixedSkin) {
      image.dataset.fixedPawnSkin = '';
      image.alt = '';
    }
    return image.outerHTML;
  }

  const menu = document.getElementById('pawn-style-menu');
  const label = menu.querySelector('.pawn-style-current');
  const choices = menu.querySelector('.pawn-style-menu-options');
  choices.innerHTML = Object.entries(skins).map(([id, skin]) =>
    `<button type="button" data-pawn-style="${id}">${skin.label}</button>`).join('');

  function syncControls(root = document) {
    for (const choice of root.querySelectorAll('[data-pawn-style]')) {
      choice.setAttribute('aria-pressed', String(choice.dataset.pawnStyle === current));
    }
  }

  function applySkin() {
    const sample = render('crown');
    ratio = sample.width / sample.height;
    document.body.style.setProperty('--pawn-ratio', ratio);
    document.body.dataset.pawnSkin = current;
    label.textContent = skins[current].label;
    syncControls();
  }

  function select(id) {
    if (!isSkin(id)) return;
    try {
      localStorage.setItem(storageKey, id);
    } catch {}
    if (id === current) return;

    current = id;
    applySkin();
    for (const image of document.querySelectorAll('[data-pawn-art]:not([data-fixed-pawn-skin])')) {
      const next = render(image.dataset.pawnArt, Number(image.getAttribute('height')));
      image.width = next.width;
      image.dataset.pawnSkin = id;
      image.src = next.src;
    }
    document.dispatchEvent(new Event('pawnstylechange'));
  }

  function mountPreviews(list, pawnIds) {
    list.innerHTML = Object.entries(skins).map(([id, skin]) => `
      <button type="button" class="pawn-style-choice" data-pawn-style="${id}">
        <strong>${skin.label}</strong>
        <span class="pawn-style-preview">${pawnIds.map((pawnId) => markup(pawnId, '', id)).join('')}</span>
      </button>`).join('');
    syncControls(list);
    list.addEventListener('click', (event) => {
      const choice = event.target.closest('[data-pawn-style]');
      if (choice) select(choice.dataset.pawnStyle);
    });
  }

  choices.addEventListener('click', (event) => {
    const choice = event.target.closest('[data-pawn-style]');
    if (!choice) return;
    select(choice.dataset.pawnStyle);
    menu.open = false;
    menu.querySelector('summary').focus();
  });
  document.addEventListener('click', (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    event.stopPropagation();
    menu.open = false;
    menu.querySelector('summary').focus();
  });
  applySkin();

  return { skins, defaultSkinId, altText, render, heightRatio, markup, select, mountPreviews,
    get current() { return current; },
    get ratio() { return ratio; } };
})();
