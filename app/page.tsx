"use client";

import { useEffect, useMemo, useState } from "react";

type View = "accueil" | "caisse" | "stock" | "depenses" | "credit" | "journal" | "outils" | "aide" | "pilotage" | "ecosysteme" | "langues";
type Product = { id: number; name: string; emoji: string; price: number; cost: number; stock: number; min: number; unit: string };
type Cart = Record<number, number>;
type Expense = { id: number; label: string; category: string; amount: number };
type Credit = { id: number; customer: string; phone: string; amount: number; paid: number; due: string; reason: string };
type Receipt = { id: string; items: { name: string; qty: number; price: number }[]; total: number; method: string; date: string; cancelled?:boolean };
type Shop = { name:string; country:string; currency:string; language:string; activity:string };
type JournalEvent = { id:number; event_type:"sale"|"expense"|"credit"|"payment"|"cancellation"|"closure"|"restore"; label:string; amount:number; reference:string; created_at:string };

const money = (value: number) => `${new Intl.NumberFormat("fr-FR").format(value)} F`;

export default function Home() {
  const [view, setView] = useState<View>("accueil");
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<Cart>({});
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [credits, setCredits] = useState<Credit[]>([]);
  const [sales, setSales] = useState<Receipt[]>([]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [online, setOnline] = useState(true);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [syncReady, setSyncReady] = useState(false);
  const [syncState, setSyncState] = useState<"local"|"syncing"|"synced"|"error">("local");
  const [identity, setIdentity] = useState("");
  const [identityKey, setIdentityKey] = useState("");
  const [shop, setShop] = useState<Shop|null>(null);
  const [journalVersion, setJournalVersion] = useState(0);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    fetch("/api/sync").then(async response => {
      if (!response.ok) throw new Error("sync unavailable");
      const cloud = await response.json();
      setIdentity(cloud.user?.name || cloud.user?.email || "Compte Baara");
      setIdentityKey(cloud.user?.email || "compte");
      if (cloud.snapshot) {
        setShop(cloud.snapshot.shop || null);
        setProducts(cloud.snapshot.products || []);
        setExpenses(cloud.snapshot.expenses || []);
        setSales(cloud.snapshot.sales || []);
        setCredits(cloud.snapshot.credits || []);
      } else { const cached=localStorage.getItem(`baara-data:${cloud.user?.email}`); if(cached){const data=JSON.parse(cached);setShop(data.shop||null);setProducts(data.products||[]);setExpenses(data.expenses||[]);setSales(data.sales||[]);setCredits(data.credits||[]);} }
      setSyncState("synced");
    }).catch(() => setSyncState("local")).finally(() => setSyncReady(true));
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  useEffect(() => {
    if(identityKey) localStorage.setItem(`baara-data:${identityKey}`, JSON.stringify({ shop, products, expenses, sales, credits }));
    if (!syncReady || !navigator.onLine) return;
    const timer = window.setTimeout(() => {
      setSyncState("syncing");
      fetch("/api/sync", { method:"PUT", headers:{"content-type":"application/json"}, body:JSON.stringify({ shop, products, expenses, sales, credits }) })
        .then(response => { if (!response.ok) throw new Error("sync failed"); setSyncState("synced"); })
        .catch(() => setSyncState("error"));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [shop, products, expenses, sales, credits, syncReady, identityKey]);

  const cartItems = products.filter(p => cart[p.id]).map(p => ({ ...p, qty: cart[p.id] }));
  const total = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const todaySales = sales.filter(sale=>!sale.cancelled).reduce((sum, sale) => sum + sale.total, 0);
  const todayExpenses = expenses.reduce((sum, item) => sum + item.amount, 0);
  const profit = Math.max(0, Math.round(todaySales * .28 - todayExpenses));
  const lowStock = products.filter(p => p.stock <= p.min);

  const addToCart = (id: number) => {
    const product = products.find(p => p.id === id)!;
    setCart(current => ({ ...current, [id]: Math.min((current[id] || 0) + 1, product.stock) }));
    setNotice(`${product.name} ajouté`);
    setTimeout(() => setNotice(""), 1300);
  };
  const recordEvent = (eventType:JournalEvent["event_type"],label:string,amount:number,metadata:object={}) => fetch("/api/events",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({eventType,label,amount,metadata})}).then(r=>{if(!r.ok)throw new Error();setJournalVersion(v=>v+1)}).catch(()=>{setNotice("Preuve à synchroniser");setTimeout(()=>setNotice(""),1800)});

  const checkout = (method: string) => {
    if (!cartItems.length) return;
    const next: Receipt = {
      id: `BA-${Date.now().toString(36).toUpperCase()}`,
      items: cartItems.map(i => ({ name: i.name, qty: i.qty, price: i.price })),
      total, method, date: new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" }).format(new Date()),
    };
    setProducts(list => list.map(p => cart[p.id] ? { ...p, stock: p.stock - cart[p.id] } : p));
    setSales(list => [next, ...list]);
    setCart({});
    setReceipt(next);
    recordEvent("sale",`Vente ${next.id}`,next.total,{method,items:next.items});
  };

  const cancelSale=(sale:Receipt)=>{if(sale.cancelled)return;setSales(list=>list.map(item=>item.id===sale.id?{...item,cancelled:true}:item));setProducts(list=>list.map(product=>{const sold=sale.items.find(item=>item.name===product.name);return sold?{...product,stock:product.stock+sold.qty}:product}));recordEvent("cancellation",`Annulation ${sale.id}`,-sale.total,{saleId:sale.id});setNotice("Vente annulée et stock rétabli");setTimeout(()=>setNotice(""),1800)};
  const restoreBackup=(data:{shop?:Shop;products?:Product[];expenses?:Expense[];sales?:Receipt[];credits?:Credit[]})=>{if(!data.shop||!Array.isArray(data.products)||!Array.isArray(data.sales))throw new Error("Sauvegarde invalide");setShop(data.shop);setProducts(data.products);setExpenses(data.expenses||[]);setSales(data.sales);setCredits(data.credits||[]);recordEvent("restore","Restauration d’une sauvegarde",0,{items:data.products.length});setNotice("Sauvegarde restaurée");setTimeout(()=>setNotice(""),1800)};

  const speakSummary = () => {
    const text = `Aujourd’hui, vous avez vendu ${todaySales} francs. Vos dépenses sont de ${todayExpenses} francs. Votre bénéfice estimé est de ${profit} francs.`;
    if ("speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    setNotice("Résumé vocal lancé");
    setTimeout(() => setNotice(""), 1800);
  };

  const title = useMemo(() => ({ accueil: `Bonjour${shop ? ` · ${shop.name}` : ""}`, caisse: "Nouvelle vente", stock: "Mon stock", depenses: "Mes dépenses", credit: "Crédits clients", journal:"Journal des preuves", outils:"Clôture et sauvegarde", aide:"Aide et confiance", pilotage:"Pilotage du lancement", ecosysteme: "Tout l’écosystème Baara", langues: "Baara Langues" }[view]), [view,shop]);

  if(!syncReady) return <main className="onboarding-shell"><div className="onboarding-card"><span className="brand-mark">B</span><h1>Préparation de votre espace Baara…</h1></div></main>;
  if(!shop) return <Onboarding identity={identity} onComplete={setShop} />;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">B</span><div><strong>BAARA</strong><small>Votre activité, bien gérée.</small></div></div>
        <nav aria-label="Navigation principale">
          <NavButton active={view === "accueil"} icon="⌂" label="Accueil" onClick={() => setView("accueil")} />
          <NavButton active={view === "caisse"} icon="▣" label="Caisse" onClick={() => setView("caisse")} />
          <NavButton active={view === "stock"} icon="▤" label="Stock" onClick={() => setView("stock")} />
          <NavButton active={view === "depenses"} icon="↗" label="Dépenses" onClick={() => setView("depenses")} />
          <NavButton active={view === "credit"} icon="↺" label="Crédit" onClick={() => setView("credit")} />
          <NavButton active={view === "journal"} icon="≡" label="Journal" onClick={() => setView("journal")} />
          <NavButton active={view === "outils"} icon="◇" label="Outils" onClick={() => setView("outils")} />
          <NavButton active={view === "aide"} icon="?" label="Aide" onClick={() => setView("aide")} />
          {identityKey.toLowerCase()==="codescooper@gmail.com"&&<NavButton active={view === "pilotage"} icon="◎" label="Pilotage" onClick={() => setView("pilotage")} />}
          <NavButton active={view === "ecosysteme"} icon="✦" label="Écosystème" onClick={() => setView("ecosysteme")} />
        </nav>
        <div className="shop-card"><span className="avatar">{shop.name.slice(0,2).toUpperCase()}</span><div><b>{shop.name}</b><small>{shop.activity} · {shop.currency}</small></div><span>⌄</span></div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div><p className="eyebrow">{new Intl.DateTimeFormat("fr-FR",{dateStyle:"full"}).format(new Date())}</p><h1>{title}</h1></div>
          <div className="top-actions"><div className="identity-chip"><b>{identity || "Baara ID"}</b><small>{syncState === "syncing" ? "Synchronisation…" : syncState === "synced" ? "Données sécurisées" : syncState === "error" ? "À resynchroniser" : "Mode appareil"}</small></div><span className={`network ${online ? "is-online" : ""}`}>● {online ? "En ligne" : "Hors connexion"}</span><button className="icon-button" aria-label="Notifications">♢<i>{lowStock.length}</i></button></div>
        </header>

        {view === "accueil" && <Dashboard sales={todaySales} expenses={todayExpenses} profit={profit} low={lowStock} onView={setView} onSpeak={speakSummary} />}
        {view === "caisse" && <Cashier products={products} cart={cart} total={total} onAdd={addToCart} onChange={(id, qty) => setCart(c => ({ ...c, [id]: Math.max(0, qty) }))} onCheckout={checkout} />}
        {view === "stock" && <Stock products={products} setProducts={setProducts} />}
        {view === "depenses" && <Expenses items={expenses} onAdd={() => setExpenseOpen(true)} />}
        {view === "credit" && <Credits items={credits} setItems={setCredits} onEvent={recordEvent} />}
        {view === "journal" && <Journal refreshKey={journalVersion} />}
        {view === "outils" && <PilotTools shop={shop} products={products} expenses={expenses} sales={sales} credits={credits} onRestore={restoreBackup} onCancel={cancelSale} onCloseDay={()=>{recordEvent("closure","Clôture de journée",todaySales,{expenses:todayExpenses,profit});setNotice("Journée clôturée · preuve créée");setTimeout(()=>setNotice(""),1800)}} />}
        {view === "aide" && <HelpCenter />}
        {view === "pilotage" && <PilotDashboard />}
        {view === "ecosysteme" && <Ecosystem onOpen={setView} />}
        {view === "langues" && <Languages />}
      </section>

      <nav className="mobile-nav" aria-label="Navigation mobile">
        <NavButton active={view === "accueil"} icon="⌂" label="Accueil" onClick={() => setView("accueil")} />
        <NavButton active={view === "caisse"} icon="▣" label="Caisse" onClick={() => setView("caisse")} />
        <button className="scan-fab" onClick={() => { setView("caisse"); setNotice("Scanner prêt"); }}>⌗<span>Scanner</span></button>
        <NavButton active={view === "stock"} icon="▤" label="Stock" onClick={() => setView("stock")} />
        <NavButton active={view === "depenses"} icon="↗" label="Dépenses" onClick={() => setView("depenses")} />
      </nav>

      {expenseOpen && <ExpenseModal onClose={() => setExpenseOpen(false)} onSave={item => { setExpenses(list => [{ ...item, id: Date.now() }, ...list]);recordEvent("expense",item.label,item.amount,{category:item.category});setExpenseOpen(false); }} />}
      {receipt && <ReceiptModal receipt={receipt} shop={shop} onClose={() => setReceipt(null)} />}
      {notice && <div className="toast" role="status">✓ {notice}</div>}
    </main>
  );
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: string; label: string; onClick: () => void }) {
  return <button className={active ? "active" : ""} onClick={onClick}><span>{icon}</span>{label}</button>;
}

function Onboarding({identity,onComplete}:{identity:string;onComplete:(shop:Shop)=>void}){
  const [name,setName]=useState("");const [country,setCountry]=useState("Côte d’Ivoire");const [currency,setCurrency]=useState("FCFA");const [language,setLanguage]=useState("Français");const [activity,setActivity]=useState("Commerce");
  return <main className="onboarding-shell"><form className="onboarding-card" onSubmit={e=>{e.preventDefault();onComplete({name,country,currency,language,activity})}}><div className="brand"><span className="brand-mark">B</span><div><strong>BAARA</strong><small>Votre activité, bien gérée.</small></div></div><p className="eyebrow">BIENVENUE {identity?.toUpperCase()}</p><h1>Configurons votre boutique</h1><p>Quelques informations suffisent. Votre espace sera vide et prêt pour vos vraies données.</p><label>Nom de la boutique<input autoFocus required value={name} onChange={e=>setName(e.target.value)} placeholder="Ex. Boutique Aminata" /></label><div className="form-row"><label>Pays<select value={country} onChange={e=>setCountry(e.target.value)}><option>Côte d’Ivoire</option><option>Mali</option><option>Sénégal</option><option>Burkina Faso</option><option>Guinée</option><option>Bénin</option><option>Togo</option></select></label><label>Devise<select value={currency} onChange={e=>setCurrency(e.target.value)}><option>FCFA</option><option>GNF</option><option>GHS</option><option>NGN</option></select></label></div><div className="form-row"><label>Activité<select value={activity} onChange={e=>setActivity(e.target.value)}><option>Commerce</option><option>Restauration</option><option>Services</option><option>Artisanat</option></select></label><label>Langue<select value={language} onChange={e=>setLanguage(e.target.value)}><option>Français</option><option>Bambara</option><option>Dioula</option><option>Wolof</option><option>Anglais</option></select></label></div><button className="confirm" type="submit">Créer mon espace sécurisé →</button><small className="privacy-note">Vos données sont séparées de celles des autres boutiques et liées à votre compte Baara.</small></form></main>
}

function PilotTools({shop,products,expenses,sales,credits,onRestore,onCancel,onCloseDay}:{shop:Shop;products:Product[];expenses:Expense[];sales:Receipt[];credits:Credit[];onRestore:(data:{shop?:Shop;products?:Product[];expenses?:Expense[];sales?:Receipt[];credits?:Credit[]})=>void;onCancel:(sale:Receipt)=>void;onCloseDay:()=>void}){
  const[error,setError]=useState("");const activeSales=sales.filter(s=>!s.cancelled);const revenue=activeSales.reduce((sum,s)=>sum+s.total,0);const spent=expenses.reduce((sum,e)=>sum+e.amount,0);
  const download=()=>{const payload={format:"baara-backup",version:1,exportedAt:new Date().toISOString(),shop,products,expenses,sales,credits};const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=`baara-${shop.name.toLowerCase().replace(/[^a-z0-9]+/g,"-")}-${new Date().toISOString().slice(0,10)}.json`;link.click();URL.revokeObjectURL(url)};
  const importFile=(file?:File)=>{if(!file)return;setError("");file.text().then(text=>{const data=JSON.parse(text);if(data.format!=="baara-backup")throw new Error();onRestore(data)}).catch(()=>setError("Ce fichier n’est pas une sauvegarde Baara valide."))};
  return <div className="tools-grid"><section className="closing-card"><p className="eyebrow">AUJOURD’HUI</p><h2>Clôture de journée</h2><div className="closing-stats"><span><small>Ventes nettes</small><strong>{money(revenue)}</strong></span><span><small>Dépenses</small><strong>{money(spent)}</strong></span><span><small>Solde estimé</small><strong>{money(revenue-spent)}</strong></span></div><button className="confirm" onClick={onCloseDay}>Clôturer et créer la preuve</button><small>La clôture est ajoutée au journal et ne supprime aucune opération.</small></section><section className="panel backup-card"><p className="eyebrow">PROTECTION DES DONNÉES</p><h2>Sauvegarde complète</h2><p>Conservez une copie portable de votre boutique, catalogue, ventes, dépenses et crédits.</p><button className="solid-button" onClick={download}>↓ Télécharger ma sauvegarde</button><label className="restore-button">Restaurer un fichier<input type="file" accept="application/json,.json" onChange={e=>importFile(e.target.files?.[0])} /></label>{error&&<p className="restore-error">{error}</p>}</section><section className="panel sales-history"><div className="section-title"><div><p className="eyebrow">CORRECTIONS TRAÇABLES</p><h2>Dernières ventes</h2></div></div>{sales.slice(0,20).map(sale=><article key={sale.id} className={sale.cancelled?"is-cancelled":""}><div><b>{sale.id}</b><small>{sale.date} · {sale.method}</small></div><strong>{money(sale.total)}</strong>{sale.cancelled?<span>Annulée</span>:<button onClick={()=>onCancel(sale)}>Annuler</button>}</article>)}{!sales.length&&<div className="journal-empty">Aucune vente enregistrée.</div>}</section></div>
}

function Journal({refreshKey}:{refreshKey:number}){const[events,setEvents]=useState<JournalEvent[]>([]);const[query,setQuery]=useState("");const[loading,setLoading]=useState(true);useEffect(()=>{const timer=window.setTimeout(()=>{setLoading(true);fetch(`/api/events?q=${encodeURIComponent(query)}`).then(r=>r.ok?r.json():Promise.reject()).then(data=>setEvents(data.events||[])).catch(()=>setEvents([])).finally(()=>setLoading(false))},180);return()=>clearTimeout(timer)},[query,refreshKey]);const names:Record<JournalEvent["event_type"],string>={sale:"Vente",expense:"Dépense",credit:"Crédit",payment:"Versement",cancellation:"Annulation",closure:"Clôture",restore:"Restauration"};return <section className="panel journal-panel"><div className="section-title"><div><p className="eyebrow">REGISTRE SÉCURISÉ</p><h2>{events.length} preuve{events.length>1?"s":""}</h2></div><span className="trust-note">✓ Historique non modifiable</span></div><label className="journal-search"><span>⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Rechercher une opération ou une référence…" /></label><div className="journal-list">{loading?<div className="journal-empty">Chargement…</div>:events.map(event=><article key={event.id}><span className={`journal-kind ${event.event_type}`}>{names[event.event_type]}</span><div><b>{event.label}</b><small>{new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeStyle:"short"}).format(new Date(`${event.created_at}Z`))}</small></div><strong>{money(event.amount)}</strong><code>{event.reference}</code></article>)}{!loading&&!events.length&&<div className="journal-empty">{query?"Aucune preuve trouvée.":"Votre prochaine opération apparaîtra ici."}</div>}</div></section>}

function Dashboard({ sales, expenses, profit, low, onView, onSpeak }: { sales: number; expenses: number; profit: number; low: Product[]; onView: (v: View) => void; onSpeak: () => void }) {
  return <div className="page-grid">
    <section className="hero-card">
      <div><span className="pill">AUJOURD’HUI</span><p>Chiffre d’affaires</p><strong>{money(sales)}</strong><small><b>↑ 12%</b> par rapport à hier</small></div>
      <button className="listen" onClick={onSpeak}><span>◖))</span><div><b>Écouter mon résumé</b><small>Ventes, dépenses et bénéfice</small></div></button>
    </section>
    <section className="quick-actions">
      <button className="primary-action" onClick={() => onView("caisse")}><span>⌗</span><div><b>Faire une vente</b><small>Scanner ou choisir un produit</small></div><em>→</em></button>
      <button onClick={() => onView("stock")}><span>＋</span><div><b>Ajouter un produit</b><small>Photo, prix et quantité</small></div><em>→</em></button>
      <button onClick={() => onView("depenses")}><span>↗</span><div><b>Noter une dépense</b><small>Montant et catégorie</small></div><em>→</em></button>
    </section>
    <section className="stats-row">
      <article><span className="stat-icon mint">↗</span><div><small>Bénéfice estimé</small><strong>{money(profit)}</strong><p className="positive">↑ 8% cette semaine</p></div></article>
      <article><span className="stat-icon cream">↙</span><div><small>Dépenses</small><strong>{money(expenses)}</strong><p>3 opérations aujourd’hui</p></div></article>
      <article><span className="stat-icon blue">▣</span><div><small>Ventes</small><strong>47</strong><p>Panier moyen : 2 649 F</p></div></article>
    </section>
    <section className="panel stock-alerts"><div className="section-title"><div><p className="eyebrow">À SURVEILLER</p><h2>Stock bientôt épuisé</h2></div><button className="text-button" onClick={() => onView("stock")}>Voir le stock →</button></div>
      <div className="alert-list">{low.map(p => <article key={p.id}><span className="product-emoji">{p.emoji}</span><div><b>{p.name}</b><small>{p.stock} {p.unit}{p.stock > 1 ? "s" : ""} restant{p.stock > 1 ? "s" : ""}</small></div><span className={p.stock <= 2 ? "danger badge" : "warning badge"}>{p.stock <= 2 ? "Critique" : "Faible"}</span></article>)}</div>
    </section>
    <section className="panel insight"><span>✦</span><div><p className="eyebrow">CONSEIL BAARA</p><h3>L’huile pourrait être épuisée avant vendredi.</h3><p>Vous en vendez environ 2 par jour. Pensez à commander au moins 10 litres.</p><button onClick={() => onView("stock")}>Préparer le stock</button></div></section>
  </div>;
}

function Cashier({ products, cart, total, onAdd, onChange, onCheckout }: { products: Product[]; cart: Cart; total: number; onAdd: (id: number) => void; onChange: (id: number, q: number) => void; onCheckout: (m: string) => void }) {
  const [method, setMethod] = useState("Espèces");
  const [query, setQuery] = useState("");
  const normalized = query.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const filtered = products.filter(p => p.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(normalized));
  return <div className="cashier-layout"><section><div className="search-row"><label><span>⌕</span><input aria-label="Rechercher un produit" placeholder="Rechercher un produit…" value={query} onChange={e => setQuery(e.target.value)} /><small>{filtered.length} résultat{filtered.length > 1 ? "s" : ""}</small></label><button className="scan-button">⌗ Scanner un QR</button></div><div className="product-grid">{filtered.map(p => <button key={p.id} className="product-card" onClick={() => onAdd(p.id)} disabled={!p.stock}><span>{p.emoji}</span><b>{p.name}</b><small>{p.stock} en stock</small><strong>{money(p.price)}</strong><i>＋</i></button>)}{!filtered.length && <div className="no-results"><span>⌕</span><b>Aucun produit trouvé</b><p>Vérifiez le nom ou ajoutez ce produit au catalogue.</p><button onClick={() => setQuery("")}>Effacer la recherche</button></div>}</div></section>
    <aside className="cart-panel"><div className="section-title"><h2>Panier</h2><span>{Object.values(cart).reduce((a,b) => a+b,0)} article(s)</span></div><div className="cart-items">{products.filter(p => cart[p.id]).map(p => <article key={p.id}><span>{p.emoji}</span><div><b>{p.name}</b><small>{money(p.price)}</small></div><div className="stepper"><button onClick={() => onChange(p.id, cart[p.id]-1)}>−</button><b>{cart[p.id]}</b><button onClick={() => onChange(p.id, cart[p.id]+1)}>＋</button></div></article>)}{!total && <div className="empty"><span>🧺</span><b>Le panier est vide</b><p>Touchez un produit pour l’ajouter.</p></div>}</div><div className="cart-footer"><div className="total"><span>Total</span><strong>{money(total)}</strong></div><div className="payment"><button className={method === "Espèces" ? "active" : ""} onClick={() => setMethod("Espèces")}>💵 Espèces</button><button className={method === "Mobile money" ? "active" : ""} onClick={() => setMethod("Mobile money")}>📱 Mobile</button></div><button className="confirm" disabled={!total} onClick={() => onCheckout(method)}>Confirmer la vente <span>→</span></button></div></aside></div>;
}

function Stock({ products, setProducts }: { products: Product[]; setProducts: React.Dispatch<React.SetStateAction<Product[]>> }) {
  const [adding, setAdding] = useState(false);
  const exportData = () => { const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), products }, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "baara-sauvegarde.json"; a.click(); URL.revokeObjectURL(url); };
  return <><section className="panel table-panel"><div className="section-title"><div><p className="eyebrow">{products.length} PRODUITS</p><h2>Inventaire de la boutique</h2></div><div className="header-buttons"><button className="outline-button" onClick={exportData}>↓ Sauvegarder</button><button className="solid-button" onClick={() => setAdding(true)}>＋ Ajouter un produit</button></div></div><div className="stock-table">{products.map(p => <article key={p.id}><span className="product-emoji">{p.emoji}</span><div className="product-name"><b>{p.name}</b><small>{money(p.price)} / {p.unit}</small></div><span className={p.stock <= p.min ? "warning badge" : "success badge"}>{p.stock <= p.min ? "Stock faible" : "En stock"}</span><strong>{p.stock} {p.unit}</strong><button aria-label={`Ajouter du stock pour ${p.name}`} onClick={() => setProducts(list => list.map(x => x.id === p.id ? { ...x, stock: x.stock + 5 } : x))}>＋5</button></article>)}</div></section>{adding && <ProductModal onClose={() => setAdding(false)} onSave={p => { setProducts(list => [...list, { ...p, id: Date.now() }]); setAdding(false); }} />}</>;
}

function ProductModal({ onClose, onSave }: { onClose: () => void; onSave: (p: Omit<Product,"id">) => void }) {
  const [name,setName]=useState(""); const [price,setPrice]=useState(""); const [cost,setCost]=useState(""); const [stock,setStock]=useState(""); const [unit,setUnit]=useState("pièce"); const [emoji,setEmoji]=useState("📦");
  return <div className="modal-backdrop" onMouseDown={onClose}><form className="modal" onMouseDown={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();onSave({name,emoji,price:Number(price),cost:Number(cost)||0,stock:Number(stock),min:Math.max(1,Math.ceil(Number(stock)*.2)),unit});}}><button type="button" className="close" onClick={onClose}>×</button><p className="eyebrow">CATALOGUE</p><h2>Ajouter un produit</h2><div className="form-row"><label>Icône<input value={emoji} maxLength={3} onChange={e=>setEmoji(e.target.value)} /></label><label>Nom<input autoFocus required value={name} onChange={e=>setName(e.target.value)} placeholder="Ex. Farine" /></label></div><div className="form-row"><label>Prix de vente<input required type="number" min="1" value={price} onChange={e=>setPrice(e.target.value)} /></label><label>Prix d’achat<input type="number" min="0" value={cost} onChange={e=>setCost(e.target.value)} /></label></div><div className="form-row"><label>Quantité<input required type="number" min="0" value={stock} onChange={e=>setStock(e.target.value)} /></label><label>Unité<select value={unit} onChange={e=>setUnit(e.target.value)}><option>pièce</option><option>kg</option><option>litre</option><option>carton</option><option>sac</option></select></label></div><button className="confirm" type="submit">Créer le produit et son QR</button></form></div>;
}

function Expenses({ items, onAdd }: { items: Expense[]; onAdd: () => void }) {
  return <section className="panel table-panel"><div className="section-title"><div><p className="eyebrow">AUJOURD’HUI</p><h2>{money(items.reduce((s,x) => s+x.amount, 0))} dépensés</h2></div><button className="solid-button" onClick={onAdd}>＋ Nouvelle dépense</button></div><div className="expense-list">{items.map(item => <article key={item.id}><span className="stat-icon cream">↗</span><div><b>{item.label}</b><small>{item.category} · Aujourd’hui</small></div><strong>− {money(item.amount)}</strong></article>)}</div></section>;
}

function Credits({ items, setItems, onEvent }: { items: Credit[]; setItems: React.Dispatch<React.SetStateAction<Credit[]>>; onEvent:(type:JournalEvent["event_type"],label:string,amount:number,metadata?:object)=>void }) {
  const [adding,setAdding]=useState(false); const [payment,setPayment]=useState<Credit|null>(null);
  const outstanding=items.reduce((sum,x)=>sum+Math.max(0,x.amount-x.paid),0);
  return <><section className="credit-summary"><div><p className="eyebrow">À RÉCUPÉRER</p><strong>{money(outstanding)}</strong><small>{items.filter(x=>x.paid<x.amount).length} clients ont un solde ouvert</small></div><button onClick={()=>setAdding(true)}>＋ Accorder un crédit</button></section><section className="panel table-panel"><div className="section-title"><div><p className="eyebrow">CARNET NUMÉRIQUE</p><h2>Crédits en cours</h2></div><span className="trust-note">✓ Chaque opération produit une preuve</span></div><div className="credit-list">{items.map(item=>{const balance=Math.max(0,item.amount-item.paid);const progress=Math.min(100,item.paid/item.amount*100);return <article key={item.id}><span className="credit-avatar">{item.customer.split(" ").map(x=>x[0]).join("").slice(0,2)}</span><div className="credit-person"><b>{item.customer}</b><small>{item.reason} · Échéance : {item.due}</small><div className="progress"><i style={{width:`${progress}%`}} /></div></div><div className="credit-amount"><small>Reste à payer</small><strong>{money(balance)}</strong><span>{money(item.paid)} versés</span></div>{balance>0?<button onClick={()=>setPayment(item)}>＋ Versement</button>:<span className="paid-badge">Soldé</span>}</article>})}</div></section>{adding&&<CreditModal onClose={()=>setAdding(false)} onSave={credit=>{setItems(list=>[{...credit,id:Date.now(),paid:0},...list]);onEvent("credit",`Crédit accordé à ${credit.customer}`,credit.amount,{due:credit.due});setAdding(false)}} />}{payment&&<PaymentModal credit={payment} onClose={()=>setPayment(null)} onSave={amount=>{setItems(list=>list.map(x=>x.id===payment.id?{...x,paid:Math.min(x.amount,x.paid+amount)}:x));onEvent("payment",`Versement de ${payment.customer}`,amount,{creditId:payment.id});setPayment(null)}} />}</>;
}

function CreditModal({onClose,onSave}:{onClose:()=>void;onSave:(x:Omit<Credit,"id"|"paid">)=>void}){
  const [customer,setCustomer]=useState("");const [phone,setPhone]=useState("");const [amount,setAmount]=useState("");const [due,setDue]=useState("");const [reason,setReason]=useState("");
  return <div className="modal-backdrop" onMouseDown={onClose}><form className="modal" onMouseDown={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();onSave({customer,phone,amount:Number(amount),due,reason})}}><button type="button" className="close" onClick={onClose}>×</button><p className="eyebrow">NOUVEAU CRÉDIT</p><h2>Qui vous doit de l’argent ?</h2><label>Nom du client<input autoFocus required value={customer} onChange={e=>setCustomer(e.target.value)} /></label><label>Téléphone<input required value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+225…" /></label><div className="form-row"><label>Montant<input required type="number" min="1" value={amount} onChange={e=>setAmount(e.target.value)} /></label><label>Échéance<input required value={due} onChange={e=>setDue(e.target.value)} placeholder="15 août" /></label></div><label>Motif<input required value={reason} onChange={e=>setReason(e.target.value)} placeholder="Produits achetés" /></label><div className="confirm-warning">Le client doit confirmer le montant avant l’enregistrement.</div><button className="confirm" type="submit">Confirmer et créer la preuve</button></form></div>
}

function PaymentModal({credit,onClose,onSave}:{credit:Credit;onClose:()=>void;onSave:(n:number)=>void}){
  const [amount,setAmount]=useState("");const balance=credit.amount-credit.paid;
  return <div className="modal-backdrop" onMouseDown={onClose}><form className="modal payment-modal" onMouseDown={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();onSave(Number(amount))}}><button type="button" className="close" onClick={onClose}>×</button><p className="eyebrow">VERSEMENT CLIENT</p><h2>{credit.customer}</h2><p>Solde actuel : <b>{money(balance)}</b></p><label>Montant reçu<input autoFocus required type="number" min="1" max={balance} value={amount} onChange={e=>setAmount(e.target.value)} /></label><button className="confirm" type="submit">Enregistrer et générer la preuve</button></form></div>
}

const ecosystemGroups = [
  { title: "Gérer aujourd’hui", note: "Le socle quotidien, disponible même sans connexion.", modules: [
    { name:"Baara Caisse", icon:"▣", text:"Ventes rapides, espèces, mobile money et reçus.", state:"Disponible", tone:"green" },
    { name:"Baara Stock", icon:"▤", text:"Catalogue, inventaire, alertes et QR produits.", state:"Disponible", tone:"orange" },
    { name:"Baara Dépenses", icon:"↗", text:"Charges, justificatifs et bénéfice quotidien.", state:"Disponible", tone:"blue" },
    { name:"Baara Voix", icon:"◖))", text:"Synthèse, écoute et commandes dans les langues africaines.", state:"En test", tone:"violet" },
    { name:"Baara Traduction", icon:"文", text:"Langue africaine vers langue africaine, et vers le monde.", state:"Prototype", tone:"green" },
  ]},
  { title: "Vendre et fidéliser", note: "Les outils qui relient la boutique à ses clients.", modules: [
    { name:"Baara Pay", icon:"●", text:"Paiements vérifiés et rapprochement automatique.", state:"Bientôt", tone:"blue" },
    { name:"Baara Shop", icon:"⌂", text:"Catalogue public, commandes et vente à distance.", state:"Bientôt", tone:"coral" },
    { name:"Baara Fidélité", icon:"♡", text:"Points, coupons QR et offres ciblées.", state:"Planifié", tone:"violet" },
    { name:"Baara Crédit", icon:"↺", text:"Carnet de dettes, versements et rappels clients.", state:"Prototype", tone:"orange" },
  ]},
  { title: "Développer et connecter", note: "Les capacités pour passer d’une boutique à un réseau.", modules: [
    { name:"Baara Pro", icon:"◆", text:"Personnel, permissions, commissions et multi-boutiques.", state:"Planifié", tone:"violet" },
    { name:"Baara Livraison", icon:"→", text:"Préparation, tournées et preuve de remise.", state:"Planifié", tone:"coral" },
    { name:"Baara Connect", icon:"⌁", text:"Fournisseurs, banques, télécoms et API partenaires.", state:"Plus tard", tone:"blue" },
    { name:"Baara Insights", icon:"✦", text:"Prévisions explicables et détection d’anomalies.", state:"Plus tard", tone:"green" },
  ]},
];

function Ecosystem({ onOpen }: { onOpen: (v: View) => void }) {
  return <div className="ecosystem-page"><section className="ecosystem-hero"><div><p className="eyebrow">BAARA, UN SEUL COMPTE</p><h2>Les bons outils, au bon moment.</h2><p>Commencez simplement avec la caisse et le stock. Activez de nouveaux services à mesure que votre activité grandit.</p></div><div className="ecosystem-orbit"><span>B</span><i>Pay</i><i>Stock</i><i>Pro</i><i>Shop</i></div></section>
    {ecosystemGroups.map((group, index) => <section className="ecosystem-group" key={group.title}><div className="group-heading"><span>0{index+1}</span><div><h3>{group.title}</h3><p>{group.note}</p></div></div><div className="module-grid">{group.modules.map(module => <article key={module.name} className="module-card"><span className={`module-icon ${module.tone}`}>{module.icon}</span><div className="module-state">{module.state}</div><h4>{module.name}</h4><p>{module.text}</p>{module.state === "Disponible" || module.state === "Prototype" ? <button onClick={() => onOpen(module.name.includes("Traduction") ? "langues" : module.name.includes("Crédit") ? "credit" : module.name.includes("Stock") ? "stock" : module.name.includes("Dépenses") ? "depenses" : "caisse")}>Ouvrir →</button> : <small>Inclus dans la feuille de route</small>}</article>)}</div></section>)}
    <section className="field-network"><div><p className="eyebrow">AU-DELÀ DE L’APPLICATION</p><h3>Un réseau pour accompagner chaque commerce.</h3><p>Agents Baara, kits QR, formation en langues locales, assistance téléphonique et partenaires agréés complètent la plateforme sur le terrain.</p></div><div className="network-points"><span>Agents terrain</span><span>Kits QR</span><span>Formation</span><span>Partenaires</span></div></section>
    <section className="language-fund"><div className="language-mark">◖))</div><div><p className="eyebrow">BAARA LANGUES · ENGAGEMENT OUVERT</p><h3>Faire entendre chaque langue africaine.</h3><p>À terme, Baara Voice doit comprendre et parler les langues locales africaines. Une part des revenus de BAARA financera des projets open source de collecte consentie, transcription, traduction et synthèse vocale.</p><div className="fund-principles"><span>Données consenties</span><span>Code ouvert</span><span>Communautés rémunérées</span><span>Résultats publiés</span></div></div><strong>Une technologie construite avec les communautés, utile au-delà de BAARA.</strong></section>
  </div>;
}

function Languages() {
  const [source, setSource] = useState("Français"); const [target, setTarget] = useState("Bambara"); const [text, setText] = useState("Bienvenue dans ma boutique"); const [translated, setTranslated] = useState("Prototype — modèle bambara à connecter et valider avec ses locuteurs.");
  const samples: Record<string,string> = { Français:"Bienvenue dans ma boutique", English:"Welcome to my shop" };
  const translate = () => setTranslated(samples[target] || `Prototype — modèle ${target.toLowerCase()} à connecter et valider avec ses locuteurs.`);
  return <div className="translation-page"><section className="translation-hero"><p className="eyebrow">PROTOTYPE · BAARA LANGUES</p><h2>Nos langues parlent entre elles — et avec le monde.</h2><p>Traduisez du texte ou de la voix entre langues africaines, français, anglais, arabe et portugais. Ce prototype utilise des phrases de démonstration; les modèles ouverts arriveront progressivement.</p></section><section className="translator"><div className="translator-pane"><label>Langue de départ<select value={source} onChange={e=>setSource(e.target.value)}>{["Français","English","Bambara","Wolof","Swahili","Arabe","Portugais"].map(x=><option key={x}>{x}</option>)}</select></label><textarea value={text} onChange={e=>setText(e.target.value)} aria-label="Texte à traduire" /><button className="voice-action">◖)) Dicter</button></div><button className="swap" aria-label="Inverser les langues" onClick={()=>{setSource(target);setTarget(source);setText(translated);setTranslated("");}}>⇄</button><div className="translator-pane result"><label>Langue d’arrivée<select value={target} onChange={e=>setTarget(e.target.value)}>{["Bambara","Wolof","Swahili","Français","English","Arabe","Portugais"].map(x=><option key={x}>{x}</option>)}</select></label><div className="translation-output">{translated || "La traduction apparaîtra ici."}</div><button className="voice-action" onClick={()=>window.speechSynthesis?.speak(new SpeechSynthesisUtterance(translated))}>◖)) Écouter</button></div></section><button className="translate-button" onClick={translate}>Traduire maintenant</button><section className="language-note"><b>Approche communautaire et ouverte</b><p>Chaque paire de langues sera évaluée avec ses locuteurs. BAARA financera les corpus et outils open source nécessaires, sans déclarer une langue prête avant validation.</p></section></div>;
}

type PilotFeedback={id:number;owner_email:string;category:string;message:string;status:"new"|"reviewing"|"resolved";created_at:string};
function PilotDashboard(){const[data,setData]=useState<{feedback:PilotFeedback[];shops:number;events:number;activeUsers:number}|null>(null);const[refresh,setRefresh]=useState(0);useEffect(()=>{fetch("/api/feedback").then(r=>r.ok?r.json():Promise.reject()).then(setData).catch(()=>setData({feedback:[],shops:0,events:0,activeUsers:0}))},[refresh]);const update=(id:number,status:PilotFeedback["status"])=>fetch("/api/feedback",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({id,status})}).then(()=>setRefresh(x=>x+1));return <div className="pilot-dashboard"><section className="pilot-hero"><div><p className="eyebrow">PILOTE FERMÉ · 7 DERNIERS JOURS</p><h2>Le terrain, en un coup d’œil.</h2><p>Suivez l’adoption et traitez les retours avant d’élargir l’accès.</p></div><span>Accès propriétaire</span></section><section className="pilot-metrics"><article><small>Boutiques configurées</small><strong>{data?.shops??"—"}</strong><p>Cible pilote : 3 à 5</p></article><article><small>Pilotes actifs</small><strong>{data?.activeUsers??"—"}</strong><p>Au moins une opération</p></article><article><small>Opérations récentes</small><strong>{data?.events??"—"}</strong><p>Cible : 100 opérations</p></article><article><small>Retours ouverts</small><strong>{data?.feedback.filter(x=>x.status!=="resolved").length??"—"}</strong><p>À traiter avant extension</p></article></section><section className="panel launch-checklist"><div className="section-title"><div><p className="eyebrow">CHECKLIST DE LANCEMENT</p><h2>Ouverture aux premiers pilotes</h2></div></div><div><span className="done">✓ Version privée et données séparées</span><span className="done">✓ Journal, sauvegarde et support</span><span>○ Ajouter 3 à 5 adresses e-mail</span><span>○ Faire une session guidée par commerçant</span><span>○ Revue après 100 opérations réelles</span></div></section><section className="panel feedback-inbox"><div className="section-title"><div><p className="eyebrow">BOÎTE DE RÉCEPTION</p><h2>Retours des pilotes</h2></div></div>{data?.feedback.map(item=><article key={item.id}><span className={`feedback-status ${item.status}`}>{item.status==="new"?"Nouveau":item.status==="reviewing"?"En cours":"Résolu"}</span><div><b>{item.category}</b><p>{item.message}</p><small>{item.owner_email} · {new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeStyle:"short"}).format(new Date(`${item.created_at}Z`))}</small></div><select aria-label={`Statut du retour ${item.id}`} value={item.status} onChange={e=>update(item.id,e.target.value as PilotFeedback["status"])}><option value="new">Nouveau</option><option value="reviewing">En cours</option><option value="resolved">Résolu</option></select></article>)}{data&&!data.feedback.length&&<div className="journal-empty">Aucun retour pour le moment.</div>}</section></div>}

function HelpCenter(){const[category,setCategory]=useState("Question");const[message,setMessage]=useState("");const[state,setState]=useState<"idle"|"sending"|"sent"|"error">("idle");const send=(e:React.FormEvent)=>{e.preventDefault();setState("sending");fetch("/api/feedback",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({category,message})}).then(r=>{if(!r.ok)throw new Error();setState("sent");setMessage("")}).catch(()=>setState("error"))};return <div className="help-grid"><section className="panel faq-panel"><p className="eyebrow">GUIDE RAPIDE</p><h2>Bien démarrer avec Baara</h2><details open><summary>Comment enregistrer ma première vente ?</summary><p>Ajoutez d’abord vos produits dans Stock. Ouvrez ensuite Caisse, touchez les articles, choisissez le paiement et confirmez.</p></details><details><summary>Que se passe-t-il sans connexion ?</summary><p>Votre travail reste disponible sur cet appareil. L’indicateur en haut confirme quand les données sont de nouveau synchronisées.</p></details><details><summary>Comment corriger une vente ?</summary><p>Ouvrez Outils, puis Dernières ventes. L’annulation rétablit le stock et crée une preuve dans le journal.</p></details><details><summary>Comment protéger mes données ?</summary><p>Téléchargez régulièrement une sauvegarde depuis Outils. Chaque compte dispose d’un espace séparé et protégé.</p></details></section><form className="panel support-card" onSubmit={send}><p className="eyebrow">SUPPORT PILOTE</p><h2>Parlez-nous d’un problème</h2><p>Votre message sera lié à votre compte afin que l’équipe puisse comprendre et suivre la demande.</p><label>Type<select value={category} onChange={e=>setCategory(e.target.value)}><option>Question</option><option>Problème bloquant</option><option>Données ou synchronisation</option><option>Suggestion</option></select></label><label>Votre message<textarea required minLength={10} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Décrivez ce que vous faisiez et ce qui s’est passé…" /></label><button className="confirm" disabled={state==="sending"}>{state==="sending"?"Envoi…":"Envoyer au support"}</button>{state==="sent"&&<p className="support-success">✓ Message reçu. Merci.</p>}{state==="error"&&<p className="restore-error">Envoi impossible. Réessayez après la reconnexion.</p>}</form><section className="panel trust-panel"><p className="eyebrow">CONFIDENTIALITÉ · VERSION PILOTE</p><h2>Vos données restent les vôtres.</h2><div><p><b>Usage.</b> Baara conserve les informations nécessaires au fonctionnement de votre boutique et à la synchronisation.</p><p><b>Protection.</b> Les données sont associées à votre compte connecté et ne sont pas partagées avec les autres commerçants.</p><p><b>Contrôle.</b> Vous pouvez exporter une copie complète depuis Outils. Avant toute suppression définitive, contactez le support pilote.</p><p><b>Pilote.</b> Cette version est en évaluation. Évitez d’y enregistrer des secrets bancaires, mots de passe ou pièces d’identité.</p></div></section></div>}

function ExpenseModal({ onClose, onSave }: { onClose: () => void; onSave: (x: Omit<Expense,"id">) => void }) {
  const [amount, setAmount] = useState(""); const [label, setLabel] = useState(""); const [category, setCategory] = useState("Transport");
  return <div className="modal-backdrop" onMouseDown={onClose}><form className="modal" onMouseDown={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); onSave({ amount: Number(amount), label: label || category, category }); }}><button type="button" className="close" onClick={onClose}>×</button><p className="eyebrow">DÉPENSE</p><h2>Qu’avez-vous payé ?</h2><label>Montant (FCFA)<input autoFocus type="number" min="1" required value={amount} onChange={e => setAmount(e.target.value)} placeholder="3 000" /></label><label>Motif<input value={label} onChange={e => setLabel(e.target.value)} placeholder="Transport du matin" /></label><label>Catégorie<select value={category} onChange={e => setCategory(e.target.value)}><option>Transport</option><option>Achats</option><option>Loyer</option><option>Électricité</option><option>Entretien</option></select></label><button className="confirm" type="submit">Enregistrer la dépense</button></form></div>;
}

function ReceiptModal({ receipt, shop, onClose }: { receipt: Receipt; shop:Shop; onClose: () => void }) {
  const[text,setText]=useState("Partager le reçu");const share=async()=>{const details=[`${shop.name} · Reçu ${receipt.id}`,receipt.date,...receipt.items.map(i=>`${i.qty} × ${i.name} — ${money(i.qty*i.price)}`),`Total : ${money(receipt.total)}`,`Paiement : ${receipt.method}`,"Géré avec BAARA"].join("\n");try{if(navigator.share)await navigator.share({title:`Reçu ${receipt.id}`,text:details});else{await navigator.clipboard.writeText(details);setText("Reçu copié ✓");setTimeout(()=>setText("Partager le reçu"),1800)}}catch{/* partage annulé */}};
  return <div className="modal-backdrop"><section className="modal receipt"><div className="success-check">✓</div><p className="eyebrow">VENTE TERMINÉE · {shop.name}</p><h2>{money(receipt.total)}</h2><small>{receipt.id} · {receipt.date}</small><div className="receipt-lines">{receipt.items.map((i, n) => <p key={n}><span>{i.qty} × {i.name}</span><b>{money(i.qty*i.price)}</b></p>)}<p><span>Paiement</span><b>{receipt.method}</b></p></div><div className="receipt-actions"><button className="confirm" onClick={share}>↗ {text}</button><button className="outline-button" onClick={() => window.print()}>Imprimer</button></div><button className="secondary-button" onClick={onClose}>Terminer</button></section></div>;
}
