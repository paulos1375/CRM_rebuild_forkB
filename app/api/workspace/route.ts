import {applyCommand,RuleError} from "../../../lib/domain"
import {changeWorkspace,getWorkspace} from "../../../lib/store"
import type {Command} from "../../../lib/model"

export const dynamic="force-dynamic"

export async function GET() {
  try {
    return Response.json({state:await getWorkspace()},{headers:{"Cache-Control":"no-store"}})
  } catch {
    return Response.json({error:"The workspace could not be loaded."},{status:503})
  }
}
export async function POST(request:Request) {
  try {
    const command:Command=await request.json()
    const {state,result}=await changeWorkspace(state=>applyCommand(state,command))
    return Response.json({state,id:result})
  } catch (error) {
    return Response.json({error:error instanceof RuleError?error.message:"The change could not be saved."},{
      status:error instanceof RuleError?error.status:500,
    })
  }
}
