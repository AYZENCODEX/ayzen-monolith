import os, time
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4180"
HERE = os.path.dirname(os.path.abspath(__file__))
FULL = os.path.join(HERE, "screens")
VIEW = os.path.join(FULL, "view")

ROUTES = [
    ("01-console", "/"), ("02-batches", "/batches"), ("03-batch-detail", "/batches/b1"),
    ("04-students", "/students"), ("05-student-detail", "/students/s1"), ("06-enrollment", "/enrollment"),
    ("07-attendance", "/attendance"), ("08-schedules", "/schedules"), ("09-inbox", "/inbox"),
    ("10-test-progress", "/tests"), ("11-notes", "/notes"), ("12-syllabus", "/syllabus"),
    ("13-payments", "/payments"), ("14-requests", "/requests"), ("15-payment-method", "/payment-methods"),
    ("16-revenue", "/revenue"), ("17-plans", "/plans"), ("18-admin", "/admin"),
    ("19-security", "/security"), ("20-developer", "/developer"), ("21-connector", "/connectors"),
    ("22-portal", "/portal"), ("23-invite", "/invite"), ("24-login", "/login"),
]

def ok(path):
    return os.path.exists(path) and os.path.getsize(path) > 20000

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    big = b.new_page(viewport={"width": 1440, "height": 960}, device_scale_factor=1.5)
    small = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    missing = []
    for name, path in ROUTES:
        f = os.path.join(FULL, name + ".png")
        v = os.path.join(VIEW, name + ".png")
        if not ok(f):
            big.goto(BASE + path, wait_until="networkidle")
            big.wait_for_timeout(450)
            big.screenshot(path=f, full_page=True)
        if not ok(v):
            small.goto(BASE + path, wait_until="networkidle")
            small.wait_for_timeout(450)
            small.screenshot(path=v)
        if not ok(f) or not ok(v):
            missing.append(name)
    b.close()

print("screens full:", len([1 for n, _ in ROUTES if ok(os.path.join(FULL, n + '.png'))]))
print("screens view:", len([1 for n, _ in ROUTES if ok(os.path.join(VIEW, n + '.png'))]))
print("still missing:", missing)
