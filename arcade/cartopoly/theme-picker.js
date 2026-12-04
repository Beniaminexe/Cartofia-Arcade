(() => {
  const assetBase = new URL('.', document.currentScript.src);
  const picker = document.getElementById('board-palette');
  const storageKey = 'cartopoly-board-theme';
  const defaultTheme = themes.find(({ id }) => id === defaultThemeId);
  const dateOverride = document.body.hasAttribute('data-preview')
    ? new URLSearchParams(location.search).get('date') : undefined;

  const stylesheet = document.createElement('style');
  const declarations = (properties) => Object.entries(properties)
    .map(([name, value]) => `  ${name}: ${value.replace(/url\(['"]?(art\/[^)'"]+)['"]?\)/g, (_, path) => `url("${cartopolyAssetUrl(path, assetBase)}")`)};`).join('\n');
  stylesheet.textContent = [
    `.cartopoly {\n${declarations(boardProperties)}\n}`,
    ...themes.map(({ id, properties }) =>
      `[data-palette="${id}"] .board {\n${declarations({ ...tabletopProperties, ...properties })}\n}`),
  ].join('\n');
  document.head.append(stylesheet);

  function applyTheme(theme) {
    document.body.dataset.palette = theme.id;
    document.body.dataset.decorations = (theme.decorations ?? []).join(' ');
  }

  function availableThemes() {
    const date = previewCalendarDate(dateOverride);
    return themes.filter(({ season }) => !season || seasonIncludes(season, date));
  }

  function refresh(storageFailed = false) {
    const available = availableThemes();
    const seasonal = available.find(({ season }) => season);
    document.body.dataset.season = seasonal?.id ?? '';
    let automatic = seasonal ?? defaultTheme;
    let saved;
    try {
      if (!storageFailed) saved = localStorage.getItem(storageKey);
    } catch {
      storageFailed = true;
    }
    if (storageFailed) automatic = defaultTheme;
    const explicitTheme = available.find(({ id }) => id === saved);
    picker.replaceChildren(new Option(`Auto (${automatic.name})`, ''),
      ...available.map(({ name, id }) => new Option(name, id)));
    picker.value = explicitTheme?.id ?? '';
    applyTheme(explicitTheme ?? automatic);
  }

  picker.addEventListener('change', () => {
    try {
      if (picker.value) localStorage.setItem(storageKey, picker.value);
      else localStorage.removeItem(storageKey);
    } catch {
      refresh(true);
      return;
    }
    refresh();
  });
  window.addEventListener('pageshow', () => refresh());
  refresh();
})();
