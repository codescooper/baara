const features = [
  ["Caisse rapide", "Enregistrez les ventes et générez une preuve en quelques secondes."],
  ["Stock maîtrisé", "Suivez les quantités et repérez les produits à réapprovisionner."],
  ["Crédits clients", "Gardez une trace claire des dettes et des remboursements."],
  ["Données séparées", "Chaque commerçant dispose de son compte et de sa propre boutique."],
];

export default function Home() {
  return (
    <main className="landing">
      <nav className="landing-nav" aria-label="Navigation principale">
        <a className="landing-brand" href="#accueil"><span className="brand-mark">B</span><b>BARAFOR</b></a>
        <div><a href="#fonctionnalites">Fonctionnalités</a><a href="#tarif">Tarif</a></div>
        <div className="landing-nav-actions"><a href="/connexion">Se connecter</a><a className="landing-primary small" href="/connexion?mode=register">Créer ma boutique</a></div>
      </nav>

      <section className="landing-hero" id="accueil">
        <div className="landing-hero-copy">
          <p className="landing-kicker">LA GESTION QUI PARLE VOTRE LANGUE</p>
          <h1>Votre boutique.<br /><em>Bien gérée.</em></h1>
          <p className="landing-lead">Ventes, stock, dépenses et crédits réunis dans un outil simple, pensé pour les commerces africains.</p>
          <div className="landing-cta"><a className="landing-primary" href="/connexion?mode=register">Créer ma boutique</a><a className="landing-secondary" href="#fonctionnalites">Découvrir BARAFOR</a></div>
          <small>Accessible sur téléphone · Données sécurisées · 10 000 FCFA/mois</small>
        </div>
        <div className="landing-preview" aria-label="Aperçu du tableau de bord BARAFOR">
          <div className="preview-head"><span><i /> BARAFOR</span><small>Aujourd’hui</small></div>
          <div className="preview-total"><small>Ventes du jour</small><strong>186 500 <b>F</b></strong><span>+ 18% cette semaine</span></div>
          <div className="preview-stats"><article><small>Bénéfice</small><b>74 200 F</b></article><article><small>Ventes</small><b>32</b></article></div>
          <div className="preview-list"><b>Dernières ventes</b><span>Riz local <strong>12 500 F</strong></span><span>Huile végétale <strong>7 000 F</strong></span><span>Savon <strong>3 500 F</strong></span></div>
          <div className="preview-float">✓ Vente enregistrée</div>
        </div>
      </section>

      <section className="landing-proof"><span><b>Simple</b><small>Pas besoin d’être comptable</small></span><span><b>Accessible</b><small>Depuis votre téléphone</small></span><span><b>Fiable</b><small>Chaque opération est tracée</small></span></section>

      <section className="landing-section" id="fonctionnalites">
        <p className="landing-kicker">TOUT POUR PILOTER VOTRE ACTIVITÉ</p><h2>Moins de cahiers.<br />Plus de visibilité.</h2>
        <div className="landing-features">{features.map(([title, copy], index) => <article key={title}><span>0{index + 1}</span><h3>{title}</h3><p>{copy}</p></article>)}</div>
      </section>

      <section className="landing-pricing" id="tarif">
        <div><p className="landing-kicker">UNE OFFRE CLAIRE</p><h2>Votre boutique active pour <em>10 000 FCFA</em> par mois.</h2><p>Sans frais cachés. L’activation couvrira toutes les fonctions BARAFOR et la sauvegarde de vos données.</p></div>
        <article><small>BARAFOR BOUTIQUE</small><strong>10 000 <b>FCFA</b></strong><p>par boutique / par mois</p><ul><li>✓ Caisse et reçus</li><li>✓ Stock et dépenses</li><li>✓ Crédits clients</li><li>✓ Sauvegarde sécurisée</li></ul><a className="landing-primary" href="/connexion?mode=register">Commencer maintenant</a><small>Paiement sécurisé avec GeniusPay</small></article>
      </section>

      <section className="landing-final"><span className="brand-mark">B</span><h2>Prêt à mieux gérer votre boutique ?</h2><p>Créez votre espace BARAFOR et gardez enfin une vision claire de votre activité.</p><a className="landing-primary" href="/connexion?mode=register">Créer mon compte</a></section>
      <footer className="landing-footer"><a className="landing-brand" href="#accueil"><span className="brand-mark">B</span><b>BARAFOR</b></a><p>Votre activité, bien gérée.</p><small>© 2026 BARAFOR. Tous droits réservés.</small></footer>
    </main>
  );
}
