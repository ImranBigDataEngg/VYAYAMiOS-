"""Run with Python Playwright and Chromium. VY_CAMERA_FIXTURE may point to a Y4M test video."""
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright, expect
from guide_checks import verify_guides
from yoga_checks import verify_yoga
from profile_checks import verify_profile
from language_checks import verify_languages
from layout_checks import verify_layout

assets=Path(__file__).resolve().parents[1]/'app/src/main/assets'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
@contextmanager
def server():
    http=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(assets)))
    Thread(target=http.serve_forever,daemon=True).start()
    try: yield 'http://127.0.0.1:'+str(http.server_port)
    finally: http.shutdown();http.server_close()
with server() as origin, sync_playwright() as pw:
    args=['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
    if os.getenv('VY_CAMERA_FIXTURE'): args+=['--use-file-for-fake-video-capture='+os.environ['VY_CAMERA_FIXTURE']]
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=args)
    ctx=b.new_context(viewport={'width':390,'height':844},permissions=['camera'])
    p=ctx.new_page();errors=[];bad=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:bad.append((r.status,r.url)) if r.status>=400 and 'favicon' not in r.url else None)
    p.goto(origin)
    quote = p.locator("#dailyQuote")
    expect(quote).to_be_visible()
    assert quote.bounding_box()["width"] == 390 and quote.bounding_box()["height"] == 844
    today = quote.locator("blockquote").inner_text()
    p.wait_for_timeout(8500)
    expect(quote).to_be_visible()
    expect(quote).not_to_be_visible(timeout=2500)
    p.locator("#nextTour").click()
    p.locator("#prevTour").click()
    p.locator("#skipTour").click()
    avatar = p.locator("#avatarSetup")
    expect(avatar).to_be_visible()
    avatar.get_by_role("button", name="Skip").click()
    p.add_locator_handler(quote, lambda: quote.locator("button").click())
    expect(p.get_by_role('heading',name='Training floor')).to_be_visible()
    # Preview a camera frame, then replace it with a gallery photo before saving.
    p.locator('[data-act="avatar"]').click()
    p.locator("#startPhoto").click()
    expect(p.locator("#takePhoto")).to_be_visible()
    track = p.evaluate_handle("document.querySelector('#photoCamera').srcObject.getVideoTracks()[0]")
    p.locator("#takePhoto").click()
    assert track.evaluate("t=>t.readyState") == "ended"
    expect(p.locator("#photoPreview")).to_be_visible()
    with p.expect_file_chooser() as choice:
        p.locator("#choosePhoto").click()
    choice.value.set_files(assets / "bell.webp")
    p.wait_for_function("document.querySelector('#photoPreview').naturalWidth === 320 && !document.querySelector('#avatarForm [type=submit]').disabled")
    p.locator("#avatarForm [type=submit]").click()
    saved = p.locator(".avatar-headshot").get_attribute("src")
    button_plan = p.get_by_role("button", name="View my plan")
    button_plan.click()
    expect(p.locator(".avatar-headshot")).to_have_attribute("src", saved)
    p.reload()
    p.locator('[data-act="avatar"]').click()
    expect(p.locator("#photoPreview")).to_have_attribute("src", saved)
    p.locator("#removePhoto").click()
    p.locator("#skipAvatar").click()
    expect(p.locator(".avatar-headshot")).to_have_attribute("src", saved)
    p.locator('[data-act="avatar"]').click()
    p.locator("#removePhoto").click()
    p.locator("#avatarForm [type=submit]").click()
    expect(p.locator(".avatar-headshot")).to_have_count(0)
    verify_languages(p)
    verify_layout(p)
    if os.getenv('VY_SCREENSHOT'):p.screenshot(path=os.environ['VY_SCREENSHOT'])
    button=lambda name:p.get_by_role('button',name=name,exact=True)
    button('Start 10-minute session').click()
    expect(p.get_by_role('heading',name='One-bell starter')).to_be_visible()
    p.locator("[data-start-exercise]").first.click()
    expect(p.locator("#paceToggle")).to_have_text("Pause")
    p.wait_for_function("document.querySelector('#paceVideo').currentTime > 0.1")
    expect(p.locator("#paceVideo")).to_have_attribute("src","tv/squat.mp4")
    p.locator("#paceClose").click()
    p.locator("[data-pace]").first.click()
    p.locator("#paceSeconds").fill("1")
    p.locator("#paceBreak").select_option("rep")
    p.locator("#paceToggle").click()
    expect(p.locator("#pacePhase")).to_contain_text("Rest", timeout=2500)
    p.locator("#paceToggle").click()
    remaining = p.locator("#paceClock").inner_text()
    p.wait_for_timeout(1200)
    expect(p.locator("#paceClock")).to_have_text(remaining)
    p.locator("#paceToggle").click()
    expect(p.locator("#pacePhase")).to_contain_text("2 / 8", timeout=12000)
    p.locator("#paceClose").click()
    p.locator('[data-act="toggle"]').first.click()
    p.remove_locator_handler(quote)
    p.reload()
    expect(quote).to_be_visible()
    assert quote.locator("blockquote").inner_text() == today
    quote.locator("button").click()
    p.add_locator_handler(quote, lambda: quote.locator("button").click())
    expect(p.locator('[data-act="toggle"]').first).to_have_attribute('aria-pressed','true')
    button('Train').click();button('Resume workout').click()
    button('Discard session').click();button('Discard').click()
    button('Create').click();p.get_by_label('Routine name').fill('Uneven load test')
    # Android invokes this same entry point when a stopped activity returns.
    p.remove_locator_handler(quote)
    p.evaluate("window.showDailyQuote()")
    expect(quote).to_be_visible()
    expect(quote).not_to_be_visible(timeout=11000)
    expect(p.get_by_label("Routine name")).to_have_value("Uneven load test")
    p.add_locator_handler(quote, lambda: quote.locator("button").click())
    button('Add exercise').click();p.get_by_role('button',name='Supported one-arm row',exact=False).click()
    button('Save routine').click();button('Start workout').click()
    p.get_by_label('Supported one-arm row set 1 L kilograms').fill('12.5')
    button('Log Supported one-arm row set 1 L').click()
    p.reload();expect(button('Unlog Supported one-arm row set 1 L')).to_be_visible()
    assert p.locator('#timer').inner_text().startswith('Rest')
    p.get_by_label('Supported one-arm row set 1 R reps').fill('7');button('Log Supported one-arm row set 1 R').click()
    button('Finish workout').click();button('Save workout').click()
    expect(p.get_by_text('12.5 kg × 8 reps')).to_be_visible();expect(p.get_by_text('0 kg × 7 reps')).to_be_visible()
    button('Dimensions').click();p.locator('#unit').select_option('in');p.locator('#reading').fill('32');button('Save measurement').click()
    p.locator('#unit').select_option('cm');expect(p.get_by_text('81.28 cm',exact=True)).to_be_visible()
    button('Coach').click();p.locator('#mode').select_option('goblet');p.locator('#romTarget').fill('65');p.locator('#romTarget').press('Tab')
    p.locator('#mode').select_option('row');assert p.locator('#romTarget').input_value()=='45'
    p.locator('#mode').select_option('goblet');assert p.locator('#romTarget').input_value()=='65'
    p.locator('#guide').fill('90')
    p.reload();button('Coach').click();p.locator('#mode').select_option('goblet')
    assert p.locator('#romTarget').input_value()=='65' and p.locator('#guide').input_value()=='90'
    button('Start camera').click()
    # A frame callback is evidence that the bundled detector actually ran.
    p.wait_for_function('cameraRun && cameraRun.range.last!==null',timeout=100000)
    print('Inference feedback:',p.locator('#feedback').inner_text(),flush=True)
    stream=p.evaluate_handle('document.querySelector("video").srcObject')
    button('Train').click();assert stream.evaluate("s=>s.getTracks().every(t=>t.readyState==='ended')")
    # Exercise an actual permission denial rather than substituting model results.
    cdp=ctx.new_cdp_session(p)
    context_id=cdp.send('Target.getTargetInfo')['targetInfo']['browserContextId']
    cdp.send('Browser.setPermission',{'permission':{'name':'camera'},'setting':'denied','origin':origin,'browserContextId':context_id})
    button('Coach').click();button('Start camera').click()
    expect(p.locator('#feedback')).to_contain_text('access was declined')
    button('Train').click();expect(button('Start 10-minute session')).to_be_visible()
    verify_yoga(p)
    verify_guides(p)
    verify_profile(p)
    bad = [(status,url) for status,url in bad if not (status == 404 and url.endswith('/guides/goblet.webm'))]
    assert not errors,errors
    assert not bad,bad
    print('PASS: routine creation, real set entry, resume, rest, history, dimensions, ROM persistence, framing, model inference and camera teardown.')
    b.close()
