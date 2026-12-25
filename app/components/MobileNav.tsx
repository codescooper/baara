"use client";

import { useState } from "react";
import { NavButton } from "./Sidebar";
import { Icon } from "./Icon";
import type { Section } from "../lib/navigation";
import type { View } from "../types";

type Props = { view: View; setView: (v: View) => void; sections: Section[] };

export function MobileNav({ view, setView, sections }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const openView = (next: View) => {
    setView(next);
    setMenuOpen(false);
  };
  const find = (id: string) => sections.find((section) => section.id === id);
  // Four places around « Vendre »: the workshop comes before the money screens when there is one.
  const shortcuts = [find("accueil"), find("stock"), find("atelier") ?? find("argent")].filter((section) => section !== undefined);
  const button = (section: Section) => <NavButton key={section.id} active={section.tabs.some((tab) => tab.view === view)} icon={section.icon} label={section.label} onClick={() => openView(section.tabs[0].view)} />;
  return (
    <>
    <nav className="mobile-nav" aria-label="Navigation mobile">
      {shortcuts.slice(0, 2).map(button)}
      {find("caisse") && <button type="button" className="scan-fab" aria-label="Ouvrir la caisse" onClick={() => openView("caisse")}>＋<span>Vendre</span></button>}
      {shortcuts.slice(2).map(button)}
      <button className={menuOpen ? "active" : ""} type="button" aria-expanded={menuOpen} aria-controls="mobile-full-menu" onClick={() => setMenuOpen(true)}><span><Icon name="more" /></span>Menu</button>
    </nav>
    {menuOpen && <div className="mobile-menu-backdrop" onClick={() => setMenuOpen(false)}>
      <section id="mobile-full-menu" className="mobile-menu-sheet" role="dialog" aria-modal="true" aria-labelledby="mobile-menu-title" onClick={(event) => event.stopPropagation()}>
        <div className="mobile-menu-title"><h2 id="mobile-menu-title">Menu</h2><button type="button" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)}>×</button></div>
        {sections.map((section) => <div key={section.id} className="menu-group">
          <span className="menu-group-icon"><Icon name={section.icon} /></span>
          <div>{section.tabs.length > 1 && <b>{section.label}</b>}<p>{section.tabs.map((tab) => <button key={tab.view} type="button" aria-current={tab.view === view ? "page" : undefined} onClick={() => openView(tab.view)}>{tab.label}</button>)}</p></div>
        </div>)}
      </section>
    </div>}
    </>
  );
}
