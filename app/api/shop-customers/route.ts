import {env} from "../../../server/runtime.ts";
import {getChatGPTUser} from "../../chatgpt-auth";
import {getShopAccess,isShopAccessDenied} from "../../lib/shop-access";
import {customers,createCustomer,verifyCustomer,issueSaleProof,claimSale,linkRepair,CustomerProblem} from "../../lib/customer-ledger";
import {issueCustomerActivation} from "../../lib/customer-accounts";
import {readAction,privateJson} from "../../lib/platform-backoffice";
export const dynamic="force-dynamic";
const deny=()=>privateJson({error:"Accès réservé à cette boutique."},403);
async function scope(){
  const user=await getChatGPTUser();
  if(!user)return null;
  const access=await getShopAccess(user);
  if(isShopAccessDenied(access))return null;
  return {owner:access.ownerId,user:user.userId,manage:access.role==="owner",sell:access.permissions.sell};
}
async function hasShopData(owner:string){
  // The first sale or repair is persisted independently of the debounced UI snapshot.
  return Boolean(await env.DB.prepare(`SELECT 1 WHERE EXISTS (
    SELECT 1 FROM user_snapshots WHERE owner_id=? AND json_type(payload,'$.shop')='object'
  ) OR EXISTS (SELECT 1 FROM customer_activity WHERE owner_id=?)`).bind(owner,owner).first());
}
export async function GET(request:Request){
  const access=await scope();
  if(!access?.manage||!await hasShopData(access.owner))return deny();
  const q=new URL(request.url).searchParams.get("q")?.trim().slice(0,100)||"";
  return privateJson({customers:customers(env.DB,access.owner,q)});
}
export async function POST(request:Request){
  const access=await scope(),body=await readAction(request);
  if(!access)return deny();
  if(!body)return privateJson({error:"Requête invalide."},400);
  try{
    if(body.action==="issue"){
      // Checkout publishing can precede the debounced shop snapshot. Its sale proof
      // still requires explicit server shop scope and a recent receipt owned by it.
      if(!access.sell||request.headers.get("x-barafor-shop")!==access.owner)return deny();
      return privateJson({proof:issueSaleProof(env.DB,access.owner,access.user,body.receipt)});
    }
    if(!access.manage||!await hasShopData(access.owner))return deny();
    if(body.action==="activation")return privateJson(await issueCustomerActivation(env.DB,access.owner,access.user,body.customer,body.attested));
    if(body.action==="create")return privateJson({id:createCustomer(env.DB,access.owner,access.user,body.name,body.contact)},201);
    if(body.action==="verify")verifyCustomer(env.DB,access.owner,access.user,body.customer,body.attested);
    else if(body.action==="claim")claimSale(env.DB,access.owner,access.user,body.customer,body.proof);
    else if(body.action==="repair")linkRepair(env.DB,access.owner,access.user,body.customer,body.record,body.attested);
    else return privateJson({error:"Action inconnue."},400);
    return privateJson({ok:true});
  }catch(e){if(e instanceof CustomerProblem)return privateJson({error:e.message},e.status);throw e;}
}
