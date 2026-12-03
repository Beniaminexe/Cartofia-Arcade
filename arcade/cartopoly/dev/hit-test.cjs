// Also serialized into browser checks, so keep this function self-contained.
function hitTest(node, rect = node?.getBoundingClientRect(), reveal = false) {
  if (!rect?.width || !rect.height || !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  const centreHits = bounds => node.contains(document.elementFromPoint(
    bounds.left + bounds.width / 2, bounds.top + bounds.height / 2));
  const pointerEvents = node.style.getPropertyValue('pointer-events');
  const priority = node.style.getPropertyPriority('pointer-events');
  const needsPointerEvents = getComputedStyle(node).pointerEvents === 'none';
  if (needsPointerEvents) node.style.setProperty('pointer-events', 'auto', 'important');
  try {
    if (centreHits(rect)) return true;
    if (!reveal) return false;
    const [left, top] = [scrollX, scrollY];
    try {
      node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      return centreHits(node.getBoundingClientRect());
    } finally {
      scrollTo({ left, top, behavior: 'instant' });
    }
  } finally {
    if (needsPointerEvents) node.style.setProperty('pointer-events', pointerEvents, priority);
  }
}

module.exports = { hitTest };
