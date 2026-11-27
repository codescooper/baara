import { notFound } from "next/navigation";
import { requireChatGPTUser } from "../chatgpt-auth";
import { isAdminUserId } from "../lib/admin";
import { PlatformConsole } from "../components/PlatformConsole";
import "./platform.css";

export const dynamic="force-dynamic";
export const metadata={title:"Administration Barrafort",robots:{index:false,follow:false}};
export default async function Administration() {
  const admin=await requireChatGPTUser("/administration");
  if(admin.authProvider!=="local"||!isAdminUserId(admin.userId)) notFound();
  return <main className="platform"><header><p>ÉQUIPE BARRAFORT</p><h1>Administration Barrafort</h1><p>{admin.displayName} · Administration de la plateforme</p>
    <form action="/api/auth/logout" method="post"><button type="submit">Se déconnecter</button></form></header><PlatformConsole/></main>;
}
