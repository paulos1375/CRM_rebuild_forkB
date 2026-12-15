import {createClient} from "@supabase/supabase-js"
import {refreshEscalations,RuleError} from "./domain.ts"
import type {State} from "./model.ts"
import {seed} from "./seed.ts"

type Snapshot = {id:string; revision:number; state:State}
type Asset = {id:string; content_type:string; content:string}
type Logo = {domain:string; content_type:string|null; content:string|null; expires_at:string}
const testMode = process.env.CRM_TEST_STORE === "memory" && !process.env.VERCEL
const local = globalThis as typeof globalThis & {
  crmTestSnapshot?:Snapshot; crmTestAssets?:Map<string,Asset>; crmTestLogos?:Map<string,Logo>;
}
function db() {
  const url=process.env.SUPABASE_URL
  const key=process.env.SUPABASE_SERVICE_KEY
  if (!url || !key) throw new Error("Supabase is missing its server configuration.")
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}})
}

async function snapshot():Promise<Snapshot> {
  if (testMode) {
    local.crmTestSnapshot ||= {id:"main",revision:0,state:seed()}
    return structuredClone(local.crmTestSnapshot)
  }
  const client=db()
  const read=async()=>client.from("crm_workspace").select("id,revision,state").eq("id","main").maybeSingle<Snapshot>()
  const existing=await read()
  if (existing.error) throw new Error("Could not read the CRM workspace.")
  if (existing.data) return existing.data
  const created=await client.from("crm_workspace").upsert({id:"main",state:seed()},{onConflict:"id",ignoreDuplicates:true})
  if (created.error) throw new Error("Could not initialize the CRM workspace.")
  const current=await read()
  if (current.error || !current.data) throw new Error("Could not load the CRM workspace.")
  return current.data
}
async function commit(version:Snapshot) {
  if (testMode) {
    if (local.crmTestSnapshot?.revision!==version.revision) return false
    local.crmTestSnapshot={...structuredClone(version),revision:version.revision+1}
    return true
  }
  const result=await db().from("crm_workspace").update({state:version.state,revision:version.revision+1})
    .eq("id","main").eq("revision",version.revision).select("revision")
  if (result.error) throw new Error("Could not save your changes.")
  return result.data.length===1
}
export async function changeWorkspace<T>(change:(state:State)=>T) {
  for (let attempt=0;attempt<10;attempt++) {
    const current=await snapshot()
    refreshEscalations(current.state)
    const result=change(current.state)
    if (await commit(current)) return {state:current.state,result}
  }
  throw new RuleError("Another change is in progress. Try again.",409)
}
export async function getWorkspace() {
  const current=await snapshot()
  if (refreshEscalations(current.state) && !await commit(current)) return (await snapshot()).state
  return current.state
}
export async function getImage(id:string) {
  if (testMode) return local.crmTestAssets?.get(id)
  const {data,error}=await db().from("crm_images").select("id,content_type,content").eq("id",id).maybeSingle<Asset>()
  if (error) throw new Error("Could not read this image.")
  return data
}
export async function writeImage(asset:Asset) {
  if (testMode) {
    local.crmTestAssets ||= new Map()
    local.crmTestAssets.set(asset.id,asset)
    return
  }
  const {error}=await db().from("crm_images").insert(asset)
  if (error) throw new Error("Could not store this image.")
}
export async function deleteImage(id:string) {
  if (!id) return
  if (testMode) { local.crmTestAssets?.delete(id); return }
  const {error}=await db().from("crm_images").delete().eq("id",id)
  if (error) throw new Error("Could not remove the previous image.")
}
export async function getLogo(domain:string) {
  if (testMode) return local.crmTestLogos?.get(domain)
  const {data,error}=await db().from("crm_logo_cache").select("domain,content_type,content,expires_at").eq("domain",domain).maybeSingle<Logo>()
  if (error) throw new Error("Could not read logo cache.")
  return data
}
export async function putLogo(logo:Logo) {
  if (testMode) { local.crmTestLogos ||= new Map(); local.crmTestLogos.set(logo.domain,logo); return }
  const {error}=await db().from("crm_logo_cache").upsert(logo)
  if (error) throw new Error("Could not cache the company logo.")
}
