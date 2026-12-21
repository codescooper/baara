"use client";

import type { Section } from "../lib/navigation";
import type { View, Shop } from "../types";
import { Icon, type IconName } from "./Icon";

type Props = { view: View; setView: (v: View) => void; shop: Shop; sections: Section[] };

export function Sidebar({ view, setView, shop, sections }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">B</span>
        <div><strong>BARAFOR</strong></div>
      </div>
      <nav aria-label="Navigation principale">
        {sections.map((section) => <NavButton key={section.id} active={section.tabs.some((tab) => tab.view === view)} icon={section.icon} label={section.label} onClick={() => setView(section.tabs[0].view)} />)}
      </nav>
      <div className="shop-card">
        <span className="avatar">{shop.name.slice(0, 2).toUpperCase()}</span>
        <div><b>{shop.name}</b></div>
      </div>
    </aside>
  );
}

export function NavButton({ active, icon, label, onClick }: { active: boolean; icon: IconName; label: string; onClick: () => void }) {
  return (
    <button type="button" className={active ? "active" : ""} aria-current={active ? "page" : undefined} onClick={onClick}>
      <span><Icon name={icon} /></span>
      {label}
    </button>
  );
}

/** The screens of one menu entry, under the title. */
export function SectionTabs({ section, view, setView }: { section?: Section; view: View; setView: (v: View) => void }) {
  if (!section || section.tabs.length < 2) return null;
  return <nav className="section-tabs" aria-label={`Rubrique ${section.label}`}>
    {section.tabs.map((tab) => <button key={tab.view} type="button" aria-current={tab.view === view ? "page" : undefined} onClick={() => setView(tab.view)}>{tab.label}</button>)}
  </nav>;
}
