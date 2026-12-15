import iso from "i18n-iso-countries"
import english from "i18n-iso-countries/langs/en.json"
import {domain,nameKey,today,type Row,type State,type Values} from "./model.ts"

iso.registerLocale(english)
export {aktaSections} from "./akta-fields.ts"
import {aktaSections} from "./akta-fields.ts"
export const aktaCost=9.5
export const object=(value:unknown):Values=>value && typeof value==="object"&&!Array.isArray(value)?value as Values:{}
export const text=(value:unknown)=>typeof value==="string"?value.trim():""
export const amount=(state:State,month=today().slice(0,7))=>Math.round(state.akta_requests.filter(item=>item.month===month)
  .reduce((sum,item)=>sum+item.credits,0)*100)/100
export function companySize(input:unknown) {
  const value=text(input).replaceAll(",","")
  if (!/^\d+(?:\s*[-–]\s*\d+|\+)?$/.test(value)) return ""
  if (value.endsWith("+")) return "1000_plus"
  const upper=Number(value.split(/[-–]/).at(-1))
  return upper<=10?"1_10":upper<=50?"11_50":upper<=200?"51_200":upper<=1000?"201_1000":"1000_plus"
}
export function countryName(input:unknown) {
  const code=text(input).toUpperCase()
  const name=iso.getName(code,"en")||""
  return name.toLowerCase().endsWith("(the)")?name.slice(0,-5).trimEnd():name
}
export function readSections(value:unknown) {
  const data=object(value)
  return Object.fromEntries(Object.keys(aktaSections).map(key=>[key,data[key]??null]))
}
export function fillCompany(state:State,row:Row,sections:Record<string,unknown>) {
  const firmographic=object(sections.firmographic)
  const hq=object(object(sections.location).hq)
  const industries=object(sections.industry).industry
  let primary=""
  if(Array.isArray(industries))for(const raw of industries){
    const item=object(raw)
    const code=text(item.code)
    const name=text(item.label||item.name).slice(0,200)
    if(!name)continue
    let known=state.industries.find(part=>code&&part.code===code)||state.industries.find(part=>nameKey(part.name)===nameKey(name))
    if(!known) {
      known={id:crypto.randomUUID(),code,name,active:true}
      state.industries.push(known)
    } else if (code && !known.code) known.code=code
    if(item.is_primary===true||item.primary===true)primary=known.name
  }
  const website=text(firmographic.website)
  const possible={size:companySize(firmographic.headcount_range),website:domain(website)?website:"",
    industry:primary,city:text(hq.city),country:countryName(hq.country_code||object(hq.country).code||hq.country)}
  const changed:string[]=[]
  for(const key of Object.keys(possible) as (keyof typeof possible)[]){
    if(!row[key]&&possible[key]){row[key]=possible[key];changed.push(key)}
  }
  return changed
}
