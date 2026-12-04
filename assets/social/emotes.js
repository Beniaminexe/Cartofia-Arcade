(() => {
  const animation = {
    bubble: { duration: 2400, keyframes: [
      { opacity: 0, transform: 'translateY(5px) scale(.45)' },
      { opacity: 1, transform: 'scale(1.13)', offset: .13 },
      { transform: 'scale(1)', offset: .22 },
      { opacity: 1, transform: 'translateY(-2px)', offset: .83 },
      { opacity: 0, transform: 'translateY(-12px) scale(.9)' }
    ] },
    reduced: { duration: 650, keyframes: [
      { opacity: 0 }, { opacity: 1, offset: .22 }, { opacity: 1, offset: .65 }, { opacity: 0 }
    ] },
    pod: { duration: 2400, easing: 'ease-out', fill: 'forwards', keyframes: [
      { transform: 'scale(.2) translateY(30%)', opacity: 0 },
      { transform: 'scale(1.18)', opacity: 1, offset: .12 },
      { transform: 'scale(1)', opacity: 1, offset: .2 },
      { transform: 'scale(1) translateY(-8%)', opacity: 1, offset: .85 },
      { transform: 'scale(.9) translateY(-30%)', opacity: 0 }
    ] },
    avatar: { duration: 380, easing: 'ease-out', keyframes: [
      { transform: 'scale(1)' }, { transform: 'scale(1.12) rotate(-6deg)' }, { transform: 'scale(1)' }
    ] }
  };
  const items = [
    ['👍', 'Thumbs up'], ['😂', 'Laugh'], ['😮', 'Surprised'], ['😡', 'Angry'],
    ['🎉', 'Celebrate'], ['😭', 'Cry'], ['🔥', 'Fire'], ['🥔', 'Potato']
  ].map(([id, label, emoji = id, effect = animation, sound = 'emote']) =>
    Object.freeze({ id, label, emoji, animation: effect, sound }));
  const byId = new Map(items.map(item => [item.id, item]));
  window.SocialEmotes = Object.freeze({ items: Object.freeze(items), get: id => byId.get(id) });
})();
