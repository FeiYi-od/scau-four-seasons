# SPDX-License-Identifier: MIT
"""Compile the three offline scene inputs from this checkout."""
from pathlib import Path
import subprocess
import sys

here = Path(__file__).resolve().parent
engine = here.parents[2] / "engine"
(here / "qa").mkdir(exist_ok=True)
for script in ("land.py", "cartography.py"):
    subprocess.run([sys.executable, script, str(engine)], cwd=here, check=True)
subprocess.run(["node", "crew_assets/emit.cjs", str(engine)], cwd=here, check=True)
