"""Cross-browser checks for TV / laptop / tablet casting.

Runs the real TvReceiver.java outside Android (tests/tv has stand-ins for the few
Android classes it uses) and drives the receiver pages in every Playwright engine
that is installed: Chromium (Chrome, Edge, Silk, most smart TVs), Firefox and
WebKit (Safari, iPad). Set TV_BROWSERS=chromium,firefox,webkit to choose.

    python tests/tv_checks.py
"""
import json, os, pathlib, re, shutil, subprocess, sys, tempfile, urllib.request
from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSETS = ROOT / "app/src/main/assets"
BUILD = pathlib.Path(tempfile.mkdtemp(prefix="vyayam-tv-"))


def compile_harness():
    sources = [str(p) for p in (ROOT / "tests/tv").rglob("*.java")]
    sources.append(str(ROOT / "app/src/main/java/app/vyayam/training/TvReceiver.java"))
    subprocess.run(["javac", "-nowarn", "-d", str(BUILD), *sources], check=True, stderr=subprocess.DEVNULL)


class Phone:
    """The phone side: the real TvReceiver, controlled like MainActivity does."""
    def __init__(self):
        self.p = subprocess.Popen(["java", "-cp", str(BUILD), "app.vyayam.training.TvHarness", str(ASSETS)],
                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        self.pair = self._read("PAIR ")
        self.view = self._read("VIEW ")

    def _read(self, tag):
        while True:
            line = self.p.stdout.readline()
            if not line:
                raise RuntimeError("receiver exited")
            if line.startswith(tag):
                return line[len(tag):].strip()

    def cmd(self, line, reply):
        self.p.stdin.write(line + "\n"); self.p.stdin.flush()
        return self._read(reply)

    def state(self, **kw):
        q = "&".join(f"{k}={urllib.request.quote(str(v))}" for k, v in kw.items())
        self.cmd("state " + q, "STATE ")

    def stop(self):
        try:
            self.p.stdin.write("quit\n"); self.p.stdin.flush()
        except Exception:
            pass
        self.p.wait(timeout=10)


def http(url, method="GET", headers=None):
    req = urllib.request.Request(url, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def check_http(phone):
    view, origin = phone.view, phone.pair.rstrip("/")
    s, h, b = http(view + "goblet.mp4", headers={"Range": "bytes=0-1"})
    assert s == 206 and len(b) == 2 and h["Content-Range"].startswith("bytes 0-1/"), (s, h)
    size = int(h["Content-Range"].split("/")[1])
    s, h, b = http(view + "goblet.mp4", headers={"Range": "bytes=-100"})  # suffix range (Safari)
    assert s == 206 and len(b) == 100 and h["Content-Range"] == f"bytes {size-100}-{size-1}/{size}", (s, h)
    s, h, b = http(view + "goblet.mp4", headers={"Range": f"bytes={size}-"})
    assert s == 416, s
    s, h, b = http(view + "goblet.mp4", method="HEAD")
    assert s == 200 and b == b"" and int(h["Content-Length"]) == size and h["Accept-Ranges"] == "bytes"
    s, h, b = http(view + "goblet.webm", headers={"Range": "bytes=0-"})
    assert s == 206 and h["Content-Type"] == "video/webm" and b[:4] == b"\x1aE\xdf\xa3", s
    s, h, _ = http(view)
    assert s == 200 and "Content-Security-Policy" in h and h["X-Content-Type-Options"] == "nosniff"
    for bad in [view + "../qr/pair.html", view + "..%2Fqr%2Fpair.html", origin + "/tv/goblet.mp4",
                origin + "/guides/goblet.webm", view + "release.json", view + "nope.mp4"]:
        assert http(bad)[0] == 404, bad
    assert http(origin + "/old0session0000/state")[0] == 410
    assert http(view, method="POST")[0] == 405
    print("PASS http: ranges, suffix ranges, HEAD, WebM, headers, path isolation")


def es5_syntax():
    """Receiver pages must parse as ES5 for older TV, Silk and Safari browsers."""
    tmp = pathlib.Path(tempfile.mkdtemp())
    files = []
    for page in ["tv/view.html", "qr/pair.html"]:
        for i, script in enumerate(re.findall(r"<script>(.*?)</script>", (ASSETS / page).read_text(), re.S)):
            f = tmp / f"{page.replace('/', '_')}_{i}.js"; f.write_text(script); files.append(f)
    files.append(ASSETS / "qr/qrcode.js")
    npx = shutil.which("npx")
    if not npx:
        print("SKIP es5: npx not found"); return
    for f in files:
        r = subprocess.run([npx, "--yes", "acorn@8.15.0", "--ecma5", "--silent", str(f)], capture_output=True, text=True)
        assert r.returncode == 0, f"{f.name} is not ES5: {r.stderr[:300]}"
    print("PASS es5: receiver and pairing scripts parse as ES5")


def browser_flow(pw, name):
    engine = getattr(pw, name)
    kw = {}
    if name == "chromium" and os.environ.get("CHROMIUM"):
        kw["executable_path"] = os.environ["CHROMIUM"]
    browser = engine.launch(**kw)
    phone = Phone()
    # bypass_csp only lets the test harness evaluate helpers; the page itself runs under its CSP.
    page = browser.new_context(viewport={"width": 1280, "height": 720}, bypass_csp=True).new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(m.text))
    try:
        # 1. Pairing page shows a QR code, then follows the phone's approval.
        page.goto(phone.pair)
        expect(page.locator("#code img")).to_be_visible()
        ticket = re.search(r"var ticket = '([0-9a-f-]{36})'", page.content()).group(1)
        assert phone.cmd("approve " + ticket, "APPROVED ") == "true"
        page.wait_for_url(re.compile(re.escape(phone.view) + "$"), timeout=8000)
        expect(page.locator("#idle")).to_be_visible()

        # 2. Exercise starts on the phone: guide, label and clock follow.
        phone.state(guide="goblet", label="Set 1 · Lower", clock="12", playing="true", rate="1.5")
        expect(page.locator("#label")).to_have_text("Set 1 · Lower")
        expect(page.locator("#clock")).to_have_text("12")
        expect(page.locator("#idle")).to_be_hidden()
        played = False
        for _ in range(40):
            info = page.evaluate("({t: video.currentTime, p: video.paused, r: video.playbackRate, e: video.error && video.error.code, s: video.currentSrc})")
            if info["t"] > 0.3 and not info["p"]:
                played = True; break
            page.wait_for_timeout(250)
        src = info["s"].rsplit(".", 1)[-1]
        if name == "webkit" and not played:
            # Linux WebKit builds may lack H.264/VP8 decoders; real Safari plays H.264 natively.
            print(f"NOTE {name}: no video decoder in this build (src {src}); timer sync verified")
        else:
            assert played, f"{name}: guide did not play ({info})"
            assert abs(info["r"] - 1.5) < 0.01, info

        # A second viewer (say a laptop next to the TV) with the CSP fully enforced.
        strict = browser.new_page()
        strict.on("pageerror", lambda e: errors.append("strict: " + str(e)))
        strict.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append("strict: " + m.text))
        strict.goto(phone.view)
        expect(strict.locator("#label")).to_have_text("Set 1 · Lower")
        expect(strict.locator("#clock")).to_have_text("12")
        strict.close()

        # 3. Rest / pause on the phone pauses the TV.
        phone.state(guide="goblet", label="Rest", clock="10", playing="false", rate="1")
        expect(page.locator("#label")).to_have_text("Rest")
        page.wait_for_function("video.paused", timeout=4000)

        # 4. Phone briefly unreachable: page says so, then recovers by itself.
        if name == "chromium":
            page.route("**/state*", lambda r: r.abort())
            expect(page.locator("#status")).to_contain_text("Reconnecting", timeout=8000)
            page.unroute("**/state*")
            phone.state(guide="goblet", label="Set 2 · Stand", clock="9", playing="true", rate="1")
            expect(page.locator("#label")).to_have_text("Set 2 · Stand", timeout=8000)
            expect(page.locator("#status")).to_have_text("")

            # 5. A browser without H.264 falls back to WebM.
            page.route("**/*.mp4", lambda r: r.abort())
            phone.state(guide="squat", label="Squat", clock="20", playing="true", rate="1")
            page.wait_for_function("video.currentSrc.indexOf('squat.webm') > 0", timeout=8000)
            page.wait_for_function("video.currentTime > 0.3 && !video.paused", timeout=8000)
            page.unroute("**/*.mp4")

        # 6. Sharing restarted on the phone (new session): the page returns to pairing.
        phone.stop()
        phone = Phone()
        page.wait_for_url(re.compile(re.escape(phone.pair) + r"(\?t=\d+)?$"), timeout=15000)
        expect(page.locator("#code img")).to_be_visible()

        assert not errors, f"{name} page errors: {errors}"
        print(f"PASS {name}: pair, follow timer, play guide ({'video ' + src if played else 'no decoder'}), pause, "
              + ("reconnect, WebM fallback, " if name == "chromium" else "") + "session restart")
    finally:
        phone.stop()
        browser.close()


def main():
    compile_harness()
    phone = Phone()
    try:
        check_http(phone)
    finally:
        phone.stop()
    es5_syntax()
    wanted = os.environ.get("TV_BROWSERS", "chromium,firefox,webkit").split(",")
    ran = []
    with sync_playwright() as pw:
        for name in wanted:
            try:
                browser_flow(pw, name.strip())
                ran.append(name)
            except Exception as e:
                if "Executable doesn't exist" in str(e) and os.environ.get("TV_REQUIRE_ALL") != "1":
                    print(f"SKIP {name}: browser not installed")
                    continue
                raise
    assert ran, "no browser ran"


if __name__ == "__main__":
    main()
