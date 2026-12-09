import os, json, sys
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4180"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "screens")
os.makedirs(OUT, exist_ok=True)

ROUTES = [
    ("01-console", "/"),
    ("02-batches", "/batches"),
    ("03-batch-detail", "/batches/b1"),
    ("04-students", "/students"),
    ("05-student-detail", "/students/s1"),
    ("06-enrollment", "/enrollment"),
    ("07-attendance", "/attendance"),
    ("08-schedules", "/schedules"),
    ("09-inbox", "/inbox"),
    ("10-test-progress", "/tests"),
    ("11-notes", "/notes"),
    ("12-syllabus", "/syllabus"),
    ("13-payments", "/payments"),
    ("14-requests", "/requests"),
    ("15-payment-method", "/payment-methods"),
    ("16-revenue", "/revenue"),
    ("17-plans", "/plans"),
    ("18-admin", "/admin"),
    ("19-security", "/security"),
    ("20-developer", "/developer"),
    ("21-connector", "/connectors"),
    ("22-portal", "/portal"),
    ("23-invite", "/invite"),
    ("24-login", "/login"),
]

results = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
    pg = b.new_page(viewport={"width": 1440, "height": 960}, device_scale_factor=2)
    errors = []
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append("PAGEERROR: " + str(e)))
    for name, path in ROUTES:
        errors.clear()
        pg.goto(BASE + path, wait_until="networkidle")
        pg.wait_for_timeout(500)
        h1 = pg.eval_on_selector_all("h1, .ph-name, .portal-name, .login-t, .invite-step-t", "els => els.map(e => e.textContent.trim()).filter(Boolean)")
        text_len = pg.evaluate("document.body.innerText.trim().length")
        pg.screenshot(path=os.path.join(OUT, name + ".png"), full_page=True)
        results.append({"route": path, "screen": name, "heading": (h1[0] if h1 else ""), "text_len": text_len, "errors": list(errors)})
        print(path, "|", (h1[0] if h1 else "NO HEADING"), "| chars:", text_len, "| errors:", len(errors), errors[:2])

    # mobile check on a couple of pages
    m = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    for name, path in [("m-console", "/"), ("m-portal", "/portal")]:
        m.goto(BASE + path, wait_until="networkidle")
        m.wait_for_timeout(400)
        m.screenshot(path=os.path.join(OUT, name + ".png"), full_page=True)
        print(name, "ok")
    b.close()

bad = [r for r in results if r["text_len"] < 200 or r["errors"]]
print("\nFAILED:", json.dumps(bad, indent=1) if bad else "none")
print("total routes:", len(results))
