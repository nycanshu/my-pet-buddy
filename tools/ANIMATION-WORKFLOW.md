# Adding an animated pet

You generate the art in Grok, run one command, and drop the result in `pets/`.
No code changes — a pet becomes animated purely by the files that exist.

| File | Pose | Shown |
|---|---|---|
| `pets/<id>.png` | stay | left / right modes, **and the popup picker thumbnail** |
| `pets/<id>-walk.png` | walk | parade mode only |

`<id>` is the existing pet id, e.g. `dog-8`. A pet with no `-walk.png` keeps
working exactly as before.

---

## 1. Generate in Grok

Attach the pet's current `pets/<id>.png` as the reference. Then pick a prompt
by **pose family** — one prompt does not fit all 30 pets.

| Family | Pets | stay | parade |
|---|---|---|---|
| Upright quadruped (sitting / standing) | cats 1–4, dogs 2–6, `hamster-3` | idle in place | 4-beat walk |
| Cartoon biped (drawn standing on two legs) | `cat-5`, `cat-6`, hamsters 1, 2, 4, 5, 6 | idle in place | two-legged waddle |
| Rabbit | rabbits 1–6 | idle in place | hop cycle |
| Bird | birds 1–4, 6 | idle in place (on its perch) | flapping flight, body frozen, only wings move |
| Swan | `bird-5` | idle in place | glide |
| Lying (sleeping / resting) | `dog-1`, `rabbit-5` | sleep, tail flick, ear twitch | **wakes up and trots / hops** |

**Parade pace follows the gait.** A walk sprite animates in place, so the page
has to move the pet exactly as far as its feet push, or the feet slide.
`pets.js` keeps the pace per gait (`GAIT_PACE`, body widths per second) and
the gait per species (`SPECIES_GAIT`). A pet drawn differently from its species,
such as a two-legged cat or the swan, gets an entry in `PET_GAIT`.

The QC "paws down" and "shoulder height" lines are written for the quadruped
walk. A hop or a wing beat legitimately reads `DRIFTS` / `LOW`; judge those
families by loop closure and by eye.

A sleeping pet must NOT simply slide across the screen in its sleeping pose —
feet that never move while the body translates is the ice-skating failure. Draw
it awake and standing for parade. The character's identity lives in its
markings and palette, not its pose, and the mode switch repositions the pet
anyway so no transition is ever seen. A sleeping pet also gets the best `react`
beat for free: it wakes, lifts its head, and settles back.

**Always rewrite the STYLE line for the pet in front of you.** This is the
easiest way to get a stranger back. `dog-6` is 50.1% dark pixels — heavy black
outlines. `dog-1` is 1.3% — flat vector with no outlines at all. Feeding dog-6's
"thick black outline" wording to dog-1 returns an outlined dog that looks wrong
beside the original.

Three rules that every prompt shares, and why:

- **Background is `#FF00FF`, never black or white.** These sprites have heavy
  black outlines. A black matte is nearly inseparable from the artwork — the
  first conversion only worked by exploiting a 1-unit difference between the
  matte `(0,0,0)` and the outline `(0,0,1)`. Magenta shares no value with the
  palette.
- **One horizontal strip, not a GIF.** GIF has 1-bit transparency, so the pet
  would render with a hard black box over the page. A strip also dodges GIF's
  256-colour palette. The tool slices it.
- **Say the constraints as geometry, not as style.** Image models hold "same
  size, same ground line, same character" well. They cannot reason about which
  foot is where in a gait — so the walk prompt dictates foot positions outright.

## 2. Convert

```bash
uv run tools/strip-to-apng.py ~/Downloads/strip.png pets/dog-8-walk.png
```

The tool keys the matte, despills the magenta fringe, aligns every frame to one
ground line so the feet plant instead of float, drops near-duplicate frames, and
weights each frame's duration by how much actually changes — so an unevenly
spaced set of drawings still plays at a constant speed.

Use `--report-only` to grade a generation before committing to it.

Options by pose:

| Strip | Flags | Why |
|---|---|---|
| Walk / waddle | (none) | Ground-aligned, centred on the torso, timing weighted by change |
| Hop | `--keep-height` | Airborne frames stay in the air |
| Flight | `--keep-height --align core` | Registers frames on the body; torso centring lets raised wings drag the body back and forth every flap |
| Swan glide | `--uniform-timing --cycle-ms 1600` | A near-still glide has tiny steps; change-weighted timing turned one into a 90 ms hitch |
| Stay idle | `--keep-duplicates --durations 700,250,1400,250,700` | Rest repeats on purpose and a blink looks like a duplicate; rests linger, actions are quick beats |

The converter reattaches detached slivers (whisker or tail tips) to the
nearest sprite and sizes its canvas from where frames land, so it never crops
art. It prints a warning if a piece is too far from any sprite to place.

### Generating with Codex instead of Grok

Codex CLI's built-in image tool works too and runs on a ChatGPT plan, so there's no
API key. It counts against the plan's weekly Codex usage limit. `--ephemeral` keeps
the session off disk; nothing goes through the ChatGPT web app:

```bash
codex exec --ephemeral --skip-git-repo-check -s workspace-write -C <workdir> \
  -i pets/<id>.png - < prompt.txt
```

`prompt.txt` asks it to "use your built-in image generation tool to create exactly
ONE image" and copy the result to a path in `<workdir>`, followed by the prompt
below. About 80 s per strip; three in parallel works fine.

## 3. Read the QC report

```
  paws down per frame    [4, 2, 3, 2, 4, 2, 3, 2]   LOW - a walking quadruped needs 3+ down
  loop closure (wrap)    13.4% vs 10.6% mean        OK
  body height variation  1.4 %                      OK
```

| Line | Ship it | Regenerate |
|---|---|---|
| shoulder height range | ≤ 4%, or a *cyclic bob* up to 9% that returns to its start | `DRIFTS` — the pet changes size and never comes back |
| loop closure (wrap) | ≤ 1.3× the mean step | higher — it pops on every loop |
| paws down per frame | 3–4 every frame | any frame with ≤ 2 — the dog floats |
| pacing evenness | any (repaired automatically) | — |
| ground line spread | any (repaired automatically) | — |

The last two are repaired. The first three are drawing problems — no code can
invent poses that were never drawn.

Two of these measurements are subtler than they look, and both were wrong in
the first version of this tool:

- **Shoulder height, not bbox height.** A swinging tail or an outstretched
  muzzle inflates a bounding box, so the tool measures the middle 50% of each
  cell. And a walk *should* bob — what must never happen is a one-way collapse,
  so the check asks whether the height returns to where it started, not just
  how far it ranged. dog-1's walk ranges 6.8% and passes; dog-6's first attempt
  collapsed monotonically to 13% and did not.
- **Duplicate frames are relative.** A frame is a wasted slot only if it barely
  moves *compared to that animation's own pace*. dog-1's sleeping idle steps by
  3–4% on purpose; dog-6's walk had a frame that moved 2.6% against a 25% mean.
  An absolute threshold keeps the wrong one.

## 4. Verify

```bash
open pose-preview.html          # all states at real size, no extension reload
node test/two-pose.test.js      # asserts the right asset loads per mode
```

---

# Prompts

## WALK — parade mode

> Generate a WALK CYCLE sprite sheet from the attached character, 8 frames, as
> ONE horizontal strip (8 equal cells, left to right, frame 1 to frame 8).
>
> POSTURE — critical: this is a WALKING animal seen from the SIDE. The spine is
> roughly HORIZONTAL and parallel to the ground; the chest is forward, the hips
> back, the head in front of the chest at shoulder height. Do NOT draw the
> upright, front-facing, sitting-up pose from the reference — reuse only its
> colours, markings, collar, line weight and face. Re-pose the body into a
> side-view walk, facing RIGHT.
>
> GAIT: 4-beat lateral-sequence walk. Foot-down order is left-hind, left-front,
> right-hind, right-front. Exactly ONE foot is lifted at a time; at least three
> feet touch the ground in every frame.
>
> FOOT PLACEMENT — draw these exact positions. Measure x from the left edge of
> each cell as a percentage of cell width.
>
> ```
> frame 1: front-near 72% DOWN   | front-far 58% LIFTED | hind-near 30% DOWN   | hind-far 18% DOWN
> frame 2: front-near 68% DOWN   | front-far 66% DOWN   | hind-near 26% DOWN   | hind-far 22% LIFTED
> frame 3: front-near 64% DOWN   | front-far 74% DOWN   | hind-near 22% DOWN   | hind-far 34% DOWN
> frame 4: front-near 60% LIFTED | front-far 70% DOWN   | hind-near 18% DOWN   | hind-far 30% DOWN
> frame 5: front-near 74% DOWN   | front-far 66% DOWN   | hind-near 34% LIFTED | hind-far 26% DOWN
> frame 6: front-near 70% DOWN   | front-far 62% DOWN   | hind-near 30% DOWN   | hind-far 22% DOWN
> frame 7: front-near 66% DOWN   | front-far 58% LIFTED | hind-near 26% DOWN   | hind-far 18% DOWN
> frame 8: front-near 62% DOWN   | front-far 70% DOWN   | hind-near 22% DOWN   | hind-far 34% DOWN
> ```
>
> A lifted paw sits about 8% of body height above the ground line.
>
> HARD CONSTRAINTS:
> 1. CYCLE MUST CLOSE. Frame 8 is one step before frame 1. Playing 8 -> 1 must
>    be as small a change as 1 -> 2. No pose resets.
> 2. CONSTANT BODY SIZE. Shoulder height must not vary more than 4% across
>    frames. Never crouch, duck or shrink the animal on any frame.
> 3. FIXED GROUND LINE. Every planted paw touches the SAME horizontal baseline
>    in every cell.
> 4. LEGS STAY SEPARATE. At least 3 distinct leg silhouettes readable per frame.
>    Never let all four legs merge into one shape.
> 5. WALK IN PLACE. The body stays centred in its own cell; no drifting across
>    the strip.
>
> STYLE: identical character to the attached image — same markings, same collar
> and tag, same thick black outline, same flat cartoon colours, same proportions,
> same scale and framing in every cell.
>
> BACKGROUND: solid pure magenta #FF00FF, completely flat, no gradient, no glow.

## WALK, cartoon biped

For pets drawn standing on two legs. Keeps them upright.

> Generate a WALK CYCLE sprite sheet from the attached character, 8 frames, as
> ONE horizontal strip (8 equal cells, left to right, frame 1 to frame 8).
>
> POSTURE: this cartoon character stands UPRIGHT on its two hind legs, exactly
> as in the reference. Keep it upright and re-pose it into a cheerful side-view
> WADDLE facing RIGHT: body slightly turned to the right, head facing right.
>
> GAIT: a two-legged walk. Frames 1-4 are the left-foot step, frames 5-8 the
> right-foot step. At least one foot touches the ground in every frame; on
> frames 1 and 5 both feet are down. The arms swing gently opposite to the legs.
> The body rocks a little side to side but never leaves the ground.
>
> HARD CONSTRAINTS:
> 1. CYCLE MUST CLOSE. Frame 8 is one step before frame 1. Playing 8 -> 1 must
>    be as small a change as 1 -> 2. No pose resets.
> 2. CONSTANT BODY SIZE. Head and body height must not vary more than 4% across
>    frames. Never crouch, duck or shrink the character on any frame.
> 3. FIXED GROUND LINE. Every planted foot touches the SAME horizontal baseline
>    in every cell.
> 4. WALK IN PLACE. The body stays centred in its own cell; no drifting across
>    the strip.
>
>
> STYLE: identical character to the attached image: <describe this pet's line weight, palette and markings>; same markings, proportions, scale and framing in every cell.
>
> BACKGROUND: solid pure magenta #FF00FF, completely flat, no gradient, no glow.

## WALK, rabbit hop

For a sleeping rabbit, add: "The reference rabbit is asleep. For this hop draw it AWAKE with eyes open."

> Generate a HOP CYCLE sprite sheet from the attached rabbit, 8 frames, as
> ONE horizontal strip (8 equal cells, left to right, frame 1 to frame 8).
>
> POSTURE: side view, facing RIGHT, on all four legs like a real hopping rabbit.
> Reuse only the reference's colours, markings, ear shape, face and line style;
> re-pose the body into a side-view hop.
>
> GAIT: one complete rabbit hop.
> frame 1: crouched, all four paws on the ground, body compact.
> frame 2: hind legs push, front paws lift, body starts to stretch forward.
> frame 3: airborne, body fully stretched, front paws reaching forward, low arc.
> frame 4: airborne peak, still stretched, about 10% of body height above ground.
> frame 5: front paws touch down first, hind legs still in the air.
> frame 6: hind paws swing forward past the front paws.
> frame 7: all four paws down, body compressing.
> frame 8: almost back to the crouch of frame 1.
> Ears trail back slightly when airborne.
>
> HARD CONSTRAINTS:
> 1. CYCLE MUST CLOSE. Frame 8 leads straight into frame 1 with no pose reset.
> 2. CONSTANT BODY SIZE. The rabbit stretches and compresses but its overall
>    scale never changes.
> 3. FIXED GROUND LINE. Paws that touch the ground touch the SAME horizontal
>    baseline in every cell.
> 4. HOP IN PLACE. The body stays centred in its own cell; no drifting across
>    the strip.
>
>
> STYLE: identical character to the attached image: <describe this pet's line weight, palette and markings>; same markings, proportions, scale and framing in every cell.
>
> BACKGROUND: solid pure magenta #FF00FF, completely flat, no gradient, no glow.

## WALK, bird flight

Freezing the body is what stops the bird twisting mid-flap.

> Generate a FLYING CYCLE sprite sheet from the attached bird, 8 frames, as
> ONE horizontal strip (8 equal cells, left to right, frame 1 to frame 8).
>
> POSTURE: the bird is mid-air in level flight, side view, facing RIGHT, body
> horizontal and streamlined, head forward. LEGS AND FEET ARE TUCKED AWAY AND
> NOT VISIBLE. Reuse only the reference's colours, markings, beak, eye and line
> style. Drop any branch, leaves, circle or other scenery: draw the bird alone.
>
> ONLY THE WINGS MOVE. The body, head, tail and eye are the SAME drawing, at the
> same size, angle and position, in all 8 frames. Never rotate or twist the body.
>
> WING BEAT: one complete flap, wings seen from the side.
> frame 1: both wings raised high above the back, tips up.
> frame 2: wings starting down, about 45 degrees up.
> frame 3: wings level with the body, fully spread.
> frame 4: wings 45 degrees below the body.
> frame 5: wings at the lowest point, tips pointing down.
> frame 6: wings rising, 45 degrees below the body.
> frame 7: wings level again, slightly folded.
> frame 8: wings rising toward frame 1, about 45 degrees up.
>
> HARD CONSTRAINTS:
> 1. CYCLE MUST CLOSE. Frame 8 leads straight into frame 1 with no pose reset.
> 2. IDENTICAL BODY in every frame; only the wings change.
> 3. FLY IN PLACE. The body stays centred in its own cell at the same height.
>
>
> STYLE: identical character to the attached image: <describe this pet's line weight, palette and markings>; same markings, proportions, scale and framing in every cell.
>
> BACKGROUND: solid pure magenta #FF00FF, completely flat, no gradient, no glow.

## WALK, swan glide


> Generate a SWIMMING GLIDE sprite sheet from the attached swan, 6 frames, as
> ONE horizontal strip (6 equal cells, left to right, frame 1 to frame 6).
>
> POSTURE: side view, facing RIGHT, exactly the same swan as the reference,
> floating. Do not add water; the bottom of the body sits on an invisible
> waterline that is the SAME horizontal baseline in every cell.
>
> MOTION: a calm glide. The neck sways gently forward and back, the head nods
> slightly, the tail feathers lift and settle. The body rocks a tiny amount.
>
> HARD CONSTRAINTS:
> 1. CYCLE MUST CLOSE. Frame 6 leads straight into frame 1 with no pose reset.
> 2. CONSTANT BODY SIZE across every frame.
> 3. GLIDE IN PLACE. The body stays centred in its own cell.
>
>
> STYLE: identical character to the attached image: <describe this pet's line weight, palette and markings>; same markings, proportions, scale and framing in every cell.
>
> BACKGROUND: solid pure magenta #FF00FF, completely flat, no gradient, no glow.

## STAY — left / right modes

The stay pose is what the picker shows, so it must read well as a still.
Keeping the rest frame identical to the existing art keeps the picker
recognisable. If the reference carries a watermark, say "do NOT reproduce any
text or watermark".

> Generate an IDLE LOOP sprite sheet from the attached character, 5 frames, as
> ONE horizontal strip (5 equal cells, left to right).
>
> STRUCTURE: frames 1, 3 and 5 are the SAME resting pose, pixel for pixel, and
> that resting pose is EXACTLY the pose, angle and framing of the attached
> image. Frame 2 is one small action; frame 4 is a different small action. The
> pattern is rest, action A, rest, action B, rest — so the loop always returns
> home.
>
> THE TWO ACTIONS: <two small beats for this pet, e.g. "a slow blink; an ear
> flick with a small head tilt", "a nose twitch; one ear flicks back">
>
> HARD CONSTRAINTS:
> 1. Frames 1, 3 and 5 must be IDENTICAL to each other and to the reference pose.
> 2. CONSTANT BODY SIZE and a FIXED GROUND LINE across all 5 cells.
> 3. Only the parts named in the actions move. Everything else stays still.
> 4. Drop any scenery from the reference (shadow ellipse, grass, branch, leaves,
>    backdrop circle) unless the character is standing or perching on it.
>
> STYLE: identical character to the attached image — same markings, collar, tag,
> outline weight, flat colours, proportions, scale and framing in every cell.
>
> BACKGROUND: solid pure magenta #FF00FF, completely flat, no gradient, no glow.

## REACT — click response (needs a code change first, see below)

> Generate a REACTION sprite sheet from the attached character, 6 frames, as ONE
> horizontal strip (6 equal cells, left to right).
>
> This plays ONCE when the pet is clicked, then returns to the idle pose, so it
> must START and END on the resting pose.
>
> BEAT: frame 1 is the calm resting sitting pose. Frames 2-3 build into an
> excited peak — a happy jump or a big wave, mouth open, ears up, eyes bright.
> Frame 4 holds the peak. Frames 5-6 settle back down, and frame 6 is IDENTICAL
> to frame 1.
>
> HARD CONSTRAINTS:
> 1. Frame 6 must be pixel-identical to frame 1.
> 2. FIXED GROUND LINE. If the character leaves the ground at the peak, its
>    paws still land on that exact line in frames 1 and 6.
> 3. Body size may grow at most 8% at the peak (this pose is allowed more
>    squash and stretch than the walk), and must be back to 100% by frame 6.
>
> STYLE: identical character to the attached image — same markings, collar, tag,
> outline weight, flat colours, proportions, scale and framing in every cell.
>
> BACKGROUND: solid pure magenta #FF00FF, completely flat, no gradient, no glow.

**The react pose is not wired up yet.** `content.js` currently handles two
poses. Playing a one-shot animation needs extra work, because an APNG loops
forever by default: the click handler has to swap `src` to `<id>-react.png`,
then swap back to the stay pose after the reaction's known duration. Generate
the art whenever you like; the code change comes with it.
