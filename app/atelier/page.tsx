import Link from "next/link";
import { requireChatGPTUser } from "../chatgpt-auth";
import { getWorkshopAccess } from "../lib/workshop-access";
import Workshop from "./workshop";
import "../bej.css";

export const dynamic = "force-dynamic";
export default async function Atelier() {
  const user = await requireChatGPTUser("/atelier");
  const access = await getWorkshopAccess(user);
  return <main className="bej">
    <header className="bej-nav">
      <Link className="bej-logo" href="/boutique"><span>B</span> BARAFOR</Link>
      <div><Link href="/boutique?view=caisse">Caisse</Link><Link href="/suivi">Suivi client</Link></div>
    </header>
    <h1>Atelier de réparation</h1>
    {access ? <Workshop shopName={access.shopName} currency={access.currency} /> :
      <p role="alert">Cet espace est réservé à un atelier électronique actif : au propriétaire et aux membres de l’équipe autorisés « Réparation / SAV ».</p>}
  </main>;
}
