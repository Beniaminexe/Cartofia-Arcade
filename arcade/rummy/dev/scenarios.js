// Each entry is a projection, plus gestures to set up browser-only drafts.
// There is no engine here. Emitted intents are displayed for inspection.
window.RummyDemo = (() => {
  const names = ['first-discard','draw','opening','taken','joker','swap','opponent','atu','double',
    'summary','close','podium','two-seats','six-seats','forms-top','forms-bottom','forms-adjacent',
    'groups','close-tile','end-turn','lay','break','long-discards','social'];
  const seats = ['Maya','Rob','Stefan','Alex','Cleo','Lou'].map((name, i) => ({
    name, seat: i, avatar: ['fries','tractor','sprout','crown','sack','wedge'][i], kind: i === 3 ? 'bot' : 'human',
  }));
  const settings = { opening_min: 45, opening_needs_run: true, discard_in_opening: true, wait_first_round: true,
    atu: true, no_meld_penalty: 100, close_bonus: 50, joker_close_doubles: true, hand_limit: 3, turn_timer: 60 };
  const ids = str => str.split(' ').map(id => id.includes('.') ? id : id + '.0');
  function form(id, owner, kind, faces) {
    return { id, owner, kind, tiles: ids(faces).map(tile => ({ tile, by: owner, as: null })) };
  }
  const opening = () => [form('f6', 2, 'run', 'R10 R11 R12'), form('f7', 2, 'set', 'Y8 B8 K8.1')];
  function scenario(key) {
    const count = ['two-seats','forms-adjacent'].includes(key) ? 2 :
      ['six-seats','forms-top','forms-bottom'].includes(key) ? 6 : 4;
    const my = count === 2 ? 1 : 2;
    const players = seats.slice(0, count).map((_, i) => ({
      rack_count: [8,14,15,5,14,14][i], total: [140,-40,85,30,75,20][i], hand_points: [95,0,0,75,0,0][i],
      opened: i === 0 || i === 3, opened_this_turn: false, resigned: false,
    }));
    const state = { phase: 'play', hand: 2, turn: 11, first_player: 0, current_seat: my, first_round: false,
      deadline_ms: Date.now() + 38000, wall_count: count === 6 ? 13 : count === 2 ? 69 : 41,
      atu_indicator: 'B5.0', atu_holder: 0, double_hand: false, players, last_hand: null, winners: [], end_reason: null,
      discard_row: ids('R4 B3 R5 R7 R8 Y7').map((tile, i) => ({ tile, by: i % count, dead: i === 0 })),
      formations: [form('f1',0,'run','K7 K8 K9'), form('f2',0,'set','R11.1 B11 K11'),
        form('f3',3,'set','R6 Y6 K6'), form('f4',3,'run','Y12 Y13 Y1'), form('f5',3,'set','R2 B2 K2.1')]
        .filter(f => f.owner < count),
    };
    const events = [];
    const view = { match_id: 'demo-' + key, seq: 12, code: 'K7QP', preset: 'classic', settings, you_seat: my,
      seats: seats.slice(0, count), state, unread: 1, chat_history: [{ name: 'Maya', text: 'Good luck everyone!' }] };
    let rack = ids('R10 R11 R12 Y8 B8 K8.1 JK Y3 K2 K3 K5 B9 R13 Y11 B1');
    let actions = ['open','discard','resign'];
    let positions = [1,2,3,5,6,7,10,12,15,16,18,20,22,24,27];
    const small = RummyRack.portrait.matches;
    if (small) positions = [0,1,2,4,5,6,8,14,9,10,12,16,18,20,22];
    const mine = players[my];
    if (key === 'forms-top' || key === 'forms-bottom') {
      const owner = key === 'forms-top' ? 1 : 4;
      view.seats[owner] = { ...view.seats[owner], name: 'Wedge Bot', kind: 'bot' };
      Object.assign(players[owner], { opened: true, hand_points: 85, rack_count: 1 });
      state.formations.push(form('f6',owner,'set','R9 Y9 B9.1 K9.1'), form('f7',owner,'run','Y4 Y5 Y6.1'),
        form('f8',owner,'run','B8.1 B9 B10'), form('f9',owner,'set','R11 Y11.1 K11.1'));
      rack = ids('R10 R1 R12 Y8 B8 K8.1 JK Y3 K2 K3 K5 B12 R13 Y11 B1');
    }
    if (key === 'forms-adjacent') {
      const blue = form('f4',my,'run','JK B13 B1');
      blue.tiles[0].as = 'B12';
      state.formations.push(form('f3',my,'run','R9 R10 R11'), blue, form('f5',my,'set','Y8 B8 K8.1'));
      Object.assign(mine, { opened: true, hand_points: 125 });
      rack = ids('K3 K12 Y8.1 Y9 Y10 Y11 B4 R5.1 B6');
      actions = ['meld','add','swap','discard','resign'];
    }
    if (['draw','taken','opponent','atu','double','long-discards'].includes(key)) {
      state.phase = 'draw';
      rack.pop();
      actions = ['draw','take','resign'];
    }
    if (key === 'long-discards') {
      mine.opened = true;
      mine.hand_points = 45;
      state.formations.push(...opening());
      rack = rack.slice(6);
      positions = positions.slice(6);
      state.discard_row = ids('R4 B3 R5 R7 R8 Y7 K12 B6 Y9 K1 B4 Y4 R1 B10 K4 Y10 R9 B7 ' +
        'Y2 K13 B12 Y5 R3 B13 K3.1 B9.1 R13.1 Y4.1 K7.1 B1 Y10.1 R6.1 K12.1 B3.1 Y7.1 K10')
        .map((tile, i) => ({ tile, by: (i + my) % count, dead: i === 0 }));
      state.turn = state.discard_row.length + 1;
      state.first_player = my;
      state.wall_count = 14;
    }
    if (['first-discard','double','atu'].includes(key)) {
      state.first_round = true;
      state.atu_holder = null;
      state.turn = 1;
      state.wall_count = 49;
      state.discard_row = [];
      state.formations = [];
      players.forEach(p => Object.assign(p, { opened: false, hand_points: 0, rack_count: 14 }));
      state.first_player = state.current_seat = key === 'first-discard' ? my : 0;
      players[state.first_player].rack_count = 15;
      state.phase = 'first_discard';
      actions = key === 'first-discard' ? ['discard','resign'] : ['resign'];
    }
    if (key === 'double') {
      state.atu_indicator = 'Y1.0';
      state.double_hand = true;
      events.push({ type: 'hand_started', hand: 2, first_player: 0, wall_count: 49, atu_indicator: 'Y1.0', double_hand: true });
    }
    if (key === 'atu') {
      state.atu_holder = 0;
      events.push({ type: 'atu_announced', seat: 0, tile: 'B5.1' });
    }
    if (key === 'opponent') {
      state.current_seat = 3;
      state.phase = 'play';
      actions = ['resign'];
      state.formations[0].tiles.push({ tile: 'K10.1', by: 3, as: null });
      players[3].hand_points = 85;
      events.push({ type: 'added', seat: 3, tile: 'K10.1', formation: state.formations[0] });
    }
    if (key === 'joker') rack.splice(0, 3, ...ids('R5.1 R6.1 JK.1'));
    if (['lay','break','swap','close-tile','end-turn','summary','close','podium'].includes(key)) {
      mine.opened = true;
      mine.hand_points = 45;
      state.formations.push(...opening());
      actions = ['meld','add','swap','discard','resign'];
      rack = ids('B6 B7 B8.1 R6.1 K10 JK R4.1 K3 Y3');
      if (['swap','lay'].includes(key)) {
        const f = form('f8', 0, 'run', 'R5.1 JK.1 R7.1');
        f.tiles[1].as = 'R6';
        state.formations.push(f);
        players[0].hand_points = 155;
        players[0].rack_count = 5;
      }
      // #23: opened, start of turn; B10 B12 on the rack can break the row at B11.
      if (key === 'break') {
        state.phase = 'draw';
        actions = ['draw','take','resign'];
        rack = ids('B10 B12.1 R6.1 K10 JK R4.1 K3 Y3 B6');
        state.discard_row = ids('R4 B3 R5 B11 R8 Y7').map((tile, i) => ({ tile, by: i % count, dead: i === 0 }));
      }
      if (['close-tile','end-turn'].includes(key)) {
        rack = ['R4.1'];
        mine.opened_this_turn = key === 'end-turn';
        actions = [mine.opened_this_turn ? 'end_turn' : 'discard', 'resign'];
      }
    }
    if (['summary','close','podium'].includes(key)) {
      const finished = key === 'podium';
      rack = [];
      actions = finished ? [] : ['continue'];
      state.phase = finished ? 'finished' : 'hand_over';
      state.current_seat = null;
      state.deadline_ms = finished ? null : Date.now() + 15000;
      if (finished) {
        state.hand = 3;
        state.winners = [2];
        state.end_reason = 'hands';
        view.achievements_unlocked = [{ id: 'rummy_first_close', name: 'Closing Time, Tater' }];
      }
      state.formations.push(form('f8',2,'run','B6 B7 B8.1'), form('f9',2,'run','K3 K4 K5 K6.1 K7.1'));
      mine.hand_points = 85;
      const breakdown = [
        [45,60,50,0,0,1,35], [0,0,0,0,100,1,-100], [85,0,0,50,0,1,135], [75,35,0,0,0,1,40],
      ].map(([table,rack,atu,close,penalty,multiplier,score]) => ({table,rack,atu,close,penalty,multiplier,score}));
      state.last_hand = { hand: state.hand, reason: 'closed', closer: 2, closing_tile: 'R4.1', double_hand: false,
        revealed: { 0: ids('Y3 Y4 Y5 Y8.1 R13 B12 B13 Y11'), 1: ids('K1 B1 R1 B2.1 Y2 R3 R3.1 K4.1 K10 K11.1 R9 B9 B10 JK'),
          2: [], 3: ids('B3.1 Y9 K9.1 K12 K13') }, breakdown, totals: [175,-140,220,70] };
      if (key === 'close') events.push({ type: 'closed', seat: 2, closing_tile: 'R4.1' }, { type: 'hand_ended', ...state.last_hand });
    }
    if (['groups','opening','two-seats','six-seats'].includes(key)) events.push({ type: 'drew', seat: my, tile: 'B1.0' });
    mine.rack_count = rack.length;
    view.you = { rack, legal_actions: actions.map(type => ({ type })) };
    const slots = Array(small ? 27 : 30).fill(null);
    rack.forEach((id, i) => { slots[positions[i]] = id; });
    sessionStorage.setItem('rummy:' + view.match_id + ':' + state.hand, JSON.stringify({ width: small ? 9 : 15, slots }));
    return { view, events };
  }

  const picker = document.querySelector('#scenario');
  const output = document.querySelector('#sent');
  let timeout;
  const intents = [];
  RummyView.onIntent(intent => {
    intents.push(intent);
    output.textContent = JSON.stringify(intent);
    output.hidden = false;
    clearTimeout(timeout);
    timeout = setTimeout(() => { output.hidden = true; }, 2200);
  });
  const click = selector => document.querySelector(selector)?.click();
  // Use the production social adapter without a socket or audible effects.
  const messages = [];
  let social;
  async function loadSocial() {
    function load(path) {
      return new Promise((resolve, reject) => {
        const css = path.endsWith('.css');
        const el = document.createElement(css ? 'link' : 'script');
        el.onload = resolve;
        el.onerror = () => reject(Error('Failed to load ' + path));
        if (css) {
          el.rel = 'stylesheet';
          el.href = rummyAssetUrl(path);
          document.head.prepend(el);
        } else {
          el.async = false;
          el.src = rummyAssetUrl(path);
          document.head.append(el);
        }
      });
    }
    const layer = document.createElement('div');
    layer.className = 'throwables-overlay';
    const announcement = document.createElement('p');
    announcement.id = 'announcement';
    announcement.hidden = true;
    document.body.append(layer, announcement);
    window.rummySfx = { play() {}, setMuted() {}, setVolume() {} };
    await Promise.all(['/assets/throwables.css', '/assets/social/chat.css', '/assets/throwables.js',
      '/assets/social/emotes.js', '/assets/social/chat.js', '../social.js'].map(load));
    return rummySocial;
  }
  async function show(key) {
    social?.reset();
    picker.value = key;
    output.hidden = true;
    document.title = 'Spud Rummy · ' + key + ' · ← →';
    const { view, events } = scenario(key);
    await RummyView.render(view, events);
    if (key === 'social') social ??= await loadSocial();
    if (social) {
      social.setLive({ seats: view.seats, seat: view.you_seat, online: true, send: msg => messages.push(msg) });
      social.history(view.chat_history);
    }
    if (key === 'social') {
      social.receive({ type: 'emote', seat: 0, emote: '🎉' });
      // Hold the real animation at full opacity for a deterministic screenshot.
      const animation = document.querySelector('.social-reaction').getAnimations()[0];
      animation.pause();
      animation.currentTime = animation.effect.getTiming().duration * .4;
      click('[data-social-target="1"]');
    }
    if (!RummyRack.rules()) return;
    if (key === 'taken') click('.rt-take');
    if (key === 'joker') click('.rt-bar');
    if (key === 'swap') {
      click('.rt-slot [data-tile="R6.1"]');
      click('[data-joker="JK.1"]');
    }
    if (key === 'opening') for (let i = 0; i < 2; i++) {
      click('.rt-bar');
      click('.rt-mine .rt-forms');
    }
    if (['groups','two-seats','six-seats'].includes(key)) {
      const bars = [...document.querySelectorAll('.rt-bar')].map(el => el.dataset.group);
      bars.forEach(i => click('[data-group="' + i + '"]'));
    }
    await document.fonts.ready;
    await Promise.all([...document.images].map(img => img.decode()));
  }
  for (const key of names) picker.append(new Option(key.replaceAll('-', ' '), key));
  function step(offset) { show(names[(picker.selectedIndex + names.length + offset) % names.length]); }
  picker.onchange = () => show(picker.value);
  document.querySelector('#previous').onclick = () => step(-1);
  document.querySelector('#next').onclick = () => step(1);
  document.addEventListener('keydown', e => {
    if (e.target.matches('input,select')) return;
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'h') document.querySelector('#demo').toggleAttribute('hidden');
  });
  const query = new URLSearchParams(location.search);
  document.querySelector('#demo').hidden = query.has('shots');
  const ready = show(names.includes(query.get('scenario')) ? query.get('scenario') : 'draw');
  return { names, scenario, intents, messages, show, ready };
})();
