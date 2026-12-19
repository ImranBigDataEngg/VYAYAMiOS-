"""Exercise the live document as its available viewport changes."""
from playwright.sync_api import expect


def verify_layout(page):
    sizes = [(320, 568), (412, 891), (891, 412), (600, 960), (800, 1280), (1280, 800)]
    page.locator('[data-act="coach"]').click()
    for width, height in sizes:
        page.set_viewport_size({"width": width, "height": height})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, height)
        brand = page.locator(".brand").bounding_box()
        picker = page.locator("#language").bounding_box()
        assert brand["x"] + brand["width"] <= picker["x"] and picker["x"] + picker["width"] <= width
        nav = page.locator("#nav").bounding_box()
        assert nav["y"] >= 0 and nav["y"] + nav["height"] <= height + 1
        cards = page.locator(".guide-library .film-card")
        first, second = cards.nth(0).bounding_box(), cards.nth(1).bounding_box()
        assert (first["y"] == second["y"]) == (width >= 840)
    page.locator('[data-act="train"]').click()
    page.locator('[data-act="quickStart"]').click()
    amount = page.locator('[data-value="amount"]').first
    amount.fill("13")
    for width, height in [(320, 568), (568, 320), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        expect(amount).to_have_value("13")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator('[data-act="discard"]').click()
    page.locator('[data-act="confirmdiscard"]').click()
    page.locator('[data-act="train"]').click()
