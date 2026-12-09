"""Exercise the compiled bootcamp route. Optional QA dependency: Python Playwright."""
import argparse
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

FRONTEND = Path(__file__).resolve().parents[2]
TOPIC = "/topic/bank-accounting"
SLUGS = ["fundamentals", "cash", "on-us", "interbank", "lending", "fx", "correspondent", "exceptions", "digital", "faster-payments"]
TABS = ["journal", "balances", "reports", "checks"]


class Site(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith(TOPIC):
            self.path = "/index.html"
        super().do_GET()

    def log_message(self, *_):
        pass


def run(args):
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Site, directory=FRONTEND / "dist"))
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}"
    if args.screens:
        args.screens.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chromium, args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 1365, "height": 900}, reduced_motion="reduce")
        el = page.locator
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route(re.compile(r"/api/visits"), lambda route: route.fulfill(json={"count": 1}))
        page.route(re.compile(r"^https:"), lambda route: route.abort())
        page.goto(origin)
        el(".topic-card[data-id='bank-accounting']").click()
        el("#la-heading").wait_for()
        assert page.url.endswith(TOPIC)
        assert el(".sidebar").is_visible()
        assert el(".topic-header h1").inner_text() == "How bank accounting works"
        assert el(".share-actions").is_visible()
        assert page.title().startswith("How bank accounting works")
        assert el(".la-directory nav button").count() == len(SLUGS)
        if args.screens:
            page.screenshot(path=args.screens / "desktop-opening.jpg", quality=84)

        el("#la-next").click()
        el("#la-next").click()
        assert el(".la-panel tbody tr").count() == 2
        assert "Customer’s deposit" in el(".la-panel").inner_text()
        assert [n.inner_text() for n in el(".la-nodes strong").all()] == ["Customer", "Teller drawer", "Branch vault"]
        assert el(".la-flow > span").inner_text() == "Customer → Teller drawer"
        assert "Customer’s account" in el(".la-book-link").inner_text()
        assert el(".la-route.revealed").count() == 1
        el("#la-tab-checks").click()
        assert el(".la-route.revealed").count() == 0
        assert el("#la-count-till").input_value() == ""
        assert "Awaiting a physical count" in el("#la-count-result-till").inner_text()
        for observed, outcome in [("98.999", "two decimal"), ("980", "£20 short"), ("1000", "matches the register"), ("0", "£1,000 short")]:
            el("#la-count-till").fill(observed)
            el("#la-count-till").press("Enter")
            assert outcome in el("#la-count-result-till").inner_text()
        el("#la-cash-sample").select_option("other")
        assert "Wrong customer" in page.get_by_role("table", name="Cash voucher matched to customer detail").inner_text()
        assert "Customer’s account £1,000" in el(".la-book-link").inner_text()
        el("#la-tab-journal").click()
        el("summary", has_text="Explore a T-account").click()
        el("#la-account").select_option("deposits")
        assert "£1,000" in el(".la-t").inner_text()
        el("#la-next").click()
        el("summary",has_text="Most recent posting").click()
        assert "£1,000" in el(".la-panel table").inner_text()
        el("#la-tab-balances").click()
        el("#la-compare").select_option("opening")
        assert "+£1,000" in el(".la-panel").inner_text()
        el("#la-tab-reports").click()
        assert "£0" in el(".la-equation").inner_text()
        el(".la-panel summary", has_text="Trial balance").click()
        assert page.get_by_role("table", name="Trial balance").is_visible()
        el("#la-choice-1").click()
        assert "Try another answer" in el(".la-quiz").inner_text()
        el("#la-choice-0").focus()
        page.keyboard.press("Enter")
        assert "Correct." in el(".la-quiz").inner_text()
        el("#la-edit").click()
        for source in ["1000.01", "1.005", "0"]:
            el("#la-input").fill(source)
            el("#la-input").press("Enter")
            assert el("#la-input").get_attribute("aria-invalid") == "true"
        el("#la-input").fill("732.17")
        el("#la-input").press("Enter")
        el("#la-step-2").click()
        assert "£267.83" in el(".la-nodes").inner_text()
        assert "£732.17" in el(".la-nodes").inner_text()
        el("#la-prev").click()
        assert "£1,000" in el(".la-nodes").inner_text()
        el("#la-reset").click()
        assert el("#la-edit").inner_text().endswith("£1,000")

        count = 0
        for index, slug in enumerate(SLUGS):
            el(f"#la-ch-{index}").click()
            assert f"chapter={slug}" in page.url
            for step in range(el(".la-track button").count()):
                el(f"#la-step-{step}").click()
                for tab in TABS:
                    el(f"#la-tab-{tab}").click()
                    text = el(".la-panel").inner_text()
                    assert text.strip() and "undefined" not in text and "NaN" not in text, (slug, step, tab)
                    count += 1
        el("#la-ch-1").click()
        el("#la-step-3").click()
        assert el(".la-flow > span").inner_text() == "Teller drawer → Branch vault"
        assert "Customer’s account £1,000" in el(".la-book-link").inner_text()
        el("#la-tab-checks").click()
        for loc, observed in [("till", "800"), ("vaultRegister", "200")]:
            el("#la-count-" + loc).fill(observed)
            el("#la-count-" + loc).press("Enter")
            assert "matches the register" in el("#la-count-result-" + loc).inner_text()
        el("#la-step-2").click()
        assert "Awaiting a physical count" in el("#la-count-result-till").inner_text()
        el("#la-step-3").click()
        assert el("#la-count-till").input_value() == "800"
        el("#la-ch-3").click()
        el("#la-step-3").click()
        el("#la-tab-reports").click()
        el("#la-book").select_option("beacon")
        assert "£300" in el(".la-equation").inner_text()
        el("#la-book").select_option("central")
        assert "£700" in el(".la-equation").inner_text()
        el("#la-ch-5").click()
        el("#la-fx").select_option("preferential")
        el("#la-step-4").click()
        el("#la-tab-reports").click()
        assert "−£40" in el(".la-panel").inner_text()
        el("#la-ch-7").click()
        for variant, status in [("late", "settled"), ("refund", "refunded"), ("retry", "settled")]:
            el("#la-recovery").select_option(variant)
            el(".la-track button").last.click()
            el("#la-tab-checks").click()
            assert status in el(".la-check-status").first.inner_text()
        for fault, detail in [("owner", "wrong beneficiary"), ("amount", "wrong amount"), ("duplicate", "missing entry")]:
            el("#la-fault").select_option(fault)
            assert detail in el(".la-check-status").last.inner_text()

        for width in [768, 390, 375, 320]:
            page.set_viewport_size({"width": width, "height": 844})
            for slug in SLUGS:
                page.goto(origin + TOPIC + "?chapter=" + slug, wait_until="domcontentloaded")
                el("#la-heading").wait_for()
                assert page.evaluate("document.documentElement.scrollWidth") <= width, (slug, width)
                if width < 741:
                    el("#la-menu").click()
                    assert el("#la-ch-8").is_visible()
                    el("#la-menu").click()
                    el("#la-timeline").select_option(index=1)
                    assert "STEP 2" in el(".la-play-label").inner_text()
                    el("#la-next").click()
                el("#la-tab-reports").click()
                assert page.evaluate("document.documentElement.scrollWidth") <= width
        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(origin + TOPIC)
        el("#la-heading").wait_for()
        if args.screens:
            page.screenshot(path=args.screens / "mobile-opening.jpg", quality=84)
        if args.axe:
            for slug in ["fundamentals","fx","exceptions","cash"]:
                page.goto(origin + TOPIC + "?chapter=" + slug)
                el("#la-heading").wait_for()
                if slug == "cash":
                    el("#la-timeline").select_option(index=3)
                    el("#la-tab-checks").click()
                page.add_script_tag(path=args.axe)
                results = page.evaluate("async()=> (await axe.run(document.querySelector('.accounting-lab'),{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
                assert not results, (slug, results)
        el(".la-source-link").click()
        assert el("#la-sources").evaluate("e=>e===document.activeElement")
        assert el("#la-sources a").count() >= 3
        page.evaluate("location.hash = 'chapter-fx'")
        page.locator("#la-heading[data-chapter='fx']").wait_for()
        page.go_back()
        el("#la-heading").wait_for()
        el("#backBtn").click()
        assert el(".topic-card[data-id='bank-accounting']").is_visible()
        if args.offline:
            page.goto(args.offline.resolve().as_uri())
            el("#la-timeline").select_option(index=2)
            assert "£1,000" in el(".la-panel").inner_text()
        assert not errors, errors
        print(f"Passed {len(SLUGS)} chapters, {count} step/view combinations, four responsive widths, recovery, FX loss, keyboard quiz, amount validation and routing.")
        print(f"Chromium {browser.version}. No uncaught browser errors.")
        if args.axe:
            print("No automated WCAG A/AA findings in three opening scenes and the cash handover reconciliation view.")
        browser.close()
    server.shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--chromium", help="Optional installed Chromium executable")
    parser.add_argument("--screens", type=Path)
    parser.add_argument("--offline", type=Path)
    parser.add_argument("--axe", type=Path, help="Optional local axe.min.js")
    run(parser.parse_args())
