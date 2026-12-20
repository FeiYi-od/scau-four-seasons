# /// script
# requires-python = "==3.12.*"
# dependencies = ["numpy==2.5.5", "scipy==1.18.1"]
# ///
# SPDX-License-Identifier: MIT
"""Rebuild one WSFC v6 portrait resource. See docs/sculpt-build.md."""

import argparse
import gzip
import json
import os
import shutil
import struct
import subprocess
import sys
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[3]
ART = ROOT / "art" / "atelier"
SCRIPTS = ROOT / "scripts" / "atelier"


def summary(blob: bytes, neutral: bytes, forms: tuple[str, ...], landmarks: dict) -> dict:
    """Verify the Node pass and fingerprint each independent WSFC block."""
    data = gzip.decompress(blob)
    n, faces = struct.unpack_from("<HH", neutral, 6)
    geometry_end = 10 + n * 33 + faces * 8
    visibility_end = geometry_end + n * 4
    if (
        data[:6] != b"WSFC\x06\0"
        or data[6:geometry_end] != neutral[6:]
        or len(data) != visibility_end + 4 * 256 * 352 * 4
    ):
        raise ValueError("Invalid WSFC v6 layout or unexpected change to neutral geometry")
    return {
        "format": "WSFC-v6",
        "vertices": n,
        "faces": faces,
        "landmarks": len(landmarks),
        "formSha256": {
            name: sha256(neutral[10 + i * n * 8 : 10 + (i + 1) * n * 8]).hexdigest()
            for i, name in enumerate(forms)
        },
        "geometrySha256": sha256(neutral).hexdigest(),
        "visibilitySha256": sha256(data[geometry_end:visibility_end]).hexdigest(),
        "pigmentSha256": sha256(data[visibility_end:]).hexdigest(),
        "payloadSha256": sha256(data).hexdigest(),
        "packedSha256": sha256(blob).hexdigest(),
        "bytes": len(blob),
    }


def check_baseline(report: dict) -> None:
    expected = json.loads(Path(__file__).with_name("baseline.json").read_bytes())
    if report != expected:
        differences = sorted(k for k in expected.keys() | report.keys() if expected.get(k) != report.get(k))
        if report["payloadSha256"] == expected.get("payloadSha256") and "packedSha256" in differences:
            raise ValueError("WSFC payload matches but gzip differs. Check --node and its zlib version.")
        raise ValueError("Portrait baseline mismatch: " + ", ".join(differences))


def build(output: Path, node: str, check: bool) -> dict:
    # Do not resolve a dangling output symlink: it is an existing entry.
    output = output.absolute()
    if os.path.lexists(output):
        raise FileExistsError(f"Refusing to overwrite {output}")
    executable = shutil.which(node)
    if not executable:
        raise FileNotFoundError(f"Node executable not found: {node}")
    binary = Path(executable).absolute()
    sys.dont_write_bytecode = True
    from cage import FORMS, geometry
    from topology import load_sources

    sources = load_sources(ART / "upstream")
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".sculpt-", dir=output.parent) as tmp:
        stage = Path(tmp)
        # Both Node tools read from art/atelier relative to cwd. Give them a
        # single consistent set of plates, including the four guide digests.
        art = stage / "art" / "atelier"
        art.mkdir(parents=True)
        inputs = ["landmarks.json", "sculpt.json", "qiao.sculpt.png", "lin.sculpt.png"]
        inputs += [name + ext for name in FORMS for ext in (".guides.json", ".png")]
        for name in inputs:
            shutil.copyfile(ART / name, art / name)

        contours = stage / "contours.json"
        subprocess.run([binary, SCRIPTS / "measure.mjs", contours], cwd=stage, stdout=sys.stderr, check=True)
        landmarks = json.loads((art / "landmarks.json").read_bytes())
        raw = geometry(art, json.loads(contours.read_bytes()), landmarks, sources)
        neutral = stage / "neutral.bin.gz"
        neutral.write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
        packed = stage / "atelier.bin.gz"
        subprocess.run(
            [binary, SCRIPTS / "pigment.mjs", neutral, packed], cwd=stage, stdout=sys.stderr, check=True
        )
        report = summary(packed.read_bytes(), raw, FORMS, landmarks)
        if check:
            check_baseline(report)
        # Same filesystem, one atomic publication. If another build created
        # the name while this one ran, link fails without replacing it.
        os.link(packed, output)
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="new .bin.gz path, relative to the caller")
    parser.add_argument("--node", default="node", help="Node executable for both Canvas passes")
    parser.add_argument(
        "--check", action="store_true", help="require exact agreement with baseline.json before saving"
    )
    args = parser.parse_args()
    try:
        report = build(args.output, args.node, args.check)
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        parser.error(str(error))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
