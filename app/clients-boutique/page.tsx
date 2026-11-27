import Link from "next/link";
import {notFound} from "next/navigation";
import {requireChatGPTUser} from "../chatgpt-auth";
import {getShopAccess,isShopAccessDenied} from "../lib/shop-access";
import Registry from "./registry";
import "../administration/platform.css";
export const dynamic="force-dynamic";
export const metadata={title:"Clients de la boutique",robots:{index:false,follow:false}};
export default async function ClientsPage(){
  const user=await requireChatGPTUser("/clients-boutique");
  const access=await getShopAccess(user);
  if(isShopAccessDenied(access)||access.role!=="owner")notFound();
  return <main className="platform"><header><Link href="/boutique">Ma boutique</Link><h1>Clients de la boutique</h1><p>Ventes et atelier dans le même registre. Sans client renseigné, le justificatif reste associé au client de passage.</p></header><Registry/></main>;
}
