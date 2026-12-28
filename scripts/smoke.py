"""Offline Chromium checks for the distributed file. See docs/TESTING.md."""

import argparse
import json
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


HTML = Path(__file__).resolve().parents[1] / "dist" / "EDWIN-Focus.html"
PROFILES = {"desktop": (1280, 800, False), "mobile": (375, 812, True)}
TITLE = "Read <b data-smoke>A & B</b>"
STEP = "Find <i data-smoke>chapter one</i>"
IDEA = "Try <u data-smoke>sketching</u>"
NOTE = "Sample note & <b data-smoke>plain text</b>"
TASKS = ["Draft", "Revise <b data-smoke>text</b>", "Review"]


def check_layout(page):
    expect(page.locator("[data-smoke]")).to_have_count(0)
    for element in page.locator("html, dialog[open]").all():
        width, content = element.evaluate("el => [el.clientWidth, el.scrollWidth]")
        assert content <= width, f"Horizontal overflow at {width}px, content spans {content}px"


def download(page, selector, suffix):
    with page.expect_download() as event:
        page.locator(selector).click()
    item = event.value
    assert item.suggested_filename.endswith(suffix), f"Expected a {suffix} download"
    return item.path().read_bytes()


def choose_backup(page, content):
    with page.expect_file_chooser() as picker:
        page.locator("#restore").click()
    picker.value.set_files({
        "name": "sample.json", "mimeType": "application/json", "buffer": content,
    })


def restore(page, content, accept):
    # File.text() is asynchronous. Wait for confirmation before inspecting the UI.
    page.once("dialog", lambda dialog: dialog.accept() if accept else dialog.dismiss())
    with page.expect_event("dialog") as prompt:
        choose_backup(page, content)
    assert prompt.value.type == "confirm"
    expect(page.locator("#vault")).to_be_visible(visible=not accept)


def check_restore(page, backup):
    at = page.locator
    saved = json.loads(backup)
    at("#vault [data-close]").click()
    at("#add").click()
    at("#title").fill("After backup")
    at("#apply").click()
    expect(at("#pending")).to_contain_text("After backup")
    at("#settings").click()
    changed = json.loads(download(page, "#backup", ".json"))
    assert changed["tasks"][-1]["title"] == "After backup"

    restore(page, backup, accept=False)
    assert json.loads(download(page, "#backup", ".json")) == changed, "Cancelled restore changed data"
    choose_backup(page, b'{"version":')
    expect(at("#dataError")).to_have_text(re.compile(r"\S"))
    assert json.loads(download(page, "#backup", ".json")) == changed, "Invalid restore changed data"

    restore(page, backup, accept=True)
    page.reload()
    expect(at("#pending")).not_to_contain_text("After backup")
    expect(at("#headline")).to_have_text(TASKS[0])
    check_layout(page)
    at("#settings").click()
    assert json.loads(download(page, "#backup", ".json")) == saved, "Restored backup did not persist"

    # The three example tasks would exceed the 500-entry queue and history limit.
    near_limit = {
        **saved,
        "tasks": [],
        "done": [saved["done"][0]] * 498,
        "timer": {"duration": 1500000, "left": 1500000, "end": 0},
    }
    restore(page, json.dumps(near_limit).encode(), accept=True)
    expect(at("#finish")).to_have_text("Try an example")
    at("#finish").click()
    at("#settings").click()
    result = json.loads(download(page, "#backup", ".json"))
    assert result["tasks"] == [] and result["done"] == near_limit["done"], "Example exceeded capacity"


def exercise(page):
    at = page.locator
    # Control Date.now() without stopping the app's normal interval callbacks.
    page.clock.set_fixed_time("2028-02-29T23:30:00Z")
    page.goto(HTML.as_uri())
    expect(at("html")).to_have_attribute("lang", "en")
    check_layout(page)

    at("#add").click()
    expect(at("#editor")).to_be_visible()
    check_layout(page)
    at("#title").fill(TITLE)
    at("#next").fill(STEP)
    at("#minutes").fill("2")
    at("#apply").click()
    expect(at("#headline")).to_have_text(TITLE)
    expect(at("#step")).to_have_text(STEP)
    check_layout(page)

    digits = at("#digits")
    expect(digits).to_have_text("02:00")
    at("#start").click()
    page.clock.set_fixed_time("2028-02-29T23:30:15Z")
    expect(digits).to_have_text("01:45")
    page.reload()
    expect(at("#headline")).to_have_text(TITLE)
    expect(digits).to_have_text("01:45")
    page.clock.set_fixed_time("2028-02-29T23:30:50Z")
    expect(digits).to_have_text("01:10")
    at("#finish").click()
    at("#historyTitle").click()
    expect(at("#completed")).to_be_visible()
    expect(at("#completed")).to_contain_text(TITLE)

    at("#park #idea").fill(IDEA)
    at("#idea").press("Enter")
    expect(at("#ideas")).to_contain_text(IDEA)
    at("#notesTab").click()
    at("#note").fill(NOTE)
    at("#lang").click()
    expect(at("html")).to_have_attribute("lang", "ur-Latn")
    expect(at("#plan")).to_have_text("Mansooba")
    check_layout(page)

    at("#plan").click()
    at("#list").fill("\n".join(TASKS))
    at("#day").fill("2028-02-29")
    at("#from").fill("23:30")
    at("#gap").fill("5")
    build = at("#build button[type=submit]")
    at("#total").fill("12")
    build.click()
    expect(at("#output .error")).to_be_visible()
    expect(at("#usePlan")).to_be_hidden()
    at("#total").fill("60")
    build.click()
    names = [TASKS[0], "Waqfa", TASKS[1], "Waqfa", TASKS[2]]
    expect(at("#output .slot b")).to_have_text(names)
    expect(at("#output .hint")).to_contain_text("00:30 +1")
    check_layout(page)
    calendar = download(page, "#calendar", ".ics").decode("utf-8-sig")
    lines = calendar.splitlines()
    assert lines.count("BEGIN:VEVENT") == lines.count("END:VEVENT") == 5
    assert "DTSTART:20280229T233000" in lines and "DTEND:20280301T003000" in lines
    assert [line[8:] for line in lines if line.startswith("SUMMARY:")] == names
    assert all(value not in calendar for value in (NOTE, IDEA, TITLE, STEP))
    at("#append").click()
    expect(at("#desk")).to_be_visible()
    expect(at("#headline")).to_have_text(TASKS[0])
    at("#lang").click()
    expect(at("html")).to_have_attribute("lang", "en")
    check_layout(page)

    page.reload()
    at("#notesTab").click()
    expect(at("#note")).to_have_value(NOTE)
    at("#settings").click()
    check_layout(page)
    backup = download(page, "#backup", ".json")
    saved = json.loads(backup)
    assert saved["note"] == NOTE and saved["ideas"] == [IDEA]
    assert saved["done"][0]["title"] == TITLE
    assert [t["title"] for t in saved["tasks"]] == names
    assert [t["minutes"] for t in saved["tasks"]] == [17, 5, 17, 5, 16]
    assert [t["kind"] for t in saved["tasks"]] == ["task", "break", "task", "break", "task"]
    check_restore(page, backup)


def exercise_upgrades(page):
    """Run in a fresh, offline profile so previous backups cannot affect daily totals."""
    at = page.locator
    page.clock.set_fixed_time("2028-02-29T08:00:00Z")
    page.goto(HTML.as_uri())
    at("#theme").click()
    expect(at("html")).to_have_attribute("data-theme", "dark")
    at('#presets [data-min="5"]').click()
    at("#quick").click()
    page.clock.set_fixed_time("2028-02-29T08:00:12Z")
    expect(at("#digits")).to_have_text("04:48")
    at("#expand").click()
    immersive = re.compile(r"\bimmersive\b")
    expect(at("html")).to_have_class(immersive)
    check_layout(page)
    at("#expand").click()
    expect(at("html")).not_to_have_class(immersive)

    # Expiry must count exactly once, even after reopening a finished session.
    page.clock.set_fixed_time("2028-02-29T08:05:01Z")
    expect(at("#digits")).to_have_text("00:00")
    at("#progressTab").click()
    expect(at("#daily .dy-totals")).to_have_text("5 min · 1 session")
    expect(at("#daily .dy-col")).to_have_count(7)
    at("#dailyGoal").fill("5")
    at("#daily .dy-form button").click()
    expect(at("#daily .dy-status")).to_have_text("Daily goal reached")
    check_layout(page)
    page.reload()
    expect(at("html")).to_have_attribute("data-theme", "dark")
    at("#progressTab").click()
    expect(at("#dailyGoal")).to_have_value("5")
    expect(at("#daily .dy-totals")).to_have_text("5 min · 1 session")
    at("#home").click()
    at("#finish").click()

    # A repeating task may be completed, filtered, then undone without duplicates.
    at("#add").click()
    at("#title").fill("Daily walk")
    at("#task-priority").select_option("high")
    at("#task-repeat").select_option("daily")
    at("#task-due").fill("2028-02-29")
    check_layout(page)
    at("#apply").click()
    expect(at("#pending .task-meta")).to_contain_text("Today")
    at("#finish").click()
    expect(at("#pending .task-meta")).to_contain_text("Tomorrow")
    at("#task-filter").select_option("today")
    expect(at("#task-status")).to_contain_text("No tasks")
    at("#task-clear").click()
    at("#historyTitle").click()
    at("#completed .item").filter(has_text="Daily walk").locator("button").click()
    expect(at("#pending .task-meta")).to_have_count(1)
    expect(at("#pending .task-meta")).to_contain_text("Today")
    page.reload()
    expect(at("#pending .task-meta")).to_contain_text("High")
    expect(at("#pending .task-meta")).to_contain_text("Daily")
    check_layout(page)


def exercise_replan(page):
    """Test a fixed departure, retained task identities, reporting and offline export."""
    at = page.locator
    page.clock.set_fixed_time("2028-02-29T14:20:00Z")
    page.goto(HTML.as_uri())
    for name, duration, priority in [("Email", 20, "low"), ("Study", 20, "high"), ("Write", 15, "normal")]:
        at("#add").click()
        at("#title").fill(name)
        at("#minutes").fill(str(duration))
        at("#task-project").fill("Personal")
        at("#task-priority").select_option(priority)
        at("#apply").click()

    at("#plan").click()
    at("#shift-details > summary").click()
    at("#shift-add").click()
    at("#shift-start").fill("16:00")
    at("#shift-end").fill("22:00")
    at("#shift-travel").fill("60")
    check_layout(page)
    at("#shift-save").click()
    expect(at(".sh-status")).to_contain_text("Busy time updated")
    at("#ag-panel > summary").click()
    at("#ag-plus60").click()
    at("#ag-preview").click()
    expect(at("#ag-preview-list")).to_contain_text("40 min free")
    expect(at("#ag-preview-list")).to_contain_text("Still in queue · Email")
    check_layout(page)
    at("#ag-apply").click()
    schedule = download(page, "#ag-export", ".ics").decode("utf-8-sig")
    assert "DTEND:20280229T150000Z" in schedule
    assert "SUMMARY:Email" not in schedule
    at("#ag-undo").click()
    at("#home").click()
    expect(at("#headline")).to_have_text("Email")
    at("#plan").click()
    at("#ag-preview").click()
    at("#ag-apply").click()
    page.reload()
    expect(at("#headline")).to_have_text("Study")
    expect(at("#agendaNext")).to_contain_text("Study")
    expect(at("#pending .item")).to_have_count(3)
    at("#ix-quick").click()
    at("#ix-reason").select_option("noise")
    at("#ix-note").fill("Loud room")
    at("#ix-save").click()
    at("#progressTab").click()
    for tab, expected in [("week", "Weekly review"), ("projects", "Personal"),
                          ("rewards", "First session"), ("journal", "Loud room")]:
        at("#ix-" + tab).click()
        expect(at("#ix-content")).to_contain_text(expected)
        check_layout(page)
    at("#lang").click()
    check_layout(page)
    at("#plan").click()
    expect(at("#ag-panel > summary")).to_have_text("Din ka plan badlein")



def check_browser(browser, width, height, mobile, scenario):
    context = browser.new_context(
        viewport={"width": width, "height": height}, is_mobile=mobile,
        has_touch=mobile, offline=True, service_workers="block", accept_downloads=True,
        timezone_id="UTC", color_scheme="light",
    )
    errors = []

    def block(route):
        errors.append(f"Unexpected network request: {route.request.url}")
        route.abort()

    context.route(re.compile(r"^https?://"), block)
    context.set_default_timeout(10000)
    page = context.new_page()
    page.on("websocket", lambda _: errors.append("Unexpected WebSocket"))
    page.on("pageerror", lambda error: errors.append(str(error)))
    # CSP can reject an attempted connection before Playwright sees a request.
    page.add_init_script("""addEventListener('securitypolicyviolation', event => {
        console.error('Policy violation: ' + event.violatedDirective)
    })""")
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    try:
        scenario(page)
    finally:
        context.close()
        if errors:
            raise AssertionError("\n".join(errors))
    print(f"Passed offline Chromium {scenario.__name__} at {width} x {height}")


if __name__ == "__main__":
    import reminder_smoke

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", choices=PROFILES, help="Run one profile (default: both)")
    args = parser.parse_args()
    if not HTML.is_file():
        raise SystemExit("Missing dist/EDWIN-Focus.html. Run node scripts/build.js first.")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("BROWSER_PATH") or None)
        try:
            for profile in [args.profile] if args.profile else PROFILES:
                for scenario in (exercise, exercise_upgrades, exercise_replan):
                    check_browser(browser, *PROFILES[profile], scenario)
                reminder_smoke.check(browser, *PROFILES[profile], check_layout)
        finally:
            browser.close()
