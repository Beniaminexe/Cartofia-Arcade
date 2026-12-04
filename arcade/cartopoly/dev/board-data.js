/* Display fixtures. Prices, cash, rents and card effects are sample values. */
const { districts, spaceKinds, pieces, spaceStyles } = cartopolyVisuals;

const players = [
  { name: 'Stefan', seat: 'You', ...pieces[0], cash: 980, worth: 2480, space: 14 },
  { name: 'Rösti', seat: 'Bot', ...pieces[1], cash: 710, worth: 2140, space: 14 },
  { name: 'Gnocchi', seat: 'Bot', ...pieces[2], cash: 1240, worth: 2620, space: 18 },
  { name: 'Chip', seat: 'Bot', ...pieces[3], cash: 860, worth: 2310, space: 14 },
  { name: 'Wedge', seat: 'Bot', ...pieces[4], cash: 540, worth: 1840, space: 24 },
  { name: 'Spud', seat: 'Bot', ...pieces[5], cash: 1100, worth: 2090, space: 30 }
];

// Starting at Harvest, each group of eight begins at a corner.
const displaySpaces = [...spaceStyles];
const spaces = [
  { name: 'Harvest', kind: 'corner', art: 'harvest', amount: 180, note: 'Collect 180 gold each time you pass Harvest.' },
  { name: 'Seed Plot', group: 'field', art: 'seed-plot', price: 60, rent: 6 },
  { name: 'Root Cellar', group: 'field', art: 'cellar', price: 70, rent: 7, owner: 5 },
  { name: 'Spud Express · Tractor', label: 'Tractor', kind: 'transport', art: 'tractor', price: 150, owner: 3 },
  { name: 'Spud Luck', kind: 'luck', art: 'luck', note: 'Draw a Spud Luck card to see what the market has in store.' },
  { name: 'Compost Ridge', group: 'field', art: 'ridge', price: 90, rent: 9, owner: 4, mortgaged: true },
  { name: 'Sack Stall', group: 'market', art: 'stall', price: 100, rent: 10, owner: 0 },
  { name: 'Weigh Station', group: 'market', art: 'scale', price: 110, rent: 11 },
  { name: 'Stuck in the Compost', label: 'Stuck in|the Compost', kind: 'compost', art: 'compost', amount: 50, note: 'If you were thrown here, roll doubles to get out. Passing through? You’re just visiting.' },
  { name: "Farmers' Market", group: 'market', art: 'market-stall', price: 120, rent: 12, owner: 5 },
  { name: 'Spud Express · Truck', label: 'Truck', kind: 'transport', art: 'truck', price: 150, owner: 3 },
  { name: 'Fryer Alley', group: 'chip', art: 'fryer', price: 140, rent: 14, owner: 0, sprouts: 1 },
  { name: 'Vinegar Square', group: 'chip', art: 'vinegar', price: 150, rent: 15, owner: 1 },
  { name: 'Irrigation Works', kind: 'utility', art: 'irrigation', price: 130, owner: 2 },
  { name: 'The Chippy', group: 'chip', art: 'chippy', price: 160, rent: 16, owner: 0, sprouts: 2 },
  { name: 'Market Levy', kind: 'tax', art: 'tax', amount: 90, note: 'Pay 90 gold to Tofi’s Bank for market upkeep.' },
  { name: "Tofi's Picnic", kind: 'picnic', art: 'picnic', note: 'Take a break at Tofi’s picnic. No payment or fee.' },
  { name: 'Gravy Lane', group: 'mash', art: 'gravy', price: 180, rent: 18, owner: 2 },
  { name: 'Butter Bridge', group: 'mash', art: 'bridge', price: 200, rent: 20, owner: 2 },
  { name: 'Spud Express · Train', label: 'Train', kind: 'transport', art: 'train', price: 150 },
  { name: "Tofi's Pick", kind: 'pick', art: 'pick', note: 'Draw a card from Tofi’s personal deck.' },
  { name: 'Mash Hall', group: 'mash', art: 'hall', price: 220, rent: 22, owner: 1 },
  { name: 'Gnocchi Terrace', group: 'riviera', art: 'terrace', price: 240, rent: 24, owner: 1 },
  { name: 'Rösti Promenade', group: 'riviera', art: 'promenade', price: 260, rent: 26, owner: 5 },
  { name: 'Thrown in the Compost', kind: 'compost', rulesKind: 'thrown', art: 'thrown', note: 'Move straight to Stuck in the Compost. Skip the Harvest payout.' },
  { name: 'Hash Brown Pier', label: 'Hash|Brown Pier', group: 'riviera', art: 'pier', price: 280, rent: 28 },
  { name: 'Homelab Datacentre', label: 'Homelab|Datacentre', kind: 'utility', art: 'server', price: 130, owner: 2 },
  { name: 'Spud Express · Airship', label: 'Airship', kind: 'transport', art: 'airship', price: 150, owner: 4 },
  { name: 'Crisp Palace', group: 'golden', art: 'palace', price: 300, rent: 30, owner: 3, sprouts: 3 },
  { name: 'Spud Luck', kind: 'luck', art: 'luck', note: 'Draw a Spud Luck card to see what the market has in store.' },
  { name: 'Truffle Tower', group: 'golden', art: 'truffle', price: 320, rent: 32, owner: 3 },
  { name: 'Golden Fry Plaza', group: 'golden', art: 'plaza', price: 350, rent: 35, owner: 3, tower: true }
].map(space => {
  const index = displaySpaces.findIndex(style => style.art === space.art);
  return { ...space, shortName: displaySpaces.splice(index, 1)[0].shortName };
});
