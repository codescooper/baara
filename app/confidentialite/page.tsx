import type { Metadata } from "next";
import { LegalPage } from "../components/LegalPage";
import { LEGAL, legal } from "../lib/legal-info";

export const metadata: Metadata = { title: "Politique de confidentialité — BARAFOR" };

export default function Confidentialite() {
  return (
    <LegalPage title="Politique de confidentialité">
      <p>Cette politique explique quelles données BARAFOR traite, pourquoi, combien de temps et comment exercer vos droits, conformément à la loi ivoirienne n° 2013-450 du 19 juin 2013 relative à la protection des données à caractère personnel.</p>
      <h2>Responsable du traitement</h2>
      <p>{legal(LEGAL.company)}, {legal(LEGAL.address)}. Contact pour vos données : {legal(LEGAL.email)}.</p>
      <p>Pour les données de ses propres clients (crédits, réparations, reçus), chaque boutique est responsable de leur traitement ; BARAFOR les traite pour son compte, uniquement pour faire fonctionner le service.</p>

      <h2>Données traitées</h2>
      <table>
        <thead><tr><th>Données</th><th>Pourquoi</th><th>Durée</th></tr></thead>
        <tbody>
          <tr><td>Compte : nom, adresse e-mail, mot de passe (enregistré sous forme chiffrée irréversible)</td><td>Vous identifier et sécuriser l’accès</td><td>Tant que le compte existe</td></tr>
          <tr><td>Boutique : produits, photos, stock, ventes, dépenses, clôtures</td><td>Fournir la caisse et la gestion</td><td>Tant que le compte existe</td></tr>
          <tr><td>Clients de la boutique : nom, téléphone, montants dus, appareils en réparation</td><td>Suivi des crédits, des réparations et des reçus</td><td>Tant que la boutique les garde</td></tr>
          <tr><td>Membres de l’équipe : nom, e-mail, rôle, actions effectuées</td><td>Droits d’accès et journal des opérations</td><td>Tant que la boutique existe</td></tr>
          <tr><td>Adresse IP et tentatives de connexion</td><td>Bloquer les essais de mot de passe</td><td>Quelques heures (compteurs de tentatives)</td></tr>
          <tr><td>Abonnement : référence et statut du paiement GeniusPay</td><td>Gérer l’abonnement</td><td>Durée légale de conservation des pièces comptables</td></tr>
          <tr><td>Sauvegardes de la base</td><td>Restaurer le service en cas d’incident</td><td>8 à 100 jours selon le type de copie</td></tr>
        </tbody>
      </table>

      <h2>Sur votre téléphone</h2>
      <p>Pour fonctionner sans réseau, l’application garde une copie de votre boutique dans la mémoire du navigateur de l’appareil. Elle utilise uniquement des cookies nécessaires : la session de connexion (30 jours) et le choix de la boutique ouverte. Aucun cookie publicitaire ni outil de mesure d’audience.</p>

      <h2>Qui y a accès</h2>
      <ul>
        <li>Vous et les membres de votre équipe, selon les droits que vous leur donnez.</li>
        <li>Les personnes à qui vous partagez un tableau en lecture seule ou un reçu (lien ou QR).</li>
        <li>L’éditeur, pour l’exploitation, le support et la sécurité du service.</li>
        <li>Nos prestataires techniques : l’hébergeur du serveur, le stockage des sauvegardes et GeniusPay pour les paiements.</li>
      </ul>
      <p>Vos données ne sont ni vendues ni utilisées pour de la publicité. Le serveur et les sauvegardes peuvent être situés hors de Côte d’Ivoire ; ces transferts se font dans le respect de la loi n° 2013-450 et des formalités auprès de l’ARTCI.</p>

      <h2>Sécurité</h2>
      <p>Connexion chiffrée (HTTPS), mots de passe chiffrés de façon irréversible, limitation des tentatives de connexion, journal signé des actions sensibles, sauvegardes quotidiennes hors du serveur.</p>

      <h2>Vos droits</h2>
      <p>Vous pouvez demander l’accès à vos données, leur rectification, leur suppression ou vous opposer à un traitement, en écrivant à {legal(LEGAL.email)}. La boutique peut aussi exporter ses données à tout moment (Outils → Sauvegarde). Nous répondons dans un délai d’un mois. Vous pouvez saisir l’ARTCI (Autorité de Régulation des Télécommunications/TIC de Côte d’Ivoire) si vous estimez que vos droits ne sont pas respectés.</p>
    </LegalPage>
  );
}
