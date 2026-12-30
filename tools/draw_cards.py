"""Draws the 24 example pictures in public/cards. Run it after changing a drawing: python tools/draw_cards.py

Every picture is a plain website sketch in a 320 by 230 browser window. `brand` is replaced with the client's own words on the page.
"""
from pathlib import Path
from xml.sax.saxutils import escape

OUT = Path(__file__).resolve().parents[1] / "public" / "cards"
TEAL, DEEP, MIST, LINE, INK, SOFT, ORANGE, YELLOW, PHOTO = "#114b55", "#0a3a40", "#e0efee", "#b8c6c9", "#17292d", "#5b6b6f", "#d94f2a", "#f4b942", "#a9cfcc"


def box(x, y, w, h, fill="#fff", line=None):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}"' + (f' stroke="{line}"' if line else "") + "/>"


def say(x, y, text, size=11, fill=INK, bold=False, mid=False, cls=""):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}"' + (' font-weight="700"' if bold else "") + (' text-anchor="middle"' if mid else "") + (f' class="{cls}"' if cls else "") + f">{escape(text)}</text>"


def bar(x, y, w, h=5, fill="#d5dfe0"):
    return box(x, y, w, h, fill)


def button(x, y, w, text, fill=ORANGE, h=24, ink="#fff"):
    return box(x, y, w, h, fill) + say(x + w / 2, y + h / 2 + 4, text, 10.5, ink, True, True)


def field(x, y, w, label, h=22):
    return box(x + .5, y + .5, w, h, "#fff", LINE) + say(x + 8, y + h / 2 + 4, label, 10, SOFT)


def photo(x, y, w, h, tone=PHOTO):
    return box(x, y, w, h, tone) + f'<path d="M{x} {y + h}l{w * .35:.1f} {-h * .5:.1f} {w * .22:.1f} {h * .26:.1f} {w * .18:.1f} {-h * .2:.1f} {w * .25:.1f} {h * .44:.1f}z" fill="{TEAL}" opacity=".45"/><circle cx="{x + w * .74:.1f}" cy="{y + h * .27:.1f}" r="{min(w, h) * .09:.1f}" fill="#fff"/>'


def qr(x, y, s):
    c, out = s / 11, box(x, y, s, s, "#fff")
    eye = lambda a, b: box(x + a * c, y + b * c, 3 * c, 3 * c, INK) + box(x + (a + .6) * c, y + (b + .6) * c, 1.8 * c, 1.8 * c, "#fff") + box(x + (a + 1.05) * c, y + (b + 1.05) * c, .9 * c, .9 * c, INK)
    dots = "4,0 6,0 5,1 4,2 6,2 5,3 0,4 2,4 3,4 5,4 7,4 9,4 10,5 1,5 4,5 6,5 8,5 0,6 3,6 5,6 7,6 9,6 4,7 6,7 8,7 10,7 5,8 7,8 9,8 4,9 6,9 10,9 5,10 7,10 8,10 10,10"
    for d in dots.split():
        a, b = map(int, d.split(","))
        out += box(round(x + a * c, 1), round(y + b * c, 1), round(c + .2, 1), round(c + .2, 1), INK)
    return out + eye(0, 0) + eye(8, 0) + eye(0, 8)


def window(inside, menu=""):
    head = box(0, 0, 320, 230) + box(0, 0, 320, 16, "#d5dfe0") + "".join(f'<circle cx="{10 + n * 9}" cy="8" r="2.6" fill="#8fa3a7"/>' for n in range(3))
    head += box(0, 16, 320, 26, TEAL) + say(12, 33, "Your website", 11.5, "#fff", True, cls="brand") + menu
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 230" font-family="\'DM Sans\',Arial,sans-serif">{head}{inside}</svg>\n'


def rows(items, action="", y=74, step=28, ink=TEAL):
    return "".join(box(12, y + n * step, 296, step - 5, "#f1f5f5") + say(20, y + n * step + 15, t, 10.5) + (f'<text x="300" y="{y + n * step + 15}" font-size="10" font-weight="700" fill="{ink}" text-anchor="end">{action}</text>' if action else "") for n, t in enumerate(items))


menu = lambda *names: "".join(say(308 - 50 * (len(names) - 1 - n), 33, t, 9.5, "#fff") .replace("<text", '<text text-anchor="end"') for n, t in enumerate(names))
P = {}
P["pay-a"] = say(12, 64, "Pay your fee", 13, bold=True) + box(12, 76, 128, 128, "#fff", LINE) + qr(22, 86, 108) + "".join(say(158, 104 + n * 18, t, 12) for n, t in enumerate(["Scan with any", "payment app, then", "send the screenshot", "on WhatsApp"]))
P["pay-b"] = say(12, 64, "Your fee for January", 13, bold=True) + '<text x="308" y="64" font-size="13" font-weight="700" fill="#b83d1b" text-anchor="end">₹1,200</text>' + box(12.5, 76.5, 295, 26, MIST, TEAL) + say(22, 94, "UPI", 11, bold=True) + field(12, 108, 295, "Debit or credit card", 26) + field(12, 140, 295, "Net banking", 26) + button(12, 180, 296, "Pay now and get a receipt", h=30)
P["files-a"] = say(12, 62, "Class notes", 13, bold=True) + rows(["Physics, chapter 1", "Physics, chapter 2", "Maths, chapter 1", "Maths, chapter 2", "Chemistry, chapter 1"], "Download")
P["files-b"] = say(160, 72, "Student login", 14, bold=True, mid=True) + field(60, 86, 200, "Phone number", 27) + field(60, 121, 200, "Password", 27) + button(60, 158, 200, "Log in to see my notes", TEAL, 28) + say(160, 208, "Only approved students can enter", 10, SOFT, mid=True)
P["size-a"] = photo(12, 52, 296, 48) + say(12, 118, "About us", 11, bold=True) + bar(12, 125, 210) + bar(12, 134, 170) + say(12, 156, "Services", 11, bold=True) + "".join(box(12 + n * 101, 162, 94, 22, MIST) for n in range(3)) + say(12, 202, "Contact", 11, bold=True) + bar(12, 209, 150) + box(312, 46, 4, 180, "#e6ecec") + box(312, 46, 4, 44, SOFT)
P["size-b"] = photo(12, 54, 296, 82) + say(12, 156, "Welcome", 14, bold=True) + bar(12, 165, 230) + bar(12, 175, 190) + button(12, 192, 92, "See services", TEAL)
P["booking-a"] = say(12, 64, "Ask for a time", 13, bold=True) + field(12, 76, 295, "Your name", 25) + field(12, 107, 295, "Phone number", 25) + field(12, 138, 295, "Which day would you like?", 25) + button(12, 174, 140, "Send request", h=27) + say(162, 191, "We will call to confirm", 10, SOFT)
P["booking-b"] = say(12, 64, "Pick a time, Tuesday", 13, bold=True) + "".join((box(12 + (n % 3) * 101, 78 + (n // 3) * 36, 94, 28, "#eceff0") + say(59 + (n % 3) * 101, 96 + (n // 3) * 36, t, 11, "#728085", mid=True)) if t in ("10:30", "12:00", "4:30") else button(12 + (n % 3) * 101, 78 + (n // 3) * 36, 94, t, TEAL if t == "4:00" else MIST, 28, "#fff" if t == "4:00" else DEEP) for n, t in enumerate(["10:00", "10:30", "11:00", "11:30", "12:00", "3:30", "4:00", "4:30", "5:00"])) + button(12, 191, 296, "Book Tuesday, 4:00", h=28)
P["contact-a"] = say(12, 64, "Call or visit us", 13, bold=True) + button(12, 78, 138, "Call", TEAL, 28) + button(12, 112, 138, "WhatsApp", TEAL, 28) + say(12, 164, "Shop 4, Main Road", 11) + say(12, 181, "Open 10 to 7", 11) + box(164, 54, 144, 160, "#e8f0ea") + '<path d="M164 110l144-26M206 54l22 160M164 172l144 20" stroke="#fff" stroke-width="8"/><path d="M236 112c-9 0-15 7-15 15 0 11 15 25 15 25s15-14 15-25c0-8-6-15-15-15z" fill="#d94f2a"/><circle cx="236" cy="127" r="5" fill="#fff"/>'
P["contact-b"] = say(12, 64, "Send us a message", 13, bold=True) + field(12, 76, 144, "Name", 26) + field(163, 76, 144, "Phone or email", 26) + box(12.5, 110.5, 295, 62, "#fff", LINE) + say(20, 128, "How can we help?", 10, SOFT) + button(12, 184, 296, "Send message", h=29)
P["gallery-a"] = "".join(photo(12 + (n % 4) * 75, 54 + (n // 4) * 57, 71, 53, t) for n, t in enumerate([PHOTO, "#f0d9a8", "#cfe0e6", "#e7c4b6", "#cfe0e6", "#e7c4b6", PHOTO, "#f0d9a8", "#f0d9a8", PHOTO, "#e7c4b6", "#cfe0e6"]))
P["gallery-b"] = photo(12, 54, 168, 110) + "".join(photo(12 + n * 57, 169, 54, 42, t) for n, t in enumerate(["#f0d9a8", "#cfe0e6", "#e7c4b6"])) + say(192, 68, "Garden house", 13, bold=True) + "".join(bar(192, 80 + n * 11, w) for n, w in enumerate([116, 104, 112, 70])) + say(192, 144, "What we did", 11, bold=True) + "".join(bar(192, 153 + n * 11, w) for n, w in enumerate([110, 96])) + button(192, 187, 116, "Next project", TEAL)
P["language-a"] = say(12, 76, "Welcome to our shop", 16, bold=True) + say(12, 100, "हमारी दुकान में आपका स्वागत है", 14, TEAL, True) + bar(12, 114, 240) + bar(12, 124, 200) + say(12, 156, "Open every day", 13, bold=True) + say(12, 176, "हर दिन खुला", 13, TEAL, True) + bar(12, 190, 220)
P["language-b"] = box(196, 20, 56, 18, "#fff") + say(224, 33, "English", 10, DEEP, True, True) + box(254, 20, 56, 18, DEEP) + say(282, 33, "हिन्दी", 10, "#fff", True, True) + say(12, 80, "Welcome to our shop", 16, bold=True) + bar(12, 94, 240) + bar(12, 104, 200) + bar(12, 114, 222) + say(12, 150, "Open every day", 13, bold=True) + bar(12, 162, 220) + bar(12, 172, 180)
goods = lambda price: "".join(photo(12 + n * 101, 54, 94, 74, t) + say(12 + n * 101, 144, name, 10.5, bold=True) + say(12 + n * 101, 158, price, 10.5) for n, (t, name) in enumerate([(PHOTO, "Cotton saree"), ("#f0d9a8", "Silk saree"), ("#e7c4b6", "Kurta")]))
P["shop-a"] = goods("₹900") + "".join(button(12 + n * 101, 168, 94, "WhatsApp", TEAL, 26) for n in range(3)) + say(12, 215, "Message us to order", 10.5, SOFT)
P["shop-b"] = '<text x="308" y="33" font-size="10.5" font-weight="700" fill="#fff" text-anchor="end">Cart (2)</text>' + say(12, 62, "Your cart", 13, bold=True) + "".join(photo(12, 74 + n * 42, 36, 34, t) + say(58, 95 + n * 42, name, 11) + f'<text x="308" y="{95 + n * 42}" font-size="11" font-weight="700" fill="{INK}" text-anchor="end">₹900</text>' for n, (t, name) in enumerate([(PHOTO, "Cotton saree"), ("#e7c4b6", "Kurta")])) + box(12, 161, 296, 1, LINE) + say(12, 180, "Total", 12, bold=True) + f'<text x="308" y="180" font-size="12" font-weight="700" fill="{INK}" text-anchor="end">₹1,800</text>' + button(12, 191, 296, "Enter address and order", h=29)
P["updates-a"] = box(70, 56, 180, 158, "#f1f5f5") + box(110, 68, 130, 40, "#d5ebdf") + say(118, 84, "Please change the", 10.5) + say(118, 98, "price to ₹1,300", 10.5) + box(80, 118, 130, 24, "#fff", LINE) + say(88, 134, "Done. Please check.", 10.5) + box(150, 152, 90, 24, "#d5ebdf") + say(158, 168, "Looks good", 10.5) + box(80, 188, 160, 18, "#fff", LINE)
P["updates-b"] = box(0, 42, 74, 188, "#eef3f3") + "".join(say(12, 64 + n * 22, t, 10.5, TEAL if n == 1 else SOFT, n == 1) for n, t in enumerate(["Pages", "Prices", "Photos"])) + say(86, 64, "Edit prices", 13, bold=True) + "".join(say(86, 92 + n * 33, name, 11) + box(208.5, 76.5 + n * 33, 99, 24, "#fff", TEAL if n == 0 else LINE) + say(217, 93 + n * 33, p, 11) for n, (name, p) in enumerate([("Monthly", "₹1,300"), ("Yearly", "₹12,000"), ("One class", "₹150")])) + button(208, 186, 100, "Save", h=27)
P["account-a"] = say(160, 84, "This page is private", 14, bold=True, mid=True) + say(160, 104, "Use the password we gave you", 10.5, SOFT, mid=True) + field(70, 118, 180, "Password", 28) + button(70, 154, 180, "Open", TEAL, 28)
P["account-b"] = say(160, 62, "Create your account", 14, bold=True, mid=True) + "".join(field(60, 72 + n * 31, 200, t, 25) for n, t in enumerate(["Full name", "Phone or email", "New password"])) + button(60, 168, 200, "Sign up", TEAL, 27) + say(160, 214, "I already have an account", 10.5, TEAL, True, True)
P["search-a"] = box(12.5, 54.5, 215, 27, "#fff", TEAL) + say(22, 72, "blue kurta", 11) + button(234, 54, 74, "Search", h=28) + say(12, 102, "3 results", 10.5, SOFT) + "".join(photo(12 + n * 101, 112, 94, 76, t) + bar(12 + n * 101, 196, 70) + bar(12 + n * 101, 206, 40) for n, t in enumerate(["#cfe0e6", PHOTO, "#cfe0e6"]))
P["search-b"] = box(0, 42, 96, 188, "#eef3f3") + "".join(say(12, y, t, 11, bold=True) for y, t in ((62, "Type"), (126, "Price"))) + "".join(box(12.5, y + .5, 10, 10, TEAL if on else "#fff", TEAL) + say(28, y + 9.5, t, 10) for y, t, on in ((70, "Kurta", 1), (86, "Saree", 0), (102, "Shirt", 0), (134, "Under ₹500", 0), (150, "₹500 to 1,000", 1), (166, "Over ₹1,000", 0))) + "".join(photo(108 + (n % 2) * 102, 54 + (n // 2) * 84, 98, 60, t) + bar(108 + (n % 2) * 102, 119 + (n // 2) * 84, 66) for n, t in enumerate(["#cfe0e6", PHOTO, "#f0d9a8", "#e7c4b6"]))
P["reviews-a"] = say(12, 64, "What our customers say", 13, bold=True) + "".join(box(12 + n * 151, 78, 145, 118, MIST) + "".join(bar(24 + n * 151, 94 + k * 12, w, 5, "#9fbfbd") for k, w in enumerate([118, 106, 112, 64])) + say(24 + n * 151, 176, t, 10.5, TEAL, True) for n, t in enumerate(["A parent", "A student"]))
star = lambda x, y, on: f'<path d="M{x} {y - 8}l2.4 5 5.4.7-4 3.7 1 5.4-4.8-2.7-4.8 2.7 1-5.4-4-3.7 5.4-.7z" fill="{YELLOW if on else "#d5dfe0"}"/>'
P["reviews-b"] = say(12, 64, "Write a review", 13, bold=True) + "".join(star(22 + n * 22, 86, n < 4) for n in range(5)) + field(12, 102, 295, "Your name", 24) + box(12.5, 132.5, 295, 46, "#fff", LINE) + say(20, 149, "How was it?", 10, SOFT) + button(12, 187, 120, "Send review", h=27) + say(142, 204, "Shown after a check", 10, SOFT)

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, inside in P.items():
        (OUT / f"{name}.svg").write_text(window(inside, menu("Home", "About", "Services", "Contact") if name == "size-b" else ""), encoding="utf-8")
    print(len(P), "pictures")
