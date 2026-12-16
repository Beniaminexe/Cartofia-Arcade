#!/usr/bin/env python3
"""Spud Rummy (Rummy 45 / Remi Etalat) art: tiles, racks, tables, icons, banners, thumbnail.

Run from the cartofia-arcade root:
    python3 arcade/rummy/dev/art-src/gen_tiles.py
Set CARTOFIA_SRC to another checkout if the font and Tofi art live elsewhere.

Needs: pip install fonttools brotli. Lilita One is read from arcade/cartopoly/fonts.
Every glyph becomes a path, because an SVG loaded through <img> can't load web fonts.
The joker tile embeds Tofi's original artwork (assets/icons/icon-512.png); Tofi is
never redrawn as vector art.

The look is the family remi set: cream melamine tiles with engraved coloured
numbers and a visible edge, standing on a two-ledge wooden rack on the kitchen table.
"""
import base64
import json
import math
import os
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path.cwd()
SRC = Path(os.environ.get("CARTOFIA_SRC", ROOT))
OUT = ROOT / "arcade/rummy/art"
FONT = SRC / "arcade/cartopoly/fonts/LilitaOne.woff2"
TOFI = SRC / "assets/icons/icon-512.png"

# Tile: a 120 x 150 face with a 12-unit edge below it, drawn in a 120 x 162 box.
TW, TF, TE = 120, 150, 12
TH = TF + TE
COLOURS = {
    "R": {"ink": "#e01b22", "deep": "#990d12", "name": "red"},
    "Y": {"ink": "#f2a400", "deep": "#a06600", "name": "yellow"},
    "B": {"ink": "#1a86e8", "deep": "#0b4f99", "name": "blue"},
    "K": {"ink": "#1b1b1b", "deep": "#000000", "name": "black"},
}
SHAPES = {"R": "circle", "Y": "triangle", "B": "square", "K": "diamond"}

_font = TTFont(str(FONT))
_glyphs = _font.getGlyphSet()
_cmap = _font.getBestCmap()
CAP = 700


def text_path(text, x, y, height, squeeze=1.0, spacing=0, anchor="middle"):
    scale = height / CAP
    widths = [_glyphs[_cmap[ord(ch)]].width for ch in text]
    total = (sum(widths) + spacing * (len(text) - 1)) * scale * squeeze
    cursor = x - total / 2 if anchor == "middle" else x
    pen = SVGPathPen(_glyphs)
    for ch, wd in zip(text, widths):
        _glyphs[_cmap[ord(ch)]].draw(TransformPen(pen, (scale * squeeze, 0, 0, -scale, cursor, y)))
        cursor += (wd + spacing) * scale * squeeze
    return pen.getCommands(), total


def svg(w, h, body, defs="", label=""):
    aria = f'role="img" aria-label="{label}"' if label else 'aria-hidden="true"'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" {aria}>'
            f'<defs>{defs}</defs>{body}</svg>')


# ----------------------------------------------------------------------------- tile body

TILE_DEFS = (
    '<linearGradient id="face" x1="0" y1="0" x2="0" y2="1">'
    '<stop offset="0" stop-color="#ffffff"/><stop offset=".72" stop-color="#fbf8f1"/><stop offset="1" stop-color="#ede5d4"/></linearGradient>'
    '<linearGradient id="edge" x1="0" y1="0" x2="0" y2="1">'
    '<stop offset="0" stop-color="#ddd3bd"/><stop offset="1" stop-color="#b9ab8d"/></linearGradient>'
    '<radialGradient id="dimple" cx=".5" cy=".35" r=".65"><stop offset="0" stop-color="#cfc7b6"/>'
    '<stop offset=".7" stop-color="#e2dccf"/><stop offset="1" stop-color="#f6f2ea"/></radialGradient>'
    '<radialGradient id="sheen" cx=".25" cy=".12" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".75"/>'
    '<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
)


def tile_body(back=False):
    face_fill = "url(#face)" if not back else "#f1ebde"
    return (f'<rect x="1" y="5" width="{TW - 2}" height="{TH - 6}" rx="15" fill="url(#edge)" stroke="#a3967a" stroke-width="1.2"/>'
            f'<rect x="1" y="1" width="{TW - 2}" height="{TF}" rx="15" fill="{face_fill}" stroke="#cfc4ad" stroke-width="1.2"/>'
            f'<rect x="7" y="6" width="{TW - 14}" height="{TF - 12}" rx="11" fill="url(#sheen)"/>'
            f'<path d="M15 {TF - 1}H{TW - 15}" stroke="#fff" stroke-opacity=".6" stroke-width="1.4"/>')


def engraved(d, colour):
    """Paint a glyph so it reads as engraved into the tile: light lip below, dark rim above."""
    c = COLOURS[colour]
    return (f'<path d="{d}" fill="#fff" opacity=".9" transform="translate(0 1.6)"/>'
            f'<path d="{d}" fill="{c["deep"]}" transform="translate(0 -.8)"/>'
            f'<path d="{d}" fill="{c["ink"]}"/>')


def mark(colour, scheme, cx=60, cy=124):
    c = COLOURS[colour]
    if scheme == "classic":
        # the grip dimple pressed into every tile of a real set
        return (f'<circle cx="{cx}" cy="{cy + 1}" r="10" fill="#fff" opacity=".9"/>'
                f'<circle cx="{cx}" cy="{cy}" r="10" fill="url(#dimple)" stroke="#c9c0ad" stroke-width="1"/>')
    shape = SHAPES[colour]
    s = 9
    if shape == "circle":
        d = f'<circle cx="{cx}" cy="{cy}" r="{s}" fill="{c["ink"]}"/>'
    elif shape == "square":
        d = f'<rect x="{cx - s * .85}" y="{cy - s * .85}" width="{s * 1.7}" height="{s * 1.7}" rx="2" fill="{c["ink"]}"/>'
    elif shape == "triangle":
        d = f'<path d="M{cx} {cy - s * 1.05}L{cx + s * 1.1} {cy + s * .85}H{cx - s * 1.1}Z" fill="{c["ink"]}" stroke="{c["deep"]}" stroke-width="1"/>'
    else:
        d = f'<path d="M{cx} {cy - s * 1.15}L{cx + s} {cy}L{cx} {cy + s * 1.15}L{cx - s} {cy}Z" fill="{c["ink"]}"/>'
    return d


def number_tile(colour, n, scheme):
    label = str(n)
    squeeze = .7 if len(label) > 1 else 1.0
    d, _ = text_path(label, TW / 2, 99, 76, squeeze=squeeze, spacing=12 if len(label) > 1 else 0)
    body = tile_body() + engraved(d, colour) + mark(colour, scheme)
    return svg(TW, TH, body, TILE_DEFS, label=f"{COLOURS[colour]['name']} {n}")


def joker_tile(tofi_b64):
    ring = ('<circle cx="60" cy="70" r="46" fill="#fbe7b4"/>'
            '<circle cx="60" cy="70" r="46" fill="none" stroke="#c8262d" stroke-width="3"/>'
            '<circle cx="60" cy="70" r="40" fill="none" stroke="#c8262d" stroke-width="1" stroke-dasharray="2 3"/>')
    img = (f'<image href="data:image/png;base64,{tofi_b64}" x="16" y="26" width="88" height="94" '
           f'preserveAspectRatio="xMidYMid meet"/>')
    star = ''.join(f'<path d="M{x} {y - 5}l1.5 3.4 3.7.3-2.8 2.4.9 3.6-3.3-2-3.3 2 .9-3.6-2.8-2.4 3.7-.3z" fill="#c8262d"/>'
                   for x, y in ((22, 22), (98, 22)))
    return svg(TW, TH, tile_body() + ring + img + star, TILE_DEFS, label="Joker (Tofi)")


def back_tile():
    emblem = ('<g transform="translate(60 75)" opacity=".32">'
              '<path d="M0-24C17-24 26-12 26 2 26 17 14 27 0 27-16 27-26 16-26 1-26-13-16-24 0-24Z" fill="none" stroke="#a88f5c" stroke-width="3"/>'
              '<circle cx="-8" cy="-2" r="3" fill="#a88f5c"/><circle cx="8" cy="-2" r="3" fill="#a88f5c"/>'
              '<path d="M-6 9Q0 14 6 9" fill="none" stroke="#a88f5c" stroke-width="2.6" stroke-linecap="round"/>'
              '<path d="M0-24C0-30 2-34 5-37M3-31C-4-38-12-38-16-34-10-30-4-29 3-31Z" fill="#a88f5c" stroke="#a88f5c" stroke-width="2"/></g>')
    return svg(TW, TH, tile_body(back=True) + emblem, TILE_DEFS, label="Face-down tile")


# ----------------------------------------------------------------------------- wood

def wood_defs(pid, base, dark, light, seed=0):
    lines = []
    for i in range(14):
        y = 6 + i * 9 + (i * 7 + seed) % 5
        amp = 1.5 + (i * 13 + seed) % 4
        lines.append(f'<path d="M0 {y}C60 {y + amp} 120 {y - amp} 180 {y + amp / 2}S300 {y}" fill="none" '
                     f'stroke="{dark}" stroke-opacity="{.18 + (i % 3) * .07:.2f}" stroke-width="{1 + (i % 2)}"/>')
    knots = (f'<ellipse cx="{70 + seed * 11 % 120}" cy="{40 + seed * 7 % 50}" rx="9" ry="3.5" fill="none" stroke="{dark}" stroke-opacity=".3"/>')
    return (f'<pattern id="{pid}" width="300" height="130" patternUnits="userSpaceOnUse">'
            f'<rect width="300" height="130" fill="{base}"/>{"".join(lines)}{knots}'
            f'<rect width="300" height="130" fill="{light}" opacity=".06"/></pattern>')


SHELF_W, SHELF_H = 600, 140


def rack_shelf():
    """One shelf of the rack: a walnut board with the ledge the tiles stand on.
    Stack one per rack row in CSS (background-size: 100% 100%, preserveAspectRatio none).
    Tiles stand on the ledge top at y = 124 (88.6% of the shelf height)."""
    lines = []
    for i in range(24):
        y = 4 + i * 5 + (i * 7) % 3
        amp = 1 + (i * 13) % 3
        lines.append(f'<path d="M0 {y}C120 {y + amp} 240 {y - amp} 360 {y + amp / 2}S560 {y} 600 {y}" fill="none" '
                     f'stroke="#3d1d08" stroke-opacity="{.10 + (i % 4) * .05:.2f}" stroke-width="{1 + (i % 3) * .6:.1f}"/>')
    defs = ('<linearGradient id="board" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a5a2a"/>'
            '<stop offset=".55" stop-color="#874a20"/><stop offset="1" stop-color="#6f3a17"/></linearGradient>'
            '<linearGradient id="ledge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98a52"/>'
            '<stop offset=".3" stop-color="#a0612f"/><stop offset="1" stop-color="#5c2f12"/></linearGradient>'
            '<linearGradient id="shelfsheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/>'
            '<stop offset=".45" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>')
    body = (f'<rect width="{SHELF_W}" height="{SHELF_H}" fill="url(#board)"/>{"".join(lines)}'
            f'<rect width="{SHELF_W}" height="{SHELF_H}" fill="url(#shelfsheen)"/>'
            f'<rect y="124" width="{SHELF_W}" height="16" fill="url(#ledge)"/>'
            f'<path d="M0 124.8H{SHELF_W}" stroke="#e8b27a" stroke-opacity=".75" stroke-width="1.6"/>'
            f'<path d="M0 139.4H{SHELF_W}" stroke="#2e1606" stroke-opacity=".7" stroke-width="1.2"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {SHELF_W} {SHELF_H}" width="{SHELF_W}" '
            f'height="{SHELF_H}" preserveAspectRatio="none" aria-hidden="true"><defs>{defs}</defs>{body}</svg>')


# ----------------------------------------------------------------------------- tables

def table_tile(name):
    if name == "kitchen-table":
        planks = ""
        for i, x in enumerate((0, 64, 128, 192)):
            base = ["#b07a45", "#a87240", "#b58049", "#a2703e"][i]
            planks += f'<rect x="{x}" y="0" width="64" height="256" fill="{base}"/>'
            for j in range(9):
                xx = x + 6 + j * 6.5 + (i * 3 + j) % 3
                planks += (f'<path d="M{xx} 0C{xx + 3} 64 {xx - 3} 128 {xx + 2} 192S{xx} 256 {xx} 256" fill="none" '
                           f'stroke="#5f3a1c" stroke-opacity="{.15 + (j % 3) * .06:.2f}" stroke-width="{1 + j % 2}"/>')
            planks += f'<path d="M{x} 0V256" stroke="#4a2a12" stroke-width="2.2" stroke-opacity=".6"/>'
        return svg(256, 256, planks)
    if name == "tablecloth":
        # Red and white gingham, like the one on every grandma's table
        body = '<rect width="256" height="256" fill="#fbf6ee"/>'
        for i in range(0, 256, 32):
            body += f'<rect x="{i}" y="0" width="16" height="256" fill="#d23b3b" opacity=".55"/>'
            body += f'<rect x="0" y="{i}" width="256" height="16" fill="#d23b3b" opacity=".55"/>'
        body += ('<filter id="weave"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="1" stitchTiles="stitch"/>'
                 '<feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .08 0"/></filter>'
                 '<rect width="256" height="256" filter="url(#weave)"/>')
        return svg(256, 256, body)
    felt = {"green-felt": "#1e6a43", "midnight": "#16133a", "christmas": "#7a1c26"}[name]
    body = (f'<rect width="256" height="256" fill="{felt}"/>'
            '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/>'
            '<feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .1 0"/></filter>'
            '<rect width="256" height="256" filter="url(#n)"/>')
    if name == "christmas":
        for x, y in ((40, 50), (170, 30), (210, 160), (90, 200), (128, 118)):
            body += "".join(f'<path d="M{x} {y}L{x + 6 * math.cos(a):.1f} {y + 6 * math.sin(a):.1f}" stroke="#fff" '
                            f'stroke-opacity=".16" stroke-width="1.6" stroke-linecap="round"/>' for a in [k * math.pi / 3 for k in range(6)])
    return svg(256, 256, body)


# ----------------------------------------------------------------------------- icons, banners

ICON = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" '
        'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{}</svg>')
ICONS = {
    "draw-wall": '<rect x="4" y="4" width="7" height="9" rx="1.5"/><rect x="13" y="4" width="7" height="9" rx="1.5"/><path d="M12 15v6M9 18l3 3 3-3"/>',
    "take-discard": '<rect x="8" y="3" width="8" height="11" rx="1.5"/><path d="M3 18h18M12 14v4"/>',
    "open": '<rect x="2" y="8" width="6" height="8" rx="1.2"/><rect x="9" y="8" width="6" height="8" rx="1.2"/><rect x="16" y="8" width="6" height="8" rx="1.2"/><path d="M5 4h14"/><path d="M8 20h8"/>',
    "meld": '<rect x="2" y="7" width="6" height="9" rx="1.2"/><rect x="9" y="7" width="6" height="9" rx="1.2"/><rect x="16" y="7" width="6" height="9" rx="1.2"/>',
    "add": '<rect x="2" y="7" width="6" height="9" rx="1.2"/><rect x="9" y="7" width="6" height="9" rx="1.2"/><path d="M19 9v6M16 12h6"/>',
    "swap-joker": '<rect x="3" y="5" width="7" height="10" rx="1.4"/><rect x="14" y="9" width="7" height="10" rx="1.4"/><path d="M11 7h4l-2-2M13 17H9l2 2"/>',
    "discard": '<rect x="7" y="3" width="9" height="12" rx="1.6" transform="rotate(10 11.5 9)"/><path d="M4 20h16"/>',
    "close": '<rect x="7" y="4" width="10" height="13" rx="1.8"/><path d="M9.5 10.5l2 2 3.5-4"/><path d="M5 21h14"/>',
    "sort-colour": '<circle cx="6" cy="8" r="2.5"/><circle cx="12" cy="8" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M4 17h14M16 15l2 2-2 2"/>',
    "sort-number": '<path d="M5 13v-2M10 13V9M15 13V6M20 13V3"/><path d="M3 18h14M15 16l2 2-2 2"/>',
    "history": '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    "timer": '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M10 2h4"/>',
    "atu": '<path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z"/>',
    "back": '<path d="M15 5l-7 7 7 7"/>',
    "copy": '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    "connection": '<path d="M3 9a13 13 0 0 1 18 0M6 12.5a8.5 8.5 0 0 1 12 0M9 16a4 4 0 0 1 6 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/>',
    "info": '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    "settings": '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    "scores": '<path d="M5 20V11M12 20V4M19 20v-6"/><path d="M3 20h18"/>',
    "chat": '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
}


def banner(text, fill=("#ffe58a", "#f2b821", "#c47d07")):
    _, natural = text_path(text, 0, 0, 100, spacing=10)
    height = 100 * min(1.0, 520 / natural)
    d, _ = text_path(text, 300, 110 + height / 2, height, spacing=10)
    rays = "".join(
        f'<path d="M300 110L{300 + 400 * math.cos(a - .07):.1f} {110 + 400 * math.sin(a - .07):.1f}'
        f'L{300 + 400 * math.cos(a + .07):.1f} {110 + 400 * math.sin(a + .07):.1f}Z" fill="#fff3c4" opacity=".35"/>'
        for a in [i * math.tau / 20 for i in range(20)])
    defs = (f'<linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{fill[0]}"/>'
            f'<stop offset=".6" stop-color="{fill[1]}"/><stop offset="1" stop-color="{fill[2]}"/></linearGradient>'
            '<clipPath id="rc"><ellipse cx="300" cy="110" rx="290" ry="105"/></clipPath>')
    body = (f'<g clip-path="url(#rc)">{rays}</g>'
            f'<path d="{d}" fill="#3b2716" transform="translate(5 7)" opacity=".55"/>'
            f'<path d="{d}" fill="url(#rg)" stroke="#3b2716" stroke-width="8" stroke-linejoin="round" paint-order="stroke"/>')
    return svg(600, 220, body, defs, label=text)


def felt_watermark():
    d, w = text_path("Spud Rummy", 300, 80, 70, spacing=20)
    return svg(600, 110, f'<path d="{d}" fill="#ffffff" opacity=".07"/>', label="")


def atu_ribbon():
    d, _ = text_path("ATU", 60, 31, 18, spacing=60)
    body = ('<path d="M4 8H116L108 22L116 36H4L12 22Z" fill="#c8262d" stroke="#7a1218" stroke-width="1.5"/>'
            f'<path d="{d}" fill="#fff8e6"/>')
    return svg(120, 44, body, label="Atu")


# ----------------------------------------------------------------------------- thumbnail

def thumbnail(tiles, shelf_svg):
    """320x200 arcade art: formations on the green felt, a shelf of the rack below."""
    def embed(src, x, y, w, h=None, rot=0):
        vb = src.split('viewBox="', 1)[1].split('"', 1)[0]
        vw, vh = (float(v) for v in vb.split()[2:])
        inner = src.split(">", 1)[1].rsplit("</svg>", 1)[0]
        sx = w / vw
        sy = (h / vh) if h else sx
        return (f'<g transform="translate({x} {y}) rotate({rot}) scale({sx:.4f} {sy:.4f}) translate({-vw / 2} {-vh / 2})">'
                f'<svg viewBox="{vb}" width="{vw}" height="{vh}" preserveAspectRatio="none">{inner}</svg></g>')
    body = ""
    for i, key in enumerate(("R11", "R12", "R13")):
        body += embed(tiles[key], 52 + i * 31, 62, 30)
    for i, key in enumerate(("B7", "Y7", "K7")):
        body += embed(tiles[key], 206 + i * 31, 62, 30)
    body += embed(tiles["JK"], 160, 70, 34, rot=-6)
    body += embed(shelf_svg, 160, 162, 320, 76)
    for i, key in enumerate(("Y12", "Y13", "Y1", "B5", "R9", "K2", "B12")):
        body += embed(tiles[key], 40 + i * 40, 166, 36)
    defs = ('<radialGradient id="felt" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="#2a7d52"/>'
            '<stop offset="1" stop-color="#11432a"/></radialGradient>'
            '<pattern id="dots" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="#fff" opacity=".07"/></pattern>')
    return svg(320, 200, '<rect width="320" height="200" fill="url(#felt)"/><rect width="320" height="200" fill="url(#dots)"/>' + body, defs)


def main():
    tofi_b64 = base64.b64encode(TOFI.read_bytes()).decode()
    manifest = {
        "tile_size": [TW, TH], "tile_face_height": TF,
        "file_for_tile_id": "Numbered 'R7.1' -> schemes[scheme]['R7']; joker 'JK.n' -> schemes[scheme]['JK']; "
                            "face-down -> back. The copy number never changes the art.",
        "schemes": {}, "back": "tiles/back.svg",
        "rack_shelf": {"file": "rack-shelf.svg", "size": [SHELF_W, SHELF_H], "ledge_top_percent": 88.6,
                       "note": "One shelf per rack row (2 in landscape, 3 in portrait). Use as a background with "
                               "background-size: 100% 100%; tiles stand on the ledge top."},
        "felt_watermark": "felt-watermark.svg",
        "tables": {}, "icons": {}, "banners": {}, "atu_ribbon": "atu-ribbon.svg",
        "colours": {k: v["ink"] for k, v in COLOURS.items()},
        "shapes_scheme_symbols": SHAPES,
    }
    tiles_classic = {}
    for scheme in ("classic", "symbols"):
        folder = OUT / "tiles" / scheme
        folder.mkdir(parents=True, exist_ok=True)
        files = {}
        for colour in COLOURS:
            for n in range(1, 14):
                s = number_tile(colour, n, scheme)
                (folder / f"{colour}{n}.svg").write_text(s)
                files[f"{colour}{n}"] = f"tiles/{scheme}/{colour}{n}.svg"
                if scheme == "classic":
                    tiles_classic[f"{colour}{n}"] = s
        js = joker_tile(tofi_b64)
        (folder / "JK.svg").write_text(js)
        files["JK"] = f"tiles/{scheme}/JK.svg"
        manifest["schemes"][scheme] = files
        if scheme == "classic":
            tiles_classic["JK"] = js
    back = back_tile()
    (OUT / "tiles" / "back.svg").write_text(back)
    tiles_classic["BACK"] = back
    shelf_svg = rack_shelf()
    (OUT / "rack-shelf.svg").write_text(shelf_svg)
    (OUT / "tables").mkdir(parents=True, exist_ok=True)
    for name in ("green-felt", "kitchen-table", "tablecloth", "midnight", "christmas"):
        (OUT / "tables" / f"{name}.svg").write_text(table_tile(name))
        manifest["tables"][name] = f"tables/{name}.svg"
    (OUT / "icons").mkdir(parents=True, exist_ok=True)
    for name, body in ICONS.items():
        (OUT / "icons" / f"{name}.svg").write_text(ICON.format(body))
        manifest["icons"][name] = f"icons/{name}.svg"
    for name, text in (("remi", "REMI!"), ("atu", "ATU!"), ("double", "DOUBLE!")):
        (OUT / f"banner-{name}.svg").write_text(banner(text))
        manifest["banners"][name] = f"banner-{name}.svg"
    (OUT / "atu-ribbon.svg").write_text(atu_ribbon())
    (OUT / "felt-watermark.svg").write_text(felt_watermark())
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n")
    thumb = ROOT / "assets/games/rummy.svg"
    thumb.parent.mkdir(parents=True, exist_ok=True)
    thumb.write_text(thumbnail(tiles_classic, shelf_svg))
    print("tiles:", sum(len(v) for v in manifest["schemes"].values()), "+ back; tables:", len(manifest["tables"]),
          "; icons:", len(ICONS), "; banners: 3")


if __name__ == "__main__":
    main()
