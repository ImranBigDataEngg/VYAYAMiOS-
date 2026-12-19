"""Profile, routine adoption, exercise atlas and release footer integration checks."""

from playwright.sync_api import expect


def verify_profile(page):
    button = lambda text: page.get_by_role("button", name=text, exact=True)
    button("Train").click()
    expect(page.locator(".app-credit")).to_contain_text(
        "Built by ImranI · VYAYAM v1.22 · Build 25"
    )
    for goal, movement in [
        ("weightloss", "Bodyweight squat"), ("abs", "Dead bug"), ("shoulders", "Pike push-up"),
        ("legs", "Standing calf raise"), ("biceps", "Self-resisted biceps curl"),
        ("waist", "Bent-knee side plank"), ("grip", "Self-resisted wrist extension"),
    ]:
        page.locator("#focusGoal").select_option(goal)
        expect(page.locator(".plan-session")).to_contain_text(movement)
        if goal == "waist":
            expect(page.locator(".plan-overview")).to_contain_text("overall fat loss")
        button("Train").click()
    page.locator("#focusGoal").select_option("biceps")
    button("Add suggested routines").click()
    button("Start first workout").click()
    expect(page.locator("#app h1")).to_have_text("Biceps")
    page.locator('[data-act="toggle"]').first.click()
    button("Finish workout").click()
    button("Save workout").click()
    button("Train").click()
    button("Build my plan").click()
    button("Show my routines").click()
    expect(page.locator("#profileForm")).to_be_visible()
    answers = {
        "goal": "strength",
        "experience": "new",
        "equipment": "bell",
        "days": "2",
        "minutes": "25",
    }
    for key, value in answers.items():
        page.locator('#profileForm select[name="' + key + '"]').select_option(value)
    button("Show my routines").click()
    expect(page.get_by_role("heading", name="Your weekly plan")).to_be_visible()
    expect(page.locator(".plan-session")).to_have_count(2)
    button("Start first workout").click()
    expect(page.locator("#timer")).to_be_visible()
    button("Train").click()
    button("View my plan").click()
    button("Add suggested routines").click()
    expect(button("Add suggested routines")).to_have_count(0)
    button("Open saved routine").first.click()
    button("Resume active workout").click()
    button("Train").click()
    button("View my plan").click()
    button("Edit training profile").click()
    page.locator('#profileForm [name="equipment"]').select_option("body")
    button("Show my routines").click()
    expect(page.locator(".plan-session")).to_have_count(1)
    expect(page.locator(".plan-session")).to_contain_text("Bodyweight squat")
    page.reload()
    button("Train").click()
    button("View my plan").click()
    expect(page.locator(".plan-session")).to_contain_text("Bodyweight foundations")
    button("Coach").click()
    cards = page.locator(".film-card")
    expect(cards).to_have_count(41)
    for card in cards.all():
        details = card.locator("details.anatomy")
        details.locator("summary").click()
        photo = details.locator("img")
        photo.scroll_into_view_if_needed()
        photo.evaluate("(img)=>img.decode()")
        assert photo.evaluate("img=>img.naturalWidth===660")
        assert "cyan" in photo.get_attribute("alt")
        assert details.locator("figcaption").inner_text()
        assert len(details.locator("p").first.inner_text()) > 50
    cards.first.locator("button[data-guide]").click()
    expect(page.locator("#filmAnatomy .anatomy")).to_have_attribute("open", "")
    expect(page.locator("#movementDialog .dialog-credit")).to_contain_text(
        "VYAYAM v1.22"
    )
    button("Close movement guide").click()
    print(
        "PASS: profile entry, plan adoption and relaunch, 41 exercise muscle images, benefits and version footers."
    )
    button("Train").click()
    page.locator('[data-act="avatar"]').click()
    avatar = page.locator("#avatarForm")
    avatar.get_by_role("radio", name="Tiger").check()
    avatar.locator('[name="goal"]').select_option("weightloss")
    avatar.locator('[name="equipment"]').select_option("bell")
    avatar.get_by_role("button", name="Save avatar").click()
    button("View my plan").click()
    expect(page.locator(".plan-overview")).to_contain_text("Weight loss")
    expect(page.locator(".plan-session")).to_contain_text("Goblet squat")
    expect(page.locator(".plan-session .anatomy").first).to_be_visible()
    page.locator(".plan-session [data-start-exercise]").first.click()
    expect(page.locator("#paceVideo")).to_have_attribute("src", "tv/goblet.mp4")
    page.locator("#paceClose").click()
    page.reload()
    button("Train").click()
    expect(page.locator('[data-act="avatar"]')).to_contain_text("🐯")
