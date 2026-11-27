import Link from "next/link";
import ClientAccount from "./client-account";
import "../administration/platform.css";
export const metadata={title:"Mon compte client Barrafort",robots:{index:false,follow:false}};
export default function Page(){
  return <main className="platform"><header><Link href="/">Barrafort</Link><h1>Mon compte client</h1><p>Espace personnel pour retrouver les achats rattachés à votre fiche client.</p></header><ClientAccount/></main>;
}
