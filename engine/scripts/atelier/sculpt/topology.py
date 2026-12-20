# SPDX-License-Identifier: MIT
"""Read the three vendored CC0 inputs without a MakeHuman installation."""

import gzip
import json
from collections import defaultdict
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from typing import NamedTuple

import numpy as np
from scipy.spatial import cKDTree


class Source(NamedTuple):
    vertices: np.ndarray
    faces: list[list[int]]
    edges: dict[int, set[int]]
    mirror: np.ndarray


def load_sources(directory: Path) -> tuple[Source, Source]:
    records = json.loads((directory / "sources.json").read_bytes())["files"]

    def checked(name: str) -> bytes:
        record = records[name]
        if name == "LICENSE.ASSETS.md":
            data = (directory / name).read_bytes()
        else:
            packed = (directory / (name + ".gz")).read_bytes()
            if sha256(packed).hexdigest() != record["gzipSha256"]:
                raise ValueError(f"Bad compressed upstream asset: {name}")
            data = gzip.decompress(packed)
        if len(data) != record["bytes"] or sha256(data).hexdigest() != record["sha256"]:
            raise ValueError(f"Bad upstream asset: {name}")
        return data

    checked("LICENSE.ASSETS.md")
    vertices, faces, eye = [], [], set()
    group = None
    for row in checked("base.obj").decode("utf-8").splitlines():
        if row.startswith("v "):
            vertices.append([float(x) for x in row.split()[1:4]])
        elif row.startswith("g "):
            group = row.split()[1]
        elif row.startswith("f ") and group in ("body", "joint-l-eye"):
            ids = [int(x.split("/")[0]) - 1 for x in row.split()[1:]]
            if group == "body":
                faces.append(ids)
            else:
                eye.update(ids)
    edges = defaultdict(set)
    for face in faces:
        for j, k in enumerate(face):
            edges[k].add(face[j - 1])
            edges[face[j - 1]].add(k)
    if len(edges) != 13380 or max(edges) != 13379 or not eye:
        raise ValueError("Expected the hm08 body and left eye joint")

    def source(target: str) -> Source:
        mesh = np.array(vertices)
        delta = np.loadtxt(BytesIO(checked(target)))
        mesh[delta[:, 0].astype(int)] += delta[:, 1:]
        # The joint is outside the visible body. Apply its offsets first,
        # then centre Y and Z on the eye and convert decimetres to mm.
        origin = mesh[list(eye)].mean(axis=0) * np.array([0, 1, 1])
        body = (mesh[: len(edges)] - origin) * 100
        mirror = cKDTree(body).query(body * [-1, 1, 1])[1]
        return Source(body, faces, edges, mirror)

    return source("asian-female-young.target"), source("asian-male-young.target")


def line(a, b, edges):
    """Follow the opposite edge of each quad until the loop closes or branches."""
    path = [a, b]
    while len(path) < 42:
        x, y = path[-2:]
        other = edges[x] - {y}
        choices = edges[y] - {x} - set().union(*(edges[v] for v in other))
        if len(choices) != 1:
            break
        c = next(iter(choices))
        if c in path:
            break
        path.append(c)
    return path
