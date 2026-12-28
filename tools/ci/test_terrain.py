# SPDX-License-Identifier: MIT
"""Exercise the input/runtime boundary, skipped evidence and real route semantics."""
from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import runpy
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

folder = Path(__file__).parent
qa = runpy.run_path(str(folder / "terrain.py"))
planner = runpy.run_path(str(folder / "review.py"))
scope = planner["plan"]
render = runpy.run_path(str(folder / "report.py"))["render"]


class GroundBindings(unittest.TestCase):
    """Mutate one installed export in memory, leaving the public map untouched."""

    def reject(self, file, edit, reason):
        engine = qa["ENGINE"]
        path = engine / file
        data = json.loads(path.read_bytes())
        edit(data)
        original = Path.read_bytes
        with patch.object(Path, "read_bytes", lambda p: json.dumps(data).encode() if p == path else original(p)):
            with self.assertRaisesRegex(ValueError, reason) as error:
                qa["check_bindings"](engine)
        self.assertIn("tools/terrain_survey/rebuild_bindings.py --out", str(error.exception))

    def test_grade_joins_are_bound_to_both_surfaces(self):
        recipe = "src/view/grounds/gradeJoins.json"
        for name in ("sitefit", "relief", "geometry"):
            self.reject(recipe, lambda d: d.pop(name), "gradeJoins.*"+name)
        self.reject(recipe, lambda d: d.update(rows=[]), "gradeJoins")
        self.reject(recipe, lambda d: d["rows"].append(d["rows"][0]), "gradeJoins")
        self.reject(recipe, lambda d: next(q["fans"][0] for q in d["rows"] if q["fans"]).pop(), "gradeJoins")
        self.reject(recipe, lambda d: next(q["corners"][0] for q in d["rows"] if q["corners"]).__setitem__(3, 32768),
                    "gradeJoins")
        self.assertTrue(scope([("M", "engine/"+recipe)])["ground_inputs"])

    def test_grade_stone_weights_and_parent_area(self):
        recipe = "src/view/grounds/gradeJoins.json"

        def change(doc, edit):
            row = next(r for r in doc["rows"] if r.get("rebates"))
            fan = next(f for f in row["fans"] if f[2] > 0xffffffff)
            edit(row["rebates"], fan)

        for edit in (
            lambda r, f: f.__setitem__(2, f[2] ^ (1 << 24)),  # different RGB
            lambda r, f: f.__setitem__(2, f[2] & ~255),      # bad edge weight
            lambda r, f: f.__setitem__(3, f[3]+1),           # changed parent footprint
            lambda r, f: r.append(r[0][:]),                 # duplicate address
            lambda r, f: r[0].__setitem__(0, f[0]),         # not a uniform backer
            lambda r, f: r[0].__setitem__(0, 999999),       # missing source
            lambda r, f: r[0].__setitem__(1, 99),
            lambda r, f: r[0].pop(),
        ):
            with self.subTest(case=edit.__code__.co_firstlineno):
                self.reject(recipe, lambda d: change(d, edit), "gradeJoins")

    def test_west_root_fit_on_both_profiles(self):
        table = "src/view/botany/westRoots.json"
        for name in ("source", "fit", "relief"):
            self.reject(table, lambda d: d.pop(name), "westRoots")
        self.reject(table, lambda d: d["roots"].append(d["roots"][0]), "westRoots")
        self.reject(table, lambda d: d["roots"][0].update(owner="0"*64), "westRoots")
        self.reject(table, lambda d: d["roots"][0]["profiles"][0].__setitem__(1, 255), "westRoots")
        self.assertTrue(scope([("M", "engine/"+table)])["ground_inputs"])

    def test_cross_district_binding(self):
        qa["check_bindings"](qa["ENGINE"])
        roads = "src/view/roadSurfaces.json"
        gate = "src/view/grounds/huijingJoints.json"
        self.reject(roads, lambda d: d["parcels"].pop(), "roadSurfaces")
        self.reject(roads, lambda d: d["parcels"][0]["layers"].pop("campus/roadbed.bin.gz"), "roadbed")
        self.reject(roads, lambda d: d["parcels"][0]["chunks"].clear(), "roadSurfaces")
        def porch(rows):
            return next(r for r in rows if r["id"] == "ts5-porch")
        self.reject(gate, lambda d: porch(d)["layers"].pop("campus/sitefit.bin.gz"), "ts5-porch.*sitefit")
        self.reject(gate, lambda d: porch(d)["layers"].update({"campus/sitefit.bin.gz": "a"*64}), "ts5-porch.*sitefit")
        self.reject("src/view/grounds/inlays.json", lambda d: d.pop("roadbed"), "inlays.*roadbed")
        self.reject("src/view/grounds/inlays.json", lambda d: d.update(sitefit="b"*64), "inlays.*sitefit")
        self.reject("src/view/grounds/inlays.json", lambda d: next(iter(d["pieces"].values())).clear(), "inlays")
        self.reject("src/view/botany/pathRoots.json", lambda d: d.update(fit="c"*64), "pathRoots.*sitefit")
        self.reject("src/view/botany/pathRoots.json", lambda d: d["groups"].pop(), "pathRoots")
        self.reject("src/view/botany/pathRoots.json", lambda d: d["groups"][0].update(sha256="d"*64), "pathRoots")
        self.reject("src/adapters/streetDecks.json", lambda d: d["hsapron"]["parts"].clear(), "streetDecks")

    def test_course_bounds(self):
        courses = "src/view/grounds/roadCourses.json"
        self.reject(courses, lambda d: d.update(geometry="0"*64), "roadCourses.*geometry")
        self.reject(courses, lambda d: d.pop("relief"), "roadCourses.*relief")
        self.reject(courses, lambda d: d["hosts"][0]["donors"].clear(), "roadCourses")
        self.reject(courses, lambda d: d.update(bounds=[]), "roadCourses.bounds")
        source = json.loads((qa["ENGINE"] / courses).read_bytes())
        if "bounds" in source:
            self.reject(courses, lambda d: d.pop("bounds"), "roadCourses.bounds")
            row = source["bounds"][0]
            for bad in ([row, row], [row[:-1]], [[-1, *row[1:]]], [[row[0], 0.5, *row[2:]]],
                        [[row[0], row[4] + 1, *row[2:]]]):
                with self.subTest(bounds=bad):
                    self.reject(courses, lambda d: d.update(bounds=bad), "roadCourses.bounds")

    def test_preflight_precedes_large_jobs(self):
        def stop(_):
            raise ValueError("binding-preflight")
        for mode in ("inputs", "geometry", "world"):
            with self.subTest(mode=mode), patch.object(sys, "argv", ["terrain.py", mode]), \
                    patch.dict(qa["main"].__globals__, check_bindings=stop, **{mode: self.fail}):
                with self.assertRaisesRegex(ValueError, "binding-preflight"):
                    qa["main"]()


class Terrain(unittest.TestCase):
    def test_world_picks_up_new_map_regressions_and_keeps_the_required_suite(self):
        with TemporaryDirectory() as tmp:
            engine = Path(tmp) / "engine"
            tests = engine / "tests"
            tests.mkdir(parents=True)
            for name in qa["TESTS"]:
                (tests / (name + ".test.ts")).touch()
            added = ("authored-finishes.test.ts", "mounted-finishes.test.ts", "road-joint-survey.test.ts",
                     "map-entrances.test.ts", "map-new-porch.test.ts", "historic-steps.test.ts", "admin-steps.test.ts",
                     "yuquan-deck.test.ts", "yuquan-walls.test.ts", "map-huijing-joints.test.ts",
                     "residence-parapets.test.ts", "campus-deck.test.ts", "ningyin-steps.test.ts", "ground-stone-course.test.ts", "ground-stair-paving.test.ts",
                     "teaching-steps.test.ts", "admin-arc-steps.test.ts", "poyang-deck.test.ts",
                     "entry-survey.test.ts", "entry-adjacent.test.ts", "ground-adjacent.test.ts",
                     "map-huijing-pits.test.ts", "map-east-verges.test.ts", "map-channel.test.ts",
                     "ground-edges.test.ts", "history-hall.test.ts", "admin-hall.test.ts",
                     "ground-rims.test.ts", "ground-dingying-kerb.test.ts", "ground-yanshan-curb.test.ts",
                     "ground-admin-stone.test.ts", "print-rim.test.ts", "huashan-junction.test.ts",
                     "witness-head.test.ts", "qilin-paint.test.ts", "qilin-portal.test.ts",
                     "road-foot.test.ts", "road-detours.test.ts", "road-new.test.ts", "map-road-lane.test.ts",
                     "library-screen.test.ts", "map-library-roof.test.ts", "ground-huashan-sills.test.ts", "ground-yanshan-road.test.ts",
                     "zhiyuan-steps.test.ts", "xiyuan-steps.test.ts", "zhiyuan-root.test.ts",
                     "ground-landing.test.ts", "pitch-bank.test.ts", "ground-arena-plaza.test.ts",
                     "ground-arena-road.test.ts", "ground-huijing-west.test.ts", "taishan-driveway.test.ts",
                     "ruyuan-road.test.ts", "xiyuan-grade.test.ts", "observatory-bed.test.ts", "walk-contour.test.ts",
                     "observatory-return.test.ts", "yanshan-cap-steps.test.ts", "ground-huijing-earth.test.ts",
                     "ground-earth-returns.test.ts", "ground-fan-tape.test.ts", "ground-water-bed.test.ts",
                     "ground-return-pairs.test.ts", "ground-return-courses.test.ts")
            for name in (*added, "retired-steps.test.mjs", "map-source.ts", "other.test.ts"):
                (tests / name).touch()
            files = qa["world_tests"](engine)
            self.assertEqual(len(files), len(set(files)))
            for name in added:
                self.assertIn("tests/" + name, files)
                self.assertTrue(scope([("A", "engine/tests/" + name)])["terrain"])
                self.assertEqual(planner["discovered_case"]("engine/tests/" + name), "node")
            self.assertNotIn("tests/map-source.ts", files)
            self.assertNotIn("tests/other.test.ts", files)
            survey = Path(tmp) / "tools/terrain_survey"
            survey.mkdir(parents=True)
            for recipe in ("hall_five", "historic_steps", "admin_steps", "poyang_deck",
                           "yuquan_deck", "ningyin_bridge", "teaching_court", "ground_edges",
                           "ground_rims", "dingying_rim", "road_openings", "admin_stone",
                           "yanshan_asphalt", "xiyuan_steps", "zhiyuan_steps", "arena_plaza", "pitch_bank",
                           "arena_chords", "huijing_verge", "taishan_driveway", "ruyuan_road", "xiyuan_grade",
                           "observatory_apron", "yanshan_cap", "huijing_earth", "earth_returns"):
                (survey / (recipe + ".py")).touch()
            for source in ("scripts/inspection/entries/flights.ts", "src/view/historyHall/profile.ts",
                           "scripts/inspection/sitefit/groundLanding.ts",
                           "src/view/adminHall/fit.ts", "scripts/inspection/sitefit/huijing_joints.py",
                           "src/view/residenceParapets.json", "src/content/yuquanWalls.ts", "src/systems/bareGround.ts",
                           "src/content/roadLane.ts", "src/content/roadWalk.ts",
                           "scripts/inspection/sitefit/detours.ts", "src/content/huashanSills.ts",
                           "src/content/fanTape.ts", "scripts/inspection/sitefit/rimReturns.ts",
                           "src/view/grounds/returnCourses.ts", "src/view/water/bed.ts",
                           "src/view/libraryScreen.json", "src/content/infoLouvers.ts"):
                (engine / source).parent.mkdir(parents=True, exist_ok=True)
                (engine / source).touch()
            for case in ("map-entrances", "historic-steps", "admin-steps", "poyang-deck", "teaching-steps",
                         "yuquan-deck", "yuquan-walls", "ningyin-steps", "map-huijing-joints", "residence-parapets",
                         "ground-edges", "entry-survey", "history-hall", "admin-hall",
                         "ground-rims", "ground-dingying-kerb", "ground-yanshan-curb", "ground-admin-stone",
                         "road-detours", "road-foot", "map-road-lane", "ground-huashan-sills",
                         "ground-yanshan-road", "library-screen", "map-library-roof", "xiyuan-steps", "zhiyuan-steps",
                         "zhiyuan-root", "ground-landing", "pitch-bank", "ground-arena-plaza", "ground-arena-road",
                         "ground-huijing-west", "taishan-driveway", "ruyuan-road", "xiyuan-grade",
                         "observatory-return", "yanshan-cap-steps", "ground-huijing-earth", "ground-earth-returns",
                         "ground-fan-tape", "ground-return-pairs", "ground-water-bed", "ground-return-courses",
                         "observatory-bed", "walk-contour"):
                test = tests / (case + ".test.ts")
                test.unlink()
                with self.assertRaisesRegex(ValueError, case):
                    qa["world_tests"](engine)
                test.touch()
            (tests / "map-threshold.test.ts").unlink()
            with self.assertRaisesRegex(ValueError, "map-threshold"):
                qa["world_tests"](engine)

    def test_projection_comparison_runs_only_for_installed_scene_and_its_checks(self):
        for path in ("engine/src/content/xiyuanWest.ts", "engine/src/content/huashanSports.ts",
                     "engine/src/view/xiyuanWest.ts", "engine/src/view/huashanEastMeshes.ts",
                     "engine/content/campus/atlas.json", "engine/public/campus/relief.bin.gz",
                     "engine/src/view/fixtureDistance.ts", "engine/src/view/grounds/returnCourses.ts",
                     "engine/src/content/fanTape.ts", "engine/src/adapters/mapGeometryPages.ts",
                     "engine/src/content/load.ts", "engine/src/content/modelRefs.ts",
                     "engine/scripts/inspection/sitefit/overflight.py", "engine/scripts/inspection/sitefit/fixed.py",
                     "engine/scripts/inspection/sitefit/section.py", "engine/scripts/inspection/sitefit/parcel_grades.py",
                     "engine/scripts/inspection/sitefit/void_faces.py", "engine/scripts/inspection/sitefit/void_cover.py",
                     "engine/scripts/inspection/sitefit/grade_models.py", "engine/scripts/inspection/sitefit/overlap_ground.py",
                     "engine/scripts/inspection/sitefit/overlap_lawn.py", "engine/scripts/inspection/sitefit/overlap.py",
                     "engine/scripts/inspection/sitefit/overlap_delta.py",
                     "engine/scripts/inspection/sitefit/retreat.py", "engine/scripts/inspection/sitefit/bake_courses.py",
                     "engine/scripts/inspection/sitefit/courseMasks.ts", "engine/src/view/grounds/roadCourses.ts",
                     "engine/src/view/grounds/roadCourses.json", "engine/src/view/runhuaEaves.json",
                     "engine/scripts/build.mjs", "engine/scripts/campus/roadCells.ts", "engine/src/app/assets.ts",
                     "engine/scripts/inspection/sitefit/ground_voids.py", "engine/scripts/inspection/sitefit/review_pair.py",
                     "tools/ci/review.py", ".github/workflows/engine-qa.yml"):
            plan = scope([("M", path)])
            self.assertTrue(plan["pair"] and plan["terrain"] and plan["web"], path)
        for path in ("src/districts/xx/source.blend", "tools/terrain_survey/earth_returns.py",
                     "engine/src/kernel/copingFoot.ts", "engine/tests/observatory-return.test.ts",
                     "engine/scripts/inspection/sitefit/test_review_pair.py", "engine/content/campus/README.md"):
            self.assertFalse(scope([("A", path)])["pair"], path)
        self.assertTrue(scope([("M", "engine/src/kernel/copingFoot.ts")])["terrain"])
        self.assertTrue(scope([], full=True)["pair"])

    def test_ground_sources_assembly_and_regressions_are_routed(self):
        for path in ("src/campus/landmarks/landmarks.py", "src/campus/bridge.py", "tools/preview_landmark.py",
                     "src/seasons/architecture.py", "src/seasons/places.py", "src/scau-campus/src/mesh.py",
                     "src/campus/fields.py", "src/campus/underfoot24.py", "src/campus/retake26/windows.py"):
            plan = scope([("M", path)])
            self.assertTrue(plan["source_change"] and plan["ground_inputs"] and not plan["terrain"], path)
        for path in ("engine/content/venues/garage.json", "engine/content/packs/eastlab.json", "tools/ci/terrain-installed.mjs",
                     "engine/scripts/inspection/library/terrain-owners.json", "engine/src/content/openings.ts",
                     "engine/src/content/walkLips.json", "engine/src/content/retiredSides.ts",
                     "engine/src/kernel/retiredFoot.ts", "tools/terrain_survey/ground_rims.receipt.json",
                     "engine/src/content/courtBeds.ts", "engine/src/kernel/stairs.ts", "engine/src/view/pageGeometry.ts",
                     "engine/scripts/campus/structures/entrances.py", "engine/scripts/inspection/hs48/world.py",
                     "engine/scripts/inspection/zijingeast/export.py", "engine/scripts/inspection/sitefit/overlap.py",
                     "engine/scripts/inspection/sitefit/test_overlap.py", "tools/terrain_survey/course_beds.json",
                     "tools/terrain_survey/foot_slope.py", "tools/terrain_survey/test_grade_breaks.py",
                     "tools/terrain_survey/entrance_bake.py", "tools/terrain_survey/hall_five.py",
                     "tools/terrain_survey/ground_edges.py", "tools/terrain_survey/historic_steps.py",
                     "tools/terrain_survey/admin_steps.py", "tools/terrain_survey/tian_bed.py",
                     "tools/terrain_survey/admin_approaches.py", "tools/terrain_survey/new_site/treads.json",
                     "tools/terrain_survey/new_site/compose.py",
                     "tools/terrain_survey/qilin_road.py", "tools/terrain_survey/paved_walks.py",
                     "tools/terrain_survey/poyang_deck.py", "tools/terrain_survey/test_poyang_deck.py",
                     "engine/src/view/grounds/poyangDeck.ts", "engine/src/view/grounds/poyangTrim.json",
                     "engine/src/content/roadProfile.ts", "engine/src/content/stoneCourse.ts",
                     "engine/src/content/teachingCourt.ts", "engine/scripts/inspection/entries/flights.ts",
                     "engine/src/content/huashanSills.ts", "engine/src/content/zhiyuanGlass.ts",
                     "engine/src/content/yanshanRoad.json", "engine/src/view/libraryScreen.json",
                     "engine/src/view/libraryStairs.ts", "engine/tests/library-stairs.test.ts",
                     "engine/src/adapters/streetDecks.json", "engine/src/view/streetDecks.ts",
                     "engine/src/view/authoredFinishes.ts",
                     "engine/src/view/modelSource.ts",
                     "engine/scripts/inspection/sitefit/roadLinks.ts", "engine/tests/road-links.test.ts",
                     "engine/src/content/infoLouvers.json", "engine/src/content/infoLouvers.ts",
                     "engine/src/content/yanshanFootings.ts", "engine/src/kernel/landingUpgrade.ts",
                     "engine/src/kernel/zhiyuanUpgrade.ts", "engine/tests/shuttle-service.test.ts",
                     "engine/src/content/lectureSteps.ts", "engine/src/content/qilinPortal.ts",
                     "engine/src/content/adminBed.json", "engine/src/content/adminCourses.json",
                     "engine/src/content/adminStone.json", "engine/src/content/dingyingKerb.ts",
                     "engine/src/content/dingyingRoof.json", "engine/src/content/dingyingRoof.ts",
                     "engine/src/content/groundRims.ts", "engine/src/content/roadOpenings.json",
                     "engine/src/content/fanTape.ts", "engine/src/systems/bareGround.ts",
                     "engine/tests/walk-contour.test.ts", "engine/tests/observatory-bed.test.ts",
                     "engine/src/content/ningyinRail.ts", "engine/src/content/yuquanGrade.ts",
                     "engine/src/content/pavingBed.ts", "engine/src/content/stairPaving.ts",
                     "engine/src/content/veterinaryFootings.ts", "engine/tests/water-programs.test.ts",
                     "engine/src/content/stairPaving.json", "engine/src/view/grounds/yuquanDeck.ts",
                     "engine/src/kernel/lectureUpgrade.ts", "engine/src/kernel/seatingUpgrade.ts",
                     "engine/src/kernel/bridgeUpgrade.ts", "tools/terrain_survey/yuquan_deck.py",
                     "engine/src/kernel/archUpgrade.ts", "engine/src/kernel/yuquanUpgrade.ts",
                     "engine/src/view/detailSpans.ts", "engine/src/view/residenceParapets.json",
                     "engine/src/content/yuquanWalls.ts", "engine/src/view/grounds/huijingJoints.json",
                     "tools/terrain_survey/maker_south.json", "tools/terrain_survey/court_lawn.py",
                     "engine/scripts/inspection/adminHall/glass.py", "engine/src/view/adminHall/fit.ts",
                     "engine/src/view/adminHall/index.json", "engine/tests/test_flight_plaza.py",
                     "tools/terrain_survey/paved_walks.json",
                     "engine/scripts/inspection/historyHall/fit.py", "engine/scripts/inspection/flicker.mjs",
                     "engine/src/view/historyHall/fit.ts", "engine/src/view/grounds/groundEdges.ts",
                     "engine/src/content/groundEdges.ts", "engine/src/content/entrance.ts",
                     "engine/src/content/entryKerb.ts", "engine/src/kernel/entryUpgrade.ts", "engine/src/content/compiler.ts",
                     "engine/src/view/glazing.ts", "engine/src/view/pick.ts", "engine/src/view/sourceRanges.ts",
                     "engine/scripts/qa/support-pages.ts", "engine/scripts/inspection/r79_blender.py",
                     "engine/tests/road_support_test.py", "engine/tests/r79_blender_test.py",
                     "engine/src/view/projection.ts", "engine/tests/test_architecture.py",
                     "engine/tests/test_map_entrances.py", "engine/tests/test_terrain_paths.py",
                     "engine/tests/test_huashan_rebase.py", "src/campus/terrain74/requirements.txt",
                     *("engine/" + f for f in qa["world_tests"](qa["ENGINE"]))):
            plan = scope([("D", path)])
            self.assertTrue(plan["terrain"] and plan["web"], path)

    def test_near_detail_changes_and_deletions_receive_geometry_checks(self):
        path = "engine/tests/detail-packets.test.ts"
        self.assertEqual(planner["discovered_case"](path), "node")
        for file in (path, "engine/scripts/inspection/continuity/facades.py",
                     "engine/scripts/inspection/continuity/source_audit.py",
                     "engine/content/authoring/detail-sources.json", "engine/src/view/detailPackets.ts",
                     "engine/public/campus/parts/wing.bin.gz", "engine/tests/test_map_continuity.py"):
            for change in ("M", "D"):
                self.assertTrue(scope([(change, file)])["terrain"], file)

    def test_geometry_discovery_rejects_skips_and_separates_module_names(self):
        with TemporaryDirectory() as tmp, redirect_stdout(io.StringIO()):
            for value in (1, 2):
                path = Path(tmp) / str(value)
                path.mkdir()
                (path / "section.py").write_text(f"edition = {value}\n", encoding="utf-8")
                (path / "test_geometry.py").write_text(
                    "import unittest, section\nclass Case(unittest.TestCase):\n"
                    f"    def test_section(self): self.assertEqual(section.edition, {value})\n", encoding="utf-8")
                self.assertEqual(qa["python_tests"](path, "test_*.py"), 1)
            blank = path / "test_empty.py"
            blank.touch()
            with self.assertRaisesRegex(ValueError, "未注册用例"):
                qa["python_tests"](path, "test_*.py")
            blank.unlink()
            (path / "test_skip.py").write_text(
                "import unittest\nclass Case(unittest.TestCase):\n"
                "    def test_skip(self): self.skipTest('missing source')\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "跳过"):
                qa["python_tests"](path, "test_*.py")

    def test_porch_walk_requires_original_row_support_and_full_return_on_this_build(self):
        check = qa["porch_evidence"]
        point = [1, 2, 3]
        host = dict(key="12", index=2, route=dict(centers=[point]))
        walk = dict(id="campus.plot.12.entry-2", row=3, offset=0, door=point, threshold=point, foot="tread",
                    stage="complete", support=["tread"], ticks=2, distance=3, end=[0, 0, 0],
                    trace=[[1, *point, 1], [2, 0, 0, 0, 1]])
        report = dict(version="a"*64, source="survey", before=False, replaced=[], results=[walk])
        expected = ({3: host}, 0., report["version"], "survey")
        self.assertEqual(check(report, *expected), 1)
        for change in (dict(version="b"*64), dict(source="other"), dict(before=True), dict(replaced=[dict(row=3)]),
                       dict(results=[]), dict(results=[walk, walk])):
            with self.assertRaises(ValueError):
                check(dict(report, **change), *expected)
        for change in (dict(row=7), dict(id="another"), dict(foot="soil"), dict(offset=.3),
                       dict(stage="descent"), dict(error="blocked"), dict(trace=[]), dict(end=point)):
            with self.assertRaises(ValueError):
                check(dict(report, results=[dict(walk, **change)]), *expected)

    def test_upstream_only_and_assembled_are_different(self):
        src = "src/districts/huashan/dorm_12_13/six.py"
        asset = "engine/public/models/hsyard.glb.gz"
        for path in ("src/campus/terrain74/inputs/geo/base.json", src, "models/xiyuan/source.py",
                     "src/campus/terrain74/street-seeds.npz", "tools/site_patch/restore.py"):
            data = scope([("M", path)])
            self.assertTrue(data["source_change"] and data["ground_inputs"] and data["rules"], path)
            self.assertFalse(data["asset_change"] or data["terrain"], path)
        both = scope([("D", asset), ("M", src)])
        self.assertTrue(all(both[k] for k in ("asset_change", "source_change", "ground_inputs", "terrain", "web")))
        for changed in (asset, "engine/src/content/siteFit.ts", "engine/public/campus/surface.bin.gz",
                        "engine/content/authoring/huashan/index.json", "engine/content/venues/grounds.json",
                        "engine/src/view/grounds/verge.ts", "engine/src/view/roadOverlay.ts",
                        "engine/tests/map-roadbed.test.ts", "engine/scripts/qa/terrain.ts",
                        "engine/scripts/qa/routes.ts", "engine/src/systems/route.ts", "engine/src/systems/roadPlanner.ts",
                        "engine/tests/pathing.test.ts", "engine/tests/fleet.test.ts",
                        "engine/tests/zijing.test.ts", "engine/tests/taishan-express.test.ts",
                        "engine/scripts/inspection/districts/walk.ts", "engine/scripts/inspection/sitefit/gallery.py",
                        "engine/src/content/landscape-kit.json", "engine/src/adapters/artSources.ts",
                        "engine/scripts/art/inventory.mjs", "engine/src/view/botany/understory.ts",
                        "engine/tests/map-gallery.test.ts", "engine/tests/transit.test.ts"):
            plan = scope([("D", changed)])
            self.assertTrue(plan["terrain"] and plan["web"], changed)
        self.assertTrue(scope([], full=True)["terrain"])
        self.assertTrue(scope([], full=True)["ground_inputs"])

    def test_shelf_scope_and_installed_art(self):
        for name in ("shelf.html", "shelf-check.mjs", "shelf-render.mjs", "shelf.mjs", "upstream.mjs", "upstream.test.mjs"):
            data = scope([("M", "engine/scripts/inspection/library/" + name)])
            self.assertTrue(data["art"] and data["web"], name)
            self.assertFalse(data["ground_inputs"] or data["terrain"], name)
        for path in ("engine/public/models/linfeng.glb.gz", "engine/content/authoring/roads/qnsouth.json",
                     "engine/src/content/landscape-kit.json", "engine/scripts/art/inventory.mjs",
                     "engine/src/view/flightPlate.ts", "engine/src/adapters/artSources.ts",
                     "engine/src/adapters/streetDecks.json", "engine/src/view/streetDecks.ts",
                     "engine/src/view/authoredFinishes.ts",
                     "engine/scripts/inspection/sitefit/street_decks.py", "engine/src/adapters/commonsDecks.json"):
            data = scope([("D", path)])
            self.assertTrue(data["art"] and data["web"] and data["terrain"], path)
        for path in ("src/districts/huashan/dorm_12_13/six.py", "src/districts/yanshan/tianhe_archives/front.jpg"):
            data = scope([("M", path)])
            self.assertTrue(data["art"] and data["web"])
            self.assertFalse(data["asset_change"] or data["terrain"])
        for path in ("engine/scripts/inspection/library/README.md",
                     "engine/docs/campus-art.md", "engine/src/ui/avatar.ts", "engine/src/kernel/physics.ts"):
            self.assertFalse(scope([("M", path)])["art"], path)
        self.assertTrue(scope([], full=True)["art"])

    def test_reuse_and_flight_tools_trigger_their_own_checks(self):
        for name in ("components.json", "components.ts", "part-viewer.mjs", "part-shelf.html",
                     "impact.mjs", "impact.test.mjs", "assembly-impact.mjs", "build_parts.py",
                     "part_cache.py", "tree-check.mjs", "tree_parts.py", "grove_blend.py"):
            d = scope([("M", "engine/scripts/inspection/library/" + name)])
            self.assertTrue(d["art"] and d["web"], name)
            self.assertFalse(d["terrain"], name)
        for path in ("tools/gamekit/export_huashan.py", "game/roads/landmarks/middle.ply.gz"):
            d = scope([("M", path)])
            self.assertTrue(d["source_change"] and d["art"] and d["ground_inputs"])
            self.assertFalse(d["asset_change"] or d["terrain"])
        for name in ("botany", "map-shore", "map-threshold", "footpath-assembly", "garage-overhead",
                     "tree-finishes", "survey-road-support", "shore-assembly", "west-street", "street", "seat-restore", "relief-restore", "tree-stands"):
            self.assertIn(name, qa["TESTS"])
            self.assertTrue(scope([("M", f"engine/tests/{name}.test.ts")])["terrain"])
        self.assertTrue(scope([("M", "engine/scripts/qa/path-driver.ts")])["terrain"])

    def test_flight_plaza_checks_run_with_the_public_raster_inputs(self):
        with TemporaryDirectory() as tmp:
            engine = Path(tmp)
            (engine / "scripts/inspection/sitefit").mkdir(parents=True)
            (engine / "scripts/inspection/sitefit/huijing_pits.py").touch()
            (engine / "tests").mkdir()
            for name in ("cache", "reuse", "adjacent"):
                (engine / f"tests/test_flight_{name}.py").touch()
            cases = []
            with patch.dict(qa["geometry"].__globals__, ENGINE=engine, python_tests=lambda _, name: cases.append(name) or 1):
                with self.assertRaisesRegex(ValueError, "汇景"):
                    qa["geometry"]()
                (engine / "tests/test_flight_plaza.py").touch()
                qa["geometry"]()
            self.assertCountEqual([p for p in cases if p.startswith("test_flight_")],
                                  ["test_flight_reuse.py", "test_flight_plaza.py", "test_flight_adjacent.py"])
            self.assertEqual(planner["discovered_case"]("engine/tests/test_flight_plaza.py"), "python")

    def test_single_piece_of_a_survey_still_tests_the_assembled_campus(self):
        for name in ("pitchBank", "arenaPlaza", "taishanDriveway", "yanshanPorch",
                     "ruyuanRoad", "xiyuanGrade", "nextPlaza", "nextBank", "nextPorch"):
            for ext in ("ts", "json"):
                path = f"engine/src/content/{name}.{ext}"
                self.assertTrue(scope([("M", path)])["terrain"], path)
        for helper in ("courtFoot", "gradedCabin", "gradedFoot", "poyangUpgrade", "retainedSole"):
            path = f"engine/src/kernel/{helper}.ts"
            self.assertTrue(scope([("M", path)])["terrain"], path)
        for name in ("pitch-bank", "taishan-driveway", "xiyuan-grade", "zhiyuan-root",
                     "ruyuan-road", "east-plaza", "east-porch"):
            path = f"engine/tests/{name}.test.ts"
            self.assertEqual(planner["discovered_case"](path), "node", path)
            self.assertTrue(scope([("A", path)])["terrain"], path)
            self.assertTrue(scope([("D", path)])["terrain"], path)

    def test_terrain_bakes_and_tree_addresses_trigger_the_installed_checks(self):
        for path in ("engine/src/content/reliefAccess.ts", "engine/src/adapters/treeIdentity.ts",
                     "engine/src/kernel/streetUpgrade.ts", "engine/scripts/inspection/library/tree-roots.ts",
                     "engine/scripts/inspection/sitefit/grade_models.py", "engine/tests/test_flight_cache.py",
                     "engine/scripts/inspection/library/tree-stands.ts",
                     "tools/terrain_survey/west_course.json", "tools/terrain_survey/grade_surface.py",
                     "tools/terrain_survey/test_street.py", "tools/terrain_survey/street_access.py"):
            change = scope([("M", path)])
            self.assertTrue(change["terrain"] and change["web"], path)
            self.assertFalse(change["asset_change"], path)
        for path in ("tools/terrain_survey/RELIEF.md", "tools/terrain_survey/tree_map/map.js",
                     "tools/terrain_survey/desk.py", "tools/terrain_survey/capacity.py",
                     "tools/terrain_survey/tree_map.py"):
            self.assertFalse(scope([("M", path)])["terrain"], path)

    def test_docs_game_and_skills(self):
        for path in ("engine/src/ui/avatar.ts", "engine/content/campus/README.md",
                     "engine/src/content/portrait.ts", "engine/src/kernel/dialogueUpgrade.ts",
                     "src/campus/terrain74/README.md", "game/packs/example.json"):
            data = scope([("M", path)])
            self.assertFalse(data["terrain"] or data["ground_inputs"], path)
        for path in ("engine/.agents/skills/wushan-character/SKILL.md", ".agents/skills/wushan-site-edit/SKILL.md"):
            data = scope([("M", path)])
            self.assertTrue(data["rules"])
            self.assertFalse(data["terrain"] or data["web"])

    def test_arrival_requires_the_correct_build_and_completed_transfer(self):
        check = qa["arrivals"]
        landings = [dict(id="hall", version="a"), dict(id="court", version="a")]
        hall = dict(landings[0], ok=True, gap=0, route=dict(reachable=True))
        court = dict(landings[1], ok=True, gap=0, route=dict(reachable=True, transfer=dict(destination="court")),
                     transfer=dict(ok=True, arrived=True, gap=.01, landing=.01))
        self.assertEqual(check([court, hall], landings), 2)
        for case in ([hall], [hall, hall], [court, dict(hall, version="b")],
                     [court, dict(hall, route=dict(reachable=True, approach=True))],
                     [hall, dict(court, transfer=None)],
                     [hall, dict(court, transfer=dict(court["transfer"], landing=70))],
                     [hall, dict(court, transfer=dict(court["transfer"], arrived=False))]):
            with self.assertRaises(ValueError):
                check(case, landings)

    def test_valid_archive_and_bad_transforms(self):
        road = dict(id=815, part=0, width_m=4, bbox=[0, 0, 3, 4], xy=[[0, 0], [3, 4]], length_m=5)
        lines = {"815/ext@0,0": road["xy"]}
        check = qa["network"]
        self.assertEqual(check([road], lines), (1, 1))
        for change in (dict(width_m=-1), dict(bbox=[1, 0, 3, 4]), dict(xy=[[0, 0], [0, 0]]),
                       dict(xy=[[0, 0], [float("nan"), 3]]), dict(length_m=10)):
            with self.assertRaises(ValueError):
                check([{**road, **change}], lines)
        with self.assertRaises(ValueError):
            check([road, road], lines)
        with self.assertRaises(ValueError):
            check([road], {"815": [[0, 0]]})

    def test_cases_cover_every_file_once_and_reject_empty_or_invalid_shards(self):
        split = qa["case_files"]
        for files in (qa["world_tests"](qa["ENGINE"]), list(range(11))):
            lanes = [split(files, i, 4) for i in range(4)]
            self.assertEqual(sorted(f for lane in lanes for f in lane), files)
            self.assertTrue(all(lanes))
            self.assertEqual(split(files, 0, 1), files)
        for slot, count in [(-1, 4), (1, 1), (0, 0), (0, 3)]:
            with self.assertRaisesRegex(ValueError, "无效地形测试分组"):
                split(["one", "two"], slot, count)

    def test_empty_or_partial_tap_does_not_pass(self):
        good = "# tests 9\n# pass 9\n# fail 0\n# skipped 0\n# cancelled 0\n# todo 0\n"
        self.assertEqual(qa["unit_count"](good), 9)
        with self.assertRaisesRegex(ValueError, "运行完整"):
            qa["unit_count"](good, [f"tests/map-{i}.test.ts" for i in range(10)])
        for path in ("tests/map-entrances.test.ts", "/tmp/engine/tests/retired-steps.test.mjs"):
            with self.assertRaisesRegex(ValueError, "未注册用例"):
                qa["unit_count"](f"# Subtest: {path}\nok 9 - {path}\n" + good)
        for log in ("", good.replace("9", "0"), good.replace("skipped 0", "skipped 1"),
                    good.replace("pass 9", "pass 8"), good.replace("cancelled", "other")):
            with self.assertRaises(ValueError):
                qa["unit_count"](log)

    def test_physically_incomplete_results_do_not_pass(self):
        landing = dict(id="test", okay=True, grounded=True, support={"id": "tread"}, diff=.11)
        for records in ([], [landing, landing], [dict(landing, support=None)], [dict(landing, grounded=False)]):
            with self.assertRaisesRegex(ValueError, "落点|落脚"):
                qa["evidence"](records, [], [])
        with self.assertRaisesRegex(ValueError, "过桥"):
            qa["evidence"]([landing], [], [])

    def test_drive_requires_every_direction_and_vehicle_on_the_recorded_version(self):
        check = qa["drive_evidence"]
        version = "f" * 64
        road = dict(name="hill", way="97854.1", start=39, end=2)
        entry = dict(name="hill", way=road["way"], id="fleet.blue", stage="arrived",
                     end=2.05, goal=.51, travel=36.8, version=version)
        car = dict(entry, id="fleet.arrow")
        self.assertEqual(check([road], [entry, car], version), 2)
        for plan in ([], [road, road], [dict(road, vehicles=[])], [dict(road, start=2)],
                     [dict(road, vehicles=["fleet.blue", "fleet.blue"])]):
            with self.assertRaises(ValueError):
                check(plan, [entry, car], version)
        for rows in ([], [entry], [entry, entry], [entry, car, car]):
            with self.assertRaises(ValueError):
                check([road], rows, version)
        for patch in (dict(first={"target": "wall"}), dict(way="97854.2"), dict(error="jam"),
                      dict(version="c" * 64), dict(stage="parked"), dict(end=5), dict(goal=8),
                      dict(travel=1), dict(travel=float("inf")), dict(goal=float("nan"))):
            with self.assertRaises(ValueError):
                check([road], [entry, dict(car, **patch)], version)

    def test_roads_require_both_directions_and_each_turn_in_order(self):
        plan = [{"name": "花箱", "points": [[0, 0], [2, 0], [2, 2]]}]
        good = dict(name="花箱", error="", reverse=False, air=0, wet=0, events=[], contacts=[],
                    trace=[[0, 1, 0], [2, 1, 0], [2, 1, 2]], end=[2, 1, 2], distance=0, maxStep=.01)
        back = dict(good, trace=good["trace"][::-1], end=[0, 1, 0], reverse=True)

        def test(rows, version="new"):
            return qa["turn_evidence"](plan, dict(report=rows, version=version), "new")

        self.assertEqual(test([good, back]), 2)
        for rows in ([], [good], [back, back], [dict(good, trace=good["trace"][::2]), back],
                     [dict(good, contacts=[{}]), back], [good, dict(back, air=1)]):
            with self.assertRaises(ValueError):
                test(rows)
        with self.assertRaises(ValueError):
            test([good, back], "old")

    def test_departure_cannot_borrow_another_door_or_a_stale_walk(self):
        check = qa["departures"]
        anchors = {"a": "v1"}
        plan = {"exit": {"path": "walk.f", "from": "a"}}
        walk = dict(plan["exit"], version="v1", step=120, metres=4, passed=True, swimming=0, longest=2)
        self.assertEqual(check(plan, {"exit": walk}, anchors), {"a"})
        for patch in ({"from": "b"}, dict(path="walk.g"), dict(version="v2"), dict(metres=.2),
                      dict(longest=42), dict(passed=False), dict(step=0), dict(swimming=9)):
            with self.assertRaises(ValueError):
                check(plan, {"exit": dict(walk, **patch)}, anchors)
        with self.assertRaises(ValueError):
            check(plan, {}, anchors)

    def test_report_detects_missing_or_skipped_steps(self):
        job = lambda **data: dict(result="success", outputs=data)
        flags = dict(art="true", terrain="true", pair="true", ground_inputs="true", web="true", rules="true", districts="false")
        jobs = dict(check=job(**flags), web=job(terrain="success", art="success", pair="success"), rules=job(ground_inputs="success"),
                    districts=dict(result="skipped"))
        for name, field in (("web", "terrain"), ("web", "pair"), ("web", "art"), ("rules", "ground_inputs")):
            for value in ("skipped", "", "cancelled", "failure"):
                _, bad = render({**jobs, name: job(**{**jobs[name]["outputs"], field: value})}, event="push", draft=False, preview=False)
                self.assertTrue(bad, field)
        text, bad = render(jobs, event="push", draft=False, preview=False)
        self.assertFalse(bad)
        self.assertIn("地形输入通过", text)
        self.assertIn("装配地形通过", text)
        self.assertIn("全校开口对照通过", text)
        self.assertIn("美术库通过", text)


if __name__ == "__main__":
    unittest.main()
