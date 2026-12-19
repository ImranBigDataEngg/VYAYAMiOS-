"""Regression checks for the offline movement player, invoked by ui_smoke.py."""

import os
from playwright.sync_api import expect


def verify_guides(page):
    button = lambda name: page.get_by_role("button", name=name, exact=True)
    button("Coach").click()
    ids = page.evaluate("V.catalog.map(m => m.id)")
    assert len(ids) == page.locator(".film-card").count()
    dialog = page.locator("#movementDialog")
    video = dialog.locator("video")
    for exercise in ids:
        page.locator(f'.film-card button[data-guide="{exercise}"]').click()
        expect(dialog).to_be_visible()
        expect(button("Play guide")).to_be_enabled()
        assert video.evaluate("v => v.videoWidth === 640 && v.duration === 6")
        assert video.evaluate("v => v.paused && v.playbackRate === 0.5")
        button("Play guide").click()
        page.wait_for_function(
            "document.querySelector('#filmVideo').currentTime > 0.12"
        )
        button("Pause guide").click()
        assert video.evaluate("v => v.paused")
        button("Forward one second").click()
        assert video.evaluate("v => v.currentTime >= 1")
        dialog.locator("#filmChapters button").last.click()
        assert video.evaluate("v => v.currentTime >= 3")
        button("Back one second").click()
        assert abs(video.evaluate("v => v.currentTime") - (4.6 if exercise == "curlhold" else (3.2 if exercise == "carry" else 3.25)) + 1) < 0.1
        dialog.locator("#filmSeek").fill("4.9")
        assert video.evaluate("v => Math.abs(v.currentTime - 4.9) < 0.1")
        if exercise == "row":
            button("Mirror").click()
            expect(button("Mirror")).to_have_attribute("aria-pressed", "true")
            button("Loop").click()
            assert not video.evaluate("v => v.loop")
            dialog.locator("#filmRate").select_option("0.25")
            assert video.evaluate("v => v.playbackRate === 0.25")
            dialog.locator("#filmRate").select_option("0.5")
            button("Loop").click()
            if os.getenv("VY_GUIDE_SCREENSHOT"):
                page.screenshot(path=os.environ["VY_GUIDE_SCREENSHOT"])
        else:
            each = page.evaluate("id => V.catalog.find(m=>m.id===id).each", exercise)
            assert button("Mirror").is_visible() == each
        assert page.evaluate("window.vyayamBack()")
        expect(dialog).not_to_be_visible()
        page.wait_for_function(
            "!document.querySelector('#filmVideo').hasAttribute('src')"
        )

    # A missing demo keeps the written instruction accessible.
    page.route("**/guides/goblet.webm", lambda route: route.fulfill(status=404))
    page.locator('.film-card button[data-guide="goblet"]').click()
    expect(dialog.locator("#filmStatus")).to_contain_text("could not be played")
    expect(dialog.locator("#filmCue")).to_contain_text("whole foot")
    button("Close movement guide").click()
    page.unroute("**/guides/goblet.webm")

    button("Train").click()
    page.get_by_role("button", name="Single-bell foundations", exact=False).first.click()
    page.locator('button[data-guide="row"]').click()
    expect(button("Play guide")).to_be_enabled()
    button("Close movement guide").click()
    button("Start workout").click()
    page.locator("details summary").first.click()
    session = page.evaluate("localStorage.getItem('vyayam.training.v1')")
    page.locator('button[data-guide="goblet"]').click()
    expect(button("Play guide")).to_be_enabled()
    button("Play guide").click()
    page.evaluate("window.pauseMovementGuide()")
    assert video.evaluate("v=>v.paused")
    button("Close movement guide").click()
    assert session == page.evaluate("localStorage.getItem('vyayam.training.v1')")
    button("Discard session").click()
    button("Discard").click()
    # Custom movements may opt in to a named reference; normal custom logging needs no film.
    button("Create").click()
    page.get_by_label("Routine name").fill("Guide assignment test")
    button("Add exercise").click()
    button("Add custom exercise").click()
    page.locator("#exName").fill("My squat variation")
    button("Add to routine").click()
    page.get_by_label("Reference guide (optional)").select_option("squat")
    button("Save routine").click()
    page.locator('button[data-guide="squat"]').click()
    expect(dialog.locator("#filmTitle")).to_have_text("Bodyweight squat")
    button("Close movement guide").click()
    print(
        "PASS: all catalog guides decoded, play/pause, both skips, scrubbing, phases, speed, loop, mirror, missing-media fallback and session isolation."
    )
