import Link from "next/link";
import { notFound } from "next/navigation";
import { requireChatGPTUser } from "../chatgpt-auth";
import { getShopAccess,isShopAccessDenied } from "../lib/shop-access";
import { SupportCases } from "../components/PlatformConsole";
import "../administration/platform.css";
export const dynamic="force-dynamic";
export const metadata={title:"Assistance boutique Barrafort",robots:{index:false,follow:false}};
export default async function ShopSupport(){
  const user=await requireChatGPTUser("/support-boutique");
  const access=await getShopAccess(user);
  if(isShopAccessDenied(access)||access.role!=="owner"||access.ownerId!==user.userId)notFound();
  return <main className="platform"><header><Link href="/boutique">Ma boutique</Link><h1>Assistance boutique</h1>
    <p>Chaque demande porte sur une correction précise. Ton accord est révocable et valable 30 minutes.</p></header><SupportCases owner/></main>;
}
