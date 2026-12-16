const RummyAnim = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const rect = el => el?.getBoundingClientRect();
  const motion = (el, frames, duration, delay = 0) => {
    if (!el) return Promise.resolve();
    const fade = [{ opacity: 0 }, { opacity: 1 }];
    return el.animate(reduced.matches ? fade : frames, {
      duration: reduced.matches ? Math.min(duration, 160) : duration,
      delay: reduced.matches ? 0 : delay, easing: 'ease-in-out', fill: 'backwards',
    }).finished.catch(() => {});
  };
  function cue(name, level = 'self') {
    if (typeof rummySfx !== 'undefined') rummySfx.play(name, { level });
    else window.dispatchEvent(new CustomEvent('rummy:sound', { detail: { name, level } }));
  }
  function returnTile(ghost, dest) {
    const start = rect(ghost);
    const dx = dest.left + dest.width / 2 - start.left - start.width / 2;
    const dy = dest.top + dest.height / 2 - start.top - start.height / 2;
    motion(ghost, [{ translate: '0 0' }, { translate: dx + 'px ' + dy + 'px' }], 210).then(() => ghost.remove());
  }
  function capture(root) {
    const before = new Map();
    root?.querySelectorAll('[data-tile]').forEach(el => before.set(el.dataset.tile, rect(el)));
    return before;
  }
  async function fly(root, from, to, id, duration, delay = 0, hop = false) {
    if (!from || !to) return;
    const ghost = RummyTiles.tile(id);
    const width = Math.min(to.width, innerHeight * .085, 64);
    ghost.classList.add('rt-flight');
    Object.assign(ghost.style, {
      width: width + 'px', left: to.left + (to.width - width) / 2 + 'px',
      top: to.top + (to.height - width * 1.35) / 2 + 'px',
    });
    root.append(ghost);
    const x = from.left + from.width / 2 - to.left - to.width / 2;
    const y = from.top + from.height / 2 - to.top - to.height / 2;
    await motion(ghost, [
      { transform: 'translate(' + x + 'px,' + y + 'px) rotate(-9deg)' },
      ...(hop ? [{ transform: 'translate(' + x / 2 + 'px,' + (y / 2 - 58) + 'px) scale(1.2)' }] : []),
      { transform: 'none' },
    ], duration, delay);
    ghost.remove();
  }

  async function banner(root, kind) {
    const layer = document.createElement('div');
    layer.className = 'rt-celebration ' + kind;
    const img = RummyTiles.image(RummyTiles.art.banners[kind], kind.toUpperCase() + '!');
    layer.append(img);
    root.append(layer);
    const animations = [motion(img, [
      { transform: 'scale(.5)', opacity: 0 }, { transform: 'scale(1.05)', opacity: 1, offset: .18 },
      { transform: 'scale(1)', opacity: 1, offset: .8 }, { opacity: 0 },
    ], 1650)];
    if (kind === 'remi') {
      const joker = RummyTiles.tile('JK');
      layer.append(joker);
      animations.push(motion(joker, [
        { transform: 'translateY(-180px) rotate(30deg)' }, { transform: 'translateY(0)', offset: .25 },
        { transform: 'translateY(-24px) rotate(-10deg)', offset: .38 },
        { transform: 'translateY(0)', offset: .55 }, { opacity: 1, offset: .8 }, { opacity: 0 },
      ], 1650));
      if (!reduced.matches) for (let i = 0; i < 64; i++) {
        const bit = document.createElement('i');
        bit.style.left = (i * 37 % 100) + '%';
        bit.style.background = ['#ffc427', '#eb4279', '#9fff93', '#60baff'][i % 4];
        layer.append(bit);
        animations.push(motion(bit, [{ transform: 'translateY(-10vh)' },
          { transform: 'translateY(110vh) rotate(600deg)' }], 1100 + i % 5 * 90, i % 6 * 35));
      }
    }
    await Promise.all(animations);
    layer.remove();
  }

  async function count(sheet) {
    const cells = [...sheet.querySelectorAll('[data-score]')];
    if (reduced.matches) return motion(sheet, [], 150);
    const start = performance.now();
    await new Promise(resolve => {
      function frame(now) {
        const progress = Math.min(1, Math.max(0, (now - start) / 1500));
        for (const cell of cells) cell.textContent = Math.round(Number(cell.dataset.score) * progress);
        if (progress === 1 || !sheet.isConnected) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }

  async function play(root, view, events, before) {
    const find = selector => root.querySelector(selector);
    const panel = seat => rect(find('[data-seat="' + seat + '"] .rt-player'));
    const slot = tile => rect(find('.rt-rack [data-tile="' + tile + '"]'));
    const wall = rect(find('.rt-wall'));
    const row = rect(find('.rt-discards'));
    const glows = [];
    function arrived(form) {
      if (!form) return;
      glows.push(motion(form, [
        { boxShadow: '0 0 0 3px #7cf09a' }, { boxShadow: '0 0 0 3px #7cf09a', offset: .8 },
        { boxShadow: '0 0 0 3px transparent' },
      ], 2000));
    }
    for (const e of events) {
      const own = e.seat === view.you_seat;
      const seat = panel(e.seat);
      const start = own ? before.get(e.tile) || seat : seat;
      const sound = name => cue(name, own ? 'self' : view.seats?.[e.seat]?.kind === 'bot' ? 'bot' : 'other');
      const form = id => find('[data-form="' + id + '"]');
      switch (e.type) {
        case 'hand_started': {
          cue('shuffle');
          const flights = [];
          const destinations = [...root.querySelectorAll('.rt-slot img')];
          view.state.players.forEach((player, i) => {
            for (let n = 0; n < player.rack_count; n++) {
              const target = i === view.you_seat ? rect(destinations[n]) : panel(i);
              flights.push(fly(root, wall, target, null, 300, (n * view.state.players.length + i) * 40));
            }
          });
          await Promise.all(flights);
          if (e.double_hand) await banner(root, 'double');
          break;
        }
        case 'turn_started': if (own) cue('your_turn'); break;
        case 'atu_announced': cue('atu'); await banner(root, 'atu'); break;
        case 'drew':
          sound('clack');
          await fly(root, wall, slot(e.tile) || seat, own ? e.tile : null, 380);
          break;
        case 'took':
          sound('clack');
          // A break moves several tiles; they fly together.
          await Promise.all((e.tiles?.length ? e.tiles : [e.tile]).map(tile =>
            fly(root, before.get(tile) || row, seat, tile, 450)));
          break;
        case 'opened':
        case 'melded':
          for (const formation of e.formations || [e.formation]) {
            const target = form(formation.id);
            sound('lay');
            await Promise.all(formation.tiles.map(({ tile }) =>
              fly(root, own && before.get(tile) || seat, rect(target?.querySelector('[data-tile="' + tile + '"]')), tile, 450)));
            arrived(target);
          }
          break;
        case 'added':
        case 'swapped': {
          const target = form(e.formation.id);
          const end = rect(target?.querySelector('[data-tile="' + e.tile + '"]'));
          sound('lay');
          await Promise.all([fly(root, start, end, e.tile, e.joker ? 600 : 450),
            e.joker && fly(root, before.get(e.joker) || end, seat, e.joker, 600, 0, true)]);
          arrived(target);
          break;
        }
        case 'discarded':
          sound('clack');
          await fly(root, start, rect(find('.rt-discards [data-tile="' + e.tile + '"]')) || row, e.tile, 320);
          break;
        case 'closed':
          cue('close');
          if (e.closing_tile) await fly(root, own && before.get(e.closing_tile) || seat, row, null, 320);
          await banner(root, 'remi');
          break;
      }
    }
    await Promise.all(glows);
  }
  return { capture, play, count, returnTile, cue };
})();
