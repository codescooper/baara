from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.colors import HexColor, Color
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output" / "pdf" / "BARAFOR-presentation-investisseurs-5-ans.pdf"
ASSETS = ROOT / "output" / "motion-design-barafor"
INVESTOR_ASSETS = ROOT / "output" / "investor-assets"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)

W, H = landscape(A4)
MM = 72 / 25.4

DARK = HexColor("#063D31")
DEEP = HexColor("#042F26")
GREEN = HexColor("#075F46")
LIME = HexColor("#D9F45A")
CREAM = HexColor("#F5F3EC")
INK = HexColor("#17231D")
MUTED = HexColor("#708079")
WHITE = HexColor("#FFFFFF")
LINE = HexColor("#DCE5DF")
MINT = HexColor("#E6F6EE")
GOLD = HexColor("#FFF1D6")
BLUE = HexColor("#E9F0FC")
PURPLE = HexColor("#F0EAF7")
CORAL = HexColor("#FBE9E4")

pdfmetrics.registerFont(TTFont("Arial", r"C:\Windows\Fonts\arial.ttf"))
pdfmetrics.registerFont(TTFont("Arial-Bold", r"C:\Windows\Fonts\arialbd.ttf"))


def txt(c, text, x, y, size=10, color=INK, font="Arial", anchor="start", tracking=0):
    c.setFillColor(color)
    c.setFont(font, size)
    if tracking:
        t = c.beginText(x, y)
        t.setFont(font, size)
        t.setCharSpace(tracking)
        t.textLine(text)
        c.drawText(t)
    elif anchor == "middle":
        c.drawCentredString(x, y, text)
    elif anchor == "end":
        c.drawRightString(x, y, text)
    else:
        c.drawString(x, y, text)


def wrap(text, font, size, max_width):
    words = text.split()
    lines, current = [], ""
    for word in words:
        trial = f"{current} {word}".strip()
        if not current or stringWidth(trial, font, size) <= max_width:
            current = trial
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def paragraph(c, text, x, y, width, size=9, leading=12, color=MUTED, font="Arial", max_lines=None):
    lines = wrap(text, font, size, width)
    if max_lines:
        lines = lines[:max_lines]
    for line in lines:
        txt(c, line, x, y, size, color, font)
        y -= leading
    return y


def rr(c, x, y, w, h, fill=WHITE, stroke=None, radius=5*MM, sw=.7):
    c.setFillColor(fill)
    c.setLineWidth(sw)
    if stroke:
        c.setStrokeColor(stroke)
    c.roundRect(x, y, w, h, radius, fill=1, stroke=1 if stroke else 0)


def brand(c, x, y, scale=1, inverse=False):
    s = 10*MM*scale
    c.setFillColor(LIME)
    c.roundRect(x, y, s, s, 3*MM*scale, fill=1, stroke=0)
    txt(c, "B", x+s/2, y+s*.25, 20*scale, DARK, "Arial-Bold", "middle")
    txt(c, "BARAFOR", x+s+3*MM*scale, y+s*.29, 14.5*scale, WHITE if inverse else INK, "Arial-Bold", tracking=.65)


def page_base(c, page, dark=False):
    c.setFillColor(DARK if dark else CREAM)
    c.rect(0, 0, W, H, fill=1, stroke=0)
    if not dark:
        c.setFillColor(Color(0.85, .96, .35, alpha=.09))
        c.circle(W-6*MM, H+2*MM, 34*MM, fill=1, stroke=0)
    txt(c, f"{page:02d}", W-13*MM, 9*MM, 6.2, HexColor("#B4C5BC") if dark else MUTED, "Arial-Bold", "end")
    txt(c, "BARAFOR • PRÉSENTATION INVESTISSEURS • OCTOBRE 2026", 13*MM, 9*MM, 5.8, HexColor("#A8C1B6") if dark else MUTED, "Arial-Bold", tracking=.55)


def header(c, page, kicker, title_lines, accent_line=None, dark=False, title_size=25):
    page_base(c, page, dark)
    x = 13*MM
    txt(c, kicker.upper(), x, H-18*MM, 6.4, LIME if dark else GREEN, "Arial-Bold", tracking=1.05)
    y = H-34*MM
    for idx, line in enumerate(title_lines):
        color = LIME if idx == accent_line else (WHITE if dark else INK)
        txt(c, line, x, y, title_size, color, "Arial-Bold")
        y -= title_size*1.05
    return y


def image_cover(c, image_path, x, y, w, h, radius=5*MM):
    image = ImageReader(str(image_path))
    iw, ih = image.getSize()
    scale = max(w/iw, h/ih)
    dw, dh = iw*scale, ih*scale
    c.saveState()
    clip = c.beginPath()
    clip.roundRect(x, y, w, h, radius)
    c.clipPath(clip, stroke=0, fill=0)
    c.drawImage(image, x-(dw-w)/2, y-(dh-h)/2, dw, dh, preserveAspectRatio=True, mask="auto")
    c.restoreState()


def realistic_phone(c, image_path, x, y, w, h):
    """Place a real BARAFOR capture in a premium, proportionate mobile frame."""
    # Soft grounded shadow.
    c.setFillColor(Color(0, 0, 0, alpha=.20))
    c.roundRect(x+2.2*MM, y-2.2*MM, w, h, 8*MM, fill=1, stroke=0)
    # Side controls make the silhouette read like a physical handset.
    c.setFillColor(HexColor("#111A17"))
    c.roundRect(x-1.1*MM, y+h*.66, 1.6*MM, 13*MM, .8*MM, fill=1, stroke=0)
    c.roundRect(x-1.1*MM, y+h*.53, 1.6*MM, 9*MM, .8*MM, fill=1, stroke=0)
    c.roundRect(x+w-.5*MM, y+h*.62, 1.6*MM, 17*MM, .8*MM, fill=1, stroke=0)
    # Dark aluminium body and a thin polished rim.
    c.setFillColor(HexColor("#0C1512"))
    c.setStrokeColor(HexColor("#31403A"))
    c.setLineWidth(1.1)
    c.roundRect(x, y, w, h, 8*MM, fill=1, stroke=1)
    screen_x, screen_y = x+3.1*MM, y+3.1*MM
    screen_w, screen_h = w-6.2*MM, h-6.2*MM
    image_cover(c, image_path, screen_x, screen_y, screen_w, screen_h, 5.8*MM)
    # Dynamic-island style camera and bottom gesture indicator.
    c.setFillColor(HexColor("#08100D"))
    c.roundRect(x+w*.34, y+h-6.8*MM, w*.32, 3.2*MM, 1.6*MM, fill=1, stroke=0)
    c.setFillColor(Color(1, 1, 1, alpha=.78))
    c.roundRect(x+w*.38, y+4.4*MM, w*.24, 1.2*MM, .6*MM, fill=1, stroke=0)
    # Subtle glass highlight on the upper-left edge.
    c.setStrokeColor(Color(1, 1, 1, alpha=.28))
    c.setLineWidth(.7)
    c.roundRect(screen_x, screen_y, screen_w, screen_h, 5.8*MM, fill=0, stroke=1)


def phone_shell(c, x, y, w, h, title):
    c.setFillColor(HexColor("#10211B"))
    c.roundRect(x, y, w, h, 7*MM, fill=1, stroke=0)
    c.setFillColor(HexColor("#F8FAF7"))
    c.roundRect(x+2*MM, y+2*MM, w-4*MM, h-4*MM, 5.5*MM, fill=1, stroke=0)
    c.setFillColor(INK)
    c.roundRect(x+w*.38, y+h-5.2*MM, w*.24, 1.6*MM, .8*MM, fill=1, stroke=0)
    c.setFillColor(DARK)
    c.roundRect(x+4*MM, y+h-19*MM, w-8*MM, 10*MM, 2.5*MM, fill=1, stroke=0)
    c.setFillColor(LIME)
    c.roundRect(x+7*MM, y+h-16.5*MM, 5.5*MM, 5.5*MM, 1.4*MM, fill=1, stroke=0)
    txt(c, "B", x+9.75*MM, y+h-15.1*MM, 5.8, DARK, "Arial-Bold", "middle")
    txt(c, "BARAFOR", x+15*MM, y+h-15.4*MM, 5.2, WHITE, "Arial-Bold", tracking=.25)
    txt(c, title, x+6*MM, y+h-27*MM, 8.2, INK, "Arial-Bold")
    return x+5*MM, y+5*MM, w-10*MM, h-34*MM


def sales_phone(c, x, y, w, h):
    ix, iy, iw, ih = phone_shell(c, x, y, w, h, "Nouvelle vente")
    search_y = y+h-41*MM
    rr(c, ix, search_y, iw, 9*MM, WHITE, LINE, 2*MM)
    txt(c, "Rechercher un produit", ix+3*MM, search_y+3.3*MM, 4.6, MUTED)
    rr(c, ix+iw-13*MM, search_y+1.4*MM, 11*MM, 6.2*MM, GREEN, None, 1.8*MM)
    txt(c, "QR", ix+iw-7.5*MM, search_y+3.6*MM, 4.5, WHITE, "Arial-Bold", "middle")
    products = [
        ("T", "Tomates", "500 F", HexColor("#FBE9E4"), HexColor("#A34B3E")),
        ("S", "Savon", "400 F", MINT, GREEN),
        ("B", "Bissap", "300 F", PURPLE, HexColor("#704A92")),
        ("R", "Riz", "700 F", GOLD, HexColor("#8B621C")),
    ]
    card_gap = 2*MM
    card_w = (iw-card_gap)/2
    card_h = 25*MM
    start_y = search_y-29*MM
    for idx, (letter, name, price, fill, accent) in enumerate(products):
        col, row = idx%2, idx//2
        px = ix+col*(card_w+card_gap)
        py = start_y-row*(card_h+2*MM)
        rr(c, px, py, card_w, card_h, WHITE, LINE, 2.5*MM)
        c.setFillColor(fill)
        c.circle(px+7*MM, py+15.5*MM, 4.8*MM, fill=1, stroke=0)
        txt(c, letter, px+7*MM, py+13.8*MM, 6.2, accent, "Arial-Bold", "middle")
        txt(c, name, px+14*MM, py+17*MM, 5.2, INK, "Arial-Bold")
        txt(c, price, px+14*MM, py+10.3*MM, 5, GREEN, "Arial-Bold")
        c.setFillColor(LIME)
        c.circle(px+card_w-5*MM, py+5*MM, 2.7*MM, fill=1, stroke=0)
        txt(c, "+", px+card_w-5*MM, py+3.4*MM, 5.2, DARK, "Arial-Bold", "middle")
    total_y = y+23*MM
    rr(c, ix, total_y, iw, 18*MM, WHITE, LINE, 2.5*MM)
    txt(c, "PANIER • 3 ARTICLES", ix+3*MM, total_y+12*MM, 4.3, MUTED, "Arial-Bold")
    txt(c, "Total", ix+3*MM, total_y+5*MM, 6.2, INK, "Arial-Bold")
    txt(c, "1 200 F", ix+iw-3*MM, total_y+5*MM, 7.2, GREEN, "Arial-Bold", "end")
    rr(c, ix, y+8*MM, iw, 10*MM, LIME, None, 2.5*MM)
    txt(c, "VALIDER LA VENTE", ix+iw/2, y+11.5*MM, 5.4, DARK, "Arial-Bold", "middle")


def dashboard_phone(c, x, y, w, h):
    ix, iy, iw, ih = phone_shell(c, x, y, w, h, "Tableau de bord")
    hero_y = y+h-58*MM
    rr(c, ix, hero_y, iw, 27*MM, DARK, None, 3*MM)
    txt(c, "VENTES DU JOUR", ix+4*MM, hero_y+19*MM, 4.7, LIME, "Arial-Bold", tracking=.35)
    txt(c, "186 500 F", ix+4*MM, hero_y+8*MM, 11.5, WHITE, "Arial-Bold")
    txt(c, "+18 %", ix+iw-4*MM, hero_y+8.5*MM, 5.5, LIME, "Arial-Bold", "end")
    kpi_y = hero_y-24*MM
    kpi_gap = 2*MM
    kpi_w = (iw-kpi_gap)/2
    rr(c, ix, kpi_y, kpi_w, 20*MM, MINT, None, 2.5*MM)
    txt(c, "BÉNÉFICE", ix+3*MM, kpi_y+13*MM, 4.2, MUTED, "Arial-Bold")
    txt(c, "74 200 F", ix+3*MM, kpi_y+5*MM, 7, GREEN, "Arial-Bold")
    rr(c, ix+kpi_w+kpi_gap, kpi_y, kpi_w, 20*MM, GOLD, None, 2.5*MM)
    txt(c, "VENTES", ix+kpi_w+kpi_gap+3*MM, kpi_y+13*MM, 4.2, MUTED, "Arial-Bold")
    txt(c, "32", ix+kpi_w+kpi_gap+3*MM, kpi_y+5*MM, 7, HexColor("#8B621C"), "Arial-Bold")
    chart_y = kpi_y-32*MM
    rr(c, ix, chart_y, iw, 27*MM, WHITE, LINE, 2.5*MM)
    txt(c, "ÉVOLUTION DES VENTES", ix+3*MM, chart_y+20*MM, 4.2, MUTED, "Arial-Bold")
    c.setStrokeColor(GREEN)
    c.setLineWidth(2)
    path = c.beginPath()
    path.moveTo(ix+4*MM, chart_y+6*MM)
    path.curveTo(ix+iw*.23, chart_y+18*MM, ix+iw*.36, chart_y+3*MM, ix+iw*.52, chart_y+12*MM)
    path.curveTo(ix+iw*.68, chart_y+22*MM, ix+iw*.75, chart_y+8*MM, ix+iw-4*MM, chart_y+18*MM)
    c.drawPath(path, fill=0, stroke=1)
    list_y = y+12*MM
    rr(c, ix, list_y, iw, 32*MM, WHITE, LINE, 2.5*MM)
    txt(c, "DERNIÈRES VENTES", ix+3*MM, list_y+24*MM, 4.4, INK, "Arial-Bold")
    rows = [("Riz local", "12 500 F"), ("Huile", "7 000 F"), ("Savon", "3 500 F")]
    for idx, (name, amount) in enumerate(rows):
        yy = list_y+16*MM-idx*6*MM
        c.setFillColor(LIME if idx==0 else GREEN)
        c.circle(ix+4*MM, yy+1*MM, 1.2*MM, fill=1, stroke=0)
        txt(c, name, ix+8*MM, yy, 4.5, MUTED)
        txt(c, amount, ix+iw-3*MM, yy, 4.5, INK, "Arial-Bold", "end")


def chip(c, label, x, y, fill=MINT, color=GREEN, width=None):
    width = width or stringWidth(label, "Arial-Bold", 7) + 8*MM
    rr(c, x, y, width, 9*MM, fill, None, 4.5*MM)
    txt(c, label, x+width/2, y+3.2*MM, 7, color, "Arial-Bold", "middle")
    return width


def section_card(c, x, y, w, h, label, title, body, fill=WHITE, accent=GREEN, icon=None):
    rr(c, x, y, w, h, fill, LINE if fill == WHITE else None, 4*MM)
    if icon:
        c.setFillColor(accent)
        c.circle(x+10*MM, y+h-11*MM, 5.5*MM, fill=1, stroke=0)
        txt(c, icon, x+10*MM, y+h-13.2*MM, 9, WHITE, "Arial-Bold", "middle")
        tx = x+20*MM
    else:
        tx = x+6*MM
    txt(c, label.upper(), tx, y+h-8*MM, 5.7, accent, "Arial-Bold", tracking=.65)
    txt(c, title, tx, y+h-16*MM, 9.2, INK, "Arial-Bold")
    paragraph(c, body, tx, y+h-23*MM, w-(tx-x)-6*MM, 6.8, 8.6, MUTED, max_lines=3)


def slide_1(c):
    page_base(c, 1, True)
    c.setFillColor(HexColor("#0B7256"))
    c.circle(4*MM, 0, 45*MM, fill=1, stroke=0)
    c.setFillColor(Color(.85, .96, .35, alpha=.14))
    c.circle(W-7*MM, H-5*MM, 47*MM, fill=1, stroke=0)
    brand(c, 14*MM, H-29*MM, 1.0, True)
    txt(c, "PLATEFORME AFRICAINE DE GESTION COMMERCIALE", 14*MM, H-54*MM, 6.4, LIME, "Arial-Bold", tracking=1.05)
    txt(c, "La boutique", 14*MM, H-77*MM, 38, WHITE, "Arial-Bold")
    txt(c, "africaine,", 14*MM, H-94*MM, 38, WHITE, "Arial-Bold")
    txt(c, "mieux pilotée.", 14*MM, H-111*MM, 38, LIME, "Arial-Bold")
    paragraph(c, "BARAFOR réunit caisse, stock, crédits, reçus QR, équipe et indicateurs dans une expérience mobile simple, guidée et adaptée aux connexions instables.", 14*MM, H-132*MM, 112*MM, 10, 14, HexColor("#D2E1DA"), max_lines=4)
    xx = 14*MM
    for label in ["MOBILE", "HORS LIGNE", "QR", "MODULAIRE"]:
        width = chip(c, label, xx, 27*MM, Color(1,1,1,alpha=.12), LIME)
        xx += width + 3*MM
    realistic_phone(c, INVESTOR_ASSETS / "dashboard-mobile-real.png", W-92*MM, 23*MM, 70*MM, 158*MM)
    txt(c, "VISION 2027-2031", W-57*MM, 14*MM, 7.2, WHITE, "Arial-Bold", "middle", .7)
    c.showPage()


def slide_2(c):
    header(c, 2, "Le problème", ["Le commerce avance.", "Les outils doivent suivre."], 1)
    x0, y0 = 13*MM, 38*MM
    gap = 5*MM
    cw, ch = 66*MM, 41*MM
    cards = [
        ("01", "Informations dispersées", "Cahiers, mémoire et messages rendent le suivi fragile.", MINT, GREEN),
        ("02", "Connexion irrégulière", "La vente doit continuer même quand le réseau ralentit.", GOLD, HexColor("#8B621C")),
        ("03", "Peu de visibilité", "Le dirigeant connaît la caisse, rarement la marge réelle.", BLUE, HexColor("#315F9A")),
        ("04", "Délégation risquée", "Sans droits ni journal, la confiance dépend des personnes.", PURPLE, HexColor("#704A92")),
    ]
    for idx, (num, title_text, body, fill, accent) in enumerate(cards):
        col, row = idx % 2, idx // 2
        section_card(c, x0+col*(cw+gap), y0+(1-row)*(ch+gap), cw, ch, "Réalité terrain", title_text, body, fill, accent, num)
    rx = 160*MM
    rr(c, rx, 39*MM, 122*MM, 112*MM, DARK, None, 7*MM)
    txt(c, "LA RÉPONSE BARAFOR", rx+10*MM, 134*MM, 6.2, LIME, "Arial-Bold", tracking=.9)
    txt(c, "Un seul geste", rx+10*MM, 118*MM, 20, WHITE, "Arial-Bold")
    txt(c, "produit plusieurs preuves.", rx+10*MM, 107*MM, 20, WHITE, "Arial-Bold")
    steps = [("VENTE", "Stock mis à jour"), ("REÇU QR", "Preuve partageable"), ("TABLEAU", "Décision immédiate")]
    yy = 94*MM
    for idx, (a, b) in enumerate(steps):
        c.setFillColor(LIME)
        c.circle(rx+14*MM, yy+1.5*MM, 3*MM, fill=1, stroke=0)
        txt(c, a, rx+22*MM, yy+3*MM, 7.5, WHITE, "Arial-Bold")
        txt(c, b, rx+22*MM, yy-4*MM, 6.8, HexColor("#BCD2C8"))
        if idx < 2:
            c.setStrokeColor(HexColor("#5D8C7B"))
            c.line(rx+14*MM, yy-3*MM, rx+14*MM, yy-14*MM)
        yy -= 23*MM
    c.showPage()


def slide_3(c):
    header(c, 3, "Le produit", ["Le quotidien d'abord.", "La puissance quand elle est utile."], 1)
    realistic_phone(c, INVESTOR_ASSETS / "caisse-mobile-real.png", 13*MM, 27*MM, 52*MM, 112*MM)
    realistic_phone(c, INVESTOR_ASSETS / "dashboard-mobile-real.png", 71*MM, 27*MM, 52*MM, 112*MM)
    x, y = 137*MM, 116*MM
    features = [
        ("C", "Caisse rapide", "Recherche ou scan QR, panier et reçu permanent.", MINT, GREEN),
        ("S", "Stock maîtrisé", "Quantités, alertes et corrections tracées.", GOLD, HexColor("#8B621C")),
        ("F", "Finances utiles", "Dépenses, coûts, bénéfice et clôture.", BLUE, HexColor("#315F9A")),
        ("E", "Équipe sécurisée", "Profils, droits temporaires et audit complet.", PURPLE, HexColor("#704A92")),
        ("G", "Guidage intégré", "Premiers gestes expliqués, aide et lecture vocale.", MINT, GREEN),
        ("M", "Modules métier", "Extension progressive sans fragmenter les données.", CORAL, HexColor("#A34B3E")),
    ]
    fw, fh, fg = 71*MM, 39*MM, 5*MM
    for idx, (icon, title_text, body, fill, accent) in enumerate(features):
        col, row = idx % 2, idx // 2
        section_card(c, x+col*(fw+fg), y-row*(fh+4*MM), fw, fh, "Capacité", title_text, body, fill, accent, icon)
    c.showPage()


def slide_4(c):
    header(c, 4, "La différenciation", ["Le QR crée une boucle", "de confiance et de données."], 1)
    cx, cy = 101*MM, 91*MM
    c.setStrokeColor(HexColor("#B7D2C6"))
    c.setLineWidth(5)
    c.circle(cx, cy, 46*MM, fill=0, stroke=1)
    nodes = [
        (cx, cy+46*MM, "01", "Produit QR"),
        (cx+43*MM, cy+15*MM, "02", "Vente"),
        (cx+27*MM, cy-38*MM, "03", "Reçu"),
        (cx-27*MM, cy-38*MM, "04", "Données"),
        (cx-43*MM, cy+15*MM, "05", "Décision"),
    ]
    for nx, ny, num, label in nodes:
        c.setFillColor(DARK)
        c.circle(nx, ny, 11*MM, fill=1, stroke=0)
        txt(c, num, nx, ny+1*MM, 6, LIME, "Arial-Bold", "middle")
        txt(c, label, nx, ny-4*MM, 6.5, WHITE, "Arial-Bold", "middle")
    c.setFillColor(LIME)
    c.circle(cx, cy, 22*MM, fill=1, stroke=0)
    txt(c, "CONFIANCE", cx, cy+2*MM, 8.8, DARK, "Arial-Bold", "middle")
    txt(c, "COMMERÇANT", cx, cy-5*MM, 6.2, GREEN, "Arial-Bold", "middle")
    x = 173*MM
    txt(c, "UN AVANTAGE QUI SE RENFORCE", x, 148*MM, 6.3, GREEN, "Arial-Bold", tracking=.8)
    reasons = [
        ("01", "Identifiants persistants", "Le produit et le reçu restent vérifiables dans le temps."),
        ("02", "Données unifiées", "Une opération alimente stock, finances et pilotage."),
        ("03", "Usage accompagné", "L'adoption fait partie du produit, pas seulement du support."),
        ("04", "Architecture modulaire", "Chaque métier augmente la valeur du même noyau."),
    ]
    yy = 127*MM
    for num, title_text, body in reasons:
        rr(c, x, yy-18*MM, 108*MM, 18*MM, WHITE, LINE, 3*MM)
        txt(c, num, x+6*MM, yy-7*MM, 7.3, GREEN, "Arial-Bold")
        txt(c, title_text, x+17*MM, yy-7*MM, 7.8, INK, "Arial-Bold")
        txt(c, body, x+17*MM, yy-13*MM, 6.1, MUTED)
        yy -= 23*MM
    c.showPage()


def slide_5(c):
    header(c, 5, "Le modèle économique", ["Un revenu récurrent.", "Plusieurs chemins d'expansion."], 1)
    rr(c, 13*MM, 92*MM, 89*MM, 61*MM, WHITE, LINE, 5*MM)
    txt(c, "BARAFOR BOUTIQUE", 21*MM, 139*MM, 6.3, GREEN, "Arial-Bold", tracking=.8)
    txt(c, "10 000 FCFA", 21*MM, 122*MM, 23, GREEN, "Arial-Bold")
    txt(c, "par boutique / mois", 21*MM, 112*MM, 7, MUTED, "Arial-Bold")
    paragraph(c, "Caisse, stock, crédits, reçus, équipe, sauvegarde et pilotage quotidien.", 21*MM, 102*MM, 71*MM, 7.1, 9, MUTED)
    rr(c, 108*MM, 92*MM, 89*MM, 61*MM, DARK, None, 5*MM)
    txt(c, "BARRA+FORT", 116*MM, 139*MM, 6.3, LIME, "Arial-Bold", tracking=.8)
    txt(c, "SUR DEVIS", 116*MM, 122*MM, 23, WHITE, "Arial-Bold")
    txt(c, "selon le besoin métier", 116*MM, 112*MM, 7, HexColor("#BDD3C9"), "Arial-Bold")
    txt(c, "Modules et intégrations métier.", 116*MM, 102*MM, 6.6, HexColor("#D1E0D9"))
    txt(c, "Droits avancés et accompagnement dédié.", 116*MM, 98.5*MM, 6.6, HexColor("#D1E0D9"))
    rr(c, 203*MM, 92*MM, 81*MM, 61*MM, MINT, None, 5*MM)
    txt(c, "ÉCOSYSTÈME", 211*MM, 139*MM, 6.3, GREEN, "Arial-Bold", tracking=.8)
    txt(c, "PARTENAIRES", 211*MM, 122*MM, 17.5, INK, "Arial-Bold")
    txt(c, "horizon de développement", 211*MM, 112*MM, 7, MUTED, "Arial-Bold")
    txt(c, "Paiements et distribution.", 211*MM, 102*MM, 6.5, MUTED)
    txt(c, "Services partenaires et partage de valeur.", 211*MM, 98.5*MM, 6.5, MUTED)
    txt(c, "ORDRES DE GRANDEUR THÉORIQUES DE L'ABONNEMENT", 13*MM, 82*MM, 6.2, GREEN, "Arial-Bold", tracking=.8)
    table_x, table_y, table_w, row_h = 13*MM, 34*MM, 271*MM, 11*MM
    cols = [48*MM, 72*MM, 72*MM, 79*MM]
    headers = ["Boutiques actives", "Revenu mensuel brut", "Revenu annuel brut", "Lecture"]
    values = [
        ("1 000", "10 M FCFA", "120 M FCFA", "Première échelle nationale"),
        ("10 000", "100 M FCFA", "1,2 Md FCFA", "Réseau multi-segments"),
        ("50 000", "500 M FCFA", "6 Md FCFA", "Plateforme régionale"),
    ]
    x = table_x
    for idx, head in enumerate(headers):
        c.setFillColor(DARK)
        c.rect(x, table_y+3*row_h, cols[idx], row_h, fill=1, stroke=0)
        txt(c, head, x+4*MM, table_y+3*row_h+3.7*MM, 6.3, WHITE, "Arial-Bold")
        x += cols[idx]
    for row, value_row in enumerate(values):
        x = table_x
        fill = WHITE if row % 2 == 0 else HexColor("#EDF3EF")
        for idx, value in enumerate(value_row):
            c.setFillColor(fill)
            c.rect(x, table_y+(2-row)*row_h, cols[idx], row_h, fill=1, stroke=0)
            txt(c, value, x+4*MM, table_y+(2-row)*row_h+3.7*MM, 6.7, INK, "Arial-Bold" if idx < 3 else "Arial")
            x += cols[idx]
    txt(c, "Illustration arithmétique au tarif catalogue. Hors churn, remises, taxes, coûts, impayés et revenus BARRA+FORT. Ce n'est pas une prévision.", 13*MM, 25*MM, 5.6, MUTED)
    c.showPage()


def slide_6(c):
    header(c, 6, "La mise sur le marché", ["Prouver localement.", "Répéter. Puis régionaliser."], 1)
    stages = [
        ("1", "PILOTE", "2026-2027", "3 à 5 boutiques", "Usage réel, impression, paiement et support."),
        ("2", "RÉPÉTITION", "2027-2028", "Cohortes métier", "Commerce général, réparation et services."),
        ("3", "DISTRIBUTION", "2028-2029", "Partenaires terrain", "Ambassadeurs, réseaux et prescripteurs."),
        ("4", "RÉGIONALISATION", "2030-2031", "Pays voisins", "Langues, paiements et conformité locale."),
    ]
    sx, sy, sw, gap = 13*MM, 75*MM, 64*MM, 6*MM
    for idx, (num, phase, years, metric, body) in enumerate(stages):
        x = sx+idx*(sw+gap)
        fill = DARK if idx == 0 else WHITE
        rr(c, x, sy, sw, 77*MM, fill, None if idx == 0 else LINE, 5*MM)
        c.setFillColor(LIME)
        c.circle(x+10*MM, sy+64*MM, 6*MM, fill=1, stroke=0)
        txt(c, num, x+10*MM, sy+61.7*MM, 10, DARK, "Arial-Bold", "middle")
        txt(c, phase, x+20*MM, sy+65*MM, 6, LIME if idx == 0 else GREEN, "Arial-Bold", tracking=.7)
        txt(c, years, x+20*MM, sy+57*MM, 7, WHITE if idx == 0 else MUTED, "Arial-Bold")
        txt(c, metric, x+7*MM, sy+40*MM, 12, WHITE if idx == 0 else INK, "Arial-Bold")
        paragraph(c, body, x+7*MM, sy+30*MM, sw-14*MM, 6.3, 8.2, HexColor("#C9DDD4") if idx == 0 else MUTED, max_lines=2)
        if idx < 3:
            txt(c, "→", x+sw+gap/2, sy+37*MM, 15, GREEN, "Arial-Bold", "middle")
    txt(c, "TROIS CANAUX QUI SE RENFORCENT", 13*MM, 60*MM, 6.2, GREEN, "Arial-Bold", tracking=.8)
    channels = [
        ("Terrain", "Démonstration, formation et recommandation terrain."),
        ("Partenaires", "Paiement, réseaux professionnels et distributeurs."),
        ("Produit", "Invitations, reçus QR et tableaux partagés."),
    ]
    for idx, (name, body) in enumerate(channels):
        x = 13*MM+idx*92*MM
        rr(c, x, 25*MM, 86*MM, 27*MM, MINT if idx == 0 else WHITE, LINE if idx else None, 3*MM)
        txt(c, name, x+6*MM, 42*MM, 8, GREEN, "Arial-Bold")
        paragraph(c, body, x+6*MM, 34*MM, 73*MM, 6.4, 8, MUTED, max_lines=2)
    c.showPage()


def slide_7(c):
    header(c, 7, "La perspective à cinq ans", ["De l'outil de gestion", "à l'infrastructure de confiance."], 1)
    years = [
        ("2027", "FONDATION", "Valider le produit", ["Bêta terrain", "GeniusPay", "Impression réelle", "Rétention initiale"], MINT),
        ("2028", "CÔTE D'IVOIRE", "Répéter l'adoption", ["Cohortes métier", "Support structuré", "Canaux partenaires", "Unit economics"], GOLD),
        ("2029", "PLATEFORME", "Étendre le noyau", ["Catalogue modules", "API partenaires", "Réparation/SAV", "Analytique avancée"], BLUE),
        ("2030", "AFRIQUE DE L'OUEST", "Régionaliser", ["Multi-pays", "Paiements locaux", "Langues utiles", "Conformité locale"], PURPLE),
        ("2031", "ÉCOSYSTÈME", "Devenir une référence", ["Réseau de modules", "Partenaires intégrés", "Données consenties", "Services financiers"], MINT),
    ]
    x0, y, gap = 13*MM, 38*MM, 4*MM
    cw = (W-26*MM-4*gap)/5
    for idx, (year, phase, goal, bullets, fill) in enumerate(years):
        x = x0+idx*(cw+gap)
        rr(c, x, y, cw, 116*MM, fill, None, 5*MM)
        txt(c, year, x+6*MM, y+99*MM, 20, GREEN, "Arial-Bold")
        txt(c, phase, x+6*MM, y+88*MM, 5.7, INK, "Arial-Bold", tracking=.7)
        txt(c, goal, x+6*MM, y+73*MM, 9, INK, "Arial-Bold")
        c.setStrokeColor(Color(.04,.37,.27,alpha=.25))
        c.line(x+6*MM, y+66*MM, x+cw-6*MM, y+66*MM)
        yy = y+55*MM
        for bullet_text in bullets:
            c.setFillColor(GREEN)
            c.circle(x+7*MM, yy+1.2*MM, 1.3*MM, fill=1, stroke=0)
            txt(c, bullet_text, x+12*MM, yy, 6.5, INK, "Arial-Bold")
            yy -= 10*MM
        if idx < 4:
            txt(c, "→", x+cw+gap/2, y+56*MM, 12, GREEN, "Arial-Bold", "middle")
    txt(c, "Perspective stratégique, à ajuster selon les preuves terrain, la réglementation et le financement disponible.", 13*MM, 27*MM, 6, MUTED)
    c.showPage()


def slide_8(c):
    header(c, 8, "L'exécution", ["Ce qui est prêt.", "Ce qui doit encore être prouvé."], 1)
    metrics = [
        ("71/71", "tests réussis", MINT, GREEN),
        ("MVP", "bêta contrôlée", GOLD, HexColor("#8B621C")),
        ("KVM4", "déploiement préparé", BLUE, HexColor("#315F9A")),
        ("QR", "produits et reçus", PURPLE, HexColor("#704A92")),
    ]
    for idx, (value, label, fill, accent) in enumerate(metrics):
        x = 13*MM+idx*68.5*MM
        rr(c, x, 118*MM, 62*MM, 34*MM, fill, None, 4*MM)
        txt(c, value, x+6*MM, 137*MM, 16, accent, "Arial-Bold")
        txt(c, label, x+6*MM, 126*MM, 6.5, MUTED, "Arial-Bold")
    txt(c, "RISQUES PRINCIPAUX ET RÉPONSES", 13*MM, 105*MM, 6.2, GREEN, "Arial-Bold", tracking=.8)
    risks = [
        ("Adoption", "Utilisateurs peu technophiles", "Onboarding guidé, voix, terrain et support."),
        ("Connectivité", "Synchronisation et conflits", "File hors ligne, détection et tests multi-appareils."),
        ("Paiement", "Dépendance fournisseur", "Webhook signé, preuves serveur et parcours sandbox."),
        ("Échelle", "Support et qualité", "Déploiement progressif, observabilité et cohortes limitées."),
    ]
    for idx, (risk, issue, answer) in enumerate(risks):
        y = 89*MM-idx*14*MM
        c.setFillColor(WHITE if idx%2==0 else HexColor("#EDF3EF"))
        c.roundRect(13*MM, y-9*MM, 271*MM, 11*MM, 2.5*MM, fill=1, stroke=0)
        txt(c, risk, 19*MM, y-3.5*MM, 7, GREEN, "Arial-Bold")
        txt(c, issue, 57*MM, y-3.5*MM, 7, INK, "Arial-Bold")
        txt(c, answer, 135*MM, y-3.5*MM, 6.5, MUTED)
    rr(c, 13*MM, 16*MM, 271*MM, 17*MM, DARK, None, 4*MM)
    txt(c, "18 MOIS", 21*MM, 25.5*MM, 6.2, LIME, "Arial-Bold", tracking=.8)
    txt(c, "Payer • Imprimer • Migrer • Mesurer • Répéter", 53*MM, 24.5*MM, 11, WHITE, "Arial-Bold")
    c.showPage()


def slide_9(c):
    page_base(c, 9, True)
    brand(c, 14*MM, H-29*MM, 1.0, True)
    txt(c, "PROPOSITION DE PARTENARIAT", 14*MM, H-52*MM, 6.4, LIME, "Arial-Bold", tracking=1.0)
    txt(c, "Financer les preuves", 14*MM, H-73*MM, 32, WHITE, "Arial-Bold")
    txt(c, "qui permettent de changer d'échelle.", 14*MM, H-88*MM, 32, LIME, "Arial-Bold")
    paragraph(c, "BARAFOR recherche des investisseurs et partenaires stratégiques pour transformer un MVP de terrain en plateforme de gestion et de confiance pour les commerces africains.", 14*MM, H-108*MM, 150*MM, 9.5, 13, HexColor("#D0E0D8"), max_lines=4)
    uses = [
        ("01", "Produit & sécurité", "Robustesse, données, expérience hors ligne et qualité."),
        ("02", "Déploiement terrain", "Pilotes, formation, support et mesure de l'adoption."),
        ("03", "Intégrations", "Paiements, e-mail, partenaires et modules métiers."),
        ("04", "Distribution", "Canaux, ambassadeurs et expansion géographique."),
    ]
    x0, y_top, cw, ch, gap_x, gap_y = 14*MM, 57*MM, 128*MM, 26*MM, 9*MM, 4*MM
    for idx, (num, title_text, body) in enumerate(uses):
        col, row = idx % 2, idx // 2
        x = x0+col*(cw+gap_x)
        y = y_top-row*(ch+gap_y)
        rr(c, x, y, cw, ch, Color(1,1,1,alpha=.1), Color(1,1,1,alpha=.16), 4*MM)
        txt(c, num, x+6*MM, y+16*MM, 7.2, LIME, "Arial-Bold")
        txt(c, title_text, x+20*MM, y+16*MM, 9.2, WHITE, "Arial-Bold")
        paragraph(c, body, x+20*MM, y+8*MM, cw-27*MM, 7.1, 8.8, HexColor("#C5D9D0"), max_lines=2)
    rr(c, W-88*MM, H-60*MM, 74*MM, 24*MM, LIME, None, 12*MM)
    txt(c, "DÉMO & DATA ROOM", W-51*MM, H-51*MM, 7.3, DARK, "Arial-Bold", "middle", .55)
    txt(c, "ÉQUIPE BARAFOR • AWEMA", W-14*MM, 21*MM, 7, WHITE, "Arial-Bold", "end")
    txt(c, "Votre activité, bien gérée.", W-14*MM, 14*MM, 6.6, LIME, "Arial-Bold", "end")
    c.showPage()


c = canvas.Canvas(str(OUTPUT), pagesize=landscape(A4), pageCompression=1)
c.setTitle("BARAFOR - Présentation investisseurs et perspectives 2027-2031")
c.setAuthor("BARAFOR / AwemA")
c.setSubject("Présentation illustrée A4 paysage pour investisseurs potentiels")
for slide in (slide_1, slide_2, slide_3, slide_4, slide_5, slide_6, slide_7, slide_8, slide_9):
    slide(c)
c.save()
print(OUTPUT)
