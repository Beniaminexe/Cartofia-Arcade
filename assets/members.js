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

// The map: one more building.
export const place = {
  key: 'archive', place: {name:'Archive', color:'#5fc3dd', href:path, at:[path], side:'right'},
  tall: {box:{archive:[54.6,47.0,89.3,63.6]}, off:['/assets/members/tall-off-bbe98195.webp',39.231,44.19,60.385], glow:{archive:['/assets/members/tall-on-a6a7e113.webp',39.231,44.19,60.385]},
    road:{archive:[[44.1,47.0],[46.3,48.9],[49.2,51.6],[51.3,54.4],[51.8,57.5],[52.4,60.5],[55.4,62.5],[61.2,63.7],[66.4,64.4],[67.2,64.5]]}},
  wide: {box:{archive:[50.8,44.9,68.3,73.4]}, off:['/assets/members/wide-off-56bd43be.webp',41.875,39.927,32.083], glow:{archive:['/assets/members/wide-on-20af0b99.webp',41.875,39.927,32.083]},
    road:{archive:[[46.8,45.6],[46.9,48.9],[47.0,53.6],[47.3,58.4],[47.6,63.3],[48.3,68.0],[50.3,71.4],[53.8,73.5],[56.9,74.9],[57.4,75.2]]}},
  reason(feed) { // the feed counts the last seven days
    const files = Number(/^(\d+) files? added/.exec((feed?.items || []).find(item => item?.icon === '📦')?.text)?.[1]) || 0;
    return files ? files + (files === 1 ? ' new file' : ' new files') : '';
  },
};
