"""Plays Pip Dash in a real browser with real keys, clicks and taps.

    python3 -m http.server 8123 --bind 127.0.0.1      (from the site root)
    python3 arcade/pip-dash/dev/browser.test.py [--shots DIR]

The API is answered by the test itself, so no server and no network is needed.
"""
import json, os, re, sys, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("PIP_BASE", "http://127.0.0.1:8123")
URL = BASE + "/arcade/pip-dash/"
SHOTS = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None
SIZES = {"desktop": (1440, 900, False), "portrait": (390, 844, True), "small": (360, 640, True), "landscape": (844, 390, True)}
HERE = os.path.dirname(os.path.abspath(__file__))
BOT = open(os.path.join(HERE, "bot.js")).read()
count = 0


def ok(name, cond, info=""):
    global count
    if not cond:
        raise AssertionError(f"{name} {info}")
    count += 1
    print(f"  ok  {name} {info}")


class Page:
    def __init__(self, browser, size, api="guest", date=None, reduced=False, best=None, seen=True, throttle=False):
        w, h, touch = SIZES[size]
        self.touch, self.size, self.posts, self.errors, self.api = touch, size, [], [], api
        self.ctx = browser.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch,
                                       device_scale_factor=2 if touch else 1, reduced_motion="reduce" if reduced else "no-preference",
                                       service_workers="block")
        self.p = p = self.ctx.new_page()
        p.on("pageerror", lambda e: self.errors.append("page: " + str(e)))
        p.on("console", lambda m: self.errors.append("console: " + m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
        p.on("response", lambda r: self.errors.append(f"{r.status} {r.url}") if r.status >= 400 and "/api/" not in r.url else None)
        p.route("**/fonts.g*/**", lambda r: r.abort())
        p.route("**/manifest.webmanifest", lambda r: r.fulfill(status=200, content_type="application/json", body="{}"))
        p.route("**/favicon.ico*", lambda r: r.fulfill(status=200, body=""))
        p.route("**/api/**", self.answer)
        init = ""
        if date:
            init += "(function(){var R=Date,o=new R('%s').getTime()-R.now();function D(){var a=arguments;return new.target?(a.length?new R(...a):new R(R.now()+o)):new R(R.now()+o).toString()}D.prototype=R.prototype;D.now=function(){return R.now()+o};D.parse=R.parse;D.UTC=R.UTC;window.Date=D})();" % date
        if seen: init += "try{localStorage.setItem('cartofia_pip_dash_seen','1')}catch(e){}"
        if best is not None: init += "try{if(!localStorage.getItem('cartofia_pip_dash_best'))localStorage.setItem('cartofia_pip_dash_best','%d')}catch(e){}" % best
        if init: p.add_init_script(init)
        p.goto(URL); p.wait_for_function("window.PipDash"); p.wait_for_timeout(250)

    def answer(self, r):
        u, m = r.request.url, r.request.method
        js = lambda s, b: r.fulfill(status=s, content_type="application/json", body=json.dumps(b))
        if u.endswith("/result") and m == "POST":
            self.posts.append((u, json.loads(r.request.post_data)))
            if self.api == "down": return r.abort()
            if self.api == "guest": return js(401, {"error": "Authentication required"})
            return js(200, {"stats": {}, "new_achievements": []})
        if self.api == "down": return r.abort()
        signed = self.api == "user"
        if u.endswith("/api/auth/me"): return js(200, {"authenticated": signed, "user": {"username": "tester"}} if signed else {"authenticated": False})
        if u.endswith("/stats/me"): return js(200, {"best_score": 4321, "games_played": 3}) if signed else js(401, {})
        return js(200, {})

    def state(self): return self.p.evaluate("PipDash.state()")
    def run(self, k): return self.p.evaluate("PipDash.run().%s" % k)
    def wait(self, js, t=20000): self.p.wait_for_function(js, timeout=t)
    def shot(self, name):
        if SHOTS: self.p.screenshot(path=os.path.join(SHOTS, f"{self.size}-{name}.png"))

    def start(self):
        (self.p.tap if self.touch else self.p.click)("#preGameStart"); self.wait("PipDash.state()==='play'")

    # one press on the stage, held for some milliseconds, with the real input device
    def down(self, how="auto"):
        w, h, _ = SIZES[self.size]; x, y = w * 0.6, h * 0.7
        how = ("touch" if self.touch else "Space") if how == "auto" else how; self.how = how
        if how == "touch":
            self.cdp = getattr(self, "cdp", None) or self.ctx.new_cdp_session(self.p)
            self.cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        elif how == "mouse": self.p.mouse.move(x, y); self.p.mouse.down()
        else: self.p.keyboard.down(how)
    def up(self):
        if self.how == "touch": self.cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        elif self.how == "mouse": self.p.mouse.up()
        else: self.p.keyboard.up(self.how)
    def press(self, ms, how="auto"): self.down(how); self.p.wait_for_timeout(ms); self.up()

    def clear_road(self):
        self.p.evaluate("(()=>{var r=PipDash.run();r.haz=[];r.gaps=[];r.plats=[];r.bits=[];r.items=[];r.nextX=1e9;r.z.to=1e9})()")
    def peak(self, act):
        self.p.evaluate("(()=>{var r=PipDash.run();window.__j=r.jumps;window.__m=0;clearInterval(window.__t);window.__t=setInterval(()=>{window.__m=Math.max(window.__m,r.y)},4)})()")
        act(); self.wait("PipDash.run().grounded&&PipDash.run().airT>0.15", 4000)
        return self.p.evaluate("[Math.round(window.__m), PipDash.run().jumps-window.__j]")
    def no_scroll(self):
        return self.p.evaluate("[scrollY,scrollX,document.documentElement.scrollHeight<=innerHeight,document.documentElement.scrollWidth<=innerWidth,visualViewport.scale]") == [0, 0, True, True, 1]
    def close(self):
        ok(f"{self.size}: no script or console errors", not self.errors, str(self.errors[:3]) if self.errors else "")
        self.ctx.close()


def basics(b, size):
    print(size)
    g = Page(b, size, best=50)
    g.shot("1-start"); g.start(); ok(f"{size}: start button starts a run", g.state() == "play")
    g.p.wait_for_timeout(500); g.clear_road()
    for how in (["touch"] if g.touch else ["Space", "ArrowUp", "KeyW", "mouse"]):
        tap, held = g.peak(lambda: g.press(20, how)), g.peak(lambda: g.press(420, how))
        ok(f"{size}/{how}: a tap hops, a hold jumps higher, one jump each", 55 < tap[0] < held[0] - 30 and tap[1] == held[1] == 1, str((tap, held)))
        def dbl():
            g.press(110, how); g.p.wait_for_timeout(90); g.press(110, how); g.press(40, how); g.press(40, how)
        two = g.peak(dbl); ok(f"{size}/{how}: double jump, and only one", two[1] == 2 and two[0] > tap[0] + 20, str(two))
    ok(f"{size}: tapping and holding never scrolls, zooms or selects", g.no_scroll() and g.p.evaluate("String(getSelection())") == "")
    # the display fits, even with a six-figure score and both power-ups
    g.p.evaluate("(()=>{var r=PipDash.run();r.bonus=234567;r.magnet=8;r.shield=15})()"); g.p.wait_for_timeout(120)
    fit = g.p.evaluate("""(()=>{var W=innerWidth,q=s=>document.querySelector(s).getBoundingClientRect(),a=q('.pd-left'),b=q('.pd-score'),c=q('.pd-btns');
      var all=[...document.querySelectorAll('.pd-hearts,.pd-chip,.pd-score,.pd-sub,.pd-btn,.pd-power')].map(e=>e.getBoundingClientRect());
      return all.every(r=>r.left>=0&&r.right<=W)&&q('.pd-chip').right<=b.left+1&&q('.pd-hearts').right<=b.left+1&&b.right<=c.left+1})()""")
    g.shot("4-display"); ok(f"{size}: the display fits with a six-figure score and both power-ups", fit)
    g.p.evaluate("(()=>{var r=PipDash.run();r.bonus=0;r.magnet=r.shield=0})()")
    # pause: key or button
    j = g.run("jumps")
    if g.touch: g.p.tap("#pauseBtn")
    else: g.p.keyboard.press("p")
    ok(f"{size}: pauses", g.state() == "paused"); t0 = g.run("time"); g.p.wait_for_timeout(500); ok(f"{size}: time stands still while paused", g.run("time") == t0)
    g.shot("5-paused")
    (g.p.tap if g.touch else g.p.click)("#resumeBtn"); ok(f"{size}: counts down before going on", g.state() == "count"); g.p.wait_for_timeout(250); g.shot("6-countdown")
    g.wait("PipDash.state()==='play'"); ok(f"{size}: pause button and Resume do not make Pip jump", g.run("jumps") == j)
    if not g.touch: g.p.keyboard.press("Escape"); ok("desktop: Escape pauses too", g.state() == "paused"); g.p.keyboard.press("Escape"); g.wait("PipDash.state()==='play'")
    # sound
    (g.p.tap if g.touch else g.p.click)("#muteBtn"); m = g.p.evaluate("[PipAudio.muted(),localStorage.getItem('cartofia_pip_dash_muted'),document.getElementById('muteBtn').getAttribute('aria-pressed'),PipAudio.state()]")
    ok(f"{size}: mute works and is remembered; sound had started from the tap", m == [True, "1", "true", "running"], str(m)); ok(f"{size}: the mute button does not make Pip jump", g.run("jumps") == j)
    # tab hidden / screen turned
    g.p.evaluate("window.dispatchEvent(new Event('blur'))"); ok(f"{size}: looking away pauses", g.state() == "paused"); g.p.evaluate("document.getElementById('resumeBtn').click()"); g.wait("PipDash.state()==='play'")
    if g.touch:
        w, h, _ = SIZES[size]; s = g.run("score"); g.p.set_viewport_size({"width": h, "height": w}); g.p.wait_for_timeout(500)
        ok(f"{size}: turning the phone pauses and keeps the run", g.state() == "paused" and g.run("score") >= s and not g.run("over")); g.shot("7-turned")
        g.p.set_viewport_size({"width": w, "height": h}); g.p.wait_for_timeout(400); g.p.tap("#resumeBtn"); g.wait("PipDash.state()==='play'")
    # three bumps
    g.p.evaluate("(()=>{var r=PipDash.run();for(var i=1;i<4;i++)r.addHaz('bucket',r.x+400*i+(i-1)*500)})()")
    g.wait("PipDash.run().hearts===2"); g.p.wait_for_timeout(120); g.shot("8-bump"); g.wait("PipDash.state()==='over'"); r = g.p.evaluate("PipDash.run().result()")
    ok(f"{size}: three bumps end the run", g.run("hits") == 3); g.p.wait_for_timeout(450); g.shot("9-over")
    ok(f"{size}: exactly one result sent", len(g.posts) == 1, str(len(g.posts))); u, d = g.posts[0]
    ok(f"{size}: result body is right", u.endswith("/api/arcade/games/pip-dash/result") and d == {"result": "loss", "score": r["score"], "duration_seconds": round(r["seconds"]),
       "extra": {"distance": r["distance"], "zone": r["zone"], "crumbs": r["crumbs"], "best_streak": r["best_streak"]}}, json.dumps(d))
    ok(f"{size}: results card shows the run", g.p.inner_text("#goScore").replace(",", "") == str(r["score"]) and "New best" in g.p.inner_text("#goHeading"))
    ok(f"{size}: best is kept for guests", g.p.evaluate("Number(localStorage.getItem('cartofia_pip_dash_best'))") == r["score"])
    g.p.wait_for_timeout(300)
    if g.touch: g.p.tap("#goPlayAgain")
    else: g.p.keyboard.press("Space")
    g.wait("PipDash.state()==='play'"); ok(f"{size}: play again gives a fresh run", g.run("hearts") == 3 and g.run("score") < 30 and len(g.posts) == 1)
    g.close()


def guard(b):
    print("restart guard")
    g = Page(b, "desktop"); g.start(); g.p.evaluate("(()=>{var r=PipDash.run();r.hearts=1;r.addHaz('bucket',r.x+260)})()"); g.wait("PipDash.state()==='over'")
    g.p.keyboard.press("Space"); g.p.wait_for_timeout(80); ok("a jump pressed too late does not skip the results", g.state() == "over")
    g.p.wait_for_timeout(650); g.p.mouse.click(60, 500); g.wait("PipDash.state()==='play'"); ok("a click beside the card plays again", True); g.close()


def servers(b):
    print("server answers")
    for api in ("guest", "down", "user"):
        g = Page(b, "portrait", api=api, best=77); g.p.wait_for_timeout(300)
        want = "4,321" if api == "user" else "77"; ok(f"{api}: best shown is {want}", g.p.text_content("#hudBest") == want, g.p.text_content("#hudBest"))
        g.start(); g.p.evaluate("(()=>{var r=PipDash.run();r.hearts=1;r.addHaz('bucket',r.x+260)})()"); g.wait("PipDash.state()==='over'"); g.p.wait_for_timeout(700)
        ok(f"{api}: one result tried, nothing shown to the player, can play on", len(g.posts) == 1 and "rror" not in g.p.inner_text("body")); g.p.tap("#goPlayAgain"); g.wait("PipDash.state()==='play'")
        g.ctx.close() if api == "down" else g.close()


def looks(b):
    print("season and motion")
    for date, want in (("2026-12-01T09:00:00", True), ("2026-12-31T22:00:00", True), ("2026-11-30T12:00:00", False), ("2027-01-02T12:00:00", False)):
        g = Page(b, "landscape", date=date); g.start(); g.p.wait_for_timeout(700); g.shot("season-" + date[5:10])
        c = g.p.evaluate("(()=>{var c=document.getElementById('game').getContext('2d'),h=document.getElementById('game').height,n=0;for(var i=0;i<30;i++){var d=c.getImageData(20+i*50,Math.round(h*0.80)+9,1,1).data;if(d[0]>225&&d[1]>225&&d[2]>225)n++}return n})()")
        ok(f"{date[:10]}: snow on the ground is {'on' if want else 'off'}", (c > 20) == want, f"{c}/30 white samples"); g.close()
    g = Page(b, "desktop", date="2026-12-10T12:00:00"); g.p.evaluate("document.documentElement.setAttribute('data-season','none')"); g.ctx.close()
    g = Page(b, "desktop", reduced=True); g.start(); ok("reduced motion is noticed", g.p.evaluate("PipDash.art.calm()"))
    g.p.evaluate("(()=>{var r=PipDash.run();r.haz=[];r.gaps=[];r.nextX=1e9;r.addHaz('bucket',r.x+300)})()"); g.wait("PipDash.run().hearts===2"); g.p.wait_for_timeout(60); g.shot("reduced-bump"); g.close()


def real_run(b, size, seconds):
    """A proper run from the start: the planner says when, Playwright's own key or finger does it."""
    print(f"real run, {size}")
    g = Page(b, size, best=100, seen=False)
    g.p.evaluate("(src)=>{var module={exports:{}},require=()=>PipDashEngine;new Function('module','require',src)(module,require);window.Bot=module.exports}", BOT)
    g.start(); t0 = time.time(); n = 0
    plan_js = """()=>{var T=performance.now(),r=PipDash.run();if(PipDash.state()!=='play')return{s:PipDash.state()};if(r.mode!=='run'||!r.grounded)return{w:25};
      var f=Bot.fork(r),h=Bot.coast(f,120);if(h<0||h>105)return{w:h<0?60:20};var w=Bot.window(r,h);if(!w)return{w:20,none:1};
      return{tick:r.tick+w.d,hold:w.hold,second:w.second,now:r.tick,ms:performance.now()-T}}"""
    while time.time() - t0 < seconds:
        q = g.p.evaluate(plan_js)
        if "s" in q: break
        if "w" in q: g.p.wait_for_timeout(q["w"]); continue
        left = (q["tick"] - q["now"]) / 120 * 1000 - q["ms"] - 14
        if left > 0: g.p.wait_for_timeout(left)
        g.down(); g.p.wait_for_timeout(max(10, min(q["hold"], q["second"] or 999) / 120 * 1000 - 25)); g.up(); n += 1
        if q["second"]:
            g.p.wait_for_timeout(15); g.down(); g.p.wait_for_timeout(260); g.up()
        g.p.wait_for_timeout(30)
        if n in (4, 12, 25): g.shot(f"play-{n}")
    r = g.p.evaluate("(()=>{var r=PipDash.run();return{t:Math.round(r.time),wall:0,m:r.metres,score:r.score,hits:r.hits,jumps:r.jumps,best:r.best,zone:r.maxZone}})()")
    ok(f"{size}: played {round(time.time() - t0)} s with {n} real presses", r["m"] > 150, json.dumps(r)); g.close(); return r


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--autoplay-policy=user-gesture-required"])
        if SHOTS: os.makedirs(SHOTS, exist_ok=True)
        only = [a for a in sys.argv[1:] if a in ("basics", "guard", "servers", "looks", "real")]
        if not only or "basics" in only:
            for s in SIZES: basics(b, s)
        if not only or "guard" in only: guard(b)
        if not only or "servers" in only: servers(b)
        if not only or "looks" in only: looks(b)
        if not only or "real" in only:
            for s, t in (("desktop", 75), ("portrait", 60), ("landscape", 45)): real_run(b, s, t)
        b.close()
    print(f"{count} checks passed")


if __name__ == "__main__": main()
