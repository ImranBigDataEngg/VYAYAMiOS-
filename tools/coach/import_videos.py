"""Convert real or AI-generated coach clips into VYAYAM guide assets.

Each source file must be named after a catalog id (goblet.mp4, tree.mov, ...).
Output matches the players' contract (see tests/guide_checks.py): 640x440, 30 fps,
exactly 6.000 s, no audio. Writes guides/<id>.webm (watch guide), guides/<id>.webp
(poster) and tv/<id>.mp4 (H.264 for start exercise, rep timer, yoga demo and TV).

    python tools/coach/import_videos.py SOURCE_DIR [--start goblet=0.4 ...] [--only id ...]

Phase alignment: --keys id=t0,t1,t2,t3 gives four source times (seconds): the
set-up position, the moment the main phase starts, the moment the return starts,
and the end of the rep. Each stretch is retimed so they land exactly on the
app's cue times (0, 0.8, 3.25, 6 s; carry 0.7/3.2; curlhold 1.3/4.6). Without
--keys, --start skips lead-in, short clips are slowed and long ones trimmed.
The whole frame is kept and fitted inside 640x440 on the player's background. Writes tools/coach/sources.json
recording where each video came from, so licences stay traceable.
"""
import argparse, hashlib, json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "app/src/main/assets/guides"
TV = ROOT / "app/src/main/assets/tv"
LEDGER = pathlib.Path(__file__).with_name("sources.json")
EXTS = (".mp4", ".mov", ".webm", ".mkv")
W, H, FPS, SECS = 640, 440, 30, 6.0
BG = "0xe6ebe1"  # #filmVideo background in style.css
CUES = {"carry": (0.7, 3.2), "curlhold": (1.3, 4.6)}
FIT = f"scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color={BG},setsar=1"


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "default=nw=1:nk=1", str(path)], capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


def catalog_ids():
    js = "const fs=require('fs'),vm=require('vm');const c=vm.createContext({});" \
         "vm.runInContext(fs.readFileSync(process.argv[1],'utf8').replace(/\\nif \\(typeof module[\\s\\S]*$/,'')+';this.V=V;',c);" \
         "console.log(JSON.stringify(c.V.catalog.map(m=>m.id)))"
    r = subprocess.run(["node", "-e", js, str(ROOT / "app/src/main/assets/core.js")],
                       capture_output=True, text=True, check=True)
    return set(json.loads(r.stdout))


def keyed_filter(gid, keys, length):
    t = [float(x) for x in keys.split(",")]
    if len(t) != 4 or not (0 <= t[0] < t[1] < t[2] < t[3] <= length + 0.01):
        raise SystemExit(f"{gid}: --keys needs 4 increasing times within the clip ({length:.2f} s)")
    a, b = CUES.get(gid, (0.8, 3.25))
    targets = (a, b - a, SECS - b)
    parts, labels = [], []
    for n, (lo, hi, out) in enumerate(zip(t, t[1:], targets)):
        parts.append(f"[0:v]trim=start={lo}:end={hi},setpts=(PTS-STARTPTS)*{out / (hi - lo):.6f}[s{n}]")
        labels.append(f"[s{n}]")
    return ";".join(parts) + f";{''.join(labels)}concat=n=3:v=1:a=0,fps={FPS},tpad=stop_mode=clone:stop_duration=0.3,{FIT}[v]"


def convert(src, gid, start, keys=None):
    webm, webp = OUT / f"{gid}.webm", OUT / f"{gid}.webp"
    if keys:
        graph = ["-filter_complex", keyed_filter(gid, keys, probe(src)), "-map", "[v]"]
        start = 0.0
    else:
        usable = probe(src) - start
        if usable <= 1:
            raise SystemExit(f"{src.name}: less than 1 s of video after --start {start}")
        stretch = max(1.0, SECS / usable)  # slow down short clips, never speed up
        graph = ["-vf", f"setpts={stretch:.6f}*(PTS-STARTPTS),fps={FPS},{FIT}"]
    common = ["ffmpeg", "-v", "error", "-y", "-ss", f"{start}", "-i", str(src), "-an", *graph,
              "-t", f"{SECS}", "-frames:v", str(int(SECS * FPS))]
    # Watch guide player (VP8 WebM).
    subprocess.run([*common, "-c:v", "libvpx", "-b:v", "900k", "-crf", "10", "-deadline", "good",
                    "-auto-alt-ref", "0", str(webm)], check=True)
    # Start exercise, rep timer, yoga demo and TV receiver (H.264 MP4), same frames.
    mp4 = TV / f"{gid}.mp4"
    subprocess.run([*common, "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-pix_fmt", "yuv420p", "-crf", "21",
                    "-preset", "slow", "-movflags", "+faststart", str(mp4)], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "1.6", "-i", str(webm), "-frames:v", "1",
                    "-c:v", "libwebp", "-quality", "82", str(webp)], check=True)
    for out in (webm, mp4):
        got = probe(out)
        if abs(got - SECS) > 0.05:
            raise SystemExit(f"{out.name}: produced {got:.3f}s, expected {SECS}s")
    return hashlib.sha256(src.read_bytes()).hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("source", type=pathlib.Path)
    ap.add_argument("--start", nargs="*", default=[], help="id=seconds to skip at the start")
    ap.add_argument("--keys", nargs="*", default=[], help="id=t0,t1,t2,t3 phase times in the source")
    ap.add_argument("--only", nargs="*", default=None)
    ap.add_argument("--origin", default="AI-generated original coach (record model and prompt here)")
    a = ap.parse_args()
    starts = {k: float(v) for k, v in (s.split("=", 1) for s in a.start)}
    keys = dict(s.split("=", 1) for s in a.keys)
    ids = catalog_ids()
    files = sorted(p for p in a.source.iterdir() if p.suffix.lower() in EXTS)
    ledger = json.loads(LEDGER.read_text()) if LEDGER.exists() else {}
    done = 0
    for src in files:
        gid = src.stem
        if gid not in ids:
            print(f"skip {src.name}: not a catalog id", file=sys.stderr)
            continue
        if a.only and gid not in a.only:
            continue
        digest = convert(src, gid, starts.get(gid, 0.0), keys.get(gid))
        ledger[gid] = {"file": src.name, "sha256": digest, "origin": a.origin}
        if gid in keys:
            ledger[gid]["phase_keys"] = keys[gid]
        done += 1
        print(f"ok {gid}")
    LEDGER.write_text(json.dumps(dict(sorted(ledger.items())), indent=2) + "\n")
    missing = sorted(ids - set(ledger))
    print(f"converted {done}; coach videos for {len(ledger)}/{len(ids)} guides"
          + (f"; still 3D: {', '.join(missing)}" if missing else ""))


if __name__ == "__main__":
    main()
