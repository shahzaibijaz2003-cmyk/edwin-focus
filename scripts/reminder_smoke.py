"""Offline smoke checks for the hosted reminder UI with a simulated device and clock."""

import argparse
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright



DOCS = Path(__file__).resolve().parents[1] / "docs"
SCOPE = "https://planner.invalid/edwin-focus/"
TITLE = "Draft <b data-smoke>Chapter</b>"
REVISED = "Revised <b data-smoke>Chapter</b>"

# The isolated page and the worker share the profile's real IndexedDB. No browser
# subscription is made, no notifications are shown, and the mock API is in memory.
FIXTURE = """
(() => {
  const handlers = {}, scope = location.href;
  const device = window.fakePhone = {
    requests: [], alerts: [], prompts: 0, closed: 0, focused: 0, cancelled: 0,
    async fire(type) {
      let job;
      handlers[type]({waitUntil(promise){ job=promise },
        notification:{close(){ device.closed++ }}});
      if(!job) throw Error('Missing worker event promise');
      await job;
    }
  };
  const sub = {
    endpoint:'https://push.invalid/test',
    async unsubscribe(){sessionStorage.removeItem('testSub');device.cancelled++;return true}
  };
  const registration = {
    scope, async showNotification(name,opts){device.alerts.push({name,...opts})},
    pushManager:{
      async getSubscription(){return sessionStorage.testSub ? sub : null},
      async subscribe(options){
        if(!options.userVisibleOnly || !options.applicationServerKey)throw Error('Missing push options');
        sessionStorage.testSub='yes';return sub;
      }
    }
  };
  const worker = {
    addEventListener(type,fn){handlers[type]=fn}, registration,
    clients:{async matchAll(){return [{url:scope,async focus(){device.focused++}}]}}
  };
  (function(self){
    /* WORKER_SOURCE */
  })(worker);
  Object.defineProperties(navigator,{
    onLine:{value:true},
    serviceWorker:{value:{
      ready:Promise.resolve(registration),
      async register(url){
        if(url!=='./reminder-worker.js')throw Error('Unexpected worker');
        return registration;
      }
    }}
  });
  Object.defineProperties(window,{
    PushManager:{value:{}},
    Notification:{value:{
      get permission(){return sessionStorage.granted?'granted':'default'},
      async requestPermission(){device.prompts++;sessionStorage.granted='yes';return 'granted'}
    }}
  });
  window.fetch=async (url,options)=>{
    if(!url.endsWith('/v1/reminders') || options.credentials!=='omit' || options.referrerPolicy!=='no-referrer'){
      console.error('Unexpected network request');throw Error('Blocked');
    }
    const key=btoa(String.fromCharCode(4)+'x'.repeat(64));
    if(options.body)device.requests.push(JSON.parse(options.body));
    return Response.json({active:true,applicationServerKey:key,ok:true});
  };
})();
"""


def exercise(page, check_layout):
    at = page.locator
    # Leap day in Dublin and Karachi. The local alert follows the edited date.
    page.clock.set_fixed_time("2028-02-28T02:00:00Z")
    page.goto(SCOPE)
    at('[data-choice="no"]:visible').click()
    # Confirm a recurring bilingual draft without scheduling any occurrences.
    at("#voice-open").click()
    at("#voice-input").fill("Har Jumma raat 9 baje Ammi ko call")
    at("#voice-apply").click()
    expect(at("#rem-title")).to_have_value("Ammi ko call")
    expect(at("#rem-repeat")).to_have_value("weekly")
    expect(at("#rem-at")).to_have_value("2028-03-03T21:00")
    expect(at("#rem-preview")).to_contain_text("21:00")
    check_layout(page)
    at("#rem-close").click()
    at("#add").click()
    at("#title").fill(TITLE)
    at("#task-due").fill("2028-02-29")
    at("#apply").click()
    at("#pending .task-bell").click()
    expect(at("#rem-linked")).to_be_visible()
    expect(at("#rem-at")).to_have_value("2028-02-29T09:00")
    expect(at("#rem-push")).to_be_enabled()
    check_layout(page)
    assert page.evaluate("fakePhone.prompts") == 0
    at("#rem-push").click()
    expect(at("#rem-message")).to_have_text("Device reminders set.")
    assert page.evaluate("fakePhone.prompts") == 1
    at("#rem-close").click()
    expect(at("#rem-next-title")).to_have_text(TITLE)

    # Reopen first to exercise validation and persistent task/alert linkage.
    page.reload()
    at("#edit").click()
    at("#title").fill(REVISED)
    at("#task-due").fill("2028-03-01")
    at("#apply").click()
    expect(at("#rem-next-title")).to_have_text(REVISED)
    at("#rem-next").click()
    expect(at("#rem-existing time")).to_contain_text("1 Mar 2028")
    expect(at("#rem-existing time")).to_contain_text("09:00")
    delay = at("#rem-existing .rem-snooze button")
    expect(delay).to_have_count(3)
    delay.last.click()
    expect(at("#rem-existing time")).to_contain_text("09:15")
    check_layout(page)
    at("#rem-close").click()

    def move_to(wall):
        instant = page.evaluate("date=>new Date(date).toISOString()", "2028-03-01T" + wall)
        page.clock.set_fixed_time(instant)
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")

    move_to("09:14:30")
    expect(at("#rem-left")).to_have_text("In 30 sec")
    move_to("09:15:00")
    page.evaluate("fakePhone.fire('push')")
    notice = page.evaluate("fakePhone.alerts.at(-1)")
    assert notice["name"] == "EDWIN Focus" and REVISED in notice["body"]
    page.evaluate("fakePhone.fire('notificationclick')")
    assert page.evaluate("fakePhone.closed === 1 && fakePhone.focused === 1")
    expect(at("#rem-next")).to_be_hidden()
    at("#rem-open").click()
    expect(at("#rem-past")).to_contain_text("Delivery is unconfirmed")
    expect(at("#rem-past-list b")).to_have_text(REVISED)
    at("#rem-past-list .rem-snooze button").first.click()
    expect(at("#rem-existing time")).to_contain_text("09:20")
    expect(at("#rem-past .rem-seen")).to_have_text("Seen")
    check_layout(page)

    # A deadline can pass without a browser wake. Make sure that row still
    # appears, can be marked seen, and does not erase the next alert.
    move_to("09:20:00")
    expect(at("#rem-past-list .rem-item")).to_have_count(2)
    at("#rem-past-list .rem-ack").click()
    expect(at("#rem-past-list .rem-seen")).to_have_count(2)
    at("#rem-five").click()
    at("#rem-push").click()
    expect(at("#rem-existing time")).to_contain_text("09:25")
    page.once("dialog", lambda dialog: dialog.accept())
    at("#rem-clear-history").click()
    expect(at("#rem-past")).to_be_hidden()
    expect(at("#rem-existing b")).to_have_text(REVISED)
    at("#rem-close").click()
    at("#lang").click()
    at("#theme").click()
    expect(at("#rem-left")).to_have_text("5 min baad")
    at("#rem-next").click()
    expect(at("#rem-past")).to_be_hidden()
    check_layout(page)
    at("#rem-existing .rem-item > button").click()
    expect(at("#rem-message")).to_have_text("Yaad dehani hata di gayi.")
    expect(at("#rem-next")).to_be_hidden()
    assert page.evaluate("fakePhone.cancelled") == 1
    requests = page.evaluate("fakePhone.requests")
    assert len(requests) == 5 and requests[-1]["times"] == []
    for body in requests:
        assert set(body) == {"token", "endpoint", "times"}
        assert body["endpoint"] == "https://push.invalid/test"
        assert all(isinstance(value, int) for value in body["times"])
    page.reload()
    expect(at("#rem-next")).to_be_hidden()
    at("#rem-open").click()
    expect(at("#rem-existing")).to_contain_text("Koi yaad dehani baqi nahi")
    expect(at("#rem-past")).to_be_hidden()


def check(browser, width, height, mobile, check_layout):
    context = browser.new_context(
        viewport={"width": width, "height": height}, is_mobile=mobile, has_touch=mobile,
        timezone_id="Asia/Karachi" if mobile else "Europe/Dublin", offline=True,
        service_workers="block",
    )
    errors = []

    def intercept(route):
        if route.request.url == SCOPE:
            return route.fulfill(path=DOCS / "index.html", content_type="text/html; charset=utf-8")
        assets = {"apple-touch-icon.png", "edwin-192.png", "edwin-512.png", "edwin.svg", "manifest.webmanifest"}
        name = route.request.url.removeprefix(SCOPE)
        if name in assets:
            return route.fulfill(path=DOCS / name)
        errors.append("Unexpected request " + route.request.url)
        return route.abort()

    try:
        context.route("**/*", intercept)
        context.add_init_script(FIXTURE.replace("/* WORKER_SOURCE */", (DOCS / "reminder-worker.js").read_text()))
        page = context.new_page()
        page.set_default_timeout(6000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        page.on("websocket", lambda _: errors.append("Unexpected WebSocket"))
        exercise(page, check_layout)
    finally:
        context.close()
        if errors:
            raise AssertionError("\n".join(errors))
    print(f"Passed simulated Web Push, linked tasks, delay, history, snooze and cancellation at {width} x {height}")


if __name__ == "__main__":
    from smoke import PROFILES, check_layout

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", choices=PROFILES, help="Run one profile (default: both)")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("BROWSER_PATH") or None)
        try:
            for profile in [args.profile] if args.profile else PROFILES:
                check(browser, *PROFILES[profile], check_layout)
        finally:
            browser.close()
