"""Check the yoga library and its handoff between a timed hold and a guide."""
from playwright.sync_api import expect


def verify_yoga(page):
    page.locator('[data-act="train"]').last.click()
    page.locator('[data-act="yoga"]').click()
    cards = page.locator("#yogaResults .film-card")
    expect(cards).to_have_count(12)
    for card in cards.all():
        pose = card.locator("[data-guide]").get_attribute("data-guide")
        expect(card.locator("[data-start-exercise]")).to_have_attribute("data-start-exercise", pose)
        expect(card.locator(".anatomy img")).to_have_attribute("src", "muscles/yoga-" + pose + ".svg")
        expect(card.get_by_text("Form cue", exact=True)).to_be_visible()
    page.locator("#yogaStance").select_option("Seated")
    expect(cards).to_have_count(3)
    page.locator('[data-yoga="start-0"]').click()
    page.wait_for_function("document.querySelector('.yoga-demo').currentTime > 0.1")
    page.locator('[data-guide="mountain"]').click()
    expect(page.locator("#filmAnatomy .anatomy")).to_have_attribute("open", "")
    page.get_by_role("button", name="Close movement guide").click()
    expect(page.locator('[data-yoga="toggle"]')).to_have_text("Start exercise")
    page.locator('[data-yoga="toggle"]').click()
    page.locator('[data-yoga="skip"]').click()
    expect(page.locator(".yoga-demo")).to_have_attribute("src", "tv/fold.mp4")
    page.locator('[data-yoga="end"]').click()
