import type { View } from "../types";

export type GuideStep = { title: string; text: string; tip?: string };
export type FeatureGuideDefinition = { icon: string; label: string; purpose: string; steps: GuideStep[] };

export const FEATURE_GUIDES: Partial<Record<View, FeatureGuideDefinition>> = {
  accueil: { icon: "⌂", label: "Accueil", purpose: "Comprendre la santé de la boutique en quelques secondes.", steps: [
    { title: "Votre journée en un coup d’œil", text: "Le chiffre d’affaires, les dépenses et les alertes de stock se mettent à jour avec vos opérations." },
    { title: "Des actions simples", text: "Les grands boutons vous conduisent directement vers la vente, le stock ou une dépense." },
    { title: "Vos chiffres restent privés", text: "Les prix d’achat et bénéfices ne sont visibles que par le propriétaire." },
  ] },
  stock: { icon: "▤", label: "Stock et produits", purpose: "Préparer les articles vendus dans la boutique.", steps: [
    { title: "Ajoutez un produit", text: "Indiquez son nom, son prix, son coût, sa quantité et son unité. Une photo ou un smiley aide à le retrouver." },
    { title: "Fixez une alerte", text: "Le seuil d’alerte signale les produits à réapprovisionner avant la rupture." },
    { title: "Corrigez sans vous perdre", text: "Utilisez +5 pour un réapprovisionnement rapide, le crayon pour modifier et × pour supprimer." },
  ] },
  qr: { icon: "▦", label: "QR produits", purpose: "Identifier, imprimer et retrouver durablement les produits.", steps: [
    { title: "Choisissez les produits", text: "Sélectionnez un produit, plusieurs produits ou toute la boutique." },
    { title: "Choisissez l’imprimante", text: "Utilisez la feuille A4 à découper ou le rouleau 40 × 30 mm selon votre matériel." },
    { title: "Gardez le même QR", text: "Le QR reste attaché au produit même si son nom ou son prix change." },
  ] },
  caisse: { icon: "▣", label: "Caisse", purpose: "Enregistrer une vente et produire un reçu fiable.", steps: [
    { title: "Ajoutez les articles", text: "Touchez un produit, recherchez-le ou scannez son QR. Ajustez ensuite les quantités." },
    { title: "Adaptez le prix si nécessaire", text: "Dans le panier, touchez Modifier pour enregistrer un prix négocié. Le prix du stock ne change pas." },
    { title: "Vérifiez le total", text: "Relisez le panier et le montant réellement vendu avant de choisir le moyen de paiement." },
    { title: "Confirmez la vente", text: "BARAFOR diminue le stock et crée un reçu avec un QR que le client peut conserver." },
  ] },
  depenses: { icon: "↗", label: "Dépenses", purpose: "Noter les sorties d’argent pour comprendre le vrai résultat.", steps: [
    { title: "Notez chaque sortie", text: "Saisissez le montant, la catégorie et un libellé facile à reconnaître." },
    { title: "Faites-le le jour même", text: "Une dépense oubliée rend le bénéfice affiché trop élevé." },
    { title: "Gardez une trace", text: "Les modifications et suppressions apparaissent dans le journal de la boutique." },
  ] },
  credit: { icon: "↺", label: "Crédits clients", purpose: "Suivre ce que les clients doivent encore payer.", steps: [
    { title: "Identifiez le client", text: "Renseignez son nom et son téléphone pour éviter les confusions." },
    { title: "Notez le montant et la date", text: "Ajoutez la somme, la raison et la date de paiement prévue." },
    { title: "Enregistrez les versements", text: "Chaque paiement réduit le reste à récupérer sans effacer l’historique." },
  ] },
  equipe: { icon: "♙", label: "Équipe et droits", purpose: "Donner à chaque personne uniquement les accès nécessaires.", steps: [
    { title: "Créez un compte séparé", text: "Ajoutez le nom, l’e-mail et le travail de la personne. Elle choisira son propre mot de passe." },
    { title: "Choisissez les bons droits", text: "Le profil prépare les écrans utiles. Les prix d’achat et bénéfices restent réservés au propriétaire." },
    { title: "Contrôlez les accès", text: "Vous pouvez suspendre une personne, ajouter un droit temporaire et consulter l’historique complet." },
  ] },
  journal: { icon: "≡", label: "Journal", purpose: "Retrouver qui a fait quoi et contrôler les montants.", steps: [
    { title: "Toutes les actions importantes", text: "Ventes, dépenses, stock, équipe et clôtures sont classés avec leur date et leur auteur." },
    { title: "Contrôlez la rentabilité", text: "Le propriétaire voit le prix d’achat, le prix de vente et le bénéfice de chaque vente." },
    { title: "Recherchez une preuve", text: "Utilisez le filtre ou la référence pour retrouver rapidement une opération." },
  ] },
  outils: { icon: "◇", label: "Clôture et sauvegarde", purpose: "Fermer la journée et protéger les données.", steps: [
    { title: "Contrôlez la journée", text: "Comparez ventes, dépenses et solde estimé avant de clôturer." },
    { title: "Créez la preuve", text: "La clôture ajoute une ligne au journal sans supprimer les opérations." },
    { title: "Téléchargez une sauvegarde", text: "Conservez régulièrement une copie hors du téléphone pour pouvoir restaurer la boutique." },
  ] },
  partage: { icon: "◉", label: "Tableau partagé", purpose: "Partager la santé de la boutique sans donner accès à sa gestion.", steps: [
    { title: "Créez un lien privé", text: "Le lien affiche les indicateurs utiles en lecture seule." },
    { title: "Choisissez une personne de confiance", text: "Le destinataire ne peut ni modifier la boutique ni voir votre mot de passe." },
    { title: "Révoquez quand vous voulez", text: "Désactivez ou remplacez le lien pour couper immédiatement l’ancien accès." },
  ] },
  aide: { icon: "?", label: "Aide et retours", purpose: "Obtenir une réponse et aider BARAFOR à s’adapter au terrain.", steps: [
    { title: "Consultez les réponses rapides", text: "Les questions courantes expliquent les ventes, le hors-ligne, les corrections et les sauvegardes." },
    { title: "Décrivez votre difficulté", text: "Écrivez avec vos propres mots ce qui bloque ou manque dans votre activité." },
    { title: "Suivez la réponse", text: "Le statut et la réponse de l’équipe BARAFOR restent visibles dans cet espace." },
  ] },
  pilotage: { icon: "◎", label: "Pilotage bêta", purpose: "Inviter les testeurs et traiter leurs retours.", steps: [
    { title: "Créez une invitation", text: "Chaque code est lié à l’e-mail du testeur et expire automatiquement." },
    { title: "Suivez les demandes", text: "Classez les retours, répondez et gardez un historique des décisions." },
    { title: "Protégez l’accès", text: "Le pilotage est réservé aux comptes administrateurs explicitement autorisés." },
  ] },
  ecosysteme: { icon: "＋", label: "Modules BARAFOR", purpose: "Comprendre ce qui est disponible et ce qui viendra ensuite.", steps: [
    { title: "Un noyau simple", text: "Caisse, stock, dépenses, reçus et équipe couvrent la gestion quotidienne." },
    { title: "Des modules selon le métier", text: "BARRA+FORT permettra d’ajouter uniquement les capacités utiles à votre activité." },
    { title: "Pas de fonctions inutiles", text: "Les modules planifiés ne sont pas présentés comme disponibles avant leur validation." },
  ] },
  langues: { icon: "◖))", label: "Langues et voix", purpose: "Découvrir l’accompagnement vocal et linguistique prévu.", steps: [
    { title: "Écouter les informations", text: "Les résumés vocaux aident les personnes qui préfèrent écouter plutôt que lire." },
    { title: "Une progression contrôlée", text: "Une langue n’est déclarée disponible qu’après des tests avec ses locuteurs." },
    { title: "Respecter les communautés", text: "La collecte de voix nécessite consentement, rémunération et règles de réutilisation claires." },
  ] },
};

export const CORE_GUIDE_VIEWS: View[] = ["accueil", "stock", "qr", "caisse", "depenses", "credit", "equipe", "journal", "outils", "partage", "aide"];
