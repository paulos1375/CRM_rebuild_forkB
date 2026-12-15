import {getImage,getWorkspace} from "../../../../lib/store"

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params
  if (!/^[\da-f-]{36}$/i.test(id)) return new Response(null,{status:404})
  const state=await getWorkspace()
  if (state.our_company.logo!==id && !state.employees.some(row=>row.picture===id)) return new Response(null,{status:404})
  const image=await getImage(id)
  if (!image) return new Response(null,{status:404})
  return new Response(new Uint8Array(Buffer.from(image.content,"base64")),{
    headers:{"Content-Type":image.content_type,"Cache-Control":"private, max-age=3600"},
  })
}
