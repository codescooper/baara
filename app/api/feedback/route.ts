import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";

export async function POST(request:Request){
  const user=await getChatGPTUser();if(!user)return Response.json({error:"Authentification requise"},{status:401});
  const body=await request.json() as {category?:string;message?:string};const category=body.category?.trim().slice(0,40);const message=body.message?.trim().slice(0,2000);
  if(!category||!message||message.length<10)return Response.json({error:"Décrivez le problème en quelques mots"},{status:400});
  await env.DB.prepare("INSERT INTO pilot_feedback(owner_id,owner_email,category,message,status,created_at) VALUES(?,?,?,?, 'new',CURRENT_TIMESTAMP)").bind(user.userId,user.email,category,message).run();
  return Response.json({ok:true},{status:201});
}
