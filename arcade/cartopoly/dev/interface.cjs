const assert = require('node:assert/strict');
const { hitTest } = require('./hit-test.cjs');

const socialSizes = [[1280, 800], [390, 844], [844, 390], [510, 1330], [768, 1024], [1024, 768], [1079, 800]];
const priceSizes = [[390, 844], [360, 780], [375, 667], [667, 375], [844, 390], [1280, 800]];

function inspectText(selector, minimumAlpha, onTop) {
  const root = document.querySelector(selector);
  const failures = [];
  if (!onTop(root)) return [`${selector} is covered or hidden at its centre`];
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (value) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data, channel => channel / 255);
  };
  const styles = new Map();
  const css = element => {
    if (!styles.has(element)) styles.set(element, getComputedStyle(element));
    return styles.get(element);
  };
  const composite = (front, back) => {
    const alpha = front[3] + back[3] * (1 - front[3]);
    return [...front.slice(0, 3).map((channel, i) =>
      alpha ? (channel * front[3] + back[i] * back[3] * (1 - front[3])) / alpha : 0), alpha];
  };
  const luminance = rgb => rgb.slice(0, 3).reduce((sum, channel, i) => sum +
    [0.2126, 0.7152, 0.0722][i] * (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4), 0);
  const stops = /(?:rgba?|color|oklch|oklab|lab|lch)\([^()]*\)|#[\da-f]{3,8}\b|\btransparent\b/gi;

  const contrast = (node, text, foreground) => {
    if (!node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || node.closest('.sr-only')) return;
    let backdrops = [[0, 0, 0, 0]];
    for (let layer = node; layer && backdrops.some(color => color[3] < 1); layer = layer.parentElement) {
      const { backgroundColor, backgroundImage } = css(layer);
      const solid = rgba(backgroundColor);
      const paints = (backgroundImage.match(stops) ?? []).map(color => composite(rgba(color), solid));
      backdrops = backdrops.flatMap(front => paints.length ? paints.map(paint => composite(front, paint)) : [composite(front, solid)]);
    }
    const ink = rgba(foreground);
    const ratio = Math.min(...backdrops.map(backdrop => {
      const a = luminance(composite(ink, backdrop)) + 0.05;
      const b = luminance(backdrop) + 0.05;
      return Math.max(a, b) / Math.min(a, b);
    }));
    // 4.5:1 also covers all large, bold labels in these panels.
    if (ratio < 4.5) failures.push(`${JSON.stringify(text)} has ${ratio.toFixed(2)}:1 contrast`);
  };

  const background = css(root).backgroundColor;
  const alphaToken = background.match(/^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/)?.[1]
    ?? background.match(/\/\s*([\d.]+%?)\)$/)?.[1] ?? '1';
  let alpha = parseFloat(alphaToken) / (alphaToken.endsWith('%') ? 100 : 1);
  for (let element = root; element; element = element.parentElement) alpha *= Number(css(element).opacity);
  if (alpha < minimumAlpha) failures.push(`${selector} background alpha ${alpha.toFixed(3)} is below ${minimumAlpha}`);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode.nodeValue.trim();
    const node = walker.currentNode.parentElement;
    if (text && !node.closest('.social-emoji, select')) contrast(node, text, css(node).color);
  }
  for (const input of root.querySelectorAll('input:not([type="checkbox"])')) {
    if (input.value) contrast(input, input.value, css(input).color);
    else if (input.placeholder) contrast(input, input.placeholder, getComputedStyle(input, '::placeholder').color);
  }
  for (const select of root.querySelectorAll('select')) {
    contrast(select, select.selectedOptions[0]?.textContent ?? select.value, css(select).color);
  }
  return failures;
}

async function assertPanel(page, selector, context, minimumAlpha = .9) {
  await page.evaluate(`Promise.allSettled(document.querySelector(${JSON.stringify(selector)})?.getAnimations()
    .map(animation => animation.finished) ?? []).then(() => true)`);
  const issues = await page.evaluate(`(${inspectText})(${JSON.stringify(selector)}, ${minimumAlpha}, ${hitTest})`);
  assert.deepEqual(issues, [], `${context} ${selector}\n${issues.join('\n')}`);
}

async function assertSocialPanels(page, context) {
  const landscape = await page.evaluate("matchMedia('(orientation: landscape) and (max-width: 1000px) and (max-height: 500px)').matches");
  await page.click(landscape ? '#chat-tab' : '[data-social="chat"]');
  await assertChat(page, context);
  await page.click('.chat-emotes');
  await assertPanel(page, '#social-popover[data-kind="emotes"]', context);
  await page.click('#social-popover .close-button');
  await page.click('[data-social="close-chat"]');
  await page.click('.social-avatar');
  await assertPanel(page, '#social-popover[data-kind="throw"]', context);
  await page.click('#social-popover .close-button');
}

async function assertChat(page, context) {
  const selector = '#table-chat';
  await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'nearest', behavior: 'instant' })`);
  await page.wait(`(${hitTest})(document.querySelector(${JSON.stringify(selector)}))`, `${context} chat centre`);
  await assertPanel(page, selector, context);
  const issues = await page.evaluate(`(() => {
    const chat = document.querySelector(${JSON.stringify(selector)});
    const {left, right, top, bottom} = chat.getBoundingClientRect();
    const points = [
      [(left + right) / 2, (top + bottom) / 2],
      [left + 5, top + 5], [right - 5, top + 5],
      [left + 5, bottom - 5], [right - 5, bottom - 5],
    ];
    return points.flatMap(([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      return chat.contains(hit) ? [] : [\`Chat is covered at \${x},\${y} by \${hit?.outerHTML.split('>')[0] ?? 'nothing'}\`];
    });
  })()`);
  assert.deepEqual(issues, [], `${context}\n${issues.join('\n')}`);
}

function inspectPrices(tiles, onTop) {
  return tiles.flatMap(({ index, amount, role, owner }) => {
    const square = document.querySelector(`.square[data-space="${index}"]`);
    const price = square?.querySelector('.square-price');
    if (amount === undefined) {
      const label = square?.querySelector('.square-role');
      return !price && (onTop(label) && label.textContent.replaceAll('\u00ad', '') === role || onTop(square?.querySelector('.square-art')) ||
        onTop(square?.querySelector('.square-name')) && square.getAttribute('aria-label')?.includes(role))
        ? [] : [`Space ${index} should show its ${role} label or icon without a figure`];
    }
    if (!onTop(price)) {
      const { x, y, width, height } = price.getBoundingClientRect();
      const hit = document.elementFromPoint(x + width / 2, y + height / 2);
      return [`Space ${index} hides its figure ${amount} at ${x.toFixed(1)},${y.toFixed(1)} (hit ${hit?.localName}.${hit?.className} on space ${hit?.closest('.square')?.dataset.space})`];
    }
    const range = document.createRange();
    range.selectNodeContents(price);
    const text = range.getBoundingClientRect();
    const tile = square.getBoundingClientRect();
    const number = price.textContent.replace(/[\s,G]/g, '');
    const style = getComputedStyle(price);
    if (number !== String(amount) || parseFloat(style.fontSize) < 10 || text.width === 0 || text.height === 0 ||
        text.left < tile.left - .5 || text.right > tile.right + .5 || text.top < tile.top - .5 || text.bottom > tile.bottom + .5 ||
        price.scrollWidth > price.clientWidth + 1) {
      return [`Space ${index} has clipped, undersized or incorrect figure ${JSON.stringify(price.textContent)}, expected ${amount} (${style.fontSize}, text ${text.width.toFixed(1)}×${text.height.toFixed(1)} at ${text.left.toFixed(1)},${text.top.toFixed(1)}, tile ${tile.width.toFixed(1)}×${tile.height.toFixed(1)} at ${tile.left.toFixed(1)},${tile.top.toFixed(1)})`];
    }
    if (owner != null) {
      const ownerFlag = square.querySelector('.square-owner');
      const art = ownerFlag?.querySelector('.piece-face');
      if (square.dataset.owner !== String(owner) || !art || !onTop(ownerFlag, art.getBoundingClientRect())) {
        const { x, y, width, height } = ownerFlag?.getBoundingClientRect() ?? {};
        const hit = document.elementFromPoint(x + width / 2, y + height / 2);
        return [`Space ${index} hides its owner with the figure (hit ${hit?.localName}.${hit?.className})`];
      }
    }
    return [];
  });
}

async function assertPrices(page, view, context) {
  const { market, round, properties } = view.state;
  const { harvest_payout: payout, compost_fee: fee } = view.board.economy;
  const roles = { spud_luck: 'Chance', tofis_pick: 'Community Chest', picnic: 'Free Parking', thrown: 'Go to Jail' };
  const tiles = view.board.spaces.map((space, index) => {
    let amount = space.price;
    if (space.kind === 'tax') amount = space.amount + Math.max(0, round - (space.rise_after_round ?? Infinity)) * (space.rise_per_round ?? 0);
    if (space.kind === 'harvest') amount = '+' + (market?.effect === 'harvest' ? Math.floor(payout * market.numerator / market.denominator) : payout);
    if (space.kind === 'compost') amount = fee;
    return { index, amount, role: roles[space.deck ?? space.kind], owner: properties[index]?.owner };
  });
  // Compact: 32 spaces, 27 with a figure. Grand: 40 spaces, 32 with a figure (6 card spaces and the picnic and thrown corners have none).
  const priced = { 32: 27, 40: 32 }[tiles.length];
  assert.ok(priced, `unexpected board size ${tiles.length}`);
  assert.equal(tiles.filter(tile => tile.amount !== undefined).length, priced);
  const issues = await page.evaluate(`(${inspectPrices})(${JSON.stringify(tiles)}, ${hitTest})`);
  assert.deepEqual(issues, [], `${context}\n${issues.join('\n')}`);
}

function inspectCustomProperties() {
  const definitions = new Set();
  const uses = [];
  const body = document.body;
  const read = (style, location) => {
    for (const property of style) {
      if (property.startsWith('--')) definitions.add(property);
      for (const [, name] of style.getPropertyValue(property).matchAll(/\bvar\(\s*(--[\w-]+)\s*\)/g)) {
        uses.push([name, location, property]);
      }
    }
  };
  const themeSelector = /\[data-(?:palette|board-style|season)[^\]]*\]/g;
  const active = selector => {
    const themeGroups = /:(is|where|not)\(((?:\[data-(?:palette|board-style|season)[^\]]*\](?:\s*,\s*)?)+)\)/g;
    const reduced = selector.replace(themeGroups, (_, kind, group) => {
      const matches = group.match(themeSelector).some(attr => body.matches(attr));
      return matches === (kind === 'not') ? '[data-palette="inactive"]' : '';
    });
    return reduced.split(/,(?![^()]*\))/).some(part =>
      (part.match(themeSelector) ?? []).every(attr => body.matches(attr)));
  };
  const walk = (rules, file) => {
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule && !matchMedia(rule.conditionText).matches) continue;
      if (rule instanceof CSSSupportsRule && !CSS.supports(rule.conditionText)) continue;
      if (rule.selectorText && !active(rule.selectorText)) continue;
      if (rule instanceof CSSPropertyRule && rule.initialValue) definitions.add(rule.name);
      if (rule.style) read(rule.style, `${file} ${rule.selectorText ?? rule.keyText ?? ''}`.trim());
      if (rule instanceof CSSImportRule && rule.styleSheet?.href?.startsWith(location.origin + '/')) {
        walk(rule.styleSheet.cssRules, rule.href);
      }
      if (rule.cssRules) walk(rule.cssRules, file);
    }
  };
  for (const sheet of document.styleSheets) {
    if (sheet.disabled || (sheet.href && !sheet.href.startsWith(location.origin + '/'))) continue;
    walk(sheet.cssRules, sheet.href?.split('/').at(-1) ?? 'inline stylesheet');
  }
  for (const node of document.querySelectorAll('[style]')) read(node.style, node.id || node.className || node.localName);
  // These component-scoped values can be supplied inline by the game even when
  // their component is absent. Discover the names from the scripts themselves.
  return { definitions: [...definitions], uses };
}

async function assertCustomProperties(page, inlineDefinitions, context) {
  const { definitions, uses } = await page.evaluate(`(${inspectCustomProperties})()`);
  const defined = new Set([...definitions, ...inlineDefinitions]);
  const issues = [...new Set(uses.filter(([name]) => !defined.has(name))
    .map(([name, location, property]) => `${location} uses ${name} in ${property} without a definition or fallback`))];
  assert.deepEqual(issues, [], `${context}\n${issues.join('\n')}`);
}

module.exports = { assertChat, assertCustomProperties, assertPanel, assertPrices, assertSocialPanels, priceSizes, socialSizes };
