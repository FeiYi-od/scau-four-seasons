#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Check WebGL context-loss recovery in Chromium with the app CSP intact.

Serve web/source/web/dist/static over HTTP, then run:
  python3 web/qa/failure/context_loss_b450m.py --url http://127.0.0.1:41900/

Add --headed if headless WebGL is unavailable. --exe selects a custom browser.
The script boots the normal 3D ride, opens the About dialog, forces
WEBGL_lose_context.loseContext(), checks the failure UI/focus/diagnostics, then
clicks 「重新载入」 and re-enters 3D to prove the recovery path works end to end.
"""
import argparse
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from browser import executable, normalize_args


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--url", default="http://127.0.0.1:41900/")
    ap.add_argument("--exe")
    ap.add_argument("--headed", action="store_true")
    ap.add_argument("--out", default="web/dist/qa-context")
    ap.add_argument("--boot-timeout", type=int, default=180)
    ap.add_argument("--no-dialog", action="store_true", help="do not open About before losing the context")
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    result = {"url": args.url, "steps": {}}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.exe or executable(p), headless=not args.headed,
                                    args=normalize_args(["--enable-webgl", "--ignore-gpu-blocklist", "--use-angle=metal"]))
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="zh-CN")
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)[:240]))
        page.add_init_script("""
          window.__copied = [];
          Object.defineProperty(navigator, 'clipboard', {value: {writeText: async t => { window.__copied.push(t); }}, configurable: true});
        """)
        page.goto(args.url, wait_until="domcontentloaded", timeout=60000)
        page.wait_for_selector("#scenery .printed", timeout=30000)

        t0 = time.time()
        page.locator("#go").click()
        page.wait_for_selector("#landing[hidden], #landing.failed", state="attached",
                               timeout=args.boot_timeout * 1000)
        result["steps"]["boot"] = {"landingHidden": page.evaluate("() => document.querySelector('#landing').hidden"),
                                   "retryHidden": page.evaluate("() => document.querySelector('#retry').hidden"),
                                   "seconds": round(time.time() - t0, 1)}
        if not result["steps"]["boot"]["landingHidden"]:
            result["error"] = "3D did not boot: " + page.locator("#prepare").text_content()
            print(json.dumps(result, ensure_ascii=False))
            return 1
        page.wait_for_timeout(1800)
        result["steps"]["riding"] = {
            "rate": page.locator("#rate").inner_text(timeout=10000),
            "caption": page.locator("#rideCaption").inner_text(timeout=10000),
        }

        if not args.no_dialog:
            page.locator("#about").click()
            page.wait_for_selector("#panel[open]", timeout=8000)
            page.wait_for_timeout(250)
            result["steps"]["dialog"] = {"openBeforeLoss": page.evaluate("() => document.getElementById('panel').open")}

        lost = page.evaluate("""() => {
          const canvas = document.querySelector('#world');
          const gl = canvas.getContext('webgl2');
          const ext = gl && gl.getExtension('WEBGL_lose_context');
          if (!ext) return 'no WEBGL_lose_context';
          ext.loseContext();
          return 'lost';
        }""")
        result["steps"]["loseContext"] = lost
        if lost != "lost":
            result["error"] = lost
            print(json.dumps(result, ensure_ascii=False))
            return 1

        page.wait_for_selector("#landing.failed", timeout=15000)
        page.wait_for_timeout(350)
        result["steps"]["failure"] = page.evaluate("""() => {
          const g = id => document.getElementById(id);
          const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return !!(r.width && r.height) && getComputedStyle(el).display !== 'none'; };
          return {
            cls: g('landing').className, failure: g('landing').dataset.failure || '', stage: g('landing').dataset.failureStage || '',
            prepare: g('prepare').textContent, advice: g('failureAdvice').textContent,
            downloadVisible: visible(g('download')), downloadParent: g('download') ? (g('download').parentElement.id || '') : '',
            downloadText: g('download') ? g('download').textContent.trim() : '',
            retryVisible: visible(g('retry')), actionsVisible: visible(g('failureActions')),
            dialogOpen: g('panel').open,
            focusInsideRetry: !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#retry')),
            activeText: document.activeElement ? (document.activeElement.textContent || '').trim().slice(0, 24) : '',
            alertRole: g('failureAnnounce').role, alert: g('failureAnnounce').textContent,
            feedback: decodeURIComponent(g('reportIssue').href),
            overflow: g('landing').scrollWidth - innerWidth
          };
        }""")
        page.screenshot(path=str(out / "fail-context-desktop.png"), timeout=30000)

        page.locator("#copyDiagnostics").click()
        page.wait_for_timeout(400)
        result["steps"]["copy"] = page.evaluate("() => ({status: document.getElementById('copyStatus').textContent, copied: window.__copied.slice()})")
        diag = result["steps"]["copy"]["copied"][0] if result["steps"]["copy"]["copied"] else ""
        (out / "context-diagnostics.txt").write_text(diag, encoding="utf-8")
        result["steps"]["diagnostics"] = {
            "length": len(diag),
            "lines": diag.splitlines()[:12],
            "hasContextFailure": "故障: context/context" in diag,
            "hasContextEvent": "错误摘要: webglcontextlost" in diag,
            "hasBuild": "构建: 模式=static · 资源快照=" in diag,
        }

        # Retry must reload into a clean landing and allow re-entering the ride.
        t1 = time.time()
        try:
            with page.expect_navigation(wait_until="domcontentloaded", timeout=30000):
                page.locator("#retry button").click()
        except Exception as exc:  # pragma: no cover - diagnostic path
            result["steps"]["retry"] = {"error": str(exc).split("\n")[0]}
        else:
            page.wait_for_selector("#go", timeout=15000)
            page.wait_for_timeout(500)
            result["steps"]["retry"] = page.evaluate("""() => ({
              cls: document.getElementById('landing').className,
              landingHidden: document.getElementById('landing').hidden,
              goDisabled: document.getElementById('go').disabled,
              retryHidden: document.getElementById('retry').hidden,
              actionsHidden: document.getElementById('failureActions').hidden,
              prepare: document.getElementById('prepare').textContent
            })""")
            page.locator("#go").click()
            t2 = time.time()
            page.wait_for_selector("#landing[hidden], #landing.failed", state="attached",
                                   timeout=args.boot_timeout * 1000)
            result["steps"]["reenter"] = {
                "landingHidden": page.evaluate("() => document.querySelector('#landing').hidden"),
                "retryHidden": page.evaluate("() => document.querySelector('#retry').hidden"),
                "prepare": page.locator("#prepare").text_content(),
                "seconds": round(time.time() - t2, 1),
                "totalRetrySeconds": round(time.time() - t1, 1),
            }
            if result["steps"]["reenter"]["landingHidden"]:
                page.wait_for_timeout(2000)
                page.screenshot(path=str(out / "context-retry-riding.png"), timeout=30000)

        result["pageErrors"] = errors[:8]
        print(json.dumps(result, ensure_ascii=False, indent=1))
        browser.close()
        steps = result["steps"]
        failure = steps["failure"]
        passed = (failure["failure"] == "context" and failure["retryVisible"]
                  and not failure["dialogOpen"] and failure["focusInsideRetry"]
                  and steps["diagnostics"]["hasContextFailure"] and not errors
                  and steps.get("reenter", {}).get("landingHidden"))
        return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
