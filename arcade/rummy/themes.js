const RummyThemes = (() => {
  const themes = [
    { id: 'green-felt', name: 'Green felt' },
    { id: 'kitchen-table', name: 'Kitchen table' },
    { id: 'tablecloth', name: 'Tablecloth' },
    { id: 'midnight', name: 'Midnight' },
    { id: 'christmas', name: 'Christmas', season: { start: '12-01', end: '01-06' } },
  ];
  const cache = new Map();
  function get(key, fallback = '') {
    if (cache.has(key)) return cache.get(key);
    try { return localStorage.getItem('rummy-' + key) ?? fallback; }
    catch { return fallback; }
  }
  function set(key, value) {
    cache.set(key, value);
    try {
      if (value === '') localStorage.removeItem('rummy-' + key);
      else localStorage.setItem('rummy-' + key, value);
    } catch { /* Keep the in-page preference. */ }
  }
  function current() {
    const override = document.body.hasAttribute('data-preview') && new URLSearchParams(location.search).get('date');
    const date = previewCalendarDate(override);
    const automatic = themes.find(t => t.season && seasonIncludes(t.season, date)) || themes[0];
    const chosen = themes.find(t => t.id === get('felt'));
    return { automatic, felt: chosen || automatic, themes };
  }
  return { current, get, set };
})();
