import type { Metadata } from "next";
import { LegalPage } from "../components/LegalPage";
import { LEGAL, legal } from "../lib/legal-info";

export const metadata: Metadata = { title: "Mentions légales — BARAFOR" };

export default function MentionsLegales() {
  return (
    <LegalPage title="Mentions légales">
      <h2>Éditeur</h2>
      <ul>
        <li>Raison sociale : {legal(LEGAL.company)}</li>
        <li>Forme juridique et capital : {legal(LEGAL.legalForm)}</li>
        <li>RCCM : {legal(LEGAL.rccm)}</li>
        <li>Compte contribuable : {legal(LEGAL.taxId)}</li>
        <li>Siège : {legal(LEGAL.address)}</li>
        <li>Contact : {legal(LEGAL.email)} · {legal(LEGAL.phone)}</li>
        <li>Directeur de la publication : {legal(LEGAL.publicationDirector)}</li>
      </ul>
      <h2>Hébergement</h2>
      <p>{legal(LEGAL.host)}. Des copies de sauvegarde chiffrées en transit sont conservées chez un second prestataire de stockage, dans une autre région.</p>
      <h2>Paiements</h2>
      <p>Les paiements d’abonnement sont traités par GeniusPay, sur sa page sécurisée. BARAFOR ne reçoit ni ne conserve les numéros de carte ou les codes de paiement.</p>
      <h2>Propriété intellectuelle</h2>
      <p>Le nom BARAFOR, son logo, ses textes et son logiciel appartiennent à l’éditeur. Les données saisies par une boutique (produits, ventes, clients, photos) restent la propriété de cette boutique.</p>
      <h2>Droit applicable</h2>
      <p>Ces mentions sont régies par le droit ivoirien, notamment la loi n° 2013-546 du 30 juillet 2013 relative aux transactions électroniques.</p>
    </LegalPage>
  );
}
