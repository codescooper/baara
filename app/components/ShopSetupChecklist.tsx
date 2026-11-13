"use client";

import type { ShopPermissions, View } from "../types";

type Props = {
  productCount: number;
  saleCount: number;
  expenseCount: number;
  creditCount: number;
  seenGuides: View[];
  permissions: ShopPermissions;
  onStart: (view: View) => void;
};

export function ShopSetupChecklist({ productCount, saleCount, expenseCount, creditCount, seenGuides, permissions, onStart }: Props) {
  const discovered = (view: View) => seenGuides.includes(view);
  const tasks = [
    { view: "stock" as View, label: "Ajouter votre premier produit", help: "Nom, prix, stock, photo ou smiley", done: productCount > 0, show: permissions.manageCatalog },
    { view: "qr" as View, label: "Préparer les QR des produits", help: "Choix des produits et format d’impression", done: productCount > 0 && discovered("qr"), show: permissions.manageQr },
    { view: "caisse" as View, label: "Faire une vente d’essai", help: "Panier, paiement, reçu et stock", done: saleCount > 0, show: permissions.sell },
    { view: "depenses" as View, label: "Noter une première dépense", help: "Pour obtenir un résultat réaliste", done: expenseCount > 0, show: permissions.manageExpenses },
    { view: "credit" as View, label: "Découvrir les crédits clients", help: "Dette, échéance et versements", done: creditCount > 0 || discovered("credit"), show: permissions.manageCredits },
    { view: "equipe" as View, label: "Préparer les accès de l’équipe", help: "Profils, droits et suspension", done: discovered("equipe"), show: permissions.manageTeam },
    { view: "partage" as View, label: "Découvrir le tableau partagé", help: "Lecture seule et lien révocable", done: discovered("partage"), show: permissions.manageShare },
    { view: "outils" as View, label: "Apprendre à sauvegarder", help: "Clôture, sauvegarde et restauration", done: discovered("outils"), show: permissions.backupRestore },
  ].filter((task) => task.show);
  const completed = tasks.filter((task) => task.done).length;
  const percent = tasks.length ? Math.round((completed / tasks.length) * 100) : 100;
  return <section className="setup-checklist" aria-labelledby="setup-checklist-title">
    <div className="setup-checklist-head"><div><p className="eyebrow">PRÉPARER MA BOUTIQUE</p><h2 id="setup-checklist-title">Votre parcours pas à pas</h2><p>{completed === tasks.length ? "Votre boutique est prête pour les opérations courantes. Vous pouvez revoir chaque guide à tout moment." : "Suivez les étapes dans l’ordre. BARAFOR vous explique chaque fonction avant de commencer."}</p></div><strong>{percent}%</strong></div>
    <div className="setup-progress" aria-label={`${completed} étapes terminées sur ${tasks.length}`}><span style={{ width: `${percent}%` }} /></div>
    <div className="setup-task-list">{tasks.map((task, index) => <article key={task.view} className={task.done ? "done" : ""}><span>{task.done ? "✓" : index + 1}</span><div><b>{task.label}</b><small>{task.help}</small></div><button type="button" onClick={() => onStart(task.view)}>{task.done ? "Revoir" : "Faire maintenant"} →</button></article>)}</div>
  </section>;
}
