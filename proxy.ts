import {timingSafeEqual} from "node:crypto"
import {NextRequest, NextResponse} from "next/server"

export function proxy(request:NextRequest) {
  const secret=process.env.SITE_PASSPHRASE
  const authorization=request.headers.get("authorization") || ""
  const credentials=authorization.startsWith("Basic ") ? Buffer.from(authorization.slice(6),"base64").toString("utf8") : ""
  const separator=credentials.indexOf(":")
  const supplied=Buffer.from(separator<0?"":credentials.slice(separator+1))
  const expected=Buffer.from(secret||"")
  if (!secret || supplied.length!==expected.length || !timingSafeEqual(supplied,expected)) {
    return new NextResponse(secret?"A site passphrase is required.":"This site is not configured.",{
      status:secret?401:503,
      headers:{"WWW-Authenticate":'Basic realm="CRM", charset="UTF-8"',"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"},
    })
  }
  if (!["GET","HEAD","OPTIONS"].includes(request.method)) {
    const origin=request.headers.get("origin")
    const host=request.headers.get("host")
    const source=origin && URL.canParse(origin)?new URL(origin):null
    const scheme=process.env.VERCEL?"https:":request.nextUrl.protocol
    if (!source || source.origin!==origin || source.host!==host || source.protocol!==scheme) {
      return new NextResponse("This action must originate from the CRM.",{status:403})
    }
  }
  return NextResponse.next()
}

export const config={matcher:["/((?!_next/static|_next/image|robots.txt).*)"]}
