"""Real layout and interaction checks against the generated Pages build.

Run: python tests/mobile_layout_browser.py dist
The short viewport test simulates keyboard occlusion; physical iOS keyboards
and safe-area insets still need device QA.
"""
import json
import re
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright, expect


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def question(kind, long=False):
    q = {
        "id": "layout-test-" + kind, "type": kind, "difficulty": 1,
        "category": "grammar",
        "prompt": ("Selectează răspunsul corect. " * (8 if long else 1)).strip(),
        "explanation": ("Aceasta este o explicație de test pentru un enunț. " * 12).strip(),
    }
    if kind == "spelling":
        q["answer"] = "extraordinar" if not long else "extraordinar" * 8
    else:
        q["options"] = [{"id": str(i), "text": ("Varianta " + str(i) + ": " +
                         "un enunț de test cu mai multe cuvinte și diacritice. " *
                         (6 if long else 1)).strip()} for i in range(1, 5)]
        q["correct"] = "1" if kind == "single" else ["1", "3"]
    return q


def open_game(browser, url, width, height, q, *, mobile=True):
    context = browser.new_context(viewport={"width": width, "height": height},
                                  is_mobile=mobile, has_touch=mobile,
                                  device_scale_factor=1, reduced_motion="reduce")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    pack = {"schemaVersion": 1, "locale": "ro", "name": "Română", "questions": [q]}
    page.route(re.compile(r"/content/ro\.json(?:\?.*)?$"),
               lambda route: route.fulfill(status=200, json=pack))
    page.goto(url + "?lang=ro")
    expect(page.locator("#checkAnswer")).to_be_visible()
    return context, page, errors


def assert_reachable(page, selector, *, nav=True):
    control = page.locator(selector)
    expect(control).to_be_visible()
    # Do NOT scroll the locator into view: detect overlap before click.
    geometry = control.evaluate("""element => {
        const r = element.getBoundingClientRect();
        const v = window.visualViewport;
        const nav = document.getElementById('gameNav');
        const n = nav?.getBoundingClientRect();
        const navVisible = !!nav && getComputedStyle(nav).display !== 'none';
        const hit = document.elementFromPoint(r.left+r.width/2, r.top+r.height/2);
        return {
            top: r.top, bottom: r.bottom, left: r.left, right: r.right,
            height: r.height, viewportTop: v?.offsetTop ?? 0,
            viewportBottom: (v?.offsetTop ?? 0)+(v?.height ?? innerHeight),
            viewportWidth: v?.width ?? innerWidth, navVisible, navTop: n?.top,
            navBottom: n?.bottom, hit: element === hit || element.contains(hit),
        };
    }""")
    assert geometry["height"] >= 44, geometry
    assert geometry["top"] >= geometry["viewportTop"] - 1, geometry
    assert geometry["bottom"] <= geometry["viewportBottom"] + 1, geometry
    assert geometry["left"] >= -1 and geometry["right"] <= geometry["viewportWidth"] + 1, geometry
    assert geometry["hit"], ("Action is occluded", geometry)
    assert geometry["navVisible"] == nav, geometry
    if nav:
        assert geometry["bottom"] <= geometry["navTop"] + 1, geometry
        assert geometry["navBottom"] <= geometry["viewportBottom"] + 1, geometry


def assert_internal_scroll(page):
    dimensions = page.locator(".game-question-body").evaluate("""el => ({
        visible: el.clientHeight, total: el.scrollHeight,
        overflow: getComputedStyle(el).overflowY,
        pageOverflow: document.documentElement.scrollHeight-document.documentElement.clientHeight
    })""")
    assert dimensions["visible"] > 0, dimensions
    assert dimensions["total"] > dimensions["visible"], dimensions
    assert dimensions["overflow"] == "auto", dimensions
    assert dimensions["pageOverflow"] <= 1, dimensions


def choices(browser, url, width, height, kind):
    context, page, errors = open_game(browser, url, width, height, question(kind, long=True))
    try:
        assert_internal_scroll(page)
        assert_reachable(page, "#checkAnswer")
        # A long answer below the fold can be reached in the body alone.
        page.locator(".option").last.click()
        expect(page.locator("#checkAnswer")).to_be_enabled()
        assert_reachable(page, "#checkAnswer")
        page.locator("#checkAnswer").click()
        assert_reachable(page, "#nextAnswer")
        page.locator("#showExplanation").click()
        expect(page.locator("#revealedExplanation")).to_be_visible()
        assert_reachable(page, "#nextAnswer")
        page.locator("#nextAnswer").click()
        assert_reachable(page, "#checkAnswer")
        assert not errors, errors
    finally:
        context.close()


def keyboard_and_tiles(browser, url):
    context, page, errors = open_game(browser, url, 390, 844, question("spelling", long=True))
    try:
        page.locator("#spellingInput").fill("extraordinar" * 8)
        page.locator("#spellingInput").focus()
        # Emulated keyboard: the usable viewport is reduced to 340px.
        page.set_viewport_size({"width": 390, "height": 340})
        expect(page.locator("html")).to_have_class(re.compile(r"\bgame-keyboard\b"))
        assert_reachable(page, "#checkAnswer", nav=False)
        page.locator("#spellingInput").press("Enter")
        expect(page.locator("#nextAnswer")).to_be_visible()
        page.set_viewport_size({"width": 390, "height": 844})
        expect(page.locator("#gameNav")).to_be_visible()
        assert_reachable(page, "#nextAnswer")
        page.locator("#nextAnswer").click()
        page.locator("#tileModeCheckbox").check()
        assert_internal_scroll(page)
        page.locator("[data-tile]").last.click()
        assert_reachable(page, "#checkAnswer")
        assert not errors, errors
    finally:
        context.close()


def summary(browser, url):
    context, page, errors = open_game(browser, url, 320, 568, question("single"))
    try:
        for _ in range(10):
            page.locator(".option").first.click()
            assert_reachable(page, "#checkAnswer")
            page.locator("#checkAnswer").click()
            assert_reachable(page, "#nextAnswer")
            page.locator("#nextAnswer").click()
        assert_reachable(page, "#newRound")
        page.locator("#newRound").click()
        assert_reachable(page, "#checkAnswer")
        assert not errors, errors
    finally:
        context.close()


def desktop(browser, url):
    context, page, errors = open_game(browser, url, 1280, 900, question("single"), mobile=False)
    try:
        expect(page.locator("#gameNav")).to_be_hidden()
        page.locator(".option").first.click()
        page.locator("#checkAnswer").click()
        expect(page.locator("#questionHeading")).to_be_visible()
        expect(page.locator("#nextAnswer")).to_be_visible()
        assert not errors, errors
    finally:
        context.close()


def main():
    directory = Path(sys.argv[1] if len(sys.argv) > 1 else "dist").resolve()
    if not (directory / "index.html").is_file():
        raise SystemExit("Build the app before testing: npm run build")
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(directory)))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    url = f"http://127.0.0.1:{server.server_port}/"
    try:
        with sync_playwright() as playwright:
            for name in ("chromium", "webkit"):
                browser = getattr(playwright, name).launch()
                try:
                    choices(browser, url, 430, 932, "single")
                    choices(browser, url, 375, 667, "multiple")
                    choices(browser, url, 932, 430, "multiple")
                    keyboard_and_tiles(browser, url)
                    summary(browser, url)
                    desktop(browser, url)
                    print(f"{name}: mobile, landscape, reduced viewport, tiles, summary and desktop passed", flush=True)
                finally:
                    browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
