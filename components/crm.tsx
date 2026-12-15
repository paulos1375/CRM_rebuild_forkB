"use client"

import {createContext,useCallback,useContext,useEffect,useState,type MouseEvent,type ReactNode} from "react"
import {ArrowDownUp,ArrowLeft,ArrowRight,BriefcaseBusiness,Check,Columns3,Search,Settings2,X} from "lucide-react"
import {Button,Empty,Field,Popup,type Choice,type FieldSpec} from "./ui/primitives"
import {Records,RecordPage} from "./records"
import {Employees,EmployeePage,Projects,ProjectPage,Processes,ProcessPage,MyTasks,Settings} from "./operations"
import {domain,findRow,initials,overdue,type Command,type Entity,type Row,type State,type Values} from "../lib/model"

export type ModalSpec={
  title:string; fields?:FieldSpec[]; initial?:Values; description?:ReactNode; submit?:string; alternate?:{label:string;key:string};
  body?:(values:Values)=>ReactNode; disabled?:(values:Values)=>boolean;
  run:(values:Values)=>Promise<unknown>; after?:(result:unknown,values:Values)=>void;
}
type Location={area:string;id:string;query:Record<string,string>}
type Context={
  state:State; actor:string; location:Location; features:{akta:boolean;logos:boolean};
  go:(href:string)=>void; setQuery:(key:string,value:string)=>void; open:(modal:ModalSpec)=>void;
  act:(command:Omit<Command,"actor">)=>Promise<{id?:string;state:State}>;
  update:(state:State)=>void; say:(message:string)=>void; home:(area:string)=>string;
}
const CRMContext=createContext<Context|null>(null)
export function useCRM() {
  const value=useContext(CRMContext)
  if (!value) throw new Error("Missing CRM context")
  return value
}
const nav = [
  ["opportunities","Opportunities"],["companies","Companies"],["contacts","Contacts"],["employees","Employees"],
  ["projects","Projects"],["processes","Processes"],["my-tasks","My tasks"],["settings","Settings"],
]
const titleOf=(area:string)=>nav.find(item=>item[0]===area)?.[1]||"Opportunities"
const remembered=new Set(nav.filter(([value])=>value!=="settings").map(([value])=>value))
const queryKeys=new Set(["view","owner","stage","priority","relationship","attention","sort","dir","archived","rfp","status","kind","lead","staffing","overdue","escalated","type","assignee","item","level","tab"])
function locationOf(href:string):Location {
  const url=new URL(href,"https://crm.invalid")
  const [area="opportunities",id=""]=url.pathname.split("/").filter(Boolean)
  return {area,id,query:Object.fromEntries(url.searchParams)}
}
function getCookie(name:string) {
  return document.cookie.split("; ").find(value=>value.startsWith(name+"="))?.slice(name.length+1) || ""
}
function setCookie(name:string,value:string) {
  document.cookie=name+"="+value+"; path=/; max-age=31536000; SameSite=Lax"+(window.location.protocol==="https:"?"; Secure":"")
}
function hrefFor(location:Location) {
  const query=new URLSearchParams(location.query).toString()
  return "/"+location.area+(location.id?"/"+location.id:"")+(query?"?"+query:"")
}
export function Anchor({href,children,className,title,ariaLabel}:{href:string;children:ReactNode;className?:string;title?:string;ariaLabel?:string}) {
  const {go}=useCRM()
  const follow=(event:MouseEvent<HTMLAnchorElement>)=>{
    if (event.button===0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey && href.startsWith("/")) {
      event.preventDefault()
      go(href)
    }
  }
  return <a className={className} title={title} aria-label={ariaLabel} href={href} onClick={follow}>{children}</a>
}
export function Back({area}:{area:string}) {
  const {home}=useCRM()
  return <Anchor className="back" href={home(area)}><ArrowLeft size={15}/> Back to {titleOf(area).toLowerCase()}</Anchor>
}
export function PageHead({title,description,actions,children}:{title:string;description?:ReactNode;actions?:ReactNode;children?:ReactNode}) {
  return <div className="page-head"><div className="page-title"><h1>{title}</h1>{description && <div className="subtle page-description">{description}</div>}{children}</div>
    {actions && <div className="row page-actions">{actions}</div>}</div>
}
export function Person({name,avatar,round=true,size=26}:{name:string;avatar?:string;round?:boolean;size?:number}) {
  const [broken,setBroken]=useState(false)
  const src=avatar?"/api/image/"+avatar:""
  return <span className={"avatar "+(round?"round":"asset-logo")} style={{width:size,height:size}} aria-hidden="true">
    {src && !broken?<img key={src} src={src} alt="" width={size} height={size} onError={()=>setBroken(true)}/>:initials(name).toUpperCase()}
  </span>
}
function LogoImage({src,size,fallback}:{src:string;size:number;fallback:string}) {
  const [loaded,setLoaded]=useState(false)
  const [failed,setFailed]=useState(false)
  return <>{!loaded&&fallback}{!failed&&<img src={src} alt="" width={size} height={size} loading="lazy"
    style={loaded?undefined:{opacity:0}} onLoad={()=>setLoaded(true)} onError={()=>setFailed(true)}/>}</>
}
export function CompanyMark({company,size=24}:{company:Row;size?:number}) {
  const {features}=useCRM()
  const host=domain(company.website)
  const fallback=company.name[0]?.toUpperCase()||"?"
  return <span className="avatar company-logo" aria-hidden="true" style={{width:size,height:size}}>
    {features.logos && host?<LogoImage key={host} src={"/api/logo/"+host} size={size} fallback={fallback}/>:fallback}
  </span>
}
export function CompanyName({id,link=true,size=24}:{id?:string;link?:boolean;size?:number}) {
  const {state}=useCRM()
  const company=findRow(state,"companies",id)
  if (!company) return <span className="subtle">—</span>
  const value=<><CompanyMark company={company} size={size}/><span className="truncate" title={company.name}>{company.name}</span>{company.archived && <span className="subtle">Archived</span>}</>
  return link?<Anchor href={"/companies/"+company.id} className="identity">{value}</Anchor>:<span className="identity">{value}</span>
}
export function userOptions(state:State,except=""):Choice[] {
  return state.users.filter(user=>user.id!==except).map(user=>({value:user.id,label:user.name}))
}
export function recordsOptions(rows:Row[],preserve?:string):Choice[] {
  return rows.filter(row=>!row.archived || row.id===preserve).map(row=>({value:row.id,label:row.name+(row.archived?" (Archived)":"")}))
}
export function DataTable<T>({rows,columns,keyOf,defaultSort,pageable=true,empty}:{rows:T[];columns:{
  key:string;title:string; value?:(row:T)=>string|number; render:(row:T)=>ReactNode; className?:string;
}[];keyOf:(row:T)=>string;defaultSort?:((a:T,b:T)=>number);pageable?:boolean;empty?:ReactNode}) {
  const {location,setQuery}=useCRM()
  const sort=columns.find(item=>item.key===location.query.sort && item.value)
  const dir=location.query.dir==="desc"?-1:1
  const sorted=[...rows]
  if (sort?.value) {
    const value=sort.value
    sorted.sort((a,b)=>{
      const first=value(a),second=value(b)
      return dir*(typeof first==="number"&&typeof second==="number"?first-second:String(first).localeCompare(String(second),undefined,{numeric:true}))
    })
  } else if (defaultSort) sorted.sort(defaultSort)
  const pages=Math.max(1,Math.ceil(sorted.length/25))
  const page=Math.min(pages,Math.max(1,Number(location.query.page)||1))
  const shown=pageable?sorted.slice((page-1)*25,page*25):sorted
  return <div className="table-box"><div className="table-scroll"><table><thead><tr>{columns.map(column=><th key={column.key} className={column.className}
    aria-sort={sort?.key===column.key?(dir===1?"ascending":"descending"):undefined}>
    {column.value?<button type="button" className="sort" onClick={()=>setQuery("sort",column.key)}>{column.title}<ArrowDownUp size={12}/></button>:column.title}
  </th>)}</tr></thead><tbody>{shown.map(row=><tr key={keyOf(row)}>{columns.map(column=><td className={column.className} key={column.key}>{column.render(row)}</td>)}</tr>)}</tbody></table>
  {!shown.length && (empty||<Empty>No records match these filters.</Empty>)}</div>
  {pageable && <div className="table-foot"><span>{shown.length?(page-1)*25+1:0}–{Math.min(page*25,sorted.length)} of {sorted.length}</span>
    <div className="row"><Button disabled={page===1} onClick={()=>setQuery("page",String(page-1))} aria-label="Previous page"><ArrowLeft size={14}/></Button>
    <span>Page {page} of {pages}</span>
    <Button disabled={page===pages} onClick={()=>setQuery("page",String(page+1))} aria-label="Next page"><ArrowRight size={14}/></Button></div></div>}
  </div>
}
export function Filter({name,value,choices,onChange}:{name:string;value:string;choices:Choice[];onChange:(value:string)=>void}) {
  return <label className="filter"><span>{name}</span><select aria-label={name} value={value} onChange={event=>onChange(event.target.value)}>
    {choices.map(choice=><option key={choice.value} value={choice.value}>{choice.label}</option>)}</select></label>
}

function ActiveModal({spec,close}:{spec:ModalSpec;close:()=>void}) {
  const [values,setValues]=useState<Values>(spec.initial||{})
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState("")
  const [duplicate,setDuplicate]=useState(false)
  async function submit(alternate?:string) {
    if (busy) return
    const input={...values,...(duplicate?{confirm_duplicate:true}:{}),...(alternate?{[alternate]:true}:{})}
    setBusy(true)
    setError("")
    try {
      const result=await spec.run(input)
      close()
      spec.after?.(result,input)
    } catch (issue) {
      const message=issue instanceof Error?issue.message:"The change could not be saved."
      setError(message)
      setDuplicate(message.includes("Save anyway?"))
    } finally {setBusy(false)}
  }
  return <Popup title={spec.title} onClose={()=>{if(!busy)close()}}>
    <form onSubmit={event=>{event.preventDefault(); const submitter=(event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;void submit(submitter?.value||undefined)}}>
      <div className="dialog-body">{spec.description && <div className="subtle dialog-description">{spec.description}</div>}
        {spec.fields?.filter(field=>!field.show || field.show(values)).map(field=><Field key={field.key} field={field} value={values[field.key]} onChange={value=>{
          setValues(previous=>({...previous,[field.key]:value}));setDuplicate(false);setError("")
        }}/>)}
        {spec.body?.(values)}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <footer className="dialog-foot"><Button onClick={close} disabled={busy}>Cancel</Button>
        {spec.alternate && <Button type="submit" value={spec.alternate.key} disabled={busy||spec.disabled?.(values)}>{spec.alternate.label}</Button>}
        <Button type="submit" variant="primary" disabled={busy||spec.disabled?.(values)}>{busy?"Saving…":duplicate?"Save anyway":spec.submit||"Save"}</Button>
      </footer>
    </form>
  </Popup>
}
function SearchBox() {
  const {state,go}=useCRM()
  const [value,setValue]=useState("")
  const [focus,setFocus]=useState(false)
  const query=value.trim().toLowerCase()
  const categories=["opportunities","companies","contacts"] as const
  const groups=query?categories.map(type=>({type,rows:state[type].filter(row=>!row.archived && row.name.toLowerCase().includes(query)).slice(0,6)})).filter(item=>item.rows.length):[]
  const pick=(type:string,row:Row)=>{setValue("");setFocus(false);go("/"+type+"/"+row.id)}
  return <div className="search-wrap" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFocus(false)}}>
    <div className="search"><Search size={16}/><input aria-label="Search CRM" placeholder="Search CRM…" value={value}
      onFocus={()=>setFocus(true)} onChange={event=>{setValue(event.target.value);setFocus(true)}} onKeyDown={event=>{
        if(event.key==="Escape")setFocus(false)
        if(event.key==="Enter" && groups.length){event.preventDefault();pick(groups[0].type,groups[0].rows[0])}
      }}/>
      {value && <button className="small-icon" type="button" aria-label="Clear search" onClick={()=>setValue("")}><X size={14}/></button>}</div>
    {focus && query && <div className="search-pop">{groups.length?groups.map(group=><section key={group.type}><h2>{titleOf(group.type)}</h2>
      {group.rows.map(row=><button type="button" key={row.id} onClick={()=>pick(group.type,row)}>
        {group.type==="companies" && <CompanyMark company={row}/>}<span>{row.name}</span>
        {row.company && <CompanyName id={row.company} link={false}/>}
      </button>)}</section>):<p className="subtle">No results.</p>}</div>}
  </div>
}

export function CRM({initialState,initialActor,initialArea,initialId,initialQuery,features}:{
  initialState:State;initialActor:string;initialArea:string;initialId:string;initialQuery:Record<string,string>;features:Context["features"];
}) {
  const [state,setState]=useState(initialState)
  const [actor,setActor]=useState(()=>initialState.users.some(user=>user.id===initialActor)?initialActor:initialState.users[0].id)
  const [location,setLocation]=useState<Location>({area:initialArea,id:initialId,query:initialQuery})
  const [modal,setModal]=useState<ModalSpec|null>(null)
  const [message,setMessage]=useState("")
  const say=useCallback((text:string)=>setMessage(text),[])
  const home=(area:string,value=actor)=>{
    if (typeof document==="undefined") return "/"+area
    try {
      const stored=JSON.parse(decodeURIComponent(getCookie("crm-list-"+area+"-"+value)))
      const query=Object.fromEntries(Object.entries(stored).filter(([key,value])=>queryKeys.has(key)&&typeof value==="string"&&value.length<=150)) as Record<string,string>
      return hrefFor({area,id:"",query})
    } catch { return "/"+area }
  }
  const go=useCallback((href:string)=>{
    const next=locationOf(href)
    window.history.pushState(null,"",hrefFor(next))
    setLocation(next)
    window.scrollTo({top:0,behavior:"instant"})
  },[])
  const setQuery=(key:string,value:string)=>{
    const query=key==="clear"?{}:{...location.query}
    if(key!=="page")delete query.page
    if (key==="sort") query.dir=query.sort===value&&query.dir!=="desc"?"desc":"asc"
    if (value && key!=="clear") query[key]=value
    else delete query[key]
    const next={...location,query}
    window.history.replaceState(null,"",hrefFor(next))
    setLocation(next)
    if (!location.id && remembered.has(location.area)) {
      const saved=Object.fromEntries(Object.entries(query).filter(([key])=>queryKeys.has(key)))
      setCookie("crm-list-"+location.area+"-"+actor,encodeURIComponent(JSON.stringify(saved)))
    }
  }
  useEffect(()=>{
    const handle=()=>setLocation(locationOf(window.location.href))
    window.addEventListener("popstate",handle)
    return ()=>window.removeEventListener("popstate",handle)
  },[])
  useEffect(()=>{
    if (!message) return
    const timer=setTimeout(()=>setMessage(""),4500)
    return ()=>clearTimeout(timer)
  },[message])
  useEffect(()=>{
    const refresh=async()=>{
      try {
        const response=await fetch("/api/workspace")
        if(response.ok)setState((await response.json()).state)
      } catch {}
    }
    const timer=setInterval(()=>{if(!document.hidden)void refresh()},60000)
    return ()=>clearInterval(timer)
  },[])
  async function act(command:Omit<Command,"actor">) {
    const response=await fetch("/api/workspace",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...command,actor})})
    const data=await response.json() as {state:State;id?:string;error?:string}
    if (!response.ok) throw new Error(data.error||"The change could not be saved.")
    setState(data.state)
    return data
  }
  const assigned=state.processes.filter(process=>process.status==="running").flatMap(process=>process.tasks)
    .filter(task=>task.assignee===actor && task.status==="open" && overdue(task.due_date)).length
  const currentUser=state.users.find(user=>user.id===actor)
  const {area,id}=location
  const entity=area as Entity
  const record=Array.isArray(state[entity])?findRow(state,entity,id):undefined
  const appearance=state.appearance
  useEffect(()=>setCookie("crm-appearance",encodeURIComponent(JSON.stringify(appearance))),[appearance])
  let body:ReactNode
  if (area==="settings") body=<Settings/>
  else if (area==="my-tasks") body=<MyTasks/>
  else if (area==="processes") body=id?<ProcessPage id={id}/>:<Processes/>
  else if (id && !record) body=<><Back area={area}/><Empty>Record not found.</Empty></>
  else if (area==="employees") body=record?<EmployeePage row={record}/>:<Employees/>
  else if (area==="projects") body=record?<ProjectPage row={record}/>:<Projects/>
  else body=record?<RecordPage entity={entity} row={record}/>:<Records entity={entity}/>
  return <CRMContext.Provider value={{state,actor,location,features,go,setQuery,open:setModal,act,update:setState,say,home}}>
    <div className="workspace" data-theme={appearance.theme} data-density={appearance.density} data-corners={appearance.corners}
      data-background={appearance.background} data-table={appearance.table} data-font={appearance.font}>
      <a className="skip" href="#main-content">Skip to content</a>
      <header className="shell-header"><div className="shell-top">
        <Anchor href={home("opportunities")} className="wordmark"><span className="brand-icon"><Columns3 size={17}/></span><strong>CRM</strong></Anchor>
        <div className="header-divider"/><span className="workspace-name">Sales workspace</span>
        <div className="header-tools"><SearchBox/><label className="user-switch">
          <span className="user-avatar">{currentUser?.initials}</span><select aria-label="Current user" value={actor} onChange={event=>{
            const value=event.target.value;setActor(value);setCookie("crm-user",value)
            if(!id && remembered.has(area))go(home(area,value))
          }}>{state.users.map(user=><option value={user.id} key={user.id}>{user.name}</option>)}</select>
        </label></div>
      </div><nav className="shell-nav" aria-label="Main navigation">
        {nav.map(([key,title])=><Anchor key={key} href={home(key)} className={"nav-item "+(key===area?"selected":"")}>
          {key==="settings"&&<Settings2 size={15}/>} {title} {key==="my-tasks"&&assigned>0&&<span className="nav-count">{assigned}</span>}
        </Anchor>)}
      </nav></header>
      <main id="main-content" tabIndex={-1}>{body}</main>
      <footer className="shell-footer"><span><BriefcaseBusiness size={14}/> Sales workspace</span>
        <a href="https://www.logo.dev" target="_blank" rel="noreferrer">Logos provided by Logo.dev</a></footer>
      {modal&&<ActiveModal spec={modal} close={()=>setModal(null)}/>}
      <div className="toast-region" aria-live="polite">{message&&<div className="toast"><Check size={16}/>{message}<Button variant="ghost" aria-label="Dismiss message" onClick={()=>setMessage("")}><X size={14}/></Button></div>}</div>
    </div>
  </CRMContext.Provider>
}
