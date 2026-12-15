import {createHmac,timingSafeEqual} from "node:crypto"
import {amount,aktaCost,aktaSections,fillCompany,object,readSections,text} from "../../../lib/akta"
import {event,RuleError} from "../../../lib/domain"
import {domain,findRow,plusDays,today,type Row,type State} from "../../../lib/model"
import {changeWorkspace,getWorkspace} from "../../../lib/store"

const configured=Number(process.env.AKTA_MONTHLY_CREDIT_LIMIT || 95)
const limit=Number.isFinite(configured)&&configured>=0?configured:95
const failure="The AKTA profile could not be fetched."
const secret=()=>process.env.AKTA_API_KEY||""
function signature(payload:string) {
  return createHmac("sha256",secret()).update(payload).digest("base64url")
}
function proof(company:Row,actor:string,id:string) {
  const payload=Buffer.from(JSON.stringify({company:company.id,website:company.website||"",name:company.name,actor,id,exp:Date.now()+600000})).toString("base64url")
  return payload+"."+signature(payload)
}
function verify(token:string,company:Row,actor:string) {
  const [payload,mac]=token.split(".")
  if (!payload||!mac||!/^[-_A-Za-z0-9]{43}$/.test(mac)) return ""
  if (!timingSafeEqual(Buffer.from(mac),Buffer.from(signature(payload)))) return ""
  try {
    const data=object(JSON.parse(Buffer.from(payload,"base64url").toString("utf8")))
    return data.company===company.id && data.actor===actor && data.name===company.name && data.website===(company.website||"") && Number(data.exp)>Date.now()?text(data.id):""
  } catch {return ""}
}
function eligible(state:State,actor:string,id:string) {
  if(!state.users.some(user=>user.id===actor))throw new RuleError("Choose a current user.")
  const company=findRow(state,"companies",id)
  if(!company||company.archived)throw new RuleError("Choose an active company.")
  return company
}
function capMessage(state:State) {
  const day=today()
  const next=plusDays(day.slice(0,7)+"-01",32).slice(0,7)+"-01"
  const date=new Intl.DateTimeFormat("en-GB",{month:"long",day:"numeric",timeZone:"UTC"}).format(new Date(next+"T12:00:00Z"))
  return "The monthly akta.pro limit is reached ("+amount(state)+" of "+limit+" credits). It resets on "+date+"."
}
async function request(path:string,params:Record<string,string>,paid=false) {
  const override=process.env.AKTA_BASE_URL
  let base="https://api.akta.pro"
  if(override && !process.env.VERCEL)try{
    const url=new URL(override)
    if(["localhost","127.0.0.1","[::1]"].includes(url.hostname))base=url.origin
  }catch{}
  const url=new URL("/api/v1/company/"+path,base)
  for(const [name,value] of Object.entries(params))url.searchParams.set(name,value)
  for(let attempt=0;attempt<4;attempt++){
    const response=await fetch(url,{headers:{"x-api-key":process.env.AKTA_API_KEY||""},redirect:"error",cache:"no-store",
      signal:AbortSignal.timeout(paid?16000:6500)}).catch(()=>null)
    if(response?.status===404||response?.status===204)return {}
    if(response?.ok)return object(await response.json().catch(()=>null))
    const retry=Boolean(response && (response.status===429||response.status>=500))
    if(!retry||attempt===3){
      if(!paid&&response?.status===429)throw new RuleError("The daily akta.pro search limit has been reached.",429)
      throw new RuleError(failure,502)
    }
    await new Promise(resolve=>setTimeout(resolve,300*2**attempt))
  }
  throw new RuleError(failure,502)
}

export async function POST(req:Request) {
  let reservation=""
  let answered=false
  try {
    if(!secret())throw new RuleError("AKTA is unavailable.",404)
    const input=object(await req.json())
    const actor=text(input.actor)
    const id=text(input.id)
    const state=await getWorkspace()
    const company=eligible(state,actor,id)
    if(input.mode==="remove") {
      const result=await changeWorkspace(state=>{
        const current=eligible(state,actor,id)
        if(!current.akta)throw new RuleError("There is no AKTA profile to remove.")
        delete current.akta
        current.timeline.unshift(event(actor,"akta_profile","AKTA profile removed.",new Date().toISOString()))
      })
      return Response.json({state:result.state})
    }
    if(company.akta)throw new RuleError("This company already has an AKTA profile.")
    if(amount(state)+aktaCost>limit)throw new RuleError(capMessage(state),409)
    if(input.mode==="lookup"){
      const host=domain(company.website)
      const result=await request("search/",{query:host||company.name})
      const found=(Array.isArray(result.data)?result.data:[]).slice(0,100).map(object).filter(item=>text(item.uuid)&&text(item.name))
      const exact=found.filter(item=>host&&domain(text(item.website))===host)
      const candidates=(exact.length?exact:found).slice(0,10).map(item=>({
        id:text(item.uuid),name:text(item.name),website:text(item.website),category:text(item.product_category),
        status:text(item.company_status),proof:proof(company,actor,text(item.uuid)),
      }))
      return Response.json({candidates,exact:Boolean(exact.length),domain:host,used:amount(state),limit})
    }
    if(input.mode!=="fetch"||input.confirm!==true)throw new RuleError("Confirm the company match before fetching.")
    const chosen=verify(text(input.proof),company,actor)
    if(!chosen)throw new RuleError("Run the company lookup again before confirming.")
    const at=new Date().toISOString()
    const newId=crypto.randomUUID()
    await changeWorkspace(state=>{
      const current=eligible(state,actor,id)
      if(current.akta||state.akta_requests.some(item=>item.company===id&&item.status==="pending"&&Date.now()-Date.parse(item.started_at)<120000)) {
        throw new RuleError("An AKTA profile already exists or is being fetched for this company.",409)
      }
      if(amount(state)+aktaCost>limit)throw new RuleError(capMessage(state),409)
      state.akta_requests.push({id:newId,company:id,month:today().slice(0,7),credits:aktaCost,status:"pending",started_at:at})
    })
    reservation=newId
    const response=await request("enrichment/",{company:chosen,sections:Object.keys(aktaSections).join(",")},true)
    answered=true
    const data=object(response.data)
    const reported=Number(response.credits_consumed)
    const credits=Number.isFinite(reported)&&reported>=0?reported:aktaCost
    const sections=readSections(data)
    const result=await changeWorkspace(state=>{
      const entry=state.akta_requests.find(item=>item.id===reservation)
      if(!entry)throw new RuleError("AKTA request is no longer available.")
      entry.status="answered"
      entry.credits=credits
      const row=findRow(state,"companies",id)
      if(!row||row.akta||!Object.values(sections).some(item=>item!==null)) return false
      row.akta={company_id:chosen,fetched_at:at,sections}
      const populated=fillCompany(state,row,sections)
      row.timeline.unshift(event(actor,"akta_profile","AKTA profile fetched from akta.pro ("+credits+" credits)."+
        (populated.length?" Filled in: "+populated.join(", ")+".":""),at))
      row.updated_at=at
      return true
    })
    if(!result.result)throw new RuleError(failure,502)
    return Response.json({state:result.state})
  }catch(issue){
    if(reservation&&!answered)await changeWorkspace(state=>{
      const item=state.akta_requests.find(entry=>entry.id===reservation)
      if(item?.status==="pending"){item.credits=0;item.status="failed"}
    }).catch(()=>{})
    return Response.json({error:issue instanceof RuleError?issue.message:failure},{status:issue instanceof RuleError?issue.status:500})
  }
}
