"""Switch every locale without losing journal data or an in-progress entry."""
from playwright.sync_api import expect


def verify_languages(page):
    picker = page.locator("#language")
    expect(picker).to_have_value("en")
    headings = {
        "hi": "व्यायाम कक्ष", "mr": "व्यायाम कक्ष", "es": "Sala de entrenamiento",
        "ar": "قاعة التدريب", "zh-Hans": "训练区", "fr": "Salle d’entraînement",
        "ta": "பயிற்சித் தளம்", "te": "శిక్షణ స్థలం", "pa": "ਸਿਖਲਾਈ ਸਥਾਨ", "kn": "ತರಬೇತಿ ಸ್ಥಳ",
        "en": "Training floor",
    }
    assert picker.locator("option").count() == len(headings)
    for locale, heading in headings.items():
        picker.select_option(locale)
        expect(page.locator("h1")).to_have_text(heading)
        expect(page.locator("html")).to_have_attribute("lang", locale)
        expect(page.locator("html")).to_have_attribute("dir", "rtl" if locale == "ar" else "ltr")
        assert picker.bounding_box()["x"] > page.locator(".brand").bounding_box()["x"]
    page.locator('[data-act="create"]').click()
    page.locator("#routineName").fill("History")
    picker.select_option("ar")
    expect(page.locator("#routineName")).to_have_value("History")
    page.locator('[data-act="library"]').click()
    page.locator('[data-act="addMove"]').first.click()
    page.locator('[data-act="saveRoutine"]').click()
    expect(page.locator("h1")).to_have_text("History")
    page.locator('[data-act="start"]').click()
    amount = page.locator('[data-value="amount"]').first
    amount.fill("11")
    picker.select_option("fr")
    expect(amount).to_have_value("11")
    page.reload()
    expect(picker).to_have_value("fr")
    expect(page.locator("h1")).to_have_text("History")
    expect(amount).to_have_value("11")
    page.locator('[data-act="measure"]').click()
    page.locator("#site").select_option("Thigh")
    expect(page.locator("#site option:checked")).to_have_text("Cuisse")
    page.locator('[data-act="coach"]').click()
    page.locator('.film-card [data-guide]').first.click()
    expect(page.locator("#filmTitle")).to_have_text("Squat gobelet")
    expect(page.locator("#filmCue")).to_contain_text("poitrine")
    page.locator('#movementDialog button[type="submit"]').click()
    page.evaluate("localStorage.clear()")
    page.reload()
    expect(picker).to_have_value("en")
    page.locator("#skipTour").click()
    page.locator("#skipAvatar").click()
