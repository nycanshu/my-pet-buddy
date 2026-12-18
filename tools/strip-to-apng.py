#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow", "numpy", "scipy", "imagequant"]
# ///
"""
Turn a magenta-background sprite strip into a transparent, looping APNG.

    uv run tools/strip-to-apng.py grok-strip.png pets/dog-8-walk.png

Why APNG: manifest.json only exposes `pets/*.png`, and content.js builds the
src as `pets/<id>.png` — an APNG animates natively in an <img> and needs no
manifest or code change. GIF cannot be used: it has 1-bit transparency, so a
pet would render with a hard black matte over the page.

Why magenta: these sprites are drawn with heavy BLACK outlines, so a black
matte is nearly impossible to separate from the artwork (the first conversion
had to exploit a 1-unit difference between (0,0,0) and (0,0,1)). #FF00FF shares
no value with the palette.

Repairs applied, in order:
  1. key the matte to alpha, then despill the magenta fringe off edges
  2. align every frame to ONE ground line so the feet plant instead of float
     (--keep-height skips this for hops and flight, where height IS the motion)
  3. drop frames that barely differ from their neighbour (wasted slots)
  4. weight each frame's duration by how much actually changes, so an
     unevenly-spaced set of drawings still plays at a constant speed

Always read the QC report. It is what tells you whether to ship a generation
or go back to Grok.
"""
import argparse, sys
import numpy as np
from PIL import Image
from scipy.ndimage import label

MAGENTA = np.array([255.0, 0.0, 255.0])


def load_cells(path, key_lo, key_hi):
    im = Image.open(path).convert("RGB")
    a = np.asarray(im).astype(np.float32)
    dist = np.abs(a - MAGENTA).sum(-1)

    alpha = np.clip((dist - key_lo) / max(key_hi - key_lo, 1), 0, 1)
    al3 = alpha[..., None]
    rgb = np.clip(np.where(al3 > 0.02, (a - (1 - al3) * MAGENTA) / np.maximum(al3, 1e-3), 0), 0, 255)

    # Despill: magenta leaves R and B above G on anti-aliased edges. These
    # sprites are greyscale plus warm accents (whose B sits BELOW G), so
    # clamping R and B down toward G removes the fringe and no real colour.
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    fringe = (r + b - 2 * g) > 60
    cap = g + 12
    rgb[..., 0] = np.where(fringe, np.minimum(r, cap), r)
    rgb[..., 2] = np.where(fringe, np.minimum(b, cap), b)

    solid = dist > key_hi
    cols = solid.any(0)
    runs, start = [], None
    for x, v in enumerate(cols):
        if v and start is None:
            start = x
        if not v and start is not None:
            runs.append((start, x - 1))
            start = None
    if start is not None:
        runs.append((start, len(cols) - 1))
    # A detached sliver (a whisker tip, a tail tip, a wing feather) is its own
    # narrow run. Reattach it to the nearest sprite instead of dropping it.
    big = [list(r) for r in runs if r[1] - r[0] > 40]
    for r0, r1 in (r for r in runs if r[1] - r[0] <= 40):
        gap, k = min((max(b[0] - r1, r0 - b[1]), k) for k, b in enumerate(big))
        if gap <= 40:
            big[k] = [min(big[k][0], r0), max(big[k][1], r1)]
        else:
            print(f"  warning: dropped a stray {r1 - r0 + 1}px-wide piece at x={r0} "
                  f"({int(solid[:, r0:r1 + 1].sum())} px), {gap}px from any sprite")
    return rgb, alpha, solid, [tuple(b) for b in big], int(fringe.sum())


def build(rgb, alpha, solid, runs, keep_height=False, align="torso"):
    """Bottom-align on a shared ground line, centre each frame horizontally.

    keep_height keeps each frame's source height instead: a hop's airborne
    frames stay in the air, and a downstroke wing doesn't lift a bird's body.

    align="torso" centres on the upper half of the sprite, which stays put
    while legs move. That fails for flight: raised wings drag the upper half
    around and the body lurches every flap. align="core" registers each frame
    on the pixels most frames share — the body, not the wings."""
    slabs = [solid[:, x0:x1 + 1] for x0, x1 in runs]
    bots = [int(np.where(m.any(1))[0].max()) for m in slabs]
    tops = [int(np.where(m.any(1))[0].min()) for m in slabs]
    hs = [b - t + 1 for b, t in zip(bots, tops)]
    # The soft anti-aliased edge sits just outside the solid rows; copy a margin.
    EDGE = 4
    rows = [(max(t - EDGE, 0), min(b + EDGE, solid.shape[0] - 1)) for t, b in zip(tops, bots)]

    # Place every frame relative to a shared origin: ground line at y=0,
    # torso centre at x=0.
    oys, oxs = [], []
    for m, bot in zip(slabs, bots):
        ys = np.where(m.any(1))[0]
        torso = m.copy()
        torso[(ys.min() + ys.max()) // 2:, :] = False   # legs move, the torso does not
        oys.append(-(max(bots) if keep_height else bot))
        oxs.append(-int(np.where(torso.any(0))[0].mean()))

    def render(oxs):
        # The canvas is sized from where frames actually land, so no pixel is
        # ever placed off-canvas and silently lost.
        pad = 40
        y0 = min(t + oy for (t, _), oy in zip(rows, oys)) - pad
        y1 = max(b + oy for (_, b), oy in zip(rows, oys)) + pad
        x0 = min(ox for ox in oxs) - pad
        x1 = max(m.shape[1] + ox for m, ox in zip(slabs, oxs)) + pad
        frames, masks = [], []
        for (rx0, rx1), m, (t, b), oy, ox in zip(runs, slabs, rows, oys, oxs):
            canvas = np.zeros((y1 - y0, x1 - x0, 4), np.float32)
            ty, tx = t + oy - y0, ox - x0           # copy only the sprite's own rows
            h, w = b - t + 1, m.shape[1]
            canvas[ty:ty + h, tx:tx + w, :3] = rgb[t:b + 1, rx0:rx1 + 1]
            canvas[ty:ty + h, tx:tx + w, 3] = alpha[t:b + 1, rx0:rx1 + 1] * 255
            frames.append(canvas)
            masks.append(canvas[..., 3] > 128)
        return frames, masks

    frames, masks = render(oxs)
    if align == "core":
        for _ in range(3):
            core = np.mean(masks, axis=0) >= 0.6
            for i, m in enumerate(masks):
                scores = [np.logical_and(np.roll(m, d, axis=1), core).sum() for d in range(-30, 31)]
                oxs[i] += int(np.argmax(scores)) - 30
            frames, masks = render(oxs)
    return frames, masks, bots, hs


def shoulder_heights(solid, runs):
    """Body height measured over the middle 50% of each cell, which excludes a
    swinging tail and an outstretched muzzle — those inflate a full bbox."""
    out = []
    for x0, x1 in runs:
        m = solid[:, x0:x1 + 1]
        ys = np.where(m.any(1))[0]
        w = m.shape[1]
        mid = m[:, int(w * 0.30):int(w * 0.70)]
        my = np.where(mid.any(1))[0]
        out.append(int(ys.max() - (my.min() if len(my) else ys.min()) + 1))
    return out


def steps_of(masks):
    out = []
    for i in range(len(masks)):
        j = (i + 1) % len(masks)
        union = np.logical_or(masks[i], masks[j]).sum()
        out.append(float(100 * np.logical_xor(masks[i], masks[j]).sum() / max(union, 1)))
    return out


def paw_report(masks):
    counts, positions = [], []
    for m in masks:
        ys = np.where(m.any(1))[0]
        bot, top = ys.max(), ys.min()
        band = int(bot - 0.14 * (bot - top))
        strip = m.copy()
        strip[:band, :] = False
        lab, n = label(strip)
        p = []
        for k in range(1, n + 1):
            yy, xx = np.where(lab == k)
            if len(xx) >= 50:
                p.append(int(xx.mean()))
        p.sort()
        counts.append(len(p))
        positions.append(p)
    return counts, positions


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("strip")
    ap.add_argument("out", nargs="?", help="output .png (omit for --report-only)")
    ap.add_argument("--cycle-ms", type=int, default=1000, help="total loop length (default 1000)")
    ap.add_argument("--max-size", type=int, default=192, help="longest edge (default 192)")
    ap.add_argument("--min-frame-ms", type=int, default=60)
    ap.add_argument("--dup-threshold", type=float, default=0.25,
                    help="drop a frame whose step is under this FRACTION of the mean "
                         "step (default 0.25). Relative, so a deliberately subtle "
                         "idle keeps its frames while a truly wasted slot is dropped.")
    ap.add_argument("--keep-duplicates", action="store_true")
    ap.add_argument("--uniform-timing", action="store_true",
                    help="equal durations instead of change-weighted")
    ap.add_argument("--key-lo", type=float, default=60.0)
    ap.add_argument("--key-hi", type=float, default=150.0)
    ap.add_argument("--align", choices=["torso", "core"], default="torso",
                    help="horizontal registration: torso (walkers, default) or core "
                         "(flight: lock the body so flapping wings don't drag it)")
    ap.add_argument("--durations", help="explicit frame durations in ms, comma separated, "
                    "one per frame kept (e.g. an idle: 700,250,1400,250,700)")
    ap.add_argument("--keep-height", action="store_true",
                    help="keep each frame's source height instead of planting every frame "
                         "on the ground line (hops, flight)")
    ap.add_argument("--truecolor", action="store_true",
                    help="skip the shared 256-colour palette (about 3x larger files)")
    ap.add_argument("--report-only", action="store_true")
    a = ap.parse_args()

    rgb, alpha, solid, runs, fringe_px = load_cells(a.strip, a.key_lo, a.key_hi)
    if len(runs) < 2:
        sys.exit(f"error: found {len(runs)} sprite cell(s) in {a.strip}. "
                 "Expected a horizontal strip on a flat #FF00FF background.")

    frames, masks, bots, hs = build(rgb, alpha, solid, runs, a.keep_height, a.align)
    n0 = len(frames)
    steps = steps_of(masks)

    if not a.keep_duplicates:
        cutoff = max(0.5, a.dup_threshold * float(np.mean(steps)))
        keep = [i for i, s in enumerate(steps) if s > cutoff]
        if 0 < len(keep) < len(frames):
            dropped = [i + 1 for i in range(len(frames)) if i not in keep]
            frames = [frames[i] for i in keep]
            masks = [masks[i] for i in keep]
            steps = steps_of(masks)
        else:
            dropped = []
    else:
        dropped = []

    if a.durations:
        durs = [int(d) for d in a.durations.split(",")]
        if len(durs) != len(frames):
            sys.exit(f"error: --durations has {len(durs)} values for {len(frames)} frames")
    elif a.uniform_timing:
        durs = [max(a.min_frame_ms, a.cycle_ms // len(frames))] * len(frames)
    else:
        total = sum(steps) or 1
        durs = [max(a.min_frame_ms, int(round(a.cycle_ms * s / total))) for s in steps]

    counts, _ = paw_report(masks)
    sh = shoulder_heights(solid, runs)
    hvar = 100 * (max(sh) - min(sh)) / float(np.mean(sh))
    # A walk SHOULD bob. What must not happen is a one-way collapse, so judge
    # whether the height returns to where it started rather than the range alone.
    closes = abs(sh[-1] - sh[0]) <= 0.02 * float(np.mean(sh))
    if hvar <= 4:
        hnote = "OK"
    elif closes and hvar <= 9:
        hnote = "OK - cyclic bob, returns to start"
    else:
        hnote = "DRIFTS - the pet changes size and never comes back"
    ground_spread = max(bots) - min(bots)
    wrap, mean_s = steps[-1], float(np.mean(steps))
    ratios = [s / d for s, d in zip(steps, durs)]

    print(f"\n  {a.strip}")
    print(f"  {'-' * 58}")
    print(f"  cells found            {n0}" + (f"  (dropped near-duplicates: {dropped})" if dropped else ""))
    print(f"  magenta fringe removed {fringe_px} px")
    print(f"  ground line spread     {ground_spread} px in source -> " + ("kept (--keep-height)" if a.keep_height else "aligned to one line"))
    print(f"  shoulder height range  {hvar:.1f} %   {hnote}")
    # A standing quadruped resolves into separate legs in the lower band; a
    # lying pet is one continuous mass. Aspect ratio cannot tell them apart —
    # a side-view walking dog is also wider than it is tall.
    lying = max(counts) <= 2
    if lying:
        print(f"  ground contacts        {counts}   n/a - pet is lying down, not standing")
    else:
        print(f"  paws down per frame    {counts}   "
              f"{'OK' if min(counts) >= 3 else 'LOW - a walking quadruped needs 3+ down'}")
    print(f"  per-step change        {[round(s, 1) for s in steps]}")
    print(f"  loop closure (wrap)    {wrap:.1f}% vs {mean_s:.1f}% mean   "
          f"{'OK' if wrap <= mean_s * 1.3 else 'POPS - last frame does not lead back to the first'}")
    print(f"  frame durations        {durs} ms  (total {sum(durs)})")
    print(f"  pacing evenness        {max(ratios) / min(ratios):.2f}x   (1.00 = constant speed)")

    if a.report_only:
        print()
        return
    if not a.out:
        sys.exit("error: give an output path, or pass --report-only")

    imgs = [Image.fromarray(np.clip(f, 0, 255).astype(np.uint8), "RGBA") for f in frames]
    L = min(i.getbbox()[0] for i in imgs); T = min(i.getbbox()[1] for i in imgs)
    R = max(i.getbbox()[2] for i in imgs); B = max(i.getbbox()[3] for i in imgs)
    imgs = [i.crop((L, T, R, B)) for i in imgs]
    sc = a.max_size / max(imgs[0].size)
    if sc < 1:
        imgs = [i.resize((round(i.width * sc), round(i.height * sc)), Image.LANCZOS) for i in imgs]
    if not a.truecolor:
        imgs = quantize_shared(imgs)
    # disposal=0 + blend=0: each frame replaces the area it covers, and Pillow
    # only writes the changed area, so nothing from an earlier frame survives.
    # (disposal=1 is equivalent but Pillow can't write it for palette frames.)
    imgs[0].save(a.out, format="PNG", save_all=True, append_images=imgs[1:],
                 duration=durs, loop=0, disposal=0, blend=0, optimize=True)
    print(f"\n  wrote {a.out}  {imgs[0].size[0]}x{imgs[0].size[1]}  {len(imgs)} frames\n")


def quantize_shared(imgs):
    """One 256-colour palette for every frame, so no colour shifts between
    frames. Cuts the file to about a third with no visible change."""
    import imagequant
    W, H = imgs[0].size
    stack = Image.new("RGBA", (W, H * len(imgs)))
    for i, im in enumerate(imgs):
        stack.paste(im, (0, i * H))
    q = imagequant.quantize_pil_image(stack, dithering_level=0.5, max_colors=256)
    out = [q.crop((0, i * H, W, (i + 1) * H)) for i in range(len(imgs))]
    for o in out:
        o.info = dict(q.info)
    return out


if __name__ == "__main__":
    main()
