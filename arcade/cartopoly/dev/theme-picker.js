(() => {
  const picker = document.getElementById('board-palette');
  const storageKey = 'cartopoly-board-theme';
  const defaultTheme = themes.find(({ id }) => id === defaultThemeId);
  const dateOverride = new URLSearchParams(location.search).get('date');

  const stylesheet = document.createElement('style');
  stylesheet.textContent = themes.map(({ id, properties }) => {
    const declarations = Object.entries({ ...baselineProperties, ...properties })
      .map(([name, value]) => `  ${name}: ${value};`).join('\n');
    return `[data-palette="${id}"] {\n${declarations}\n}`;
  }).join('\n');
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
    let automatic = available.find(({ season }) => season) ?? defaultTheme;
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
