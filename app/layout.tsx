import type {Metadata} from "next"
import {GeistSans} from "geist/font/sans"
import "@fontsource-variable/inter"
import "./globals.css"

export const metadata:Metadata={
  title:"CRM · Sales workspace",
  description:"Sales pipeline, project delivery and staffing.",
  robots:{index:false,follow:false,nocache:true},
}
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body className={GeistSans.variable}>{children}</body></html>
}
