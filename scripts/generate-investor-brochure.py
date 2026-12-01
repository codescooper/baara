from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.colors import HexColor, Color
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output" / "pdf" / "BARAFOR-depliant-investisseurs.pdf"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)

W, H = landscape(A4)
MM = 72 / 25.4
PANEL = W / 3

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
        return
    if anchor == "middle":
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


def paragraph(c, text, x, y, width, size=8.4, leading=11.2, color=MUTED, font="Arial", max_lines=None):
    lines = wrap(text, font, size, width)
    if max_lines:
        lines = lines[:max_lines]
    for line in lines:
        txt(c, line, x, y, size, color, font)
        y -= leading
    return y


def round_rect(c, x, y, w, h, radius=4*MM, fill=WHITE, stroke=None, sw=0.6):
    c.setLineWidth(sw)
    if stroke:
        c.setStrokeColor(stroke)
    c.setFillColor(fill)
    c.roundRect(x, y, w, h, radius, fill=1, stroke=1 if stroke else 0)


def brand(c, x, y, scale=1, color=INK, inverse=False):
    s = 9.5 * MM * scale
    c.setFillColor(LIME)
    c.roundRect(x, y, s, s, 2.8*MM*scale, fill=1, stroke=0)
    txt(c, "B", x+s/2, y+s*.25, 19*scale, DARK, "Arial-Bold", "middle")
    txt(c, "BARAFOR", x+s+3*MM*scale, y+s*.29, 14*scale, WHITE if inverse else color, "Arial-Bold", tracking=.55)


def kicker(c, text, x, y, color=GREEN):
    txt(c, text.upper(), x, y, 6.2, color, "Arial-Bold", tracking=1.05)


def title(c, lines, x, y, size=23, leading=25, color=INK, accent_index=None, accent_color=GREEN):
    for index, line in enumerate(lines):
        use_color = accent_color if accent_index == index else color
        txt(c, line, x, y, size, use_color, "Arial-Bold")
        y -= leading
    return y


def icon_badge(c, x, y, label, fill=MINT, color=GREEN):
    c.setFillColor(fill)
    c.circle(x, y, 5.4*MM, fill=1, stroke=0)
    txt(c, label, x, y-2.1*MM, 10, color, "Arial-Bold", "middle")


def fold_guides(c):
    c.saveState()
    c.setStrokeColor(Color(0.25, 0.35, 0.3, alpha=.34))
    c.setLineWidth(.45)
    c.setDash(2, 3)
    for x in (PANEL, PANEL*2):
        c.line(x, 0, x, 4*MM)
        c.line(x, H-4*MM, x, H)
    c.restoreState()


def phone_mockup(c, x, y, w, h):
    c.saveState()
    c.setFillColor(HexColor("#10211B"))
    c.roundRect(x, y, w, h, 8*MM, fill=1, stroke=0)
    c.setFillColor(HexColor("#F8FAF7"))
    c.roundRect(x+2.2*MM, y+2.2*MM, w-4.4*MM, h-4.4*MM, 6.2*MM, fill=1, stroke=0)
    c.setFillColor(INK)
    c.roundRect(x+w*.38, y+h-5.6*MM, w*.24, 1.8*MM, .8*MM, fill=1, stroke=0)
    txt(c, "Aujourd'hui", x+8*MM, y+h-15*MM, 6.6, MUTED, "Arial-Bold")
    txt(c, "186 500 F", x+8*MM, y+h-26*MM, 18, INK, "Arial-Bold")
    txt(c, "+18 % cette semaine", x+8*MM, y+h-33*MM, 5.7, GREEN, "Arial-Bold")
    round_rect(c, x+7*MM, y+h-54*MM, w-14*MM, 15*MM, 3*MM, MINT)
    txt(c, "Bénéfice estimé", x+11*MM, y+h-45*MM, 5.5, MUTED, "Arial-Bold")
    txt(c, "74 200 F", x+w-11*MM, y+h-46*MM, 10, GREEN, "Arial-Bold", "end")
    round_rect(c, x+7*MM, y+20*MM, w-14*MM, 34*MM, 3*MM, WHITE, LINE)
    txt(c, "Dernières ventes", x+11*MM, y+47*MM, 6.2, INK, "Arial-Bold")
    for idx, (name, value) in enumerate((("Riz local", "12 500 F"), ("Huile", "7 000 F"), ("Savon", "3 500 F"))):
        yy = y+39*MM-idx*7*MM
        c.setFillColor(LIME if idx == 0 else GREEN)
        c.circle(x+12*MM, yy+1.1*MM, 1.3*MM, fill=1, stroke=0)
        txt(c, name, x+17*MM, yy, 5.7, MUTED)
        txt(c, value, x+w-11*MM, yy, 5.7, INK, "Arial-Bold", "end")
    round_rect(c, x+7*MM, y+7*MM, w-14*MM, 9*MM, 4*MM, LIME)
    txt(c, "+ Enregistrer une vente", x+w/2, y+10.1*MM, 6.4, DARK, "Arial-Bold", "middle")
    c.restoreState()


def qr_mark(c, x, y, size):
    c.saveState()
    c.setFillColor(INK)
    unit = size / 9
    pattern = [
        "111011101", "101010101", "111011101", "000110000", "101011101",
        "011100101", "111010111", "101110001", "111001111",
    ]
    for row, line in enumerate(pattern):
        for col, bit in enumerate(line):
            if bit == "1":
                c.rect(x+col*unit, y+(8-row)*unit, unit*.92, unit*.92, fill=1, stroke=0)
    c.restoreState()


def outside_page(c):
    # Back panel - left
    c.setFillColor(CREAM)
    c.rect(0, 0, PANEL, H, fill=1, stroke=0)
    x = 11*MM
    brand(c, x, H-25*MM, .72)
    kicker(c, "Une invitation à construire", x, H-43*MM)
    title(c, ["Le prochain standard", "du commerce", "de proximité."], x, H-55*MM, 17, 18.5, INK, 2)
    paragraph(c, "BARAFOR recherche des investisseurs et partenaires stratégiques capables d'accélérer l'industrialisation, l'expérimentation terrain et la distribution.", x, H-108*MM, PANEL-25*MM, 7.6, 10, MUTED)
    items = [
        ("01", "Déployer", "Pilotes multi-boutiques et accompagnement terrain."),
        ("02", "Industrialiser", "Sécurité, infrastructure, support et données."),
        ("03", "Connecter", "Paiements, partenaires et modules métiers."),
    ]
    yy = H-133*MM
    for num, heading, body in items:
        icon_badge(c, x+5*MM, yy+1*MM, num, DARK, LIME)
        txt(c, heading, x+15*MM, yy+3*MM, 8.2, INK, "Arial-Bold")
        paragraph(c, body, x+15*MM, yy-2*MM, PANEL-38*MM, 6.6, 8.2, MUTED)
        yy -= 18*MM
    c.setFillColor(DARK)
    c.rect(0, 0, PANEL, 31*MM, fill=1, stroke=0)
    txt(c, "Démonstration et data room", x, 20*MM, 7.2, WHITE, "Arial-Bold")
    txt(c, "Équipe BARAFOR • AwemA", x, 13.7*MM, 7, LIME, "Arial-Bold")
    txt(c, "Support confidentiel - Octobre 2026", x, 7.8*MM, 5.7, HexColor("#AFC8BD"))
    qr_mark(c, PANEL-25*MM, 8*MM, 17*MM)

    # Fold-in flap - centre
    c.setFillColor(WHITE)
    c.rect(PANEL, 0, PANEL, H, fill=1, stroke=0)
    x = PANEL + 11*MM
    kicker(c, "Pourquoi maintenant", x, H-20*MM)
    title(c, ["Un outil conçu pour", "la réalité du terrain."], x, H-33*MM, 19, 21, INK, 1)
    txt(c, "Le commerce de proximité doit rester visible,", x, H-80*MM, 7.6, MUTED)
    txt(c, "même sans ordinateur, connexion parfaite", x, H-86*MM, 7.6, MUTED)
    txt(c, "ou compétences comptables.", x, H-92*MM, 7.6, MUTED)
    problems = [
        ("C", "Complexité", "Les outils génériques imposent trop d'étapes."),
        ("R", "Réseau", "La connexion instable ne doit pas arrêter la vente."),
        ("T", "Confiance", "Chaque opération doit laisser une preuve claire."),
        ("A", "Adoption", "L'application guide chaque premier usage."),
    ]
    yy = H-102*MM
    for letter, heading, body in problems:
        icon_badge(c, x+5*MM, yy, letter)
        txt(c, heading, x+15*MM, yy+2.2*MM, 8.2, INK, "Arial-Bold")
        paragraph(c, body, x+15*MM, yy-3*MM, PANEL-38*MM, 6.8, 8.4, MUTED)
        yy -= 20.5*MM
    round_rect(c, x, 8*MM, PANEL-22*MM, 28*MM, 4*MM, DARK)
    txt(c, "UNE THÈSE SIMPLE", x+6*MM, 28*MM, 6.4, LIME, "Arial-Bold", tracking=.8)
    txt(c, "Plus la gestion est simple et fiable,", x+6*MM, 20*MM, 7, WHITE, "Arial-Bold")
    txt(c, "plus le commerçant peut décider et grandir.", x+6*MM, 12.5*MM, 7, WHITE, "Arial-Bold")

    # Cover - right
    c.setFillColor(DARK)
    c.rect(PANEL*2, 0, PANEL, H, fill=1, stroke=0)
    c.setFillColor(LIME)
    c.circle(W-4*MM, H-5*MM, 37*MM, fill=1, stroke=0)
    c.setFillColor(HexColor("#0B7256"))
    c.circle(PANEL*2+30*MM, 7*MM, 25*MM, fill=1, stroke=0)
    x = PANEL*2 + 12*MM
    brand(c, x, H-26*MM, .95, inverse=True)
    kicker(c, "Plateforme de gestion commerciale", x, H-48*MM, LIME)
    title(c, ["La boutique", "africaine,", "mieux pilotée."], x, H-62*MM, 28, 30, WHITE, 2, LIME)
    phone_mockup(c, W-72*MM, 14*MM, 56*MM, 104*MM)
    round_rect(c, x, 22*MM, 47*MM, 14*MM, 7*MM, LIME)
    txt(c, "DOSSIER INVESTISSEUR", x+23.5*MM, 27.1*MM, 6.5, DARK, "Arial-Bold", "middle")
    txt(c, "Votre activité, bien gérée.", x, 11*MM, 7.2, WHITE, "Arial-Bold")
    fold_guides(c)
    c.showPage()


def inside_page(c):
    c.setFillColor(CREAM)
    c.rect(0, 0, W, H, fill=1, stroke=0)
    # Panel 1 - solution
    x = 10*MM
    kicker(c, "01 • Le produit", x, H-18*MM)
    title(c, ["Un noyau quotidien", "qui crée de la confiance."], x, H-31*MM, 19, 21, INK, 1)
    paragraph(c, "BARAFOR transforme les gestes du commerce en données utiles, sans éloigner l'utilisateur de son activité.", x, H-78*MM, PANEL-24*MM, 7.9, 10.5, MUTED)
    features = [
        ("V", "Vendre", "Caisse rapide, scan QR et reçu permanent."),
        ("S", "Suivre", "Stock, dépenses, crédits et clôture."),
        ("P", "Piloter", "Ventes, coûts, bénéfices et alertes."),
        ("E", "Déléguer", "Sous-comptes, droits et journal complet."),
    ]
    yy = H-101*MM
    for idx, (letter, heading, body) in enumerate(features):
        fills = [MINT, GOLD, BLUE, HexColor("#F0EAF7")]
        colors = [GREEN, HexColor("#8B621C"), HexColor("#315F9A"), HexColor("#704A92")]
        icon_badge(c, x+5*MM, yy, letter, fills[idx], colors[idx])
        txt(c, heading, x+15*MM, yy+2.2*MM, 8.4, INK, "Arial-Bold")
        paragraph(c, body, x+15*MM, yy-3*MM, PANEL-36*MM, 6.8, 8.3, MUTED)
        yy -= 20*MM
    round_rect(c, x, 14*MM, PANEL-20*MM, 24*MM, 4*MM, WHITE, LINE)
    txt(c, "Conçu pour Android et connexion instable", x+6*MM, 29.5*MM, 7.4, GREEN, "Arial-Bold")
    txt(c, "File hors ligne • Synchronisation • Guides intégrés", x+6*MM, 21.7*MM, 6.2, MUTED)

    # Panel 2 - differentiation
    x = PANEL + 10*MM
    kicker(c, "02 • L'avantage BARAFOR", x, H-18*MM)
    title(c, ["Simple au départ.", "Extensible par métier."], x, H-31*MM, 19, 21, INK, 1)
    txt(c, "Le commerçant commence avec le nécessaire.", x, H-78*MM, 7.6, MUTED)
    txt(c, "Il active ensuite les profils et modules utiles", x, H-84*MM, 7.6, MUTED)
    txt(c, "à son activité.", x, H-90*MM, 7.6, MUTED)
    round_rect(c, x, H-126*MM, PANEL-20*MM, 35*MM, 4*MM, DARK)
    txt(c, "NOYAU BARAFOR", x+6*MM, H-101*MM, 6.1, LIME, "Arial-Bold", tracking=.8)
    txt(c, "Une identité, un catalogue,", x+6*MM, H-110*MM, 10.1, WHITE, "Arial-Bold")
    txt(c, "un journal et une expérience hors ligne.", x+6*MM, H-118*MM, 7.2, HexColor("#C7DCD2"))
    c.setStrokeColor(GREEN)
    c.setLineWidth(1.5)
    c.line(x+8*MM, H-132*MM, x+8*MM, H-151*MM)
    c.line(x+8*MM, H-151*MM, x+23*MM, H-151*MM)
    c.line(x+8*MM, H-142*MM, x+23*MM, H-142*MM)
    c.line(x+8*MM, H-133*MM, x+23*MM, H-133*MM)
    modules = [("QR & reçus", H-135*MM), ("Équipe & droits", H-144*MM), ("Modules métier", H-153*MM)]
    for label, yy in modules:
        c.setFillColor(LIME)
        c.circle(x+24*MM, yy+2*MM, 2*MM, fill=1, stroke=0)
        txt(c, label, x+30*MM, yy, 7.5, INK, "Arial-Bold")
    round_rect(c, x, 17*MM, PANEL-20*MM, 28*MM, 4*MM, GREEN)
    txt(c, "BARRA+FORT", x+6*MM, 36*MM, 7, LIME, "Arial-Bold", tracking=.9)
    txt(c, "Modules, intégrations et accès avancés", x+6*MM, 28*MM, 6.8, WHITE)
    txt(c, "sur devis pour les besoins spécifiques.", x+6*MM, 20.5*MM, 6.8, WHITE)

    # Panel 3 - business and stage
    x = PANEL*2 + 10*MM
    kicker(c, "03 • Le cas d'investissement", x, H-18*MM)
    title(c, ["Un modèle récurrent.", "Une expansion modulaire."], x, H-31*MM, 17.5, 20, INK, 1)
    round_rect(c, x, H-92*MM, PANEL-20*MM, 30*MM, 4*MM, WHITE, LINE)
    txt(c, "BARAFOR BOUTIQUE", x+6*MM, H-74*MM, 6.3, MUTED, "Arial-Bold", tracking=.6)
    txt(c, "10 000 FCFA", x+6*MM, H-84*MM, 16.5, GREEN, "Arial-Bold")
    txt(c, "par boutique / mois", x+PANEL-26*MM, H-83.5*MM, 6.4, MUTED, "Arial-Bold", "end")
    round_rect(c, x, H-122*MM, PANEL-20*MM, 24*MM, 4*MM, DARK)
    txt(c, "BARRA+FORT", x+6*MM, H-108*MM, 6.3, LIME, "Arial-Bold", tracking=.6)
    txt(c, "Sur devis • modules et intégrations", x+6*MM, H-116*MM, 7.4, WHITE, "Arial-Bold")
    txt(c, "Prix catalogue MVP à valider pendant la bêta.", x, H-130*MM, 5.9, MUTED)
    txt(c, "ÉTAT DU PROJET", x, H-143*MM, 6.2, GREEN, "Arial-Bold", tracking=.9)
    cards = [
        ("71/71", "tests automatisés", MINT),
        ("MVP", "bêta contrôlée", GOLD),
        ("3-5", "boutiques pilote", BLUE),
    ]
    cw = (PANEL-22*MM)/3
    for idx, (value, label, fill) in enumerate(cards):
        cx = x + idx*(cw+1*MM)
        round_rect(c, cx, 37*MM, cw, 25*MM, 3*MM, fill)
        txt(c, value, cx+3.5*MM, 52*MM, 11, INK, "Arial-Bold")
        txt(c, label, cx+3.5*MM, 44.5*MM, 5.4, MUTED, "Arial-Bold")
    txt(c, "PROCHAINES PREUVES", x, 29*MM, 6.2, GREEN, "Arial-Bold", tracking=.9)
    txt(c, "Paiement GeniusPay sandbox • impressions terrain", x, 21*MM, 5.9, MUTED)
    txt(c, "Migration du domaine • 7 jours de bêta sans blocage", x, 15.5*MM, 5.9, MUTED)
    txt(c, "Premières métriques d'usage et de rétention", x, 10*MM, 5.9, MUTED)
    txt(c, "Données projet au 8 octobre 2026 • Support de discussion, non contractuel", W-10*MM, 5.5*MM, 5.2, MUTED, "Arial", "end")
    fold_guides(c)
    c.showPage()


c = canvas.Canvas(str(OUTPUT), pagesize=landscape(A4), pageCompression=1)
c.setTitle("BARAFOR - Dépliant investisseurs")
c.setAuthor("BARAFOR / AwemA")
c.setSubject("Présentation de la plateforme BARAFOR à des investisseurs potentiels")
outside_page(c)
inside_page(c)
c.save()
print(OUTPUT)
