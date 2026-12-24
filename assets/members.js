// Loaded by shell.js only after the session says this member may open the archive.
const path = '/archive/';
const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v5H3zM5 9v11h14V9M10 13h4"/></svg>';
export function links() {
  const here = location.pathname.startsWith(path);
  const make = () => {
    const a = document.createElement('a');
    a.href = path;
    a.dataset.memberOnly = '';
    if (here) a.setAttribute('aria-current', 'page');
    return a;
  };
  const nav = document.querySelector('.nav-links');
  if (nav && !nav.querySelector('[data-member-only]')) {
    const a = make();
    a.textContent = 'Archive';
    a.classList.toggle('active', here);
    nav.querySelector('a[href="/forum/"]')?.after(a);
  }
  const dock = document.querySelector('.dock');
  if (dock && !dock.querySelector('[data-member-only]')) {
    const a = make();
    a.style.setProperty('--g', '#5fc3dd');
    a.innerHTML = icon + 'Archive';
    dock.querySelector('a[href="/forum/"]')?.after(a);
  }
  door();
}

// Home page: one more door next to "Your place".
function door() {
  const grid = document.querySelector('.home .dg'), place = grid?.querySelector('.d-y');
  if (!place || grid.querySelector('[data-member-only]')) return;
  const node = document.createElement('article');
  node.className = 'door d-r';
  node.dataset.memberOnly = '';
  node.innerHTML = `<a class="all" href="${path}" aria-label="Archive"></a><picture><source media="(max-width:1023px)" srcset="/assets/members/archive-on-s-f83d157c.webp"><img class="art" src="/assets/members/archive-on-52aa4f25.webp" alt="" width="1000" height="909" loading="lazy" decoding="async"></picture><div class="tx"><h3>Archive</h3><p>Files that members share. You have access.</p><span class="goto">Open it</span></div>`;
  place.classList.remove('solo');
  place.before(node);
}
