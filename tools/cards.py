#!/usr/bin/env python3
"""Make the moving versions of the game cards: python3 tools/cards.py

Reads assets/games/<slug>.svg, puts a class around the parts that move (assets/cards.css moves them),
and writes assets/games/live/<slug>-<hash>.svg. Prints the new names: use them in index.html and arcade/index.html.
"""
import hashlib
import pathlib
import re

A='assets/games/'
rd=lambda n:open(A+n+'.svg',encoding='utf8').read()
def clean(s):
    s=re.sub(r'<\?xml.*?\?>|<!--.*?-->','',s,flags=re.S)
    s=re.sub(r'(<svg[^>]*?) width="320" height="200"',r'\1',s,1)
    return re.sub(r'>\s+<','><',s).strip()
def grp(s,open_,cls,start=0,extra=''):
    i=s.index(open_,start); d=0
    for m in re.finditer(r'<g[\s>]|</g>',s[i:]):
        d+= -1 if m[0]=='</g>' else 1
        if d==0: j=i+m.end(); break
    return s[:i]+f'<g class="{cls}"{extra}>'+s[i:j]+'</g>'+s[j:]
def rng(s,a,b,cls,extra=''):
    i=s.index(a); j=s.index(b,i); j=s.index('>',j)+1
    if s[j:j+7]=='</text>': j+=7
    return s[:i]+f'<g class="{cls}"{extra}>'+s[i:j]+'</g>'+s[j:]
C={}
s=clean(rd('cartofia')); s=grp(s,'<g transform="rotate(-10 104 98)">','c-hero')
for k,x in enumerate((170,192,262,286)): s=rng(s,f'<circle cx="{x}" cy="',f'<path d="M{x} ',f'c-coin',f' style="--i:{k}"')
C['cartofia']=s
s=clean(rd('pip-dash')); s=grp(s,'<g transform="translate(232 166)">','p-rake'); s=grp(s,'<g transform="translate(14 4)','p-pip')
s=rng(s,'<path d="M8 62H52','<path d="M8 62H52','p-lines')
for k,t in enumerate(('196 54','232 38','268 48','297 76')): s=grp(s,f'<g transform="translate({t})','p-pop',0,f' style="--i:{k}"')
C['pip-dash']=s
s=clean(rd('ludo')); s=rng(s,'<ellipse cx="137" cy="112"','<circle cx="134" cy="83"','l-red'); s=grp(s,'<g transform="translate(274 132)','l-die'); s=grp(s,'<g transform="translate(40 70)','l-die2'); C['ludo']=s
s=clean(rd('bomber-raid')); s=rng(s,'<path d="M178 95','<circle cx="239" cy="110"','b-boom'); s=rng(s,'<path d="M186 34','<path d="M186 34','b-spark')
i=s.index('<path d="M150 74'); j=s.index('<path d="M108 108'); j=s.index('>',j)+1; s=s[:i]+'<g class="b-bomb">'+s[i:j]+'</g>'+s[j:]; C['bomber-raid']=s
s=clean(rd('brick-blitz')); s=rng(s,'<circle cx="126" cy="133"','<circle cx="70" cy="185"','k-trail'); s=rng(s,'<circle cx="140" cy="108"','<circle cx="140" cy="108"','k-ball'); s=rng(s,'<ellipse cx="160" cy="188"','<path d="M122 173','k-pad'); s=rng(s,'<path d="M128 84','<path d="M128 84','k-hit'); C['brick-blitz']=s
s=clean(rd('chess')); s=rng(s,'<path d="M-26 50','<path d="M124 64','h-n'); C['chess']=s
s=clean(rd('snake')); s=rng(s,'<path d="M266 56','<path d="M266 56','s-tongue'); s=rng(s,'<path d="M270 128','<path d="M258 136','s-apple'); C['snake']=s
s=clean(rd('minesweeper')); s=rng(s,'<circle cx="212" cy="124" r="46"','<circle cx="203" cy="115"','m-mine'); s=rng(s,'<line x1="102" y1="160"','<rect x="88" y="158"','m-flag'); C['minesweeper']=s
s=clean(rd('word-puzzle')); n=[0]
def f(m): n[0]+=1; return f'<g class="w-t" style="--i:{n[0]-1}">'+m[0]+'</g>'
s=re.sub(r'<g transform="translate\([^)]*\)">(?:(?!<g).)*?</g>',f,s); C['word-puzzle']=s
s=clean(rd('zuma')); n=[0]; s=re.sub(r'<circle cx="[\d.]+" cy="[\d.]+" r="10"[^>]*/><circle cx="[\d.]+" cy="[\d.]+" r="3"[^>]*/>',lambda m:(n.__setitem__(0,n[0]+1),f'<g class="z-m" style="--i:{n[0]-1}">'+m[0]+'</g>')[1],s); C['zuma']=s
s=clean(rd('maze-chase')); s=rng(s,'<ellipse cx="90" cy="168"','<path d="M79 154','z-p'); s=grp(s,'<g transform="translate(196 58)"','z-g1'); s=grp(s,'<g transform="translate(232 110)"','z-g2'); C['maze-chase']=s
s=clean(rd('blackjack')); s=grp(s,'<g transform="rotate(-13 120 100)"','j-a'); s=grp(s,'<g transform="rotate(11 182 100)"','j-k'); C['blackjack']=s
s=clean(rd('mahjong')); gs=re.findall(r'<g transform="(rotate\([^"]*\)|translate\([^"]*\)[^"]*)">',s)
for k,g in enumerate([g for g in gs if g.startswith('rotate') and ' 110.4' in g]): s=grp(s,f'<g transform="{g}">','t-t',0,f' style="--i:{k}"')
C['mahjong']=s; 
s=clean(rd('rummy')); s=s.replace('<svg xmlns="http://www.w3.org/2000/svg" viewBox','<svg xmlns="http://www.w3.org/2000/svg" viewBox',1)
for k,x in enumerate((40,80,120,160,200,240,280)): s=grp(s,f'<g transform="translate({x} 166)','r-t',0,f' style="--i:{k}"')
s=grp(s,'<g transform="translate(160 70)','r-j'); s=re.sub(r'(\d+\.\d{2})\d+',r'\1',s); C['rummy']=s

s=clean(rd('spud-siege'))
for t,k,i in (('38 146','p-pop',0),('86 150','p-pop',1),('134 152','p-pop',2)): s=grp(s,f'<g transform="translate({t})',k,0,f' style="--i:{i}"')
s=grp(s,'<g transform="translate(203 96)','z-g1'); s=grp(s,'<g transform="translate(158 88)','b-bomb'); C['spud-siege']=s

out = pathlib.Path('assets/games/live')
out.mkdir(exist_ok=True)
for old in out.glob('*.svg'):
    old.unlink()
for k, v in sorted(C.items()):
    v = re.sub(r'(\d+\.\d{2})\d+', r'\1', v)
    # Several cards share a page, so every id carries the game's name.
    for i in set(re.findall(r'\bid="([^"]+)"', v)):
        v = v.replace(f'id="{i}"', f'id="{k}-{i}"').replace(f'url(#{i})', f'url(#{k}-{i})').replace(f'href="#{i}"', f'href="#{k}-{i}"')
    v = v.replace('<svg ', '<svg width="320" height="200" preserveAspectRatio="xMidYMid slice" ', 1)
    name = f'{k}-{hashlib.sha256(v.encode()).hexdigest()[:8]}.svg'
    (out / name).write_text(v, encoding='utf8')
    print(name, len(v))
