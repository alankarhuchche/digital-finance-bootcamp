"""Check a local frontend production build. Requires Python Playwright and Chromium."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"


class AppHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ("/", "/about", "/contact") or path.startswith(("/topic/", "/module/")):
            self.path = "/index.html"
        super().do_GET()

    def log_message(self, *args):
        pass


def check(page, base):
    def visit(path):
        page.goto(base + path, wait_until="domcontentloaded")
        ready = ".topic-nav" if path.startswith(("/topic/", "/module/")) else "main h1"
        expect(page.locator(ready)).to_be_visible()
        page.evaluate("document.fonts.ready")

    visit("/")
    topics = page.locator("#sidebarNav .nav-item").evaluate_all("links => links.map(a => a.dataset.id)")
    pages = ["/", "/about", "/contact", *["/topic/" + topic for topic in topics]]
    for width, height in [(1440, 900), (390, 844), (375, 812)]:
        page.set_viewport_size({"width": width, "height": height})
        for path in pages:
            visit(path)
            assert page.evaluate("document.documentElement.scrollWidth") <= width + 1, (width, path)
            assert page.locator("main h1").count() == 1, path
            assert page.locator(".case-date").evaluate_all(
                "items => items.every(e => e.getBoundingClientRect().right <= innerWidth + 1)"
            ), (width, path)
            if path.startswith("/topic/"):
                assert page.locator("#topicBody a[data-topic]").count() > 0, path
        print(f"{len(pages)} pages fit at {width}px")

    menu = page.locator("#hamburger")
    search = page.locator("#sidebarSearch")
    menu.focus()
    menu.press("Enter")
    expect(search).to_be_focused()
    search.press("Escape")
    expect(menu).to_be_focused()
    expect(menu).to_have_attribute("aria-expanded", "false")
    for term, entry, section in [
        ("CLS", "cls", "settlement#cls-and-fx-settlement"),
        ("CHAPS", "chaps", "existing-rails#uk-payment-rails"),
        ("nostro", "nostro-vostro", "existing-rails#nostro-vostro"),
    ]:
        menu.click()
        search.fill(term)
        expect(page.locator("#referenceSearchResults a").first).to_have_attribute("href", "/topic/glossary#term-" + entry)
        search.press("Enter")
        definition = page.locator("#term-" + entry)
        expect(definition).to_be_focused()
        definition.locator(f'a[href="/topic/{section}"]').click()
        expect(page.locator("#" + section.split("#")[1])).to_be_focused()
    page.set_viewport_size({"width": 1440, "height": 900})

    visit("/topic/existing-rails")
    inline = page.locator('button.term-help[data-term="CHAPS"]').first
    inline.focus()
    inline.press("Enter")
    expect(inline).to_have_attribute("aria-expanded", "true")
    inline.press("Tab")
    entry_link = page.locator("#term-definition-panel a")
    expect(entry_link).to_be_focused()
    entry_link.press("Escape")
    expect(inline).to_be_focused()
    expect(inline).to_have_attribute("aria-expanded", "false")
    inline.press("Space")
    page.locator("#term-definition-panel a").click()
    expect(page.locator("#term-chaps")).to_be_focused()
    visit("/topic/glossary")
    glossary_filter = page.locator("#glossaryFilter")
    glossary_filter.fill("xyzmissing")
    expect(page.locator("#topicBody [role=status]")).to_contain_text("No matching terms")
    glossary_filter.fill("CLS")
    with page.context.new_page() as tab:
        tab.goto(base + "/topic/glossary" + page.locator("#term-cls h2 a").get_attribute("href"))
        expect(tab.locator("#term-cls")).to_be_focused()

    for scenario, destination in [
        ("domestic", "/topic/existing-rails#uk-payment-rails"),
        ("tokenised", "/topic/settlement#bond-settlement"),
        ("cross-border", "/topic/stablecoins?view=compare&scenario=bank-only#payment-journey"),
        ("stablecoin", "/topic/stablecoins?view=sandwich#payment-journey"),
    ]:
        visit("/?scenario=" + scenario)
        link = page.locator(".brm-topics-link")
        expect(link).to_have_attribute("href", destination)
        link.click()
        expect(page).to_have_url(base + destination)
        expect(page.locator("#" + destination.split("#")[1])).to_be_focused()

    visit("/module/settlement#bond-settlement")
    expect(page).to_have_url(base + "/topic/settlement#bond-settlement")
    quiz = page.locator("section.block").filter(has=page.locator("#bond-decisions"))
    for choice in (1, 2, 0):
        quiz.locator(".quiz-option").nth(choice).click()
        expect(quiz.locator(".quiz-verdict")).to_contain_text("Correct")
        quiz.locator(".quiz-next").click()
    expect(quiz.locator(".quiz-score-number")).to_have_text("3")
    quiz.locator(".quiz-retry").click()
    expect(quiz.locator(".quiz-counter")).to_have_text("1 / 3")
    page.evaluate("ids => localStorage.setItem('dfl-progress-v1', JSON.stringify([...ids, 'retired-topic']))", topics)
    visit("/topic/glossary")
    total = len(topics) - 1
    expect(page.locator(".progress-label")).to_have_text(f"{total}/{total} explored")
    expect(page.locator("#completeBtn")).to_have_count(0)


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--chromium", help="Existing Chromium executable. Defaults to the Playwright installation.")
    options = args.parse_args()
    if not (DIST / "index.html").is_file():
        raise SystemExit("Build the frontend with npm run build first.")
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(AppHandler, directory=str(DIST))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as driver:
                browser = driver.chromium.launch(executable_path=options.chromium)
                context = browser.new_context(reduced_motion="reduce")
                context.route("**/api/visits", lambda route: route.fulfill(json={"count": 1}))
                errors = []
                context.on("page", lambda page: page.on("pageerror", lambda error: errors.append(str(error))))
                check(context.new_page(), f"http://127.0.0.1:{server.server_port}")
                browser.close()
                assert not errors, errors
        finally:
            server.shutdown()
    print("Reader journeys passed.")


if __name__ == "__main__":
    main()
