# Checking openings on two campus builds

Reuse the paired `ground_voids.py` reports and the current `side_seams.py` report. Run each probe from the matching engine directory. On an older baseline, copy just `openingWitness.ts` to the same script directory. Use fresh, absolute output paths outside both checkouts.

```sh
# Candidate engine
tool=scripts/inspection/sitefit
node --import tsx "$tool/openingWitness.ts" "$new/voids.json" "$out/current.json"
node --import tsx "$tool/roadJointSurvey.ts" "$new/sides.json" "$out/plan.json"

# Baseline engine, with the same openingWitness.ts
node --import tsx "$tool/openingWitness.ts" "$old/voids.json" "$out/baseline.json"
node --import tsx "$tool/openingWitness.ts" "$new/voids.json" "$out/replay.json" --replay "$out/current.json"

# Candidate engine, using the terrain survey Python environment
python3 -B "$tool/opening_review.py" "$new/voids.json" "$out/current.json" "$out/review.json" \
  --reference "$old/voids.json" --prior "$out/baseline.json" --replay "$out/replay.json" --strict
```

The current void report must name the baseline world as its reference for replay. The original WSP and survey extent must match across the pair. The reports retain the input SHA. Recompute them after changing the model inputs or their activation, even when the save version remains unchanged.

- Each vertical witness is inside the measured open remainder after projected cover has been subtracted. A geometric exposure can be much narrower than a screen pixel. Use a camera ray for visible severity.
- Opposing rim heights are evaluated independently on the original segments. `exposed` requires a clear capsule at the nominal 11 mm standing offset, ground support, lips within 6 mm of it and within 2 mm of each other. `uncertain` includes slopes and obstacles that need a landing test. `lower-layer` has both lips more than 20 mm below the active support. Omitted ground, other support owners and larger mismatches go to `different-level`. Water, decks and existing contact faces take priority as `protected`. Missing support or an opposing lip stays `unresolved`.
- A mapped way supplies a local tangent. The standard four-wheel vehicle is checked in both directions using the parking solver and occupied and empty clearance. The code never moves it. A blocked approach applies only at the sample, and a physical fit does not override pedestrian status. `lostStand` describes that single capsule pose.
- Rank is display order. Compare new exposed area by polygon difference. A matching opening ID and XZ allow direct visual comparison. Replay every current XZ and heading on the old physics independently, including changed or absent outlines. Strict mode reports before failing on new or enlarged openings at the input area threshold, newly exposed matched witnesses or a loss of standing or parking clearance. Omit the prior or replay inputs only if that comparison is unavailable.
- `review` identifies a same-paving, native, nested-grid XZ lead. `offGrid` means clipping to the actual outline requires non-native coordinates. `outsideOpenArea` measures the nominal strip that extends beyond the visible opening, in m². Neither is an authorization to fill a seam.
- The side plan is separate. It proposes only Y changes on complete inverse L0 edges. Every incident edge must have a unique reverse in the mounted projection. A private dry run must preserve indices, paint and all other coordinates. `rows` indexes the side report from zero. `stations` entries are [x, old Y, z, new Y] in metres. The tool does not write assets or register a plan. Check dynamic cover and camera rays before commissioning a proposal.
