import {cookies} from "next/headers";
import {env} from "../../../server/runtime.ts";
import {withKeyLock} from "../../../server/locks.ts";
import {clearRateFailures,isRateLimited,recordRateFailures,clientAddressKey} from "../../lib/local-auth";
import {privateJson,readAction} from "../../lib/platform-backoffice";
import {activateCustomer,clearedClientSessionCookie,clientCookie,clientSessionCookie,customerPurchases,disconnectCustomer,getCustomerSession,loginCustomer,validClientRef} from "../../lib/customer-accounts";
import {claimSale,CustomerProblem} from "../../lib/customer-ledger";
export const dynamic="force-dynamic";
const token=async()=>(await cookies()).get(clientCookie)?.value;
const unavailable=()=>privateJson({error:"Connectez-vous à votre compte client."},401);
const rate=()=>privateJson({error:"Trop de tentatives. Réessayez dans 15 minutes."},429);
const respondCookie=(cookie:string)=>Response.json({ok:true},{headers:{"Set-Cookie":cookie,"Cache-Control":"private, no-store"}});
export async function GET(){
  const db=env.DB;
  const session=await getCustomerSession(db,await token());
  if(!session)return unavailable();
  const history=await customerPurchases(db,session.owner_id,session.customer_id);
  return privateJson({name:session.name,purchases:history.results});
}
export async function POST(request:Request){
  const body=await readAction(request);
  if(!body)return privateJson({error:"Requête refusée."},400);
  const db=env.DB;
  if(body.action==="logout"){
    await disconnectCustomer(db,await token());
    return respondCookie(clearedClientSessionCookie());
  }
  if(body.action==="claim"){
    const session=await getCustomerSession(db,await token());
    if(!session)return unavailable();
    try{
      claimSale(db,session.owner_id,session.customer_id,session.customer_id,body.proof);
      return privateJson({ok:true});
    }catch(e){if(e instanceof CustomerProblem)return privateJson({error:e.message},e.status);throw e;}
  }
  const action=body.action,id=validClientRef(body.client);
  if(action!=="activate"&&action!=="login")return privateJson({error:"Action inconnue."},400);
  if(!id)return privateJson({error:"Identifiant client invalide."},400);
  const address=clientAddressKey(request);
  const buckets=[{scope:"customer-login-pair",identity:id+"|"+address,limit:8}];
  try{
    return await withKeyLock("customer-auth:"+id,async()=>{
      if(await isRateLimited(buckets)&&address!=="untrusted-proxy")return rate();
      try{
        const newToken=await withKeyLock("customer-auth-crypto",()=>action==="activate"?activateCustomer(db,id,body.code,body.password):loginCustomer(db,id,body.password));
        await clearRateFailures(buckets);
        return respondCookie(clientSessionCookie(newToken));
      }catch(e){
        if(e instanceof CustomerProblem){
          if(await isRateLimited(buckets))return rate();
          if(e.status===401)await recordRateFailures(buckets);
          return privateJson({error:e.message},e.status);
        }
        throw e;
      }
    });
  }catch(e){if(e instanceof Error&&e.message==="operation_busy")return rate();throw e;}
}
