window.RummyView = (() => {
  'use strict';
  const scene = document.getElementById('scene');
  const { tile, image, face, label } = RummyTiles;
  const rules = RummyRack.rules;
  let view, state, me, layout, root, timer, cancelDrag, newTile, preferred;
  let emit = () => {}, queue = Promise.resolve();
  let selected = [], staged = [], pending, groups, single, chooser, coach = -1;
  let reviewUntil = 0, historyWidth, note = null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const player = i => view.seats?.[i] || state.players[i];
  const name = i => i === view.you_seat ? 'You' : player(i)?.name || 'Player ' + (i + 1);
  const can = type => !!rules() && view.you?.legal_actions?.some(action => action.type === type);
  const top = () => state.discard_row.at(-1);
  const canOpen = () => pending ? pending.type === 'take' && pending.index == null && !me.opened && view.settings.discard_in_opening : can('open');
  const canLay = () => pending ? me.opened : can('meld');
  const held = () => pending?.id;
  const active = () => view.you_seat != null && state.current_seat === view.you_seat;
  const find = selector => root.querySelector(selector);
  const colour = i => ['#fb8194', '#62b7ff', '#97ed88', '#f7c141', '#c398ff', '#5eeee1'][i];
  const usable = g => g?.kind || g?.choices?.length;
  const groupAt = id => groups.find(g => g.tiles.includes(id));
  const available = () => view.you.rack.length + (pending?.type === 'take' ? pending.ids.length : 0);
  const keepsTile = n => n < available();
  // RULES 7: after the opening turn, adding your last tile to a formation closes the hand.
  const closesByAdd = () => !pending && available() === 1 && !me.opened_this_turn;
  const spec = g => g.jokers ? { tiles: g.tiles, jokers: g.jokers } : { tiles: g.tiles };
  const actions = {};
  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  const box = (cls, text) => node('div', cls, text);
  const span = (text, cls) => node('span', cls, text);
  function button(text, click, cls = 'rt-btn') {
    const el = node('button', cls, text);
    el.type = 'button';
    el.disabled = !click;
    if (click) el.addEventListener('click', click);
    return el;
  }
  function icon(key, title, click, cls = 'rt-icon') {
    const el = button('', click, cls);
    el.title = title;
    el.setAttribute('aria-label', title);
    el.append(image(RummyTiles.art.icons[key]));
    return el;
  }
  function notify(type) {
    root.dispatchEvent(new CustomEvent('rummy:' + type, { bubbles: true, detail: { match_id: view.match_id } }));
  }
  function reset() {
    selected = [];
    staged = [];
    pending = single = chooser = null;
  }
  function cancel() {
    if (pending) layout.slots = pending.original.slice();
    reset();
    layout.resize();
    layout.save();
    paint();
  }
  function send(intent) {
    if (can(intent.type)) emit(intent);
  }
  function use(key, body) {
    if (pending) {
      const { type, tile, meld } = pending;
      const base = type === 'swap' ? { type, tile, meld } : pending.index != null ? { type, index: pending.index } : { type };
      send({ ...base, use: { [key]: body } });
    } else if (key === 'open') send({ type: key, melds: body });
    else send({ type: key, ...body });
  }
  function take(index) {
    if (!can('take') || pending) return;
    pending = { type: 'take', id: top().tile, ids: [top().tile], original: layout.slots.slice() };
    selected = [];
    single = pending.id;
    layout.insert(single, index);
    paint();
  }
  // Breaking the row (RULES §5): the tile at `at` and every tile after it come to the
  // rack. Validate the chosen tile and both partners against the original view.
  // validate.js decides which tiles may glow; the server decides the move.
  function breakable() {
    if (!active() || pending || !can('take') || !me?.opened || !rules()?.breakTargets) return [];
    const last = state.discard_row.length - 1;
    return rules().breakTargets(state.discard_row, view.you.rack, breakContext()).filter(i => i !== last);
  }
  // legal_actions offers take for a usable top OR a break (#23); a hint, never a decision.
  function topUses() {
    return !rules()?.topUses || rules().topUses(state.discard_row, view.you?.rack || [], state.formations,
      { opened: !!me?.opened });
  }
  function breakContext() {
    return { opened: !!me.opened, phase: state.phase, broke_this_turn: false, settings: view.settings };
  }
  function breakAt(at, slot) {
    if (!breakable().includes(at)) return;
    const ids = state.discard_row.slice(at).map(e => e.tile);
    pending = { type: 'take', index: at, id: ids[0], ids, original: layout.slots.slice() };
    selected = [];
    single = pending.id;
    layout.grow(ids.length);
    layout.insert(ids[0], slot);
    for (const id of ids.slice(1)) layout.insert(id);
    paint();
  }
  function draw(index) {
    if (pending) return;
    preferred = index;
    send({ type: 'draw' });
  }
  function discard(id) {
    if (!id || !can('discard') || pending || staged.length) return;
    const commit = () => send({ type: 'discard', tile: id });
    if (view.you.rack.length === 1) {
      const sheet = modal('Close with ' + face(id) + '?');
      sheet.append(tile(id), button('Close', () => { sheet.close(); commit(); }));
    } else commit();
  }

  // One intent builder (#26, #28). Buttons, taps and drops all go through openPlan,
  // layPlan, stage, use and discard, so they can't disagree. An opening can be
  // assembled across several drops; a take or replacement joker stays local
  // until its single use.
  const ready = () => groups.filter(g => g.kind); // Valid rack groups with no joker question.
  function checkOpening(list) {
    const ids = list.flatMap(g => g.tiles);
    const result = list.length ? rules()?.validateOpening(list.map(spec), view.settings) : null;
    const total = result?.total ?? list.reduce((sum, g) => sum + (g.value || 0), 0);
    const reason = !list.length ? 'Put 3 or more tiles side by side to make a group.'
      : pending && !ids.includes(held()) ? 'Use ' + face(held()) + ' in your opening.'
      : !keepsTile(ids.length) ? 'Keep one tile to discard.'
      : result?.ok ? null
      : result?.error === 'opening_too_low' ? 'Your groups add up to ' + total + ' of ' + view.settings.opening_min + '.'
      : rules().explainOpening(result) || 'Those groups can’t open.';
    const details = list.map(g => g.tiles.map(face).join(' ') + ' (' + g.value + ')').join(' + ');
    let hint = details + ' = ' + total;
    if (!reason) hint += (list.some(g => g.kind === 'run') ? ' with a run' : '') + ' ✓';
    else if (result?.error === 'opening_too_low') hint += ' / ' + view.settings.opening_min;
    else hint += ' · ' + reason;
    // Phones get the short form (#32): "85 with a run ✓" or the reason.
    const short = reason || total + (list.some(g => g.kind === 'run') ? ' with a run' : '') + ' ✓';
    return { list, valid: !reason, total, hint, short, reason };
  }
  // Groups the player picked, else every valid rack group, else the fewest groups
  // that still open (ties: fewer tiles, so more stay in hand).
  function openPlan() {
    if (staged.length || selected.length) return checkOpening([...staged, ...selected]);
    const pool = ready(), all = checkOpening(pool);
    if (all.valid || pool.length > 12) return all;
    let best = null;
    for (let mask = 1; mask < 1 << pool.length; mask++) {
      const list = pool.filter((_, i) => mask >> i & 1);
      const size = list.flatMap(g => g.tiles).length;
      if (best && (list.length > best.list.length || (list.length === best.list.length && size >= best.size))) continue;
      const plan = checkOpening(list);
      if (plan.valid) best = { ...plan, size };
    }
    return best || all;
  }
  function breakReason(group) {
    if (pending?.index == null) return null;
    const check = rules().validateBreak(state.discard_row, pending.index, view.you.rack, spec(group), breakContext());
    if (check.ok) return null;
    // An ambiguous run can open the chooser. Check one explicit layout first,
    // since all its layouts spend the same IDs, then check the player's choice.
    if (check.error === 'joker_ambiguous' && group.choices?.length) {
      const jokers = Object.fromEntries(group.choices[0].tiles.filter(t => t.as).map(t => [t.tile, t.as]));
      return breakReason({ tiles: group.tiles, jokers });
    }
    if (check.error === 'break_needs_rack') return 'Use at least two tiles from your own rack.';
    if (check.error === 'must_keep_tile') return 'Keep one tile to discard.';
    return 'Make a new group with ' + face(held()) + ' and two rack tiles.';
  }
  function layPlan() {
    const group = selected[0] || (pending ? groups.find(g => usable(g) && g.tiles.includes(held()))
      : ready().find(g => keepsTile(g.tiles.length)));
    const reason = !group ? (pending?.index != null ? 'Make a new group with ' + face(held()) + ' and at least two of your own tiles.'
        : pending ? 'Use ' + face(held()) + ' in a group or add it to a formation.'
        : ready().length ? 'Keep one tile to discard.' : 'Put 3 or more tiles side by side to make a group.')
      : fitsGroup(group) ? null
      : pending && !group.tiles.includes(held()) ? 'Use ' + face(held()) + ' in that group.'
      : pending?.index != null ? breakReason(group)
      : !keepsTile(group.tiles.length) ? 'Keep one tile to discard.'
      : rules().explainFormation(group.tiles) || 'That group can’t be laid now.';
    return { group, reason };
  }
  // A one-line reason for a refused drop or an unavailable button (#22.3, #28).
  function explain(text) {
    if (!text) return;
    note = { text, until: performance.now() + 4000 };
    const line = find('.rt-message small');
    if (line) { line.textContent = text; line.className = 'rt-reason'; }
    RummyAnim.cue('click');
  }
  function refusal(kind, id, hit, group) {
    const target = hit?.closest?.('.rt-form, .rt-forms, .rt-discards');
    if (!target || !rules() || kind === 'staged' || kind === 'wall') return null;
    if (!active()) return 'Wait for your turn. You can arrange your rack any time.';
    if (can('draw') && !pending && kind !== 'take') return 'Draw or take a tile first.';
    const formEl = target.closest('.rt-form:not(.rt-stage)');
    if (kind === 'take') {
      if (!formEl) return null;
      if (!me.opened) return 'Open first: use ' + face(top().tile) + ' in your opening groups.';
      return rules().explainAdd(actions.forms.get(formEl), top().tile) || 'That tile doesn’t fit there.';
    }
    if (target.matches('.rt-discards')) {
      if (pending) return 'Use ' + face(held()) + ' first, or put it back.';
      if (staged.length) return 'Open or cancel your staged groups first.';
      return kind === 'group' ? 'Drag one tile to discard.' : null;
    }
    if (formEl) {
      if (pending?.index != null) return 'Group ' + face(held()) + ' with at least two tiles from your rack.';
      if (pending && id !== held()) return 'Use ' + face(held()) + ' first, or put it back.';
      if (!me.opened) return 'Open first: groups worth ' + view.settings.opening_min + (view.settings.opening_needs_run ? ' with a run.' : '.');
      if (staged.length) return 'Open or cancel your staged groups first.';
      if (kind === 'group') return 'Add one tile at a time.';
      if (!keepsTile(1) && !closesByAdd()) return 'Keep one tile to discard.';
      return rules().explainAdd(actions.forms.get(formEl), id) || 'That tile doesn’t fit there.';
    }
    if (!target.closest('.rt-mine')) return 'Drop on a formation to add to it, or on your side to lay a group.';
    const g = group ?? groupAt(id);
    if (!g || !usable(g)) return rules().explainFormation(g?.tiles || [id]) || 'Put 3 or more tiles side by side to make a group.';
    if (!canOpen() && !canLay()) return !me.opened && state.first_round && view.settings.wait_first_round
      ? 'Nobody opens in the first round.' : 'You can’t lay a group now.';
    if (pending && !g.tiles.includes(held())) return 'Use ' + face(held()) + ' in that group.';
    return breakReason(g) || 'Keep one tile to discard.';
  }
  function refused(source, hit) {
    const kind = source.dataset.drag;
    const id = kind === 'take' ? top()?.tile : layout.slots[Number(source.dataset.slot)];
    const group = kind === 'group' ? groups.find(g => g.start === Number(source.dataset.group)) : null;
    explain(refusal(kind, id, hit, group));
  }
  // While hovering a rack slot, show where every tile will land (#27).
  function preview(from, to, id) {
    for (const img of root.querySelectorAll('.rt-rack img.rt-shift')) {
      img.classList.remove('rt-shift');
      img.style.transform = '';
    }
    if (to == null) return;
    const next = layout.plan(from, to, id);
    const at = i => root.querySelector('.rt-rack [data-slot="' + i + '"]');
    layout.slots.forEach((tile, i) => {
      const k = tile && i !== from ? next.indexOf(tile) : -1;
      if (k < 0 || k === i) return;
      const a = at(i).getBoundingClientRect(), b = at(k).getBoundingClientRect();
      const img = at(i).querySelector('img');
      img.classList.add('rt-shift');
      img.style.transform = 'translate(' + (b.left - a.left) + 'px, ' + (b.top - a.top) + 'px)';
    });
  }
  function choose(options, done) {
    const sheet = modal('What is the joker?', 'rt-chooser');
    chooser = sheet;
    for (const jokers of options) {
      const option = button('', () => { sheet.close(); chooser = null; done(jokers); }, 'rt-choice');
      for (const as of Object.values(jokers)) option.append(tile(as), span('Joker is ' + label(as).toLowerCase()));
      sheet.append(option);
    }
  }
  function resolveGroup(g, done) {
    if (!g.choices) return done(g);
    choose(g.choices.map(layout => Object.fromEntries(layout.tiles.filter(t => t.as).map(t => [t.tile, t.as]))), jokers => {
      const result = rules().validateFormation(g.tiles, jokers);
      if (result.ok) done({ start: g.start, tiles: g.tiles, jokers, kind: result.kind,
        value: rules().formationValue(result, me.opened ? 'end' : 'opening') });
    });
  }
  function selectGroup(g) {
    if (!usable(g)) return;
    single = null;
    if (selected.some(item => item.start === g.start)) {
      selected = selected.filter(item => item.start !== g.start);
      return paint();
    }
    resolveGroup(g, resolved => {
      selected = canOpen() ? [...selected, resolved] : [resolved];
      paint();
    });
  }
  function stage(g) {
    resolveGroup(selected.find(item => item.start === g.start) || g, resolved => {
      if (canOpen()) {
        staged.push(resolved);
        selected = selected.filter(item => item.start !== g.start);
        single = null;
        paint();
      } else if (fitsGroup(resolved)) use('meld', spec(resolved));
    });
  }
  function unstage(i) {
    staged.splice(i, 1);
    selected = [];
    paint();
  }
  function fitsGroup(g) {
    if (!usable(g) || !rules()) return false;
    if (canOpen()) return keepsTile(staged.flatMap(item => item.tiles).length + g.tiles.length);
    return canLay() && keepsTile(g.tiles.length) && (!pending || g.tiles.includes(held())) && !breakReason(g);
  }
  function formationAction(formation, id, onJoker) {
    if (!id || !rules() || staged.length) return;
    if (can('swap') && !pending && onJoker) {
      const result = rules().validateSwap(formation, id);
      if (result.ok && result.freed === onJoker && keepsTile(1)) return () => {
        pending = { type: 'swap', id: result.freed, tile: id, meld: formation.id,
          original: layout.slots.slice(), after: result };
        layout.slots[layout.slots.indexOf(id)] = pending.id;
        single = pending.id;
        selected = [];
        paint();
      };
    }
    if (pending ? !me.opened || id !== held() || pending.index != null : !can('add')) return;
    const closing = closesByAdd();
    if (!keepsTile(1) && !closing) return;
    const add = jokers => {
      const body = { meld: formation.id };
      if (!pending) body.tile = id;
      if (jokers) body.jokers = jokers;
      if (!closing) return use('add', body);
      const sheet = modal('Close by adding ' + face(id) + '?');
      sheet.append(tile(id));
      if (id.startsWith('JK') && view.settings.joker_close_doubles) {
        sheet.append(node('p', '', 'Discard the joker instead to double your score.'));
      }
      sheet.append(button('Close', () => { sheet.close(); use('add', body); }));
    };
    return addAction(formation, id, add);
  }
  function addAction(formation, id, add) {
    const result = rules().validateAdd(formation, id);
    if (result.ok) return () => add();
    if (result.error === 'joker_ambiguous') {
      const options = rules().addOptions(formation, id);
      return () => choose(options.map(option => ({ [id]: option.as })), add);
    }
  }
  function move(from, to) {
    layout.move(from, to);
    single = null;
    selected = [];
    RummyAnim.cue('click');
    paint();
  }
  // Tapping a tile selects just that tile (to discard, or to add to a formation);
  // tapping an empty slot moves the selected tile there. Groups are picked by
  // their gold bar (#28).
  function tapSlot(i) {
    const id = layout.slots[i];
    if (!id) {
      if (single && layout.slots.includes(single)) move(layout.slots.indexOf(single), i);
      return;
    }
    selected = [];
    single = single === id ? null : id;
    paint();
  }
  function targets(source) {
    const out = new Map();
    const slots = fn => root.querySelectorAll('.rt-slot:not([data-staged])').forEach(el => {
      const index = Number(el.dataset.slot);
      if (el !== source) out.set(el, () => fn(index));
    });
    const kind = source.dataset.drag;
    if (kind === 'tile') {
      const from = Number(source.dataset.slot);
      out.hover = el => preview(from, el ? Number(el.dataset.slot) : null, layout.slots[from]);
    } else if (kind === 'wall' || kind === 'take') {
      out.hover = el => preview(null, el ? Number(el.dataset.slot) : null, '?');
    }
    if (kind === 'wall' || kind === 'take') {
      slots(kind === 'wall' ? draw : take);
      if (kind === 'take' && me.opened && can('take')) {
        const tile = top().tile;
        for (const [el, formation] of actions.forms) {
          const add = addAction(formation, tile, jokers => {
            const body = { meld: formation.id };
            if (jokers) body.jokers = jokers;
            send({ type: 'take', use: { add: body } }); // PROTOCOL 4: take carries only use
          });
          if (add) out.set(el, add);
        }
      }
    } else if (kind === 'staged') {
      out.set(find('.rt-rack'), () => unstage(Number(source.dataset.stage)));
    } else {
      const from = Number(source.dataset.slot);
      const id = layout.slots[from];
      const g = kind === 'group' ? groups.find(item => item.start === Number(source.dataset.group)) : groupAt(id);
      if (id) {
        slots(index => move(from, index));
        if (can('discard') && !pending && !staged.length) out.set(find('.rt-discards'), () => discard(id));
        for (const [el, formation] of actions.forms) {
          const add = formationAction(formation, id);
          if (add) out.set(el, add);
          for (const joker of el.querySelectorAll('[data-joker]')) {
            if (!pending && can('swap') && rules().validateSwap(formation, id).freed === joker.dataset.joker) {
              const swap = formationAction(formation, id, joker.dataset.joker);
              if (swap) out.set(joker, swap);
            }
          }
        }
      }
      if (fitsGroup(g)) out.set(find('.rt-mine .rt-forms'), () => stage(g));
    }
    return out;
  }

  function corners() {
    const left = box('rt-corner rt-left'), right = box('rt-corner rt-right');
    const code = icon('copy', 'Copy room code', async () => {
      try {
        await navigator.clipboard.writeText(view.code);
        code.lastChild.textContent = 'Copied';
        setTimeout(() => { code.lastChild.textContent = view.code; }, 1400);
      } catch { modal('Room code').append(node('p', 'rt-code-text', view.code)); }
    }, 'rt-code');
    code.append(span(view.code));
    const hand = span('Hand ', 'rt-chip rt-hand');
    hand.append(node('b', '', state.hand), '/' + view.settings.hand_limit);
    const minimum = span('Open ', 'rt-chip rt-minimum');
    minimum.append(span('at ', 'rt-at'), node('b', '', view.settings.opening_min));
    left.append(icon('back', 'Leave table', leave), hand, code, minimum);
    const connection = icon('connection', view.connected === false ? 'Reconnecting' : 'Connected',
      () => modal('Connection').append(node('p', '', view.connected === false ? 'Reconnecting…' : 'Connected to room ' + view.code)));
    if (view.connected === false) connection.classList.add('offline');
    right.append(connection, icon('info', 'How to play', help), icon('settings', 'Settings', settings),
      icon('scores', 'Scores', scores));
    const header = box('rt-header');
    header.append(left, right);
    return header;
  }

  function avatar(i) {
    const avatars = ['sprout', 'wedge', 'fries', 'sack', 'tractor', 'crown'];
    const key = player(i)?.avatar;
    const circle = span('', 'rt-avatar token');
    circle.append(image('avatars/' + (avatars.includes(key) ? key : avatars[i]) + '.svg'));
    return circle;
  }
  // Social handles picker clicks by delegation. Keep its anchors across rack repaints.
  function pickerButton(cls, label) {
    const el = node('button', cls);
    el.type = 'button';
    el.setAttribute('aria-label', label);
    el.setAttribute('aria-haspopup', 'dialog');
    el.setAttribute('aria-controls', 'social-popover');
    el.setAttribute('aria-expanded', 'false');
    return el;
  }
  function panel(p, i) {
    const el = find('.rt-player[data-social-player="' + i + '"]') || box('rt-player');
    el.dataset.socialPlayer = i;
    const reaction = el.querySelector('.social-reaction');
    let portrait = avatar(i);
    if (me && !me.resigned && i !== view.you_seat && !p.resigned) {
      const target = el.querySelector('.social-avatar') || pickerButton('social-avatar', 'Throw at ' + name(i));
      target.dataset.socialTarget = i;
      target.replaceChildren(portrait);
      portrait = target;
    }
    const details = box('rt-details');
    const title = name(i) + (player(i)?.kind === 'bot' ? ' · bot' : '');
    const meta = p.resigned ? 'Resigned' : 'Σ ' + p.total + ' · ' + p.rack_count + ' tiles';
    details.append(box('rt-name', title), box('rt-points', p.hand_points), box('rt-meta', meta));
    el.title = title + ' · ' + meta;
    el.replaceChildren(portrait, details);
    if (reaction) el.append(reaction);
    if (state.atu_holder === i) el.append(image(RummyTiles.art.atu_ribbon, 'Atu', 'rt-ribbon'));
    el.classList.toggle('current', state.current_seat === i);
    if (state.current_seat === i) {
      if (state.deadline_ms) el.append(span('', 'rt-timer'));
    }
    return el;
  }
  function formation(f) {
    const el = button('', e => {
      const joker = e.target.closest('[data-joker]');
      const act = formationAction(f, single, joker?.dataset.joker);
      if (act) act();
      else if (single && layout.slots.includes(single)) explain(refusal('tile', single, el));
    }, 'rt-form');
    actions.forms.set(el, f);
    el.dataset.form = f.id;
    el.style.setProperty('--length', f.tiles.length);
    for (const t of f.tiles) {
      const cell = span('', 'rt-piece');
      cell.append(tile(t.tile));
      if (t.as) {
        cell.dataset.joker = t.tile;
        cell.title = 'Joker is ' + t.as;
        cell.append(span(t.as, 'rt-as'));
      }
      if (t.by !== f.owner && t.by != null) {
        const dot = span('', 'rt-by');
        dot.title = 'Added by ' + name(t.by);
        dot.style.background = colour(t.by);
        cell.append(dot);
      }
      el.append(cell);
    }
    return el;
  }
  function felt() {
    const area = box('rt-felt');
    const art = RummyTiles.art;
    const surface = RummyThemes.current().felt.id;
    area.dataset.surface = surface;
    area.style.setProperty('--surface', 'url("' + RummyTiles.url(art.tables[surface]) + '")');
    area.style.setProperty('--watermark', 'url("' + RummyTiles.url(art.felt_watermark) + '")');
    area.style.setProperty('--seats', state.players.length);
    actions.forms = new Map();
    state.players.forEach((p, i) => {
      const seat = box('rt-seat' + (i === view.you_seat ? ' rt-mine' : ''));
      seat.dataset.seat = i;
      seat.style.setProperty('--seat-colour', colour(i));
      const forms = box('rt-forms');
      for (const f of state.formations.filter(f => f.owner === i)) {
        forms.append(formation(pending?.meld === f.id ? pending.after : f));
      }
      if (i === view.you_seat) {
        forms.addEventListener('click', e => {
          if (e.target === forms && selected.length && fitsGroup(selected[0])) stage(selected[0]);
        });
        staged.forEach((g, index) => {
          const el = button('', () => unstage(index), 'rt-form rt-stage');
          el.dataset.stage = index;
          el.dataset.drag = 'staged';
          el.style.setProperty('--length', g.tiles.length);
          el.title = 'Return group to rack';
          g.tiles.forEach(id => el.append(tile(id)));
          forms.append(el);
        });
      }
      seat.append(panel(p, i), forms);
      area.append(seat);
    });
    return area;
  }
  function discards() {
    const row = box('rt-discards');
    row.setAttribute('aria-label', 'Discard row');
    // Keep the top discard outside the scrollport so it is always a drag source.
    const history = box('rt-history');
    row.append(history);
    const breaks = new Set(breakable()), topUsable = topUses();
    state.discard_row.forEach((entry, at) => {
      const takeable = entry === top() && can('take') && !pending && !entry.dead && topUsable;
      const el = takeable ? button('', () => take(), 'rt-take')
        : breaks.has(at) ? button('', () => breakAt(at), 'rt-discard rt-breakable') : span('', 'rt-discard');
      if (breaks.has(at)) {
        // A break is a tap: dragging the row scrolls it. Hovering shows what comes along.
        el.dataset.index = at;
        // Hovering shows which tiles would come along.
        el.addEventListener('pointerenter', () => row.querySelectorAll('.rt-discard, .rt-take').forEach((other, j) => other.classList.toggle('rt-coming', j >= at)));
        el.addEventListener('pointerleave', () => row.querySelectorAll('.rt-coming').forEach(other => other.classList.remove('rt-coming')));
      }
      if (pending?.index != null && at >= pending.index) el.classList.add('rt-coming');
      el.append(tile(entry.tile));
      el.title = (entry.dead ? 'Dead first discard' : label(entry.tile)) + ' · ' + name(entry.by) +
        (breaks.has(at) ? ' · Break here: ' + (state.discard_row.length - at) + ' tiles come to you' : '');
      if (entry.dead) el.classList.add('dead');
      if (takeable) { el.dataset.drag = 'take'; el.append(span('Take')); }
      if (entry.tile === held()) el.classList.add('reserved');
      (entry === top() ? row : history).append(el);
    });
    return row;
  }
  function discardEdges(history) {
    const end = history.scrollWidth - history.clientWidth;
    history.toggleAttribute('data-left', history.scrollLeft > 1);
    history.toggleAttribute('data-right', history.scrollLeft < end - 1);
  }
  const discardResize = new ResizeObserver(([{ target }]) => {
    if (!target.isConnected || target.clientWidth === historyWidth) return;
    historyWidth = target.clientWidth;
    if (!reviewUntil) target.scrollLeft = target.scrollWidth;
    discardEdges(target);
  });
  function scrollDiscards(previous, landed) {
    const history = find('.rt-history');
    const row = history.parentElement;
    const end = () => history.scrollWidth - history.clientWidth;
    historyWidth = history.clientWidth;
    if (previous == null || !end() || (landed && performance.now() >= reviewUntil)) reviewUntil = 0;
    history.scrollLeft = previous ?? end();
    if (!reviewUntil) {
      history.scrollTo({ left: end(), behavior: landed && !reduced.matches ? 'smooth' : 'instant' });
    }
    discardEdges(history);
    discardResize.disconnect();
    discardResize.observe(history);

    let manual = false, drag;
    function review() {
      manual = true;
      reviewUntil = history.scrollLeft < end() - 1 ? performance.now() + 4000 : 0;
    }
    history.addEventListener('scroll', () => {
      if (!history.isConnected) return;
      if (manual) review();
      discardEdges(history);
    });
    history.addEventListener('keydown', () => { manual = true; });
    row.addEventListener('wheel', e => {
      if (e.ctrlKey || !end()) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!delta) return;
      e.preventDefault();
      history.scrollLeft += delta * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? history.clientWidth : 1);
      review();
    }, { passive: false });
    // Mouse drag-to-scroll. Capture only once the pointer has moved: capturing on press sends
    // the click to the row, so a glowing tile in a scrolled row could never be tapped (1b, OUTBOX 47).
    let scrolled = false;
    row.addEventListener('pointerdown', e => {
      if (!end() || !e.isPrimary || e.button !== 0 || e.target.closest('[data-drag]')) return;
      manual = true;
      scrolled = false;
      if (e.pointerType === 'touch') return; // Native horizontal swipe and momentum.
      drag = { pointer: e.pointerId, x: e.clientX, left: history.scrollLeft, moved: false };
    });
    row.addEventListener('pointermove', e => {
      if (drag?.pointer !== e.pointerId) return;
      if (!drag.moved) {
        if (Math.abs(e.clientX - drag.x) < 5) return;
        drag.moved = scrolled = true;
        row.setPointerCapture(e.pointerId);
      }
      history.scrollLeft = drag.left + drag.x - e.clientX;
      review();
    });
    // Chrome sometimes drops the click after a clean touch tap. Finish the tap ourselves; when the
    // click did arrive, the break has already repainted the row and this element is gone.
    let touched = null;
    row.addEventListener('pointerdown', e => {
      const el = e.pointerType === 'touch' && e.isPrimary && e.target.closest('.rt-breakable');
      touched = el ? { el, pointer: e.pointerId, x: e.clientX, y: e.clientY } : null;
    });
    row.addEventListener('pointercancel', () => { touched = null; });
    row.addEventListener('pointerup', e => {
      const tap = touched;
      touched = null;
      if (tap?.pointer !== e.pointerId || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) return;
      setTimeout(() => { if (tap.el.isConnected && !pending) tap.el.click(); }, 80);
    });
    const release = e => { if (drag?.pointer === e.pointerId) drag = null; };
    row.addEventListener('pointerup', release);
    row.addEventListener('pointercancel', release);
    row.addEventListener('lostpointercapture', release);
    // A drag that scrolled the strip is not a tap on the tile it started on.
    row.addEventListener('click', e => {
      if (!scrolled) return;
      scrolled = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
  }
  function wall() {
    const el = button('', can('draw') && !pending ? () => draw() : null, 'rt-wall');
    if (!el.disabled) el.dataset.drag = 'wall';
    el.title = state.wall_count + ' tiles left' + (state.atu_indicator ? ' · Atu indicator ' + label(state.atu_indicator) : '');
    el.append(span(state.wall_count, 'rt-count'));
    for (let i = 0; i < Math.min(6, state.wall_count - Number(!!state.atu_indicator)); i++) el.append(tile());
    if (state.atu_indicator && state.wall_count) {
      const indicator = tile(state.atu_indicator);
      indicator.classList.add('rt-indicator');
      el.append(indicator);
    }
    return el;
  }

  // Every button the turn offers. One without fn is shown as unavailable, and a tap says why.
  function nextAction() {
    const wait = reason => ({ act: 'wait', text: 'Waiting', reason });
    if (!active()) return { hint: state.current_seat == null ? 'Hand complete' : 'Arrange your tiles while you wait.',
      buttons: [wait(state.current_seat == null ? 'The hand is over.' : 'Wait for your turn. You can arrange your rack any time.')] };
    if (!rules()) return { hint: 'Waiting for the rules module.', buttons: [wait('Loading the rules.')] };
    if (can('draw') && !pending) {
      const top = can('take') && topUses(), row = breakable().length > 0;
      const hint = top && row ? 'Draw, take the last discard and use it, or break the row at a glowing tile.'
        : top ? 'Draw from the wall or take the last discard and use it now.'
        : row ? 'Draw from the wall or break the row at a glowing tile.' : 'Drag a tile from the wall to your rack.';
      return { hint, buttons: [{ act: 'draw', text: 'Draw', fn: () => draw() }] };
    }
    if (can('end_turn') && !pending) return { hint: 'You can close from your next turn.',
      buttons: [{ act: 'end_turn', text: 'End turn (keep ' + face(view.you.rack[0]) + ')', fn: () => send({ type: 'end_turn' }) }] };
    const buttons = [];
    let detail;
    let hint = pending?.index != null ? 'Group ' + face(held()) + ' with at least two tiles from your rack.'
      : pending ? 'Use ' + face(held()) + (me.opened ? ' in a group or add it to a formation.' : ' in your opening.')
      : state.phase === 'first_discard' ? 'Discard one tile. Nobody can take the first discard.'
      : canOpen() ? 'Open with your groups, or tap a tile to discard.'
      : can('meld') ? 'Lay a group, add a tile or discard.'
      : closesByAdd() && can('add') ? 'Close: add your last tile to a formation or discard it.' : 'Tap a tile to discard.';
    if (canOpen()) {
      const plan = openPlan();
      buttons.push({ act: 'open', text: 'Open ' + (plan.valid ? plan.total : view.settings.opening_min),
        fn: () => use('open', plan.list.map(spec)), reason: plan.reason });
      if (plan.list.length) { hint = RummyRack.portrait.matches ? plan.short : plan.hint; detail = plan.hint; }
    } else if (canLay()) {
      const plan = layPlan();
      buttons.push({ act: 'lay', text: 'Lay', fn: () => stage(plan.group), reason: plan.reason });
    }
    if (can('discard') && !pending) {
      const last = view.you.rack.length === 1;
      const id = last ? view.you.rack[0] : single;
      buttons.push({ act: 'discard', text: last ? 'Close with ' + face(id) : 'Discard', fn: () => discard(id),
        reason: staged.length ? 'Open or cancel your staged groups first.' : !id ? 'Tap the tile to discard.' : null });
    }
    return { hint, detail, buttons };
  }
  function actionButton({ act, text, fn, reason }, primary) {
    const el = node('button', 'rt-btn ' + (primary ? 'primary' : 'secondary'), text);
    el.type = 'button';
    el.dataset.act = act;
    const off = !fn || !!reason;
    if (off) {
      el.setAttribute('aria-disabled', 'true');
      if (reason) el.title = reason;
    }
    el.addEventListener('click', () => off ? explain(reason) : fn());
    return el;
  }
  function status() {
    const row = box('rt-status');
    const msg = box('rt-message');
    msg.setAttribute('role', 'status');
    const { hint, detail, buttons } = nextAction();
    const turn = state.current_seat == null ? 'Hand ' + state.hand :
      active() ? 'Your turn' : name(state.current_seat) + '’s turn';
    const shown = note && note.until > performance.now() ? note.text : null;
    const line = node('small', shown ? 'rt-reason' : '', shown || hint);
    if (detail) line.title = detail;
    msg.append(node('b', '', turn), span('', 'rt-clock'), line);
    const controls = box('rt-actions');
    if (pending || staged.length || selected.length) {
      controls.append(button(pending?.type === 'take' ? 'Put back' : 'Cancel', cancel, 'rt-btn secondary'));
    }
    const main = buttons.find(b => b.fn && !b.reason) || buttons[0];
    for (const b of buttons) controls.append(actionButton(b, b === main));
    row.append(wall(), msg, controls);
    return row;
  }
  function clock() {
    if (!root?.isConnected) { clearInterval(timer); return; }
    if (!state.deadline_ms) return;
    const remaining = Math.max(0, state.deadline_ms - Date.now());
    const seconds = Math.ceil(remaining / 1000);
    const bar = find('.rt-timer');
    if (bar && view.settings.turn_timer) bar.style.width = Math.min(100, remaining / (10 * view.settings.turn_timer)) + '%';
    const text = find('.rt-clock');
    if (text && text.textContent !== ' · ' + seconds + ' s') {
      if (active() && seconds > 0 && seconds <= 5) RummyAnim.cue('tick');
      text.textContent = ' · ' + seconds + ' s';
    }
    const countdown = find('.rt-countdown');
    if (countdown) countdown.textContent = 'Next deal in ' + seconds + ' s';
  }
  function socialTabs() {
    const tabs = box('rt-social');
    let chat = find('.rt-chat');
    if (!chat) {
      chat = icon('chat', 'Chat', showChat, 'rt-tab rt-chat');
      chat.dataset.social = 'chat';
      chat.setAttribute('aria-controls', 'table-chat');
      chat.setAttribute('aria-expanded', 'false');
      chat.append(span('', 'social-unread'));
      chat.lastChild.hidden = !view.unread;
    }
    tabs.append(chat);
    if (me && !me.resigned) {
      let emotes = find('.rt-emotes');
      if (!emotes) {
        emotes = pickerButton('rt-tab rt-emotes', 'Emotes');
        emotes.dataset.social = 'emotes';
        emotes.innerHTML = '<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="16" cy="16" r="11"/><path d="M11 18c2.8 4 7.2 4 10 0M12 12h.1M20 12h.1"/></svg>';
      }
      tabs.append(emotes);
    }
    return tabs;
  }
  function paint(landed = false) {
    cancelDrag?.();
    const previous = find('.rt-history')?.scrollLeft, shelfScroll = find('.rt-rack')?.scrollTop || 0;
    const surface = box('rt-board');
    const rack = box('rt-rack');
    groups = layout.groups(staged, me?.opened, pending?.index != null ? fitsGroup : null);
    layout.draw(rack, groups, [...selected.flatMap(g => g.tiles), single], held(), newTile);
    // Extra shelves from a deep break (#23): the rack scrolls, and shows that it does.
    rack.classList.toggle('rt-tall', layout.slots.length / layout.width > (RummyRack.portrait.matches ? 3 : 2));
    requestAnimationFrame(() => {
      rack.scrollTop = shelfScroll;
      const focus = pending?.index != null ? rack.querySelector('[data-slot="' + layout.slots.indexOf(pending.id) + '"]') : null;
      focus?.scrollIntoView({ block: 'nearest' });
    });
    for (const g of staged) for (const id of g.tiles) {
      const slot = rack.querySelector('[data-slot="' + layout.slots.indexOf(id) + '"]');
      slot.disabled = true;
      slot.dataset.staged = '';
    }
    rack.addEventListener('click', e => {
      const slot = e.target.closest('[data-slot]');
      const bar = e.target.closest('[data-group]');
      if (slot) tapSlot(Number(slot.dataset.slot));
      if (bar) selectGroup(groups.find(g => g.start === Number(bar.dataset.group)));
    });
    surface.append(felt(), discards(), status(), rack);
    const sort = icon(layout.sortNumber ? 'sort-number' : 'sort-colour',
      layout.sortNumber ? 'Sort by number' : 'Sort by colour', () => {
        selected = [];
        single = null;
        layout.sort();
        paint();
      }, 'rt-tab rt-sort');
    sort.disabled = !me || !!staged.length;
    const table = box('rt-table');
    table.append(corners(), surface, socialTabs(), sort);
    if (!me) table.classList.add('spectating');
    const old = find('.rt-table');
    if (old) old.replaceWith(table);
    else root.prepend(table);
    scrollDiscards(previous, landed);
    clock();
    if (coach >= 0) showCoach();
  }

  function modal(title, cls = '') {
    find('dialog')?.remove();
    const sheet = node('dialog', 'rt-sheet ' + cls);
    sheet.setAttribute('aria-label', title);
    const heading = node('header');
    const close = button('×', () => sheet.close(), 'rt-dismiss');
    close.setAttribute('aria-label', 'Dismiss');
    heading.append(node('h2', '', title), close);
    sheet.append(heading);
    sheet.addEventListener('close', () => { sheet.remove(); if (chooser === sheet) chooser = null; });
    root.append(sheet);
    sheet.showModal();
    return sheet;
  }
  function leave() {
    const sheet = modal('Leave the table?');
    sheet.append(button('Leave table', () => { sheet.close(); notify('leave'); }));
    if (can('resign')) sheet.append(button('Resign', () => {
      sheet.close();
      send({ type: 'resign' });
    }, 'rt-btn secondary'));
  }
  function showChat() {
    notify('chat');
    if (typeof rummySocial !== 'undefined') return;
    const sheet = modal('Table chat');
    for (const line of view.chat_history || []) {
      const p = node('p');
      p.append(node('b', '', (line.name || name(line.seat)) + '  '), span(line.text));
      sheet.append(p);
    }
    if (!view.chat_history?.length) sheet.append(node('p', '', 'No messages yet.'));
    find('.social-unread').hidden = true;
  }
  function settings() {
    const sheet = modal('Table settings');
    function field(text, input) {
      const line = node('label', 'rt-setting', text);
      line.append(input);
      sheet.append(line);
    }
    function select(text, key, values, fallback) {
      const input = node('select');
      for (const [value, name] of values) input.append(new Option(name, value));
      input.value = RummyThemes.get(key, fallback);
      input.onchange = () => { RummyThemes.set(key, input.value); paint(); };
      field(text, input);
    }
    const { automatic, themes } = RummyThemes.current();
    select('Table surface', 'felt', [['', 'Auto (' + automatic.name + ')'], ...themes.map(t => [t.id, t.name])], '');
    select('Tile scheme', 'scheme', [['classic', 'Classic'], ['symbols', 'Colour symbols']], 'classic');
    const sound = node('input');
    sound.type = 'checkbox';
    sound.checked = RummyThemes.get('muted', '0') !== '1';
    sound.onchange = () => {
      RummyThemes.set('muted', sound.checked ? '0' : '1');
      if (typeof rummySfx !== 'undefined') rummySfx.setMuted(!sound.checked);
    };
    field('Sound', sound);
    const volume = node('input');
    volume.type = 'range';
    volume.value = Number(RummyThemes.get('volume', '.62')) * 100;
    volume.oninput = () => {
      RummyThemes.set('volume', String(volume.value / 100));
      if (typeof rummySfx !== 'undefined') rummySfx.setVolume(volume.value / 100);
    };
    field('Volume', volume);
  }
  function help() {
    const s = view.settings;
    const sheet = modal('How to play');
    const line = (title, text, ids = []) => {
      const p = node('p');
      p.append(node('b', '', title + ' '), text);
      sheet.append(p);
      if (ids.length) {
        const tiles = box('rt-examples');
        ids.forEach(id => tiles.append(tile(id)));
        sheet.append(tiles);
      }
    };
    line('The deal.', '106 tiles, two copies of 1–13 in four colours and two jokers. Start with 14 tiles. The first player gets 15 and discards one dead tile.');
    line('Your turn.', 'Draw or take the last discard and use it immediately. Play, then discard.' +
      (s.wait_first_round ? ' In round one, just draw and discard.' : '') +
      (!s.discard_in_opening ? ' You must open before taking a discard.' : ''));
    line('Run.', 'Three or more consecutive numbers in one colour. A 1 goes below 2 or above 13.', ['Y12','Y13','Y1']);
    line('Set.', 'Three or four of one number in different colours.', ['R8','B8','K8']);
    line('Open.', 'Group tiles between gaps. Drag groups to your felt and open at ' + s.opening_min +
      ' points' + (s.opening_needs_run ? ' with a run or a set of 1s.' : '.') +
      ' Count 5 for 2–9 and 10 for 10–13. A 1 counts 5 low, 10 high or 25 in a set.');
    line('After opening.', 'Lay groups or add to anyone’s formations for your own points. Swap a real tile for a joker and reuse the joker immediately. Each joker needs two numbered tiles.', ['R5','JK','R7']);
    line('Break the row.', 'After opening, take a glowing discard and everything after it instead of drawing. Immediately group it with at least two tiles from your own rack. A rack joker counts. You can include other tiles you took and keep the rest.');
    line('Close.', 'If you have just one tile left when you open, use End turn. On a later turn, discard your last tile face down or add it to any formation on the table for +' + s.close_bonus + '. You can’t lay your last tiles as a new group.' +
      (s.joker_close_doubles ? ' Discard a joker last to double your score.' : ''));
    line('Score.', 'Your table tiles minus your rack. Jokers score 50 and 1s always score 25. Never opened costs ' + s.no_meld_penalty + '.' +
      (s.atu ? ' If dealt the indicator’s twin, open to earn 50. A 1 or joker indicator doubles the hand.' : ''));
    sheet.append(button('Show tips', () => { sheet.close(); coach = 0; showCoach(); }));
  }
  function showCoach() {
    find('.rt-coach')?.remove();
    const steps = [
      // RULES 4.3: the starter's first turn is a discard only, so tip 1 says so (QA-03).
      view.state.phase === 'first_discard' && view.state.current_seat === view.you_seat
        ? ['.rt-discards', 'You start with 15 tiles: drag one to the discard row to begin. From your next turn, drag a tile from the wall to your rack.']
        : ['.rt-wall', 'Drag a tile from the wall to your rack.'],
      ['.rt-rack', 'Put tiles side by side to make a group. The gold bar shows its points.'],
      ['.rt-mine .rt-forms', 'Drag groups onto the felt and press Open when you reach ' + view.settings.opening_min + '.'],
      ['.rt-discards', 'Once open, group a glowing discard with at least two rack tiles to break. To close, discard your last tile or add it to a formation, on a turn after opening.'],
    ];
    root.querySelector('.rt-focus')?.classList.remove('rt-focus');
    if (coach < 0) return;
    const [selector, text] = steps[coach];
    const target = find(selector);
    target?.classList.add('rt-focus');
    const tip = box('rt-coach');
    tip.append(span((coach + 1) + '/4 · ' + text), button('Skip', () => {
      coach = -1;
      showCoach();
    }, 'rt-skip'), button(coach === 3 ? 'Got it' : 'Next', () => {
      coach = coach === 3 ? -1 : coach + 1;
      showCoach();
    }));
    root.append(tip);
    const bounds = target?.getBoundingClientRect();
    if (bounds) tip.style.top = Math.max(8, (bounds.top > tip.offsetHeight + 20 ?
      bounds.top - tip.offsetHeight - 12 : bounds.bottom + 8)) + 'px';
  }
  function scores() {
    if (state.phase === 'finished') return podium();
    if (state.phase === 'hand_over') return summary();
    const sheet = modal('Scores');
    state.players.forEach((p, i) => {
      const item = box('rt-standing');
      item.append(avatar(i), span(name(i)), span(p.hand_points + ' this hand'), node('b', '', 'Σ ' + p.total));
      sheet.append(item);
    });
    if (state.last_hand) sheet.append(button('Previous hand', summary));
  }
  function summary() {
    const last = state.last_hand;
    if (!last) return;
    const sheet = modal('Hand ' + last.hand + ' · ' + (last.reason === 'wall_empty' ? 'Wall empty' :
      (last.closer === view.you_seat ? 'You closed' : name(last.closer) + ' closed')), 'rt-summary');
    if (last.closing_tile) {
      const closing = box('rt-closing', 'Closing tile');
      closing.append(tile(last.closing_tile));
      sheet.append(closing);
    }
    for (const [key, p] of state.players.entries()) {
      const values = last.breakdown[key];
      const line = box('rt-result');
      const row = box('rt-standing');
      row.append(avatar(key), span(name(key)));
      if (values && !p.resigned) {
        const score = node('strong', '', values.score);
        score.dataset.score = values.score;
        row.append(score, node('b', '', 'Σ ' + last.totals[key]));
        const rack = box('rt-reveal');
        for (const id of last.revealed[key] || []) rack.append(tile(id));
        const numbers = box('rt-breakdown');
        for (const field of ['table','rack','atu','close','penalty','multiplier']) {
          const value = values[field];
          const prefix = field === 'multiplier' ? '×' : !value ? '' : ['rack','penalty'].includes(field) ? '−' : '+';
          numbers.append(span((field === 'multiplier' ? '' : field + ' ') + prefix + Math.abs(value)));
        }
        line.append(row, numbers, rack);
      } else { row.append(span('Resigned')); line.append(row); }
      sheet.append(line);
    }
    if (state.phase === 'hand_over') {
      const next = button('Next hand', can('continue') ? () => {
        next.disabled = true;
        send({ type: 'continue' });
      } : null);
      sheet.append(next, span('', 'rt-countdown'));
      clock();
    } else if (state.phase === 'finished') sheet.append(button('Podium', podium));
    return sheet;
  }
  function podium() {
    const sheet = modal('Final standings', 'rt-podium');
    const entries = state.players.map((p, i) => ({ i, won: state.winners.includes(i), resigned: p.resigned,
      total: state.last_hand?.totals[i] ?? p.total }));
    entries.sort((a,b) => Number(b.won) - Number(a.won) || Number(a.resigned) - Number(b.resigned) || b.total - a.total);
    for (const [index, entry] of entries.entries()) {
      const row = box('rt-standing' + (entry.won ? ' winner' : ''));
      row.append(span(entry.won ? '★' : index + 1), avatar(entry.i), span(name(entry.i)),
        node('b', '', entry.resigned ? 'Resigned' : entry.total));
      sheet.append(row);
    }
    for (const award of view.achievements_unlocked || []) sheet.append(node('p', 'rt-award', 'Unlocked · ' + award.name));
    sheet.append(button('Play again', () => notify('play_again')));
    if (state.last_hand) sheet.append(button('Hand scores', summary, 'rt-btn secondary'));
  }

  async function update(next, events) {
    await RummyTiles.ready;
    await cancelDrag?.idle?.(); // #22.1: a frame never cancels a drag in progress.
    const before = RummyAnim.capture(root);
    const changed = !root?.isConnected || view?.match_id !== next.match_id || state?.hand !== next.state.hand;
    const landed = !changed && (events.some(e => e.type === 'discarded') ||
      next.state.discard_row.length > state.discard_row.length);
    const stale = changed || next.seq !== view?.seq || next.state.turn !== state?.turn || next.state.phase !== state?.phase;
    view = next;
    state = view.state;
    me = state.players[view.you_seat];
    if (changed) {
      cancelDrag?.();
      root = box('rt');
      scene.replaceChildren(root);
      layout = new RummyRack.Layout(view);
      cancelDrag = RummyRack.gestures(root, targets, refused);
      coach = -1;
      preferred = newTile = null;
    }
    if (stale) {
      find('dialog')?.remove();
      const keep = !pending && single && (view.you?.rack || []).includes(single) ? single : null;
      reset();
      single = keep;
      layout.sync(view.you.rack || [], preferred);
      preferred = null;
      newTile = events.find(e => e.type === 'drew' && e.seat === view.you_seat)?.tile;
    }
    paint(landed);
    clearInterval(timer);
    timer = setInterval(clock, 250);
    await RummyAnim.play(root, view, events, before);
    if (state.phase === 'hand_over' && state.last_hand) await RummyAnim.count(summary());
    else if (state.phase === 'finished') {
      if (events.some(e => e.type === 'hand_ended') && state.last_hand) await RummyAnim.count(summary());
      podium();
    } else if (me && !document.body.hasAttribute('data-preview') && !RummyThemes.get('tips')) {
      RummyThemes.set('tips', 'seen');
      coach = 0;
      showCoach();
    }
  }
  RummyRack.portrait.addEventListener('change', () => {
    if (!root?.isConnected) return;
    if (pending) pending.original = RummyRack.reflow(pending.original, layout.width);
    layout.resize();
    selected = [];
    single = null;
    paint();
  });
  return {
    render(next, events = []) {
      const task = queue.then(() => update(next, events));
      queue = task.catch(() => {});
      return task;
    },
    onIntent(fn) { emit = fn; },
  };
})();
