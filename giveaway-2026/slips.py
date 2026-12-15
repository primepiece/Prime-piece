"""Print-ready A4 entry slips: 3 columns x 20 rows = 60 equal slips per page,
black text on white, one username centred per box, a single font size across
the whole document chosen so the longest username fits with padding."""
from collections import Counter

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

COLS, ROWS = 3, 20
PER_PAGE = COLS * ROWS
MARGIN = 10 * mm          # keeps the grid inside every printer's printable area
PAD = 3 * mm              # minimum clear space between text and cut line
FONT = "Helvetica"
MAX_SIZE, MIN_SIZE = 12.0, 6.0
LINE_W = 0.5              # cut-line weight in points


def geometry():
    pw, ph = A4
    cw = (pw - 2 * MARGIN) / COLS
    ch = (ph - 2 * MARGIN) / ROWS
    return pw, ph, cw, ch


def label(username):
    return "@" + username


def choose_font_size(labels):
    _, _, cw, ch = geometry()
    if not labels:
        return MAX_SIZE
    widest = max(stringWidth(t, FONT, 1.0) for t in labels)
    size = min(MAX_SIZE, (cw - 2 * PAD) / widest, ch * 0.45)
    size = int(size * 2) / 2.0  # round down to 0.5pt
    if size < MIN_SIZE:
        raise ValueError(f"Longest username needs {size}pt which is below the {MIN_SIZE}pt legibility floor")
    return size


def make_pdf(usernames, path, title="Giveaway entry slips"):
    """usernames: list with one item per slip (repeats intended). Returns dict of layout facts."""
    labels = [label(u) for u in usernames]
    size = choose_font_size(labels)
    pw, ph, cw, ch = geometry()
    pages = max(1, -(-len(labels) // PER_PAGE))
    c = canvas.Canvas(path, pagesize=A4)
    c.setTitle(title)
    c.setAuthor("")
    c.setCreator("")
    for p in range(pages):
        chunk = labels[p * PER_PAGE:(p + 1) * PER_PAGE]
        c.setFillColorRGB(0, 0, 0)
        c.setStrokeColorRGB(0, 0, 0)
        c.setLineWidth(LINE_W)
        for i, text in enumerate(chunk):
            r, col = divmod(i, COLS)
            x = MARGIN + col * cw
            y = ph - MARGIN - (r + 1) * ch
            c.rect(x, y, cw, ch, stroke=1, fill=0)
            tw = stringWidth(text, FONT, size)
            assert tw <= cw - 2 * PAD + 0.01, (text, tw)
            c.setFont(FONT, size)
            # vertical centre: baseline offset by ~0.35 of the em (Helvetica cap-height ~0.72em / 2)
            c.drawCentredString(x + cw / 2, y + ch / 2 - size * 0.35, text)
        c.setFont(FONT, 7)
        c.drawCentredString(pw / 2, MARGIN / 2 - 2, f"Page {p + 1} of {pages}")
        c.showPage()
    c.save()
    return {"slips": len(labels), "pages": pages, "font": FONT, "font_size_pt": size,
            "slip_width_mm": round(cw / mm, 2), "slip_height_mm": round(ch / mm, 2),
            "per_page": PER_PAGE}


def read_back(path):
    """Independently count every '@username' printed in the PDF, per page and overall."""
    import pdfplumber
    counts, per_page, sizes, outside = Counter(), [], set(), 0
    pw, ph, cw, ch = geometry()
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            words = [w for w in page.extract_words(extra_attrs=["size", "fontname"]) if w["text"].startswith("@")]
            per_page.append(len(words))
            for w in words:
                counts[w["text"][1:]] += 1
                sizes.add(round(w["size"], 2))
                # check the word sits inside its slip box with padding
                col = int((w["x0"] - MARGIN) // cw)
                left = MARGIN + col * cw
                if w["x0"] < left + PAD - 0.5 or w["x1"] > left + cw - PAD + 0.5:
                    outside += 1
            if len(pdf.pages) and (abs(page.width - pw) > 1 or abs(page.height - ph) > 1):
                raise ValueError("Page is not A4")
    return {"counts": counts, "per_page": per_page, "font_sizes": sorted(sizes), "text_outside_padding": outside}
