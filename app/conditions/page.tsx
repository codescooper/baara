import type { Metadata } from "next";
import { LegalPage } from "../components/LegalPage";
import { LEGAL, legal } from "../lib/legal-info";

export const metadata: Metadata = { title: "Conditions d’utilisation — BARAFOR" };

export default function Conditions() {
  return (
    <LegalPage title="Conditions générales d’utilisation">
      <h2>1. Objet</h2>
      <p>BARAFOR est un service en ligne de gestion de boutique (caisse, stock, dépenses, crédits, reçus, équipe) édité par {legal(LEGAL.company)}. Créer un compte vaut acceptation de ces conditions.</p>
      <h2>2. Compte</h2>
      <p>Vous fournissez des informations exactes et gardez votre mot de passe secret. Vous êtes responsable des actions faites avec votre compte et des droits que vous donnez aux membres de votre équipe. Prévenez-nous sans délai en cas d’accès non autorisé.</p>
      <h2>3. Abonnement</h2>
      <p>L’offre BARAFOR Boutique est payante au mois, au prix affiché sur la page Abonnement au moment du paiement. Le paiement est traité par GeniusPay. Sans renouvellement, l’accès à la boutique peut être suspendu ; vos données restent conservées et exportables.</p>
      <h2>4. Vos données</h2>
      <p>Les données de votre boutique vous appartiennent. Vous garantissez avoir le droit d’enregistrer les données de vos clients (nom, téléphone, montants dus) et de les informer de ce traitement. Le traitement des données est décrit dans la politique de confidentialité.</p>
      <h2>5. Usage acceptable</h2>
      <p>Il est interdit d’utiliser BARAFOR pour une activité illégale, de tenter d’accéder aux données d’une autre boutique, de perturber le service ou de contourner ses protections.</p>
      <h2>6. Disponibilité et responsabilité</h2>
      <p>Nous faisons le nécessaire pour que le service soit disponible et que vos données soient sauvegardées chaque jour, sans pouvoir garantir une disponibilité sans interruption. Les montants calculés (soldes, bénéfices, clôtures) dépendent des saisies : vérifiez-les avant toute déclaration fiscale ou comptable. Notre responsabilité est limitée aux sommes payées pour l’abonnement des douze derniers mois, sauf faute lourde.</p>
      <h2>7. Résiliation</h2>
      <p>Vous pouvez arrêter d’utiliser le service et demander la suppression de votre compte à {legal(LEGAL.email)}. Nous pouvons suspendre un compte en cas de manquement grave à ces conditions, après vous en avoir informé sauf urgence.</p>
      <h2>8. Modifications</h2>
      <p>Ces conditions peuvent évoluer. Les changements importants sont annoncés dans l’application au moins 15 jours avant leur entrée en vigueur.</p>
      <h2>9. Droit applicable</h2>
      <p>Ces conditions sont régies par le droit ivoirien. À défaut d’accord amiable, tout litige relève des juridictions d’Abidjan.</p>
    </LegalPage>
  );
}
