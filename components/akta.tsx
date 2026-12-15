"use client"

import {useEffect,useState,type ReactNode} from "react"
import {ArrowUpRight,Search} from "lucide-react"
import {Button,Card,Field,Popup} from "./ui/primitives"
import {useCRM} from "./crm"
import {displayDate,findRow,label,type Row,type State} from "../lib/model"

import {aktaSections as sections} from "../lib/akta-fields"

type Candidate={id:string;name:string;website:string;category:string;status:string;proof:string}
type LookupResult={candidates:Candidate[];exact:boolean;domain:string;used:number;limit:number}
async function request<T>(body:Record<string,unknown>,signal?:AbortSignal):Promise<T> {
  const response=await fetch("/api/akta",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal})
  const result=await response.json()
  if(!response.ok)throw new Error(result.error||"The AKTA request failed.")
  return result
}
function valueContent(value:unknown):ReactNode {
  if(value===null||value===undefined||value==="")return "Not available"
  if(typeof value==="number")return String(value)
  if(typeof value==="boolean")return value?"Yes":"No"
  if(typeof value==="string"){
    if(/^https?:\/\//.test(value))return <a href={value} target="_blank" rel="noreferrer">{value} <ArrowUpRight size={12}/></a>
    return value
  }
  if(Array.isArray(value))return <AktaList values={value}/>
  if(typeof value==="object"){
    const entry=value as Record<string,unknown>
    if(typeof entry.label==="string"&&Object.keys(entry).every(key=>["label","code"].includes(key)))return entry.label
    return <ul className="akta-list">{Object.entries(entry).filter(([key,part])=>key!=="code"&&part!==null&&part!=="").map(([key,part])=>
      <li key={key}><strong>{label(key)} </strong>{valueContent(part)}</li>)}</ul>
  }
  return null
}
function AktaList({values}:{values:unknown[]}) {
  const [expanded,setExpanded]=useState(false)
  if(!values.length)return "Not available"
  return <><ul className="akta-list">{values.slice(0,expanded?values.length:3).map((value,index)=><li key={index}>{valueContent(value)}</li>)}</ul>
    {values.length>3&&<Button variant="ghost" onClick={()=>setExpanded(!expanded)}>{expanded?"Show less":"Show all"}</Button>}</>
}
export function AktaLookup({id,close}:{id:string;close:()=>void}) {
  const {state,actor,act,update,say}=useCRM()
  const row=findRow(state,"companies",id)
  const [result,setResult]=useState<LookupResult>()
  const [website,setWebsite]=useState("")
  const [selected,setSelected]=useState("")
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState("")
  const [started,setStarted]=useState(false)
  async function lookup(signal?:AbortSignal) {
    setBusy(true);setError("");setStarted(true)
    try{
      const data=await request<LookupResult>({mode:"lookup",actor,id},signal)
      setResult(data);setSelected(data.candidates.length===1?data.candidates[0].proof:"")
    }catch(error){if(!signal?.aborted)setError(error instanceof Error?error.message:"Lookup failed.")}
    finally{if(!signal?.aborted)setBusy(false)}
  }
  useEffect(()=>{
    if(!row?.website)return
    const controller=new AbortController()
    void lookup(controller.signal)
    return ()=>controller.abort()
  },[row?.website])
  const add=async()=>{
    setBusy(true);setError("")
    try{await act({action:"save",entity:"companies",id,values:{website}})}
    catch(error){setError(error instanceof Error?error.message:"Website could not be saved.");setBusy(false)}
  }
  const confirm=async()=>{
    if(!selected)return
    setBusy(true);setError("")
    try{
      const data=await request<{state:State}>({mode:"fetch",actor,id,proof:selected,confirm:true})
      update(data.state);say("AKTA profile saved.");close()
    }catch(error){setError(error instanceof Error?error.message:"The AKTA profile could not be fetched.")}
    finally{setBusy(false)}
  }
  return <Popup title="AKTA profile" onClose={()=>{if(!busy)close()}}><div className="dialog-body stack">
    <strong>{row?.name}</strong>
    {!row?.website&&<><p className="subtle">A website gives a more reliable match.</p><Field field={{key:"website",placeholder:"example.com…"}} value={website} onChange={value=>setWebsite(String(value))}/>
      <div className="row"><Button disabled={busy||!website.trim()} onClick={()=>void add()}>Save website and search</Button>
        <Button disabled={busy} onClick={()=>void lookup()}><Search size={15}/> Search by name</Button></div></>}
    {busy&&<p role="status">{selected?"Fetching AKTA profile…":"Searching akta.pro…"}</p>}
    {result&&<><p>{result.used} of {result.limit} credits used this month. A profile uses about 9.5 credits.</p>
      {result.candidates.length?<fieldset className="akta-candidates"><legend>{result.domain&&!result.exact?"No exact website match. Is one of these the company?":"Is this the company?"}</legend>
        {result.candidates.map((item,index)=><label htmlFor={"akta-option-"+index} key={item.id}><input id={"akta-option-"+index} type="radio" name="akta-candidate" aria-label={item.name} checked={selected===item.proof} onChange={()=>setSelected(item.proof)}/>
          <span><strong>{item.name}</strong><small>{[item.website,item.category,item.status].filter(Boolean).join(" · ")}</small></span></label>)}
      </fieldset>:<p>akta.pro has no information on this company.</p>}</>}
    {error&&<p className="error" role="alert">{error}</p>}
    {started&&error&&!busy&&!result&&<Button onClick={()=>void lookup()}>Try lookup again</Button>}
  </div><div className="dialog-foot"><Button disabled={busy} onClick={close}>{result?.candidates.length?"None of these":"Cancel"}</Button>
    <Button variant="primary" disabled={!selected||busy} onClick={()=>void confirm()}>Confirm and fetch profile</Button></div></Popup>
}
export function AktaProfile({row}:{row:Row}) {
  const {actor,features,open,update,say}=useCRM()
  const [lookup,setLookup]=useState(false)
  if(!row.akta&&!features.akta)return null
  return <><Card title="AKTA profile" action={row.archived?undefined:row.akta?<Button variant="ghost" onClick={()=>open({
    title:"Remove AKTA profile",description:"A new fetch uses about 9.5 credits and counts toward the monthly limit. Fields already copied to the company will stay.",
    submit:"Remove profile",run:async()=>update((await request<{state:State}>({mode:"remove",id:row.id,actor})).state),after:()=>say("AKTA profile removed."),
  })}>Remove AKTA profile</Button>:<Button onClick={()=>setLookup(true)}>AKTA Profile</Button>}>
    {row.akta?<><p className="subtle">From akta.pro, fetched {displayDate(row.akta.fetched_at)}. Collected automatically from public sources and may be inaccurate.</p>
      <div className="akta-blocks">{Object.entries(sections).map(([name,fields])=>{
        const data=(row.akta?.sections[name]||{}) as Record<string,unknown>
        const shown=fields.filter(key=>data[key]!==undefined&&data[key]!==null&&data[key]!=="")
        return <details key={name}><summary>{label(name)}</summary>{shown.length?<dl>{shown.map(key=><div key={key}><dt>{label(key)}</dt><dd>{valueContent(data[key])}</dd></div>)}</dl>:<p>Not available</p>}</details>
      })}</div></>:<p className="subtle">Look up this company and confirm the match before requesting a profile.</p>}
  </Card>{lookup&&<AktaLookup id={row.id} close={()=>setLookup(false)}/>}</>
}
