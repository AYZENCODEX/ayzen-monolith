import os
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4180"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "screens", "view")
os.makedirs(OUT, exist_ok=True)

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

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    pg = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    for name, path in ROUTES:
        pg.goto(BASE + path, wait_until="networkidle")
        pg.wait_for_timeout(450)
        pg.screenshot(path=os.path.join(OUT, name + ".png"))
        print("shot", name)
    b.close()
