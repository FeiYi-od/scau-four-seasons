# SPDX-License-Identifier: MIT
"""Shared Chromium lookup and artifact directory for the local QA scripts.

Resolution order for the browser binary:
  1. TEST_BROWSER (explicit Chromium/Chrome executable)
  2. Playwright's installed Chromium (CI: `python -m playwright install chromium`)
  3. only if that install is missing: macOS Playwright cache / system Chrome,
     Linux system Chrome/Chromium

Existing scripts keep their own assertions and page setup; this module only
replaces the duplicated macOS-only paths and Metal-only flags. WebGL flags are
adjusted per platform: Metal on macOS, SwiftShader on Linux.
"""
from __future__ import annotations

import os
import platform
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
MAC_CACHE = Path.home() / 'Library/Caches/ms-playwright'
MAC_APP = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
LINUX_BROWSERS = (
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
)


def out_dir(*parts: str) -> Path:
    """Artifact directory: $QA_OUT/parts when set, else package root/parts."""
    root = Path(os.environ['QA_OUT']) if os.environ.get('QA_OUT') else HERE
    path = root.joinpath(*parts)
    path.mkdir(parents=True, exist_ok=True)
    return path


def executable(playwright=None) -> str | None:
    """Chromium binary to pass to Playwright, or None to use its own browser."""
    env = os.environ.get('TEST_BROWSER')
    if env:
        return env
    if playwright is not None:
        try:
            if Path(playwright.chromium.executable_path).is_file():
                return None  # pinned Playwright Chromium wins over system Chrome
        except Exception:
            pass
    if platform.system() == 'Darwin':
        mac = sorted(MAC_CACHE.glob(
            'chromium-*/chrome-mac*/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
        if mac:
            return str(mac[-1])
        if Path(MAC_APP).exists():
            return MAC_APP
    else:
        for candidate in LINUX_BROWSERS:
            if Path(candidate).exists():
                return candidate
    return None


def normalize_args(args) -> list[str]:
    """Drop Metal on non-macOS and allow software WebGL where it was requested."""
    out = list(args or ())
    if platform.system() != 'Darwin':
        out = [a for a in out if not a.startswith('--use-angle=')]
        if any(a in ('--enable-webgl', '--enable-unsafe-swiftshader') for a in out) \
                and '--enable-unsafe-swiftshader' not in out:
            out.append('--enable-unsafe-swiftshader')
    return out


def launch(playwright, args=(), *, headless=True, **options):
    """Launch Chromium via TEST_BROWSER, a system fallback, or Playwright's build."""
    options = dict(options)
    options.setdefault('headless', headless)
    if args:
        options['args'] = normalize_args(args)
    exe = executable(playwright)
    if exe:
        options['executable_path'] = exe
    browser = playwright.chromium.launch(**options)
    path = options.get('executable_path') or playwright.chromium.executable_path
    print(f'browser: {browser.version} ({path})', flush=True)
    return browser
