# Measuring a stride

The data used in this project was obtained from mocap.cs.cmu.edu.
The database was created with funding from NSF EIA-0196217.

The [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/)
allows use in commercial products and prohibits selling the data itself, including
converted copies. Its [FAQ](https://mocap.cs.cmu.edu/faqs.php) permits copying,
modifying and redistributing motion data. Those terms apply to the source
measurements independently of the MIT code. No raw captures ship with the game.

## Inputs and regeneration

The extractor uses nine 120 Hz trials and their three ASF skeletons.
Indices are zero-based frame boundaries picked from foot support intervals.
The faster forward take begins with the right leg. Rest is a still lead-in.

| Source | Selection | Use |
| --- | --- | --- |
| [136](https://mocap.cs.cmu.edu/search.php?subjectnumber=136) | 136_25, 65–170 | Quiet stance, mean only |
| 136 | 136_25, 366–574–784–977 | Slow retreat from the later part of the same take |
| [16](https://mocap.cs.cmu.edu/search.php?subjectnumber=16) | 16_21, 36–152–269 | Level walk |
| 16 | 16_35, 3–99 | Jog |
| 16 | 16_45, 10–96 | Run |
| [141](https://mocap.cs.cmu.edu/search.php?subjectnumber=141) | 141_31, 407–470–533 | Backpedal |
| 141 | 141_32, 565–640–711 | Lateral crossover |
| 141 | 141_33, 243–316–390 | Side shuffle |
| 136 | 136_09, 429–590–738–891 | Low walk |
| 136 | 136_11, 349–532–717–881 | Low retreat |

With Python, NumPy, SciPy and curl installed, run this from the project directory.

```sh
python3 scripts/avatar/capture.py --source local/cmu --download --output local/curves.ts
cmp local/curves.ts src/view/avatar/capture.ts
python3 scripts/avatar/capture.py --source local/cmu --report
```

The optional download requests only missing files by HTTPS and verifies each
SHA-256 digest. Omit `--download` to repeat offline. Normal builds and gameplay
use the checked-in coefficients with no native runtime, service or network.

## Retargeting

The decoder applies ASF joint axes and channel order along each parent chain.
Lengths convert to metres using 0.0254 divided by the ASF length scale. We
measure the upper arm and forearm in the chest frame, plus spine pitch, chest
yaw and roll, and pelvis yaw. Mirroring right-side samples with half a cycle
of phase offset gives a paired stride. Three harmonic pairs plus the mean
describe each periodic channel, rounded to milliradians. We also extract
the head frame from the ASF hierarchy, plus pitch and deviation of the hand
relative to the forearm. We discard the mean of those five channels. The
player selects the line of sight and the rig provides its own resting wrist.

The leg solver supplies the actual degree of crossing to the shoulder sampler.
A passing stride uses the crossover swing while a quick push and catch draws
from the shuffle. A slow retreat and a fast backpedal have different amounts
of spinal lean. The shoulders begin to shift towards a jog as the measured
approach speed changes. The physical step phase stays continuous.

The avatar blends those directions at the physical step phase. The two-link
solver uses its own limb lengths, supports and hand targets. No recorded root
translation moves the player. A low stance needs extra forearm clearance over
the knee. The loaded shoulder, phone hand, handlebars and swimming strokes
have their own constraints. This is a retargeted reference, so the resulting
pose and stride duration can differ from each recorded performer.

## Spine and neck

The ASF spine has more links than the player rig. We combine the right
axes of the lower and upper back to measure lumbar yaw, then measure
the tilt of the root-to-upper-back link in that yaw frame. The same
operation maps the two neck links to one cervical link. The hip markers
provide pelvic roll. These seven extra channels reuse the verified files
above. Their averages are discarded so the recording cannot set a resting
posture or steer a player's gaze.

The report prints the amplitude and phase of the first yaw harmonic.
Zero phase is left contact. A peak at −22° occurs 22/360 of a cycle
before that contact. Amplitude is half the sinusoid's full excursion.

| Take | Pelvis | Lumbar | Shoulders | Neck | Head |
| --- | ---: | ---: | ---: | ---: | ---: |
| 16_21 | 6.4° | 2.0° | 2.5° | 1.6° | 0.9° |
| 16_35 | 2.9° | 6.3° | 11.3° | 8.7° | 6.9° |
| 16_45 | 3.6° | 7.0° | 11.5° | 7.0° | 3.6° |

In the jog, the measured pelvic peak is at 29°. Blending in the opposite
phase of a procedural walk previously put it at 146° and reduced the
amplitude to 1.4°. With the recorded timing the rig reaches 2.5° at 32°.
Lumbar yaw now peaks at −8° between the pelvic and chest peaks. This
speed dependence also motivates measuring multiple spinal levels in
[walking experiments](https://pubmed.ncbi.nlm.nih.gov/22927548/).
The values in the table describe these CMU performances only.

`tests/avatar-spine.test.ts` checks sine and cosine coefficients of the
actual bones across three speeds. The rig retains 70% of recorded head
yaw during an unforced stride. Aimed turns and phone tracking keep their
own head targets. Foot placement controls crossover steps. As locomotion
fades, the previous torso and neck interpolation remains available to
the contact poses, including on seats and in vehicles. Ordinary builds
use the checked-in curves, even without the source recordings.

Forward reference cycles lasted about 116.5, 96 and 86 frames, or 124, 150 and
167 steps per minute. The engine targets 123, 170 and 200 steps per minute at
1.46, 2.92 and 5.7 m/s. These are design choices for its proportions and speeds,
especially the sprint beyond the observed sample. The same clock drives stance
and footfall events. A hard landing resets the supporting half-cycle before
walking resumes. `tests/avatar-stride.test.ts` checks actual skinned soles on
that clock across directions. `tests/materials.test.ts` checks impact separation,
surface identity and reproducibility through save and replay.

## Retargeting knee flexion and shoe pitch

The lower body uses the same verified trials, contact landmarks and left-right
phase convention as the spine. To reproduce this additional table, run

```sh
python3 scripts/avatar/capture.py --source local/cmu --legs --output local/legs.ts
cmp local/legs.ts src/view/avatar/legCapture.ts
```

The extractor fits five harmonic pairs to three signals per take. Knee
flexion is the angle between thigh and shin. Pitch follows the ankle to
forefoot direction, calibrated against the lower half of ankle heights
in early stance. Fore-aft reach is the ankle's projection relative to the
hip, divided by that performer's thigh plus shin length. The crossover
recording includes forward travel, so a pure lateral step borrows the heel
roll and bend while keeping the physical passing tracks.

The controller determines contact timing and the position of the planted
sole. The recorded knee angle and the live horizontal hip-to-ankle displacement
determine a preferred vertical span by the law of cosines. During support
the hips can yield a few centimetres. In recovery the free ankle can instead
rise or fall within the clearance reported by the actual ground probe.
Shoe pitch spends part of the available swing clearance in a retreat.
An abrupt turn, a short corrective step or braking fades out that reference.
The original IK constraints still apply to both limbs.

`tests/avatar-leg-cycle.test.ts` compares the actual left and right knees
with the fitted curves at 30 and 120 samples per stride. It checks both
root mean square error and the peak second difference, including the seam at
contact. At 120 samples the left-knee RMS deviation on the level walk fell
from 6.4° to 2.3° and on the jog from 4.7° to 2.2°. This compares the
retargeted pose to those two recordings. Sprint, retreat and crossover
take different stride lengths from their source trials.

## Running

The report measures the ASF joint centres before fitting. Speed uses horizontal
root displacement over the selected interval. Reach is the ankle's fore-aft
position relative to the hip on its own side, projected onto the mean pelvis
heading. Heel lift here means the vertical range of that ankle. Flexion is zero
with a straight limb. Touch is the mean within 2.6% of a cycle of each footfall.

| Take | m/s | Ankle reach (cm) | Lift (cm) | Knee at touch / peak | Elbow range |
| --- | ---: | ---: | ---: | ---: | ---: |
| 16_21 | 1.71 | −44 to 36 | 20 | 18° / 74° | 17° to 46° |
| 16_35 | 2.78 | −53 to 20 | 35 | 26° / 104° | 94° to 125° |
| 16_45 | 4.02 | −60 to 29 | 40 | 26° / 107° | 96° to 141° |

These short takes describe individual performances. The faster game sprint
extrapolates past the measured speeds. Direction, load, terrain and available
space determine how much of the swing survives. See also [Fukuchi et al. on
speed-dependent running kinematics](https://peerj.com/articles/3298/) and
[Yegian et al. on arm flexion](https://pubmed.ncbi.nlm.nih.gov/31289110/).

In a run the heel rises behind the pelvis and the knee remains flexed as
the next foot lands. The fixed contact clock still controls the timing.
The shoe rolls about its toe before the ground probe so the flat preview
and the live actor can brake from the same ankle position. The solver
limits the ankle's three-dimensional travel during a reversal. Elbow
protection tapers only the deepest folds, allowing the forearm to open
and close as it recovers. The running regression samples both the level
floor and an actor without a surface probe.

## Walking, retreating and changing direction

The step length follows the measured displacement and the shared contact
clock. A steady walking stride reserves at least half a cycle per foot
where leg reach permits. An ordinary walk rolls off the toe with the
opposite heel already planted. A retreat catches the floor behind the hip
with the forefoot and finishes on the heel. Heel and toe support use a
rounded profile measured from the sole vertices in the ankle frame. The
larger probes remain active near a stair edge.

The crossover in 141_32 has a forward component. On a retreating diagonal
the order of the passing legs changes. The rig exchanges the leading shoulder
by reversing the odd Fourier terms of this clip. This shifts its cycle by
one half without reversing time. A change of course can happen while the
head and camera stay still, so the leg solver estimates it from successive
movement vectors as well as body yaw. A tight turn shortens the crossover
until there is space to pass.

During a fast retreat, borrowing the forward jog requires the opposite
arm to pass forward. Only the arms and the axial rotation follow that
shift. The pelvis, spine and head still tilt according to the foot carrying
weight. Moving those channels half a cycle used to cancel the lateral
weight transfer on rear diagonals.

In 141_33 the performer shuffles both ways. The trailing ankle reaches
its innermost position at frames 224, 299 and 372 on the outward pass,
then 599, 672, 742 and 813 on the return. The five cycle averages in
`--report` put the leading shoulder 2.4–5.5° higher and the leading
wrist 17–73 mm higher. Mirroring the two arms for a single periodic fit
loses this difference. The rig restores a share of it across the spine,
shoulder and elbow in proportion to lateral movement. A crossover uses
its own clip. The bias decays as the feet settle or the hands take a task.

The walking tests in `tests/avatar-stride.test.ts` measure the lowest skinned
sole over the floor, the relationship between wrist and ankle travel, and
the twist between the pelvis and chest. They also drive clockwise and
counterclockwise circles with a fixed view. A separating axis between the
two projected shoe meshes proves clearance for that frame, including where
a toe passes the opposite heel.

## Changing course

The turn measurements use 16 separate left and right turns by
[subject 16](https://mocap.cs.cmu.edu/search.php?subjectnumber=16).
To check their digests and print a per-take report, run the following.

```sh
python3 scripts/avatar/capture.py --source local/cmu --download --turns
```

The script smooths the root positions with a Gaussian of width σ = 11
samples, estimates velocity and finds when the path first turns 45°
from its initial heading. It measures the root-to-thorax axis in the
horizontal pelvis frame, positive into the bend. The window covers 40
samples before that crossing and 40 starting there. Each range below
spans four takes. Inclination is the 95th percentile within each window.

| Trials | Speed at crossing | Inward inclination |
| --- | ---: | ---: |
| 16_17–20 | 0.58–0.81 m/s | 0.8–3.7° |
| 16_27–30 | 1.20–1.41 m/s | 1.5–6.0° |
| 16_41–44 | 1.60–2.03 m/s | 8.7–15.4° |
| 16_51–54 | 2.26–2.63 m/s | 3.5–16.5° |

The overlap in these examples is substantial. The runtime estimates
lateral acceleration from the change in velocity expressed in the
current pelvis frame. It lets the lumbar spine and shoulders lean into
a bend and the free arms swing outward. Reorienting the body while
travelling straight produces zero lateral load. Taking a seat or changing
the ground reference clears the load. The head retains its own roll.

[Cued walking trials](https://pubmed.ncbi.nlm.nih.gov/11880898/) observed
gaze and head reorientation before changing course. A player can give
the cue and start moving on the same tick. The eyes respond immediately
while two damped responses carry head and shoulder velocity into the next
frame, including a second turn in the opposite direction. The time
constants and the fraction of lateral load borne by the upper body are
animation choices. They have no effect on movement, camera or aim.
Riding, handling objects, the phone and seated looks keep their
interaction-specific responses. These turn measurements are optional
and independent of both the cyclic fit and the game assets.

## Checking the result

`tests/avatar-swing.test.ts` projects skinned forearm and finger vertices onto
the moving shirt and trousers at the same height and depth. It samples eight
directions and four speeds. This detects a hand entering the thigh even when
the wrist bone is well clear. The runtime uses a small set of palm pads and
the current hip and knee rather than iterating over triangles.

With the local client running, set `WUSHAN_URL` and run
`FILM=1 node scripts/qa/stride-views.mjs`. The resulting `three-views.mp4`
and `tracks.json` in `local/runs/stride-views/` follow the same ticks from the
front, side and back. The observer does not steer the actor. Repeating an
instant must preserve every recorded joint, including the first step of a
reversal. Omit `FILM` to collect only stills and joint samples without ffmpeg.
