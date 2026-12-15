import {cookies} from "next/headers"
import {redirect} from "next/navigation"
import {CRM} from "../../components/crm"
import {getWorkspace} from "../../lib/store"

export const dynamic="force-dynamic"

export default async function Page({params,searchParams}:{
  params:Promise<{route?:string[]}>; searchParams:Promise<Record<string,string|string[]|undefined>>
}) {
  const {route}=await params
  if (!route?.length) redirect("/opportunities")
  const [area,id]=route
  if (route.length>2 || !["opportunities","companies","contacts","employees","projects","processes","my-tasks","settings"].includes(area)) redirect("/opportunities")
  const [state,jar,search]=await Promise.all([getWorkspace(),cookies(),searchParams])
  const actor=jar.get("crm-user")?.value||""
  return <CRM initialState={state} initialActor={actor} initialArea={area} initialId={id||""}
    initialQuery={Object.fromEntries(Object.entries(search).filter((entry):entry is [string,string]=>typeof entry[1]==="string"))}
    features={{akta:Boolean(process.env.AKTA_API_KEY),logos:Boolean(process.env.LOGO_DEV_TOKEN||process.env.LOGO_DEV_API_KEY)}} />
}
