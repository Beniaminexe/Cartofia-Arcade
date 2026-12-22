const RummyRack = (() => {
  const portrait = matchMedia('(orientation: portrait)');
  const columns = () => portrait.matches ? 9 : 15;
  const capacity = () => portrait.matches ? 27 : 30;
  const rules = () => typeof RummyRules === 'undefined' ? null : RummyRules;
  const blank = (n = capacity()) => Array(n).fill(null);
  // A deep break can bring more tiles than two (or three) shelves hold with room to arrange
  // them (#23). The rack then grows by whole shelves, keeping half a shelf free, and scrolls.
  const fit = count => Math.max(capacity(), Math.ceil((count + Math.ceil(columns() / 2)) / columns()) * columns());

  // Preserve gaps and whole groups across shelf boundaries where space permits.
  function runs(slots, width) {
    const groups = [];
    slots.forEach((id, i) => {
      if (!id) return;
      if (i % width === 0 || !slots[i - 1]) groups.push({ start: i, tiles: [] });
      groups.at(-1).tiles.push(id);
    });
    return groups;
  }
  function reflow(slots, width) {
    const result = blank(fit(slots.filter(Boolean).length));
    let cursor = 0;
    for (const { tiles } of runs(slots, width)) {
      const space = columns() - cursor % columns();
      if (space < tiles.length && tiles.length <= columns()) cursor += space;
      if (cursor + tiles.length > result.length) result.push(...blank(columns()));
      result.splice(cursor, tiles.length, ...tiles);
      cursor += tiles.length;
      if (cursor % columns()) cursor++;
    }
    return result;
  }

  class Layout {
    constructor(view) {
      this.key = 'rummy:' + view.match_id + ':' + view.state.hand;
      this.sortNumber = true;
      let saved;
      try { saved = JSON.parse(sessionStorage.getItem(this.key)); } catch { /* Private browsing */ }
      this.width = saved?.width || columns();
      this.slots = Array.isArray(saved?.slots) ? saved.slots : blank();
      this.sync(view.you.rack || []);
    }
    save() {
      try { sessionStorage.setItem(this.key, JSON.stringify({ width: this.width, slots: this.slots })); }
      catch { /* Storage is optional. */ }
    }
    resize() {
      const target = fit(this.slots.filter(Boolean).length);
      if (this.width === columns() && this.slots.length === target) return;
      if (this.width === columns() && this.slots.length > target) {
        // Tiles left: drop empty shelves from the end, never moving a tile.
        while (this.slots.length > target && this.slots.slice(-this.width).every(id => !id))
          this.slots = this.slots.slice(0, -this.width);
      } else if (this.width === columns()) {
        this.slots = this.slots.concat(blank(target - this.slots.length));
      } else {
        this.slots = reflow(this.slots, this.width);
        this.width = columns();
      }
      this.save();
    }
    // Room for `more` incoming tiles, keeping the arranging space fit() promises.
    grow(more) {
      const target = fit(this.slots.filter(Boolean).length + more);
      if (this.slots.length < target) this.slots = this.slots.concat(blank(target - this.slots.length));
    }
    sync(ids, preferred) {
      const missing = new Set(ids);
      this.slots = this.slots.map(id => missing.delete(id) ? id : null);
      this.resize();
      this.grow(missing.size);
      for (const id of missing) {
        this.insert(id, preferred);
        preferred = undefined;
      }
      this.save();
    }
    insert(id, index) {
      if (this.slots.indexOf(null) < 0) return;
      if (!Number.isInteger(index) || index < 0 || index >= this.slots.length) index = this.slots.indexOf(null);
      this.slots = this.plan(null, index, id);
    }
    move(a, b) {
      this.slots = this.plan(a, b);
      this.save();
    }
    // Where every tile lands if the tile in slot `from` (or a new `id`) is dropped on `to`
    // (#27). An occupied slot is taken over: its tile and neighbours shift one slot towards
    // the nearest empty slot on that shelf, else along the reading order (next shelf first).
    // A tile never vanishes or overlaps another.
    plan(from, to, id = this.slots[from]) {
      const slots = this.slots.slice();
      if (from === to || !id || !Number.isInteger(to) || to < 0 || to >= slots.length) return slots;
      if (from != null) slots[from] = null;
      if (!slots[to]) { slots[to] = id; return slots; }
      const row = Math.floor(to / this.width) * this.width, end = Math.min(row + this.width, slots.length) - 1;
      let free = -1;
      for (let d = 1; d < this.width && free < 0; d++) {
        if (to + d <= end && !slots[to + d]) free = to + d;
        else if (to - d >= row && !slots[to - d]) free = to - d;
      }
      if (free < 0) free = slots.findIndex((tile, i) => i > to && !tile);
      if (free < 0) free = slots.findLastIndex((tile, i) => i < to && !tile);
      if (free < 0) return this.slots.slice();
      if (free > to) for (let i = free; i > to; i--) slots[i] = slots[i - 1];
      else for (let i = free; i < to; i++) slots[i] = slots[i + 1];
      slots[to] = id;
      return slots;
    }
    sort() {
      const order = id => {
        const number = Number(RummyTiles.face(id).slice(1)) || 14;
        const colour = 'RYBKJ'.indexOf(id[0]);
        return this.sortNumber ? number * 5 + colour : colour * 15 + number;
      };
      const ids = this.slots.filter(Boolean).sort((a, b) => order(a) - order(b));
      this.slots = ids.concat(blank(fit(ids.length) - ids.length));
      this.sortNumber = !this.sortNumber;
      this.save();
    }
    groups(staged, opened, fitsBreak) {
      const held = new Set(staged.flatMap(g => g.tiles));
      const slots = this.slots.map(id => held.has(id) ? null : id);
      const classify = group => {
        const result = rules()?.validateFormation(group.tiles);
        if (result?.ok) {
          group.kind = result.kind;
          const value = rules().formationValue(result, opened ? 'end' : 'opening');
          group.value = value?.value ?? value;
        } else if (result?.error === 'joker_ambiguous') {
          group.choices = rules().formationLayouts(group.tiles);
        }
        return group;
      };
      const groups = runs(slots, this.width).map(classify);
      // A break may be possible only with a 10–13 tile run. In portrait,
      // let a contiguous run wrap onto the next shelf if no shelf works alone.
      if (!fitsBreak || this.width >= 13 || groups.some(fitsBreak)) return groups;
      for (const joined of runs(slots, slots.length)) {
        const end = joined.start + joined.tiles.length;
        if (joined.tiles.length <= this.width || joined.tiles.length > 13 || !fitsBreak(classify(joined))) continue;
        return groups.flatMap(group => group.start === joined.start ? [joined]
          : group.start > joined.start && group.start < end ? [] : [group]);
      }
      return groups;
    }
    draw(container, groups, selected, marked, fresh) {
      const shelf = RummyTiles.art.rack_shelf;
      container.style.setProperty('--wood', 'url("' + RummyTiles.url(shelf.file) + '")');
      container.style.setProperty('--ledge', shelf.ledge_top_percent + '%');
      container.style.setProperty('--cols', this.width);
      for (let start = 0; start < this.slots.length; start += this.width) {
        const row = document.createElement('div');
        row.className = 'rt-shelf';
        container.append(row);
        for (let i = start; i < start + this.width; i++) {
          const group = groups.find(g => i >= g.start && i < g.start + g.tiles.length);
          const id = group && this.slots[i];
          const slot = document.createElement('button');
          slot.className = 'rt-slot';
          slot.style.gridColumn = i - start + 1;
          slot.dataset.slot = i;
          slot.setAttribute('aria-label', id ? RummyTiles.label(id) : 'Empty slot ' + (i + 1));
          if (id) {
            slot.dataset.drag = 'tile';
            slot.append(RummyTiles.tile(id));
            if (selected.includes(id)) slot.classList.add('lifted');
            if (id === marked) slot.dataset.badge = 'USE ME';
            else if (id === fresh) slot.dataset.badge = 'NEW';
          }
          if (group?.kind || group?.choices?.length) {
            slot.classList.add('barred');
            if (group.start === i || i === start) {
              const bar = document.createElement('button');
              bar.className = 'rt-bar';
              bar.dataset.drag = 'group';
              bar.dataset.group = group.start;
              bar.dataset.size = group.tiles.length;
              const span = Math.min(start + this.width, group.start + group.tiles.length) - i;
              bar.style.gridColumn = (i - start + 1) + ' / span ' + span;
              const label = group.kind ? group.value + (group.kind === 'run' ? ' · run' : '') : 'Choose joker';
              bar.textContent = span < 3 ? '↪' : label;
              if (span < group.tiles.length) bar.setAttribute('aria-label', group.tiles.length + ' tiles · ' + label);
              row.append(bar);
            }
          }
          row.append(slot);
        }
      }
    }
  }

  // Pointer capture keeps touch and mouse on the same path. Only targets registered
  // for this gesture can accept a drop. A tap stays a native button click.
  // While a drag is held, server frames wait (idle) so a repaint can't cancel it (#22.1).
  function gestures(root, targets, refused) {
    let drag, ignoreClick = false, waiters = [];
    function hover(el) {
      if (!drag || drag.hover === el) return;
      drag.hover = el;
      drag.targets?.hover?.(el);
    }
    // A grown rack (#23) shows two or three shelves at a time and scrolls: holding a tile near
    // its top or bottom edge scrolls it, so any slot can be reached in one drag.
    function edge() {
      if (!drag?.ghost || !drag.at) return;
      const rack = root.querySelector('.rt-rack.rt-tall');
      let step = 0;
      if (rack) {
        const r = rack.getBoundingClientRect(), { x, y } = drag.at, band = 30;
        if (x >= r.left && x <= r.right) {
          if (y < r.top + band && y > r.top - 2 * band) step = -Math.ceil((r.top + band - y) / 6);
          else if (y > r.bottom - band && y < r.bottom + 2 * band) step = Math.ceil((y - r.bottom + band) / 6);
        }
        if (step) {
          const before = rack.scrollTop;
          rack.scrollTop += Math.max(-14, Math.min(14, step));
          if (rack.scrollTop !== before) {
            const over = document.elementFromPoint(x, y)?.closest('.rt-glow');
            hover(over?.matches('.rt-slot') ? over : null);
          } else step = 0;
        }
      }
      drag.frame = step ? requestAnimationFrame(edge) : 0;
    }
    function clear() {
      if (!drag) return;
      if (drag.frame) cancelAnimationFrame(drag.frame);
      hover(null);
      drag.targets?.forEach((_, el) => el.classList.remove('rt-glow'));
      drag.ghost?.remove();
      drag = null;
      const done = waiters;
      waiters = [];
      done.forEach(resolve => resolve());
    }
    clear.idle = () => drag ? new Promise(resolve => waiters.push(resolve)) : Promise.resolve();
    root.addEventListener('pointerdown', e => {
      ignoreClick = false;
      const source = e.target.closest('[data-drag]');
      if (!source || !e.isPrimary || e.button !== 0 || source.disabled) return;
      drag = { source, x: e.clientX, y: e.clientY, pointer: e.pointerId };
      source.setPointerCapture(e.pointerId);
    });
    root.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.pointer) return;
      if (!drag.ghost) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        const { source } = drag;
        drag.targets = targets(source);
        drag.targets.forEach((_, el) => el.classList.add('rt-glow'));
        const ghost = drag.ghost = document.createElement('div');
        ghost.className = 'rt-ghost';
        const tiles = source.matches('.rt-bar') ?
          Array.from(source.parentElement.querySelectorAll('.rt-slot')).slice(
            Number(source.dataset.group) % columns(),
            Number(source.dataset.group) % columns() + Number(source.dataset.size)
          ).map(el => el.querySelector('img')) : [...source.querySelectorAll('img')];
        for (const img of source.matches('.rt-wall') ? tiles.slice(0, 1) : tiles) {
          if (img) ghost.append(img.cloneNode());
        }
        root.append(ghost);
      }
      drag.ghost.style.left = e.clientX + 'px';
      drag.ghost.style.top = e.clientY + 'px';
      drag.at = { x: e.clientX, y: e.clientY };
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.rt-glow');
      hover(over?.matches('.rt-slot') ? over : null);
      if (!drag.frame) edge();
    });
    root.addEventListener('pointerup', e => {
      if (!drag || drag.pointer !== e.pointerId) return;
      if (drag.ghost) {
        ignoreClick = true;
        const hit = document.elementFromPoint(e.clientX, e.clientY);
        const target = hit?.closest('.rt-glow');
        // Do not let a missed add bubble through a formation to the felt.
        const blocked = target?.matches('.rt-forms') && hit.closest('.rt-form');
        const action = !blocked && drag.targets.get(target);
        const source = drag.source;
        if (!action) {
          const rect = source.getBoundingClientRect();
          RummyAnim.returnTile(drag.ghost, rect);
          drag.ghost = null;
        }
        clear();
        if (action) action();
        else refused?.(source, hit);
      } else clear();
    });
    root.addEventListener('pointercancel', clear);
    root.addEventListener('click', e => {
      if (ignoreClick && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); }
      ignoreClick = false;
    }, true);
    return clear;
  }
  return { Layout, gestures, portrait, rules, reflow };
})();
