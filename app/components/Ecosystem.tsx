"use client";

import type { View } from "../types";

const ecosystemGroups = [
  {
    title: "Gérer aujourd’hui",
    note: "Le socle quotidien, disponible même sans connexion.",
    modules: [
      { name: "Barafor Caisse", icon: "▣", text: "Ventes rapides, espèces, mobile money et reçus.", state: "Disponible", tone: "green" },
      { name: "Barafor Stock", icon: "▤", text: "Catalogue, inventaire, alertes et QR produits.", state: "Disponible", tone: "orange" },
      { name: "Barafor Dépenses", icon: "↗", text: "Charges, justificatifs et bénéfice quotidien.", state: "Disponible", tone: "blue" },
      { name: "Barafor Voix", icon: "◖))", text: "Synthèse, écoute et commandes dans les langues africaines.", state: "En test", tone: "violet" },
      { name: "Barafor Traduction", icon: "文", text: "Langue africaine vers langue africaine, et vers le monde.", state: "Prototype", tone: "green" },
    ],
  },
  {
    title: "Vendre et fidéliser",
    note: "Les outils qui relient la boutique à ses clients.",
    modules: [
      { name: "Barafor Pay", icon: "●", text: "Paiements vérifiés et rapprochement automatique.", state: "Bientôt", tone: "blue" },
      { name: "Barafor Shop", icon: "⌂", text: "Catalogue public, commandes et vente à distance.", state: "Bientôt", tone: "coral" },
      { name: "Barafor Fidélité", icon: "♡", text: "Points, coupons QR et offres ciblées.", state: "Planifié", tone: "violet" },
      { name: "Barafor Crédit", icon: "↺", text: "Carnet de dettes, versements et rappels clients.", state: "Prototype", tone: "orange" },
    ],
  },
  {
    title: "Développer et connecter",
    note: "Les capacités pour passer d’une boutique à un réseau.",
    modules: [
      { name: "Barafor Pro", icon: "◆", text: "Personnel, permissions, commissions et multi-boutiques.", state: "Planifié", tone: "violet" },
      { name: "Barafor Livraison", icon: "→", text: "Préparation, tournées et preuve de remise.", state: "Planifié", tone: "coral" },
      { name: "Barafor Connect", icon: "⌁", text: "Fournisseurs, banques, télécoms et API partenaires.", state: "Plus tard", tone: "blue" },
      { name: "Barafor Insights", icon: "✦", text: "Prévisions explicables et détection d’anomalies.", state: "Plus tard", tone: "green" },
    ],
  },
];

const getRoute = (name: string): View => {
  if (name.includes("Traduction")) return "langues";
  if (name.includes("Crédit")) return "credit";
  if (name.includes("Stock")) return "stock";
  if (name.includes("Dépenses")) return "depenses";
  return "caisse";
};

export function Ecosystem({ onOpen }: { onOpen: (v: View) => void }) {
  return (
    <div className="ecosystem-page">
      <section className="ecosystem-hero">
        <div>
          <p className="eyebrow">BARAFOR, UN SEUL COMPTE</p>
          <h2>Les bons outils, au bon moment.</h2>
          <p>
            Commencez simplement avec la caisse et le stock. Activez de
            nouveaux services à mesure que votre activité grandit.
          </p>
        </div>
        <div className="ecosystem-orbit">
          <span>B</span>
          <i>Pay</i>
          <i>Stock</i>
          <i>Pro</i>
          <i>Shop</i>
        </div>
      </section>

      {ecosystemGroups.map((group, index) => (
        <section className="ecosystem-group" key={group.title}>
          <div className="group-heading">
            <span>0{index + 1}</span>
            <div>
              <h3>{group.title}</h3>
              <p>{group.note}</p>
            </div>
          </div>
          <div className="module-grid">
            {group.modules.map((module) => (
              <article key={module.name} className="module-card">
                <span className={`module-icon ${module.tone}`}>
                  {module.icon}
                </span>
                <div className="module-state">{module.state}</div>
                <h4>{module.name}</h4>
                <p>{module.text}</p>
                {module.state === "Disponible" || module.state === "Prototype" ? (
                  <button onClick={() => onOpen(getRoute(module.name))}>
                    Ouvrir →
                  </button>
                ) : (
                  <small>Inclus dans la feuille de route</small>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}

      <section className="field-network">
        <div>
          <p className="eyebrow">AU-DELÀ DE L&rsquo;APPLICATION</p>
          <h3>Un réseau pour accompagner chaque commerce.</h3>
          <p>
            Agents Barafor, kits QR, formation en langues locales, assistance
            téléphonique et partenaires agréés complètent la plateforme sur le
            terrain.
          </p>
        </div>
        <div className="network-points">
          <span>Agents terrain</span>
          <span>Kits QR</span>
          <span>Formation</span>
          <span>Partenaires</span>
        </div>
      </section>

      <section className="language-fund">
        <div className="language-mark">◖))</div>
        <div>
          <p className="eyebrow">BARAFOR LANGUES · ENGAGEMENT OUVERT</p>
          <h3>Faire entendre chaque langue africaine.</h3>
          <p>
            À terme, Barafor Voice doit comprendre et parler les langues locales
            africaines. Une part des revenus de BARAFOR financera des projets open
            source de collecte consentie, transcription, traduction et synthèse
            vocale.
          </p>
          <div className="fund-principles">
            <span>Données consenties</span>
            <span>Code ouvert</span>
            <span>Communautés rémunérées</span>
            <span>Résultats publiés</span>
          </div>
        </div>
        <strong>
          Une technologie construite avec les communautés, utile au-delà de
          BARAFOR.
        </strong>
      </section>
    </div>
  );
}
