import sharp from "sharp"
import {findRow} from "../../../lib/model"
import {changeWorkspace,deleteImage,writeImage} from "../../../lib/store"
import {RuleError} from "../../../lib/domain"

export const runtime="nodejs"

export async function POST(request:Request) {
  let created=""
  let previous=""
  try {
    if (Number(request.headers.get("content-length"))>2300000) throw new RuleError("Upload a JPEG, PNG or WebP of at most 2 MB.")
    const input=await request.formData()
    const target=String(input.get("target")||"")
    const actor=String(input.get("actor")||"")
    const file=input.get("file")
    const remove=input.get("remove")==="true"
    if (!remove) {
      if (!(file instanceof File) || file.size>2097152) throw new RuleError("Upload a JPEG, PNG or WebP of at most 2 MB.")
      const decoded=sharp(Buffer.from(await file.arrayBuffer()),{animated:true,limitInputPixels:16000000})
      const metadata=await decoded.metadata().catch(()=>null)
      if (!metadata?.format || !["jpeg","png","webp"].includes(metadata.format) || (metadata.pages||1)>1) {
        throw new RuleError("Upload a still JPEG, PNG or WebP of at most 2 MB.")
      }
      const content=await decoded.rotate().resize({width:512,height:512,fit:"inside",withoutEnlargement:true}).webp({quality:90}).toBuffer()
      const id=crypto.randomUUID()
      await writeImage({id,content_type:"image/webp",content:content.toString("base64")})
      created=id
    }
    const {state,result}=await changeWorkspace(state=>{
      if (!state.users.some(user=>user.id===actor)) throw new RuleError("Choose a current user.")
      if (target==="our-company") {
        const previous=state.our_company.logo
        state.our_company.logo=created
        return previous
      }
      const row=findRow(state,"employees",target)
      if (!row) throw new RuleError("Employee not found.")
      const previous=row.picture
      row.picture=created
      return previous
    })
    previous=result||""
    created=""
    if (previous) await deleteImage(previous)
    return Response.json({state})
  } catch (error) {
    if (created) await deleteImage(created).catch(()=>{})
    return Response.json({error:error instanceof RuleError?error.message:"The image could not be saved."},{status:error instanceof RuleError?400:500})
  }
}
