import {domain} from "../../../../lib/model"
import {getLogo,getWorkspace,putLogo} from "../../../../lib/store"

export async function GET(_:Request,{params}:{params:Promise<{domain:string}>}) {
  const {domain:host}=await params
  const token=process.env.LOGO_DEV_TOKEN || process.env.LOGO_DEV_API_KEY
  const missing=()=>new Response(null,{status:404,headers:{"Cache-Control":"private, max-age=86400"}})
  if (!token || !host || domain(host)!==host) return missing()
  try {
    const state=await getWorkspace()
    if (!state.companies.some(company=>domain(company.website)===host)) return missing()
    let logo=await getLogo(host)
    if (!logo || logo.expires_at<=new Date().toISOString()) {
      const url=new URL("https://img.logo.dev/"+host)
      url.searchParams.set("token",token)
      url.searchParams.set("size","80")
      url.searchParams.set("format","png")
      url.searchParams.set("fallback","404")
      const result=await fetch(url,{signal:AbortSignal.timeout(6000),redirect:"error",cache:"no-store"}).catch(()=>null)
      const content_type=result?.headers.get("content-type")?.split(";")[0] || ""
      const data=result?.ok && ["image/png","image/jpeg","image/webp"].includes(content_type)?await result.arrayBuffer():null
      const content=data && data.byteLength<300000?Buffer.from(data).toString("base64"):null
      logo={domain:host,content_type:content?content_type:null,content,expires_at:new Date(Date.now()+86400000*(content?30:1)).toISOString()}
      await putLogo(logo)
    }
    if (!logo.content || !logo.content_type) return missing()
    return new Response(new Uint8Array(Buffer.from(logo.content,"base64")),{
      headers:{"Content-Type":logo.content_type,"Cache-Control":"private, max-age=2592000"},
    })
  } catch { return missing() }
}
