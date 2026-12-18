# SPDX-License-Identifier: MIT
"""Keep the three same-origin/bundled pack lists in sync.

direct.js decides whether a pack may bypass external sources; load_qa.Net.bundled
mirrors that for request-count assertions; check_build.INLINE_PACKS lists packs
inlined into portable/offline builds. Drift here can silently turn a bundled pack
into an external request (or hide it from artifact checks).
"""
import ast
import json
import subprocess
import unittest
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
LOAD_QA = WEB / "load_qa.py"
CHECK_BUILD = WEB / "qa/check_build.py"
DIRECT_JS = WEB / "source/web/src/direct.js"


def string_set(node):
    if not isinstance(node, (ast.Set, ast.List, ast.Tuple)):
        raise AssertionError("expected a literal set/list of pack names")
    if not all(isinstance(item, ast.Constant) and isinstance(item.value, str) for item in node.elts):
        raise AssertionError("all pack names must be literal strings")
    names = {item.value for item in node.elts}
    if len(names) != len(node.elts):
        raise AssertionError("duplicate pack name")
    return names


def assigned_set(path, target):
    tree = ast.parse(path.read_text(encoding="utf-8"))
    values = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            targets = node.targets
        elif isinstance(node, (ast.AnnAssign, ast.AugAssign)):
            targets = [node.target]
        else:
            continue
        if any(ast.unparse(item) == target for item in targets):
            values.append(node.value)
    if len(values) != 1:
        raise AssertionError(f"expected one assignment to {target} in {path.name}, found {len(values)}")
    return string_set(values[0])


def direct_routes(names):
    # Use the existing CI Node 22, no npm or network. Run direct.js itself so a
    # negated prefix, a special-case exclusion or a comment cannot fool us.
    probe = r"""
const fs = require('node:fs'), vm = require('node:vm');
const [file, input] = process.argv.slice(1);
const first = [], urls = [], files = {}, bytes = Buffer.from([1]);
const sha256 = require('node:crypto').createHash('sha256').update(bytes).digest('hex');
for (const id of JSON.parse(input)) files[id] = {
  path: id, pack: 'data/' + id, sha256, get size() { first.push(id); return bytes.length; }
};
const api = vm.runInNewContext(fs.readFileSync(file, 'utf8') + '\nwushanNet', {
  directManifest: {files, sources: ['one/', 'two/']},
  document: {querySelector: () => ({}), getElementById: () => ({})},
  location: {hash: ''}, decodeShare: () => null, crypto, AbortController, setTimeout, clearTimeout,
  fetch: async url => {urls.push(url); return new Response(bytes);}
});
const initial = first.slice();
Promise.all(Object.keys(files).map(id => api.read(id)))
  .then(() => console.log(JSON.stringify({initial, urls})));
"""
    raw = subprocess.check_output(["node", "-e", probe, str(DIRECT_JS), json.dumps(sorted(names))], timeout=10)
    return json.loads(raw)


class BundledLists(unittest.TestCase):
    def test_three_lists_match(self):
        bundled = assigned_set(LOAD_QA, "self.bundled")
        self.assertEqual(bundled, assigned_set(CHECK_BUILD, "INLINE_PACKS"))
        for name in ("arenaIndoor", "arenaShell", "arenaLayer", "yellow", "fleet"):
            self.assertIn(name, bundled)
        remote = {"ground", "tune", "thumb.1"}
        manifest = WEB / "source/web/dist/github/manifest.json"
        if manifest.is_file():
            remote.update(set(json.loads(manifest.read_text(encoding="utf-8"))["files"]) - bundled)
        sample = "site.future"
        routes = direct_routes(bundled | remote | {sample})
        self.assertCountEqual(routes["urls"], ["data/" + k for k in bundled | {sample}]
                              + ["one/" + k for k in remote])
        self.assertCountEqual([k for k in routes["initial"] if k.startswith("site.")],
                              ["site.base", "site.nav"])

    def test_site_packs_are_all_bundled(self):
        load_qa = assigned_set(LOAD_QA, "self.bundled")
        for name in ("site.base", "site.nav", "site.hs", "site.js", "site.xy",
                     "site.signs", "site.facade"):
            self.assertIn(name, load_qa)


if __name__ == "__main__":
    unittest.main()
