"""Controls and page states that players trip over: second fingers, mashing, leaving, small screens.

    python3 -m http.server 8123 --bind 127.0.0.1      (from the site root)
    python3 arcade/pip-dash/dev/controls.test.py      (about a minute)

Uses the page helper of browser.test.py. Prints every check and exits 1 if any fails.
"""
import importlib.util, os, sys
from playwright.sync_api import sync_playwright

spec = importlib.util.spec_from_file_location("pip_browser", os.path.join(os.path.dirname(os.path.abspath(__file__)), "browser.test.py"))
T = importlib.util.module_from_spec(spec); spec.loader.exec_module(T)
T.SIZES.update({"tiny": (320, 568, True), "tinywide": (568, 320, True), "lowwide": (640, 360, True)})
bad = []


def ok(name, cond, info=""):
    print("  %s  %s %s" % ("ok " if cond else "BAD", name, info))
    if not cond: bad.append(name)


CLEAR = "(()=>{var r=PipDash.run();r.haz=[];r.gaps=[];r.plats=[];r.items=[];r.nextX=1e12;r.inv=0})()"
END = "PipDash.run().finish('test')"
DIE = "(()=>{var r=PipDash.run();r.hearts=1;r.inv=0;r.shield=0;r.addHaz('bucket',r.x+%d)})()"


def touch(cdp, kind, *pts):
    cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, x, y in pts]})


def middle(g, sel):
    b = g.p.locator(sel).bounding_box(); return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def second_finger(b):
    for sel, name, js in (("#pauseBtn", "pause", "PipDash.state()==='paused'"), ("#muteBtn", "mute", "document.getElementById('muteBtn').getAttribute('aria-pressed')==='true'")):
        g = T.Page(b, "portrait"); g.start(); g.p.evaluate(CLEAR); c = g.ctx.new_cdp_session(g.p); x, y = middle(g, sel)
        touch(c, "touchStart", (0, 120, 600)); g.p.wait_for_timeout(120)
        touch(c, "touchStart", (0, 120, 600), (1, x, y)); g.p.wait_for_timeout(60); touch(c, "touchEnd", (0, 120, 600)); g.p.wait_for_timeout(250)
        ok("a second finger works the %s button" % name, g.p.evaluate(js)); touch(c, "touchEnd"); g.p.wait_for_timeout(300)
        ok("and it stays that way when the thumb lifts (%s)" % name, g.p.evaluate(js)); g.ctx.close()
    g = T.Page(b, "portrait"); g.start(); g.p.evaluate(CLEAR); g.p.tap("#pauseBtn"); g.p.wait_for_timeout(400)
    ok("one tap pauses once", g.state() == "paused"); g.ctx.close()
    g = T.Page(b, "desktop"); g.start(); g.p.evaluate(CLEAR); g.p.click("#pauseBtn"); g.p.wait_for_timeout(300)
    ok("one mouse click pauses once", g.state() == "paused"); g.p.click("#resumeBtn"); g.wait("PipDash.state()==='play'")
    g.p.click("#muteBtn"); m = g.p.get_attribute("#muteBtn", "aria-pressed"); g.p.click("#muteBtn")
    ok("the mouse still turns sound off and on", m == "true" and g.p.get_attribute("#muteBtn", "aria-pressed") == "false"); g.ctx.close()


# the page helper cannot see requests sent while a page closes, so the page itself keeps count
COUNT = """(()=>{var f=window.fetch;window.fetch=function(u,o){if(/pip-dash\\/result$/.test(u)&&o&&o.keepalive)localStorage.setItem('posts',Number(localStorage.getItem('posts')||0)+1);return f.apply(this,arguments)}})()"""


def leaving(b):
    sent = lambda g: g.p.evaluate("Number(localStorage.getItem('posts')||0)")
    stored = "Number(localStorage.getItem('cartofia_pip_dash_best'))"
    g = T.Page(b, "desktop", api="user", best=50); g.start(); g.p.evaluate(CLEAR + ";PipDash.run().time=30;PipDash.run().crumbs=100;PipDash.run().bonus=5000;PipDash.run().best=80")
    g.p.keyboard.press("p"); g.p.click("#restartBtn"); g.wait("PipDash.state()==='play'"); g.p.wait_for_timeout(200)
    ok("Restart keeps the score of the run it ends", len(g.posts) == 1 and g.posts[0][1]["score"] >= 5000 and g.p.evaluate(stored) >= 5000, str(g.posts)[:150])
    ok("and the new best shows in the next run", g.p.inner_text("#hudBest").replace(",", "").strip() >= "5000", g.p.inner_text("#hudBest"))
    g.p.keyboard.press("p"); g.p.click("#restartBtn"); g.wait("PipDash.state()==='play'"); g.p.wait_for_timeout(150)
    ok("a run of a second or two is not counted", len(g.posts) == 1)
    g.p.evaluate("PipDash.run().time=40;" + COUNT); g.p.keyboard.press("p"); g.p.click("#pausePanel a"); g.p.wait_for_url("**/arcade/"); g.p.wait_for_timeout(200)
    ok("Back to Arcade counts the run, once", sent(g) == 1, str(sent(g))); g.ctx.close()
    g = T.Page(b, "desktop", best=50); g.start(); g.p.evaluate(CLEAR + ";PipDash.run().time=30;PipDash.run().bonus=700;" + COUNT); g.p.goto(T.BASE + "/arcade/"); g.p.wait_for_timeout(200)
    ok("closing the page mid-run counts it, once", sent(g) == 1 and g.p.evaluate(stored) >= 700, str(sent(g))); g.ctx.close()
    g = T.Page(b, "desktop", best=50); g.start(); g.p.evaluate(CLEAR + ";PipDash.run().time=30;PipDash.run().bonus=700")
    g.p.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))"); g.p.wait_for_timeout(200)
    ok("coming back to a counted run shows its results", g.state() == "over" and len(g.posts) == 1 and not g.p.is_visible("#pausePanel"), g.state()); g.ctx.close()


def mashing(b):
    g = T.Page(b, "desktop"); g.start(); g.p.evaluate(CLEAR); g.p.evaluate(END)
    seen = 0
    for i in range(34):
        g.p.keyboard.press("Space"); g.p.wait_for_timeout(110); s = g.state(); seen += s == "over"
        if seen and s != "over": break
    ok("mashing Space does not skip the results", seen > 5 and g.state() == "over", "%d %s" % (seen, g.state()))
    g.p.wait_for_timeout(700); g.p.keyboard.press("Space"); g.p.wait_for_timeout(100); ok("one calm press plays again", g.state() == "play", g.state()); g.ctx.close()
    for name, x, y in (("backdrop", 20, 760), ("Play Again", None, None)):
        g = T.Page(b, "portrait"); g.start(); g.p.evaluate(CLEAR); g.p.evaluate(END); seen = 0
        if x is None: x, y = 195, 640
        for i in range(30):
            if name == "Play Again" and g.state() == "over": x, y = middle(g, "#goPlayAgain")
            g.p.touchscreen.tap(x, y); g.p.wait_for_timeout(110); s = g.state(); seen += s == "over"
            if seen and s != "over": break
        ok("mashing on the %s does not skip the results" % name, seen > 5 and g.state() == "over", "%d %s" % (seen, g.state()))
        g.p.wait_for_timeout(700); g.p.touchscreen.tap(x, y); g.p.wait_for_timeout(150); ok("one calm tap on the %s plays again" % name, g.state() == "play", g.state()); g.ctx.close()


def keyboard(b):
    g = T.Page(b, "desktop"); hidden = g.p.evaluate("(()=>{var b=document.getElementById('pauseBtn');b.focus();return document.activeElement!==b})()")
    ok("hidden HUD buttons cannot take the focus", hidden)
    g.start(); g.p.evaluate(CLEAR); g.p.evaluate("document.querySelector('.gx-back').focus()"); g.p.wait_for_timeout(100)
    ok("moving the focus out of the game pauses it", g.state() == "paused", g.state())
    seen = set()
    for i in range(9): g.p.keyboard.press("Tab"); seen.add(g.p.evaluate("!!document.activeElement.closest('#pausePanel')"))
    g.p.keyboard.press("Shift+Tab"); seen.add(g.p.evaluate("!!document.activeElement.closest('#pausePanel')"))
    ok("Tab stays inside the pause panel", seen == {True}, str(seen))
    ok("the pause panel is a modal dialog", g.p.get_attribute("#pausePanel", "aria-modal") == "true")
    g.p.keyboard.press("p"); g.p.wait_for_timeout(700); g.p.keyboard.down("Space"); g.wait("PipDash.state()==='play'"); g.p.wait_for_timeout(120)
    ok("a jump held through the countdown happens at go", g.p.evaluate("!PipDash.run().grounded")); g.p.keyboard.up("Space")
    g.p.evaluate("PipDash.run().bonus=400;localStorage.setItem('cartofia_pip_dash_best','9000')"); g.p.wait_for_timeout(900); g.p.evaluate(DIE % 160); g.wait("PipDash.state()==='over'")
    ok("a better score from another tab is not called beaten", "9,000" in g.p.inner_text("#goBest") and "New best" not in g.p.inner_text("#goHeading"), g.p.inner_text("#goHeading") + " / " + g.p.inner_text("#goBest"))
    ok("the results are a labelled dialog", g.p.get_attribute("#gameOverOverlay", "role") == "dialog" and "score" in (g.p.evaluate("(()=>{var o=document.getElementById('gameOverOverlay');return (o.getAttribute('aria-labelledby')+' '+o.getAttribute('aria-describedby')).split(' ').map(i=>document.getElementById(i)?.textContent||'?').join(' ')})()")).lower())
    g.ctx.close()


def small(b):
    for size, score in (("tiny", 45678), ("tiny", 999999), ("small", 999999)):
        g = T.Page(b, size, best=888888); g.start(); g.p.evaluate(CLEAR + ";(()=>{var r=PipDash.run();r.bonus=%d;r.magnet=8;r.shield=15;r.streak=60;r.mult=4})()" % (score - 5)); g.p.wait_for_timeout(250)
        r = g.p.evaluate("""(()=>{var W=innerWidth,q=s=>document.querySelector(s).getBoundingClientRect(),m=q('#hudScore'),c=q('#hudChip'),h=q('#hudHearts'),b=q('#muteBtn'),p=q('#pauseBtn'),k=q('#pwShield');
          return {right:Math.max(p.right,k.right)-W, left:Math.min(c.left,h.left), a:m.left-Math.max(h.right, m.bottom>c.top?c.right:0), b:b.left-m.right}})()""")
        ok("the HUD fits %d at %s" % (score, T.SIZES[size][:2]), r["right"] <= -4 and r["left"] >= 0 and r["a"] >= 0 and r["b"] >= 0, str({k: round(v, 1) for k, v in r.items()})); g.ctx.close()
    for size in ("tinywide", "lowwide"):
        g = T.Page(b, size); bot = lambda s: g.p.evaluate("innerHeight-document.querySelector('%s').getBoundingClientRect().bottom" % s)
        ok("Start is on screen at %s" % (T.SIZES[size][:2],), bot("#preGameStart") >= 0, str(bot("#preGameStart")))
        g.start(); g.p.evaluate(CLEAR); g.p.evaluate(DIE % 160); g.wait("PipDash.state()==='over'"); g.p.wait_for_timeout(500)
        ok("Play Again is on screen at %s" % (T.SIZES[size][:2],), bot("#goPlayAgain") >= 0, str(bot("#goPlayAgain"))); g.ctx.close()
    g = T.Page(b, "portrait"); g.start(); g.p.evaluate(CLEAR); g.p.set_viewport_size({"width": 390, "height": 788}); g.p.wait_for_timeout(200)
    ok("a moving address bar does not pause the run", g.state() == "play", g.state()); g.ctx.close()


with sync_playwright() as p:
    br = p.chromium.launch(args=["--autoplay-policy=user-gesture-required"])
    for f in (second_finger, leaving, mashing, keyboard, small):
        print(f.__name__)
        try: f(br)
        except Exception as e: ok(f.__name__ + " ran to the end", False, str(e).splitlines()[0][:200])
    br.close()
print("%d BAD: %s" % (len(bad), "; ".join(bad)) if bad else "all good")
sys.exit(1 if bad else 0)
