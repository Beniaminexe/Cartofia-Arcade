# Cartopoly board themes from the design canvas (Tabletop and Spud Farm)

Reference images: board-tabletop.png, board-spud-farm.png. Pawns: pawns/*.svg (viewBox 0 0 60 72, Spud crew).

## Tabletop
```
{
 "page": "#2a1e16",
 "frame": "#6b4426",
 "bp": "10px",
 "fr": "10px",
 "lines": "#bfa983",
 "gap": "1.5px",
 "tile": "#fbf5e6",
 "tr": "0",
 "barr": "0",
 "text": "#2a2018",
 "sub": "#6b5a43",
 "centre": "#f1e6c9",
 "centret": "#3b2a1a",
 "card": "#fffaf0",
 "cardt": "#2a2018",
 "cards": "#6b5a43",
 "deck1": "#e8862a",
 "deck2": "#2f9fd8",
 "deckb": "#2a2018",
 "word": "400 78px/1 'Lilita One'",
 "wordc": "#3b2716",
 "fonts": "family=Lilita+One&amp;family=Nunito:wght@700;800",
 "fb": "Nunito, sans-serif",
 "pawn": "peg",
 "ratio": 1.2,
 "pt": "#f7efe0",
 "ps": "#cdbb9e",
 "pr": "#3a2a1e",
 "groups": {
  "The Field": "#5aa04a",
  "Market Lane": "#e8862a",
  "Chip Shop Row": "#e0508a",
  "Mash Quarter": "#7f5fd0",
  "Rösti Riviera": "#2f9fd8",
  "Golden Fry Heights": "#f0bb1a"
 }
}
```

## Spud Farm
```
{
 "page": "#4e7a2c",
 "frame": "#6b4426",
 "bp": "12px",
 "fr": "20px",
 "lines": "#6b4426",
 "gap": "4px",
 "tile": "#f6e6c4",
 "tr": "8px",
 "barr": "5px",
 "text": "#3a2614",
 "sub": "#7a5a36",
 "centre": "repeating-linear-gradient(180deg, #7c522d 0 26px, #73492a 26px 30px)",
 "centret": "#fff4dc",
 "card": "#fff4dc",
 "cardt": "#3a2614",
 "cards": "#7a5a36",
 "deck1": "#e07b2a",
 "deck2": "#3a9fd1",
 "deckb": "#3a2614",
 "word": "800 74px/1 'Baloo 2'",
 "wordc": "#fff4dc",
 "words": "text-shadow:0 4px 0 #3a2614",
 "fonts": "family=Baloo+2:wght@700;800",
 "fb": "'Baloo 2', sans-serif",
 "pawn": "spud",
 "ratio": 1.2,
 "pt": "#fff4dc",
 "ps": "#e3efcf",
 "pr": "#3f6623",
 "groups": {
  "The Field": "#6fae3a",
  "Market Lane": "#e07b2a",
  "Chip Shop Row": "#d9578a",
  "Mash Quarter": "#8c6ad1",
  "Rösti Riviera": "#3a9fd1",
  "Golden Fry Heights": "#e9b21c"
 }
}
```

Token meanings: page = page background behind the board; frame = board frame colour; bp = frame padding; fr = frame radius;
lines = colour showing between tiles (gap = gap width); tile = tile background; tr = tile corner radius; barr = group bar radius;
text/sub = tile name and subtitle colours; centre = board centre background; card/cardt/cards = centre card background, text, label;
deck1/deck2/deckb = Spud Luck card, Tofi's Pick card, card border; word/wordc/words = Cartopoly wordmark font, colour, extra style;
fonts = Google Fonts families; fb = body font; groups = property group bar colours.

## Centre cards (both themes, and restyle the existing themes to match)
- Deck cards: about 132x86px, rounded 10px, 2px border in deckb, solid deck1 (Spud Luck) or deck2 (Tofi's Pick) fill, rotated -6deg and +5deg, a hard 6px drop shadow (0 6px 0 rgba(0,0,0,.22)), white bold name (15px) with the Monopoly role under it (11px): Chance / Community Chest.
- Spotlight card ("Your space"): about 330px wide, rounded 12px, card background, soft shadow 0 8px 24px rgba(0,0,0,.25). A full-width band at the top in the tile's group colour with the group name in capitals (12px, bold, dark text #2a1d05, letter-spacing .4px). Body: label "Your space" (11px, cards colour), tile name (24px bold), then rows with label left and value right (13px bold): Price, Owner, Standing here (the pieces standing there, as small pawns). Tiles without a group (stations, utilities, cards, corners) use a neutral band with their role (Station, Utility, Chance, Jail and so on).
- Turn line under the card: the current player's pawn plus "<name>'s turn" (15px bold, centre text colour).
