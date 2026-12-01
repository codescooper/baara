from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    KeepTogether,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output" / "pdf" / "BARAFOR-business-plan-GeniusPay.pdf"

GREEN = colors.HexColor("#004C3F")
GREEN_2 = colors.HexColor("#08765D")
LIME = colors.HexColor("#D6FA45")
INK = colors.HexColor("#13231F")
MUTED = colors.HexColor("#61706B")
PAPER = colors.HexColor("#F7F6F0")
MINT = colors.HexColor("#E4F4ED")
LINE = colors.HexColor("#D8E1DC")


def register_fonts():
    regular = Path(r"C:\Windows\Fonts\arial.ttf")
    bold = Path(r"C:\Windows\Fonts\arialbd.ttf")
    if regular.exists() and bold.exists():
        pdfmetrics.registerFont(TTFont("BARAFOR", str(regular)))
        pdfmetrics.registerFont(TTFont("BARAFOR-Bold", str(bold)))
        return "BARAFOR", "BARAFOR-Bold"
    return "Helvetica", "Helvetica-Bold"


FONT, FONT_BOLD = register_fonts()


def footer(canvas, doc):
    canvas.saveState()
    width, _ = A4
    canvas.setStrokeColor(LINE)
    canvas.line(18 * mm, 15 * mm, width - 18 * mm, 15 * mm)
    canvas.setFont(FONT, 8)
    canvas.setFillColor(MUTED)
    canvas.drawString(18 * mm, 9.5 * mm, "BARAFOR - Dossier projet GeniusPay - Octobre 2026")
    canvas.drawRightString(width - 18 * mm, 9.5 * mm, f"{doc.page}")
    canvas.restoreState()


class BusinessPlanDoc(BaseDocTemplate):
    def __init__(self, filename):
        super().__init__(
            filename,
            pagesize=A4,
            leftMargin=18 * mm,
            rightMargin=18 * mm,
            topMargin=17 * mm,
            bottomMargin=20 * mm,
            title="BARAFOR - Business plan GeniusPay",
            author="BARAFOR / AwemA",
            subject="Présentation du projet BARAFOR et modèle économique",
        )
        frame = Frame(
            self.leftMargin,
            self.bottomMargin,
            self.width,
            self.height,
            id="main",
        )
        self.addPageTemplates([PageTemplate(id="all", frames=[frame], onPage=footer)])


styles = getSampleStyleSheet()
styles.add(
    ParagraphStyle(
        name="Eyebrow",
        fontName=FONT_BOLD,
        fontSize=8,
        leading=10,
        textColor=GREEN_2,
        spaceAfter=5,
        uppercase=True,
    )
)
styles.add(
    ParagraphStyle(
        name="TitleHero",
        fontName=FONT_BOLD,
        fontSize=31,
        leading=34,
        textColor=GREEN,
        spaceAfter=10,
    )
)
styles.add(
    ParagraphStyle(
        name="Section",
        fontName=FONT_BOLD,
        fontSize=21,
        leading=24,
        textColor=INK,
        spaceAfter=12,
    )
)
styles.add(
    ParagraphStyle(
        name="Subsection",
        fontName=FONT_BOLD,
        fontSize=12,
        leading=15,
        textColor=GREEN,
        spaceBefore=6,
        spaceAfter=5,
    )
)
styles.add(
    ParagraphStyle(
        name="BodyX",
        fontName=FONT,
        fontSize=9.5,
        leading=14,
        textColor=INK,
        spaceAfter=7,
    )
)
styles.add(
    ParagraphStyle(
        name="SmallX",
        fontName=FONT,
        fontSize=8,
        leading=11,
        textColor=MUTED,
        spaceAfter=4,
    )
)
styles.add(
    ParagraphStyle(
        name="CardTitle",
        fontName=FONT_BOLD,
        fontSize=10,
        leading=12,
        textColor=GREEN,
        spaceAfter=4,
    )
)
styles.add(
    ParagraphStyle(
        name="Metric",
        fontName=FONT_BOLD,
        fontSize=20,
        leading=22,
        textColor=GREEN,
        alignment=TA_CENTER,
    )
)
styles.add(
    ParagraphStyle(
        name="MetricLabel",
        fontName=FONT,
        fontSize=7.5,
        leading=10,
        textColor=MUTED,
        alignment=TA_CENTER,
    )
)
styles.add(
    ParagraphStyle(
        name="TableHeader",
        fontName=FONT_BOLD,
        fontSize=8,
        leading=10,
        textColor=colors.white,
        alignment=TA_LEFT,
    )
)
styles.add(
    ParagraphStyle(
        name="TableCell",
        fontName=FONT,
        fontSize=8,
        leading=10.5,
        textColor=INK,
        alignment=TA_LEFT,
    )
)


def p(text, style="BodyX"):
    return Paragraph(text, styles[style])


def bullet(text):
    return Paragraph(f"<font color='#08765D'>●</font>&nbsp;&nbsp;{text}", styles["BodyX"])


def section(label, title):
    return [p(label.upper(), "Eyebrow"), p(title, "Section")]


def card(title, body, width=82 * mm):
    return Table(
        [[p(title, "CardTitle"), p(body, "SmallX")]],
        colWidths=[width * 0.33, width * 0.67],
        style=TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), MINT),
                ("BOX", (0, 0), (-1, -1), 0.5, LINE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 9),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
            ]
        ),
    )


def metrics(items):
    cells = []
    for value, label in items:
        cells.append([p(value, "Metric"), p(label, "MetricLabel")])
    table = Table(cells, colWidths=[(174 * mm) / len(cells)] * len(cells))
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), PAPER),
                ("BOX", (0, 0), (-1, -1), 0.6, LINE),
                ("INNERGRID", (0, 0), (-1, -1), 0.4, LINE),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    return table


def table(data, widths):
    wrapped = []
    for row_index, row in enumerate(data):
        style = "TableHeader" if row_index == 0 else "TableCell"
        wrapped.append([p(str(cell), style) for cell in row])
    result = Table(wrapped, colWidths=widths, repeatRows=1)
    result.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), GREEN),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), FONT_BOLD),
                ("FONTNAME", (0, 1), (-1, -1), FONT),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("LEADING", (0, 0), (-1, -1), 11),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, PAPER]),
                ("GRID", (0, 0), (-1, -1), 0.45, LINE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    return result


def build():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    story = []

    story += [Spacer(1, 10 * mm)]
    logo = Table(
        [[p("B", "Metric"), p("<b>BARAFOR</b><br/><font color='#61706B'>Votre activité, bien gérée.</font>", "BodyX")]],
        colWidths=[18 * mm, 65 * mm],
        style=TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, 0), LIME),
                ("BOX", (0, 0), (0, 0), 0, LIME),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        ),
    )
    story += [logo, Spacer(1, 22 * mm)]
    story += [p("DOSSIER PROJET - ONBOARDING GENIUSPAY", "Eyebrow")]
    story += [p("La gestion commerciale simple, fiable et accessible aux commerces africains.", "TitleHero")]
    story += [
        p(
            "BARAFOR réunit caisse, stock, dépenses, crédits, reçus QR, équipe et indicateurs dans une application mobile guidée, conçue pour continuer à servir même lorsque la connexion est instable.",
            "BodyX",
        ),
        Spacer(1, 10 * mm),
        metrics(
            [
                ("10 000 F", "abonnement mensuel catalogue"),
                ("71/71", "tests automatisés validés"),
                ("3-5", "boutiques visées pour la bêta terrain"),
            ]
        ),
        Spacer(1, 12 * mm),
        p("Référence GeniusPay : <b>GP-2026-04038</b>", "BodyX"),
        p("Projet : BARAFOR - porté par l'équipe BARAFOR / AwemA", "BodyX"),
        p("Application : https://barafort.awema.cloud", "BodyX"),
        p("Version du document : 20 octobre 2026", "SmallX"),
        PageBreak(),
    ]

    story += section("1. Opportunité", "Un problème quotidien, un marché large")
    story += [
        p(
            "De nombreux petits commerces gèrent encore ventes, stocks, dépenses et crédits dans des cahiers, des messages ou de mémoire. Cette dispersion rend le suivi fragile, masque la marge réelle et complique la délégation à une caissière ou à un gérant.",
        ),
        Spacer(1, 2 * mm),
        card("Données dispersées", "Une vente peut être notée sans mise à jour du stock ni preuve durable."),
        Spacer(1, 3 * mm),
        card("Connexion irrégulière", "L'activité doit continuer sur un téléphone Android même lorsque le réseau ralentit."),
        Spacer(1, 3 * mm),
        card("Confiance limitée", "Sans rôles, journal et reçu vérifiable, le propriétaire dépend des personnes et des souvenirs."),
        Spacer(1, 7 * mm),
        p("Réponse BARAFOR", "Subsection"),
        bullet("Une vente met à jour le stock, alimente les indicateurs et crée un reçu avec QR permanent."),
        bullet("Le propriétaire garde l'accès aux coûts d'achat et aux bénéfices; les sous-comptes disposent de droits adaptés."),
        bullet("L'onboarding, les guides et la lecture vocale accompagnent les utilisateurs peu technophiles."),
        bullet("La persistance locale et la synchronisation serveur limitent l'impact d'une connexion instable."),
        Spacer(1, 5 * mm),
        p(
            "Le premier segment visé est la boutique de quartier utilisant principalement un smartphone Android et gérant environ 20 à 200 références. Le noyau peut ensuite accueillir des modules métier, notamment réparation et service après-vente.",
        ),
        PageBreak(),
    ]

    story += section("2. Produit", "Un noyau de gestion et de confiance")
    product_rows = [
        ["Fonction", "Valeur utilisateur", "Preuve produite"],
        ["Caisse", "Recherche, scan QR, panier, prix négocié et encaissement rapide.", "Vente horodatée et reçu."],
        ["Stock", "Quantités, seuils, corrections motivées et QR produit persistant.", "Historique avant/après."],
        ["Finances", "Dépenses, prix d'achat, prix de vente, bénéfice estimé et clôture.", "Synthèse quotidienne."],
        ["Équipe", "Sous-comptes, profils, droits temporaires et restrictions par rôle.", "Journal d'audit."],
        ["Partage", "Reçu client et tableau de santé en lecture seule.", "Lien vérifiable et révocable."],
    ]
    story += [
        table(product_rows, [28 * mm, 92 * mm, 54 * mm]),
        Spacer(1, 8 * mm),
        p("Différenciation", "Subsection"),
        p(
            "Le QR n'est pas un simple support marketing. Il relie durablement un produit, une vente et un reçu. Une opération alimente ainsi stock, finances, historique et pilotage sans ressaisie. L'architecture modulaire permet d'ajouter des usages métier sans fragmenter les données de la boutique.",
        ),
        p("État d'avancement", "Subsection"),
        bullet("MVP fonctionnel : caisse, stock, dépenses, crédits, reçus, journal, équipe et tableaux de bord."),
        bullet("Authentification multi-utilisateur, sessions sécurisées et données isolées par boutique."),
        bullet("Déploiement automatisé sur KVM4 et service de production accessible sur le domaine AwemA."),
        bullet("Parcours critiques, régression visuelle et scénario mobile 3G couverts par des tests."),
        bullet("Adaptateur GeniusPay déjà préparé côté serveur, mais volontairement désactivé jusqu'à réception des identifiants sandbox."),
        PageBreak(),
    ]

    story += section("3. Modèle économique", "Un abonnement récurrent, complété par les modules")
    story += [
        p(
            "L'offre catalogue BARAFOR Boutique est fixée à <b>10 000 FCFA par boutique et par mois</b>. Elle couvre le noyau de gestion quotidien. L'offre BARRA+FORT est établie sur devis pour les modules, intégrations et accompagnements spécifiques.",
        ),
        Spacer(1, 4 * mm),
        table(
            [
                ["Offre", "Contenu", "Revenu envisagé"],
                ["BARAFOR Boutique", "Caisse, stock, dépenses, crédits, reçus, équipe, sauvegarde et pilotage.", "10 000 FCFA / mois"],
                ["BARRA+FORT", "Modules métier, intégrations, droits avancés et accompagnement dédié.", "Devis au cas par cas"],
                ["Écosystème", "Paiements, distribution et services complémentaires avec partenaires.", "Partage de valeur à définir"],
            ],
            [37 * mm, 88 * mm, 49 * mm],
        ),
        Spacer(1, 8 * mm),
        p("Ordres de grandeur théoriques", "Subsection"),
        table(
            [
                ["Boutiques actives", "Revenu mensuel brut", "Revenu annuel brut"],
                ["1 000", "10 M FCFA", "120 M FCFA"],
                ["10 000", "100 M FCFA", "1,2 Md FCFA"],
                ["50 000", "500 M FCFA", "6 Md FCFA"],
            ],
            [58 * mm, 58 * mm, 58 * mm],
        ),
        Spacer(1, 4 * mm),
        p(
            "Ces montants sont une illustration arithmétique au tarif catalogue, pas une prévision. Ils excluent churn, remises, taxes, impayés, coûts d'acquisition, support et revenus BARRA+FORT. Les hypothèses seront recalibrées après la bêta terrain.",
            "SmallX",
        ),
        p("Rôle attendu de GeniusPay", "Subsection"),
        bullet("Encaissement sécurisé de l'activation mensuelle des boutiques."),
        bullet("Checkout hébergé pour ne jamais exposer les données de paiement à BARAFOR."),
        bullet("Webhooks signés et idempotents pour activer un abonnement seulement après confirmation du paiement."),
        PageBreak(),
    ]

    story += section("4. Mise sur le marché", "Prouver localement, répéter, puis régionaliser")
    rollout = [
        ["Période", "Objectif", "Résultat attendu"],
        ["2026-2027", "Pilote de 3 à 5 boutiques : usage réel, impression, paiement et support.", "Adoption initiale et liste priorisée des frictions."],
        ["2027-2028", "Cohortes par métier : commerce général, réparation et services.", "Rétention et économie unitaire mesurées."],
        ["2028-2029", "Partenaires terrain, ambassadeurs et prescripteurs.", "Acquisition répétable et catalogue de modules."],
        ["2030-2031", "Pays voisins, langues utiles et paiements locaux.", "Plateforme régionale adaptée aux contraintes locales."],
    ]
    story += [
        table(rollout, [30 * mm, 76 * mm, 68 * mm]),
        Spacer(1, 8 * mm),
        p("Canaux", "Subsection"),
        bullet("Démonstration et formation terrain avec recommandation entre commerçants."),
        bullet("Partenaires professionnels, distributeurs et acteurs du paiement."),
        bullet("Croissance produit via invitations, reçus QR et tableaux partagés."),
        p("Indicateurs suivis", "Subsection"),
        bullet("Temps avant première vente et taux de vente terminée sans assistance."),
        bullet("Rétention des boutiques, fréquence d'utilisation et taux de renouvellement mensuel."),
        bullet("Erreurs de quantité, alertes de stock, dépenses enregistrées et compréhension du résumé quotidien."),
        bullet("Taux de réussite des paiements et rapprochement abonnement-paiement."),
        p("Principaux risques et réponses", "Subsection"),
        bullet("Adoption : onboarding guidé, vocabulaire simple, lecture vocale et accompagnement terrain."),
        bullet("Connectivité : fonctionnement hors ligne, file de synchronisation et tests en 3G lente."),
        bullet("Paiement : checkout hébergé, signature, idempotence et recette sandbox avant activation."),
        bullet("Échelle : déploiement progressif, observabilité, sauvegardes et cohortes limitées."),
        PageBreak(),
    ]

    story += section("5. Plan d'exécution", "Les prochaines preuves à obtenir")
    story += [
        table(
            [
                ["Priorité", "Action", "Critère de succès"],
                ["1", "Finaliser l'onboarding GeniusPay et obtenir les identifiants sandbox.", "Accès API et webhook configurables côté serveur."],
                ["2", "Signer la recette de paiement en environnement sandbox.", "Succès, échec, annulation, expiration et doublons traités correctement."],
                ["3", "Tester les impressions A4, rouleau 40 x 30 mm et reçu 58 mm.", "Formats lisibles sur le matériel réellement disponible."],
                ["4", "Mener une bêta fermée de sept jours.", "3 à 5 boutiques actives et retours qualifiés."],
                ["5", "Mesurer rétention, support et coût de service.", "Décision documentée avant extension commerciale."],
            ],
            [18 * mm, 92 * mm, 64 * mm],
        ),
        Spacer(1, 10 * mm),
        p("Intégration GeniusPay prévue", "Subsection"),
        p(
            "BARAFOR crée le paiement depuis son serveur puis redirige l'utilisateur vers le checkout hébergé. Le webhook GeniusPay est vérifié par signature HMAC, horodatage et environnement. Les événements sont idempotents : seul un événement <b>payment.success</b> valide active la boutique et prolonge l'abonnement.",
        ),
        p("Sécurité des identifiants", "Subsection"),
        p(
            "Les clés API et secrets de webhook resteront exclusivement dans l'environnement serveur du KVM4. Ils ne seront ni stockés dans le navigateur, ni inscrits dans le dépôt Git, ni transmis par messagerie non sécurisée.",
        ),
        Spacer(1, 8 * mm),
        Table(
            [[p("Demande à GeniusPay", "CardTitle"), p("Accompagner BARAFOR dans la validation du dossier, fournir l'accès sandbox et confirmer la documentation contractuelle et technique nécessaire à l'activation des paiements récurrents.", "BodyX")]],
            colWidths=[45 * mm, 129 * mm],
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), MINT),
                    ("BOX", (0, 0), (-1, -1), 0.8, GREEN_2),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                    ("TOPPADDING", (0, 0), (-1, -1), 10),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
                ]
            ),
        ),
        Spacer(1, 10 * mm),
        p("Contact dossier", "Subsection"),
        p("Compte d'onboarding : codescooper@gmail.com", "BodyX"),
        p("Référence : GP-2026-04038", "BodyX"),
        p("Support GeniusPay : support@genius.ci / support@geniuspay.ci", "SmallX"),
        Spacer(1, 7 * mm),
        p(
            "Note : ce document présente le projet et ses hypothèses d'exploitation. Il ne remplace pas les pièces KYC personnelles ou juridiques demandées par GeniusPay.",
            "SmallX",
        ),
    ]

    BusinessPlanDoc(str(OUTPUT)).build(story)
    print(OUTPUT)


if __name__ == "__main__":
    build()
