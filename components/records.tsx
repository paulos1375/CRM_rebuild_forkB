"use client"

import {useState,type ReactNode} from "react"
import {AlertTriangle,ArrowUpRight,CalendarDays,Check,ClipboardList,Columns3,History,List,Mail,Phone,Plus,X} from "lucide-react"
import {Anchor,Back,CompanyName,DataTable,Filter,PageHead,recordsOptions,useCRM,userOptions} from "./crm"
import {Badge,Button,Card,Empty,options,type FieldSpec} from "./ui/primitives"
import {AktaProfile,AktaLookup} from "./akta"
import {ProcessSummary,TeamStrip} from "./operations"
import {missingGates} from "../lib/domain"
import {
  actionTypes,contactRoles,displayDate,findRow,formatMoney,isOpen,label,linkedProject,lostReasons,needsAttention,
  overdue,priorities,quarter,relationships,runningProcess,sizes,stages,today,userName,visible,wonReasons,
  type Entity,type Entry,type Row,type Stage,type State,type Values,
} from "../lib/model"

const entities={opportunities:["Opportunities","opportunity"],companies:["Companies","company"],contacts:["Contacts","contact"]}
type RecordType=keyof typeof entities
const all=(name:string)=>({value:"all",label:name})
const title=(type:Entity)=>entities[type as RecordType]?.[1]||label(type)
const actions=[Phone,CalendarDays,Mail,History,ClipboardList,CalendarDays]
const compare=(a:string,b:string)=>a.localeCompare(b,undefined,{numeric:true})
export function StageBadge({stage}:{stage?:Stage}) { return <Badge tone={stage==="won"?"success":stage==="lost"?"lost":""}>{label(stage)}</Badge> }
export function ActionValue({row,compact=false}:{row:Row;compact?:boolean}) {
  if (!row.next_action) return isOpen(row)?<span className="warning inline-icon"><AlertTriangle size={14}/>No next action</span>:null
  const {type,due_date}=row.next_action
  const Icon=actions[actionTypes.indexOf(type as typeof actionTypes[number])]||CalendarDays
  return <span className="action-value"><span className="inline-icon" title={label(type)}><Icon size={14}/>{!compact&&label(type)}</span>
    <span className={overdue(due_date)?"overdue":"subtle"}>{displayDate(due_date)}</span></span>
}
function RfpBadge({row}:{row:Row}) {
  const {state}=useCRM()
  if (!row.rfp) return null
  const dates=runningProcess(state,row.id,"rfp_response")?.rfp
  const next=dates?[dates.question_deadline,dates.submission_deadline,dates.presentation_date].filter(part=>part&&part>=today()).sort(compare)[0]:undefined
  return <Badge>RFP{next?" · "+displayDate(next):""}</Badge>
}
function sortOpp(state:State,a:Row,b:Row) {
  if (isOpen(a)!==isOpen(b)) return isOpen(a)?-1:1
  if (!isOpen(a)) return compare(b.closed_date||"",a.closed_date||"") || compare(a.name,b.name)
  const due=compare(a.expected_close_date||"9999",b.expected_close_date||"9999")
  return due || compare(findRow(state,"companies",a.company)?.name||"",findRow(state,"companies",b.company)?.name||"") || compare(a.name,b.name)
}
function asDateWarn(value?:string) {
  return <span className={"inline-icon "+(overdue(value)?"warning":"")}>{value&&overdue(value)&&<AlertTriangle size={12}/>}
    {displayDate(value)}</span>
}
export function rfpFields(state:State,owner:string,visibility?:(value:Values)=>boolean,changing=false):FieldSpec[] {
  const visible=(field:FieldSpec)=>({...field,show:visibility})
  return [
    ...(!changing?[visible({key:"question_round",label:"Has a question round",type:"check"})]:[]),
    {...visible({key:"question_deadline",type:"date",required:true}),show:values=>(!visibility||visibility(values))&&values.question_round!==false},
    visible({key:"submission_deadline",type:"date",required:true,min:undefined}),
    visible({key:"presentation_date",type:"date"}),
    ...(!changing?[
      visible({key:"reviewer",label:"Who reviews the response",type:"select",options:userOptions(state,owner),required:true}),
      visible({key:"approver",label:"Who approves the price and terms",type:"select",options:userOptions(state,owner),required:true}),
    ]:[]),
  ]
}
function gateFields(state:State,row:Row,keys:string[]):FieldSpec[] {
  return keys.map((key):FieldSpec=>{
    if (key==="propositions") return {key,type:"multi",options:state.propositions.filter(prop=>prop.active||row.propositions?.includes(prop.id)).map(prop=>({value:prop.id,label:prop.name+(!prop.active?" (Inactive)":"")})),required:true}
    if (key==="deal_value") return {key,label:"Deal value (€)",type:"number",min:0,step:1,required:true}
    if (key==="win_percentage") return {key,type:"number",min:0,max:100,step:1,required:true}
    return {key,type:"date",required:true}
  })
}
export function useStage(row:Row) {
  const {act,open,state,say}=useCRM()
  const run=async(values:Values)=>{
    await act({action:"stage",entity:"opportunities",id:row.id,values})
    say("Opportunity moved to "+label(String(values.stage))+".")
  }
  return (stage:Stage)=>{
    if (row.stage===stage) return
    const keys=missingGates(row,stage)
    const fields=gateFields(state,row,keys)
    if (stage==="won" || stage==="lost") fields.push(
      {key:"closing_reason",type:"select",required:true,options:options(stage==="won"?wonReasons:lostReasons)},
      {key:"closing_note",type:"textarea",show:values=>Boolean(values.closing_reason)},
    )
    const project=linkedProject(state,row.id)
    const process=runningProcess(state,row.id,"project_start")
    const needsConfirm=row.stage==="won" && Boolean(project?.roles?.length||process)
    const values={...row,stage,closing_reason:"",closing_note:"",confirm_suspend:needsConfirm}
    if (fields.length || needsConfirm) {
      open({title:"Move to "+label(stage),description:needsConfirm?
        "The project will be suspended and its project start process cancelled if it is running. "+(project?.roles?.length||0)+" role needs, "+(project?.roles?.filter(role=>role.employee).length||0)+" filled.":row.name,
      initial:values,fields,submit:"Move opportunity",run})
    } else void run(values).catch(error=>say(error.message))
  }
}
function Editor({entity,row,defaults}:{entity:RecordType;row?:Row;defaults?:Values}) {
  const crm=useCRM()
  const {open,state,actor,go,features,say}=crm
  const [lookup,setLookup]=useState("")
  const singular=title(entity)
  const editor=()=>{
    const names=state.companies.map(company=>company.name)
    const owner:FieldSpec={key:"owner",type:"select",options:userOptions(state),required:true}
    const company:FieldSpec={key:"company",type:"select",options:recordsOptions(state.companies,row?.company)}
    const fields:FieldSpec[]=entity==="opportunities"?[
      {key:"name",required:true},company,
      {key:"new_company",label:"Create new company",hint:"Enter a name to create a company for this opportunity.",suggestions:names,show:values=>!values.company && !row},
      owner,{key:"priority",type:"select",options:options(priorities),required:true},
      ...gateFields(state,row||({} as Row),["expected_close_date","propositions","deal_value","project_start_date","project_end_date","win_percentage"])
        .map(field=>({...field,required:Boolean(row&&missingGates({...row,[field.key]:undefined},row.stage||"new").includes(field.key))})),
      ...(!row?[{key:"rfp",label:"This is a formal RFP",type:"check" as const},...rfpFields(state,actor,values=>values.rfp===true)]:[]),
    ]:entity==="companies"?[
      {key:"name",required:true,suggestions:names},{key:"relationship",type:"select",options:options(relationships),required:true},owner,
      {key:"website",placeholder:"example.com…"},{key:"industry",suggestions:state.industries.map(item=>item.name)},
      {key:"size",type:"select",options:options(sizes)},{key:"country"},{key:"city"},
      ...(row?[{key:"invoice_email",type:"email" as const},{key:"customer_reference"},{key:"payment_term_days",type:"number" as const,min:0,max:365}]:[]),
    ]:[{key:"first_name",required:true},{key:"last_name",required:true},owner,company,{key:"email",type:"email"},{key:"phone",type:"tel"},{key:"job_title"}]
    open({title:(row?"Edit ":"Add ")+singular,fields,initial:{owner:actor,priority:"medium",relationship:"prospect",question_round:true,...defaults,...row},
      submit:row?"Save changes":"Create",
      alternate:!row && entity==="companies" && features.akta?{label:"Create and get AKTA profile",key:"fetch_akta"}:undefined,
      run:values=>crm.act({action:"save",entity,id:row?.id,values}),
      after:(result,values)=>{
        const id=(result as {id?:string}).id
        if (!row && id) {
          if (values.fetch_akta===true) setLookup(id)
          else go("/"+entity+"/"+id)
        }
        say(row?"Changes saved.":"Record created.")
      },
    })
  }
  return <><Button variant={row?"secondary":"primary"} onClick={editor}>{!row&&<Plus size={16}/>} {row?"Edit":"Add "+singular}</Button>
    {lookup&&<AktaLookup id={lookup} close={()=>{setLookup("");go("/companies/"+lookup)}}/>}</>
}
function BoardCard({row}:{row:Row}) {
  const {state}=useCRM()
  const change=useStage(row)
  return <article className="board-card" draggable onDragStart={event=>{event.dataTransfer.effectAllowed="move";event.dataTransfer.setData("text/crm-opportunity",row.id)}}>
    <Anchor href={"/opportunities/"+row.id} className="board-card-title">{row.name}<ArrowUpRight size={13}/></Anchor>
    <CompanyName id={row.company}/>
    <div className="row board-card-middle"><strong>{row.deal_value==null?"":formatMoney(row.deal_value)}</strong><RfpBadge row={row}/></div>
    <div className="row board-card-foot"><ActionValue row={row} compact/><span className="user-avatar" title={userName(state,row.owner)}>{state.users.find(user=>user.id===row.owner)?.initials}</span></div>
    <label className="sr-only" htmlFor={"move-"+row.id}>Move {row.name}</label><select className="card-move" id={"move-"+row.id} value={row.stage} onChange={event=>change(event.target.value as Stage)}>
      {stages.map(stage=><option key={stage} value={stage}>{label(stage)}</option>)}</select>
  </article>
}
function BoardColumn({stage,rows,drag,setDrag}:{stage:Stage;rows:Row[];drag:string;setDrag:(id:string)=>void}) {
  const {state}=useCRM()
  const dragged=findRow(state,"opportunities",drag)
  const change=useStage(dragged||({stage} as Row))
  const [over,setOver]=useState(false)
  const count=rows.filter(row=>row.deal_value==null).length
  return <section className={"board-column "+(over?"drop-target":"")} onDragOver={event=>{event.preventDefault();setOver(true)}} onDragLeave={event=>{
    if(!event.currentTarget.contains(event.relatedTarget as Node|null))setOver(false)
  }} onDrop={event=>{event.preventDefault();setOver(false);if(dragged)change(stage);setDrag("")}}>
    <header><StageBadge stage={stage}/><span>{rows.length} {rows.length===1?"opportunity":"opportunities"} · {formatMoney(rows.reduce((sum,row)=>sum+(row.deal_value||0),0),true)}{count?" · "+count+" without value":""}</span></header>
    <div className="column-cards">{rows.length?rows.map(row=><div key={row.id} onDragStart={()=>setDrag(row.id)} onDragEnd={()=>setDrag("")}><BoardCard row={row}/></div>):<p className="column-empty">No opportunities</p>}</div>
  </section>
}

export function Records({entity:entityInput}:{entity:Entity}) {
  const entity=entityInput as RecordType
  const {state,location,setQuery,actor}=useCRM()
  const [drag,setDrag]=useState("")
  const query=location.query
  const opportunity=entity==="opportunities"
  const company=entity==="companies"
  const archive=query.archived==="yes"
  const owner=query.owner||(opportunity?"my":"all")
  const board=opportunity&&query.view==="board"&&!archive
  const choices=[all("All owners"),...(opportunity?[{value:"my",label:"My opportunities"}]:[]),...userOptions(state)]
  const rows=visible(state[entity],archive).filter(row=>{
    if (owner!=="all" && row.owner!==(owner==="my"?actor:owner)) return false
    const relationship=company?row.relationship:findRow(state,"companies",row.company)?.relationship
    return (!query.stage||query.stage==="all"||row.stage===query.stage) &&
      (!query.priority||query.priority==="all"||row.priority===query.priority) &&
      (!query.relationship||query.relationship==="all"||relationship===query.relationship) &&
      (query.attention!=="yes"||needsAttention(row)) && (query.rfp!=="yes"||row.rfp) && (query.rfp!=="no"||!row.rfp)
  })
  const titleText=entities[entity][0]
  const link=(row:Row)=>company?<CompanyName id={row.id}/>:<Anchor href={"/"+entity+"/"+row.id} className="record-link">{row.name}</Anchor>
  const common=[
    {key:"owner",title:"Owner",value:(row:Row)=>userName(state,row.owner),render:(row:Row)=>userName(state,row.owner)},
    {key:"activity",title:"Last activity",value:(row:Row)=>row.timeline[0]?.created_at||"",render:(row:Row)=>displayDate(row.timeline[0]?.created_at)},
  ]
  const nameCol={key:"name",title:"Name",value:(row:Row)=>row.name,render:(row:Row)=>opportunity?<span className="stack name-cell">{link(row)}<RfpBadge row={row}/></span>:link(row)}
  const companyCol={key:"company",title:"Company",value:(row:Row)=>findRow(state,"companies",row.company)?.name||"",render:(row:Row)=><CompanyName id={row.company}/>}
  const textCol=(key:"country"|"email"|"phone")=>({key,title:label(key),value:(row:Row)=>row[key]||"",render:(row:Row)=>row[key]||"—"})
  const openCount=(row:Row)=>state.opportunities.filter(opp=>opp.company===row.id&&!opp.archived&&isOpen(opp)).length
  const columns=opportunity?[
    nameCol,companyCol,{key:"stage",title:"Stage",value:(row:Row)=>stages.indexOf(row.stage||"new"),render:(row:Row)=><StageBadge stage={row.stage}/>},
    {key:"action",title:"Next action",value:(row:Row)=>row.next_action?.due_date||"9999",render:(row:Row)=><ActionValue row={row}/>},
    {key:"value",title:"Deal value",value:(row:Row)=>row.deal_value??-1,render:(row:Row)=>formatMoney(row.deal_value),className:"number-cell"},
    {key:"close",title:"Expected close",value:(row:Row)=>row.expected_close_date||"9999",render:(row:Row)=>asDateWarn(row.expected_close_date)},
    {key:"priority",title:"Priority",value:(row:Row)=>priorities.indexOf(row.priority as typeof priorities[number]),render:(row:Row)=>label(row.priority)},
    ...common,
  ]:company?[
    nameCol,{key:"relationship",title:"Relationship",value:(row:Row)=>row.relationship||"",render:(row:Row)=><Badge>{label(row.relationship)}</Badge>},
    textCol("country"),common[0],{key:"open",title:"Open opportunities",value:openCount,render:openCount},common[1],
  ]:[nameCol,textCol("email"),textCol("phone"),companyCol,...common]
  return <>
    <PageHead title={titleText} description={opportunity?"Manage your pipeline and stay on top of next actions.":company?"Manage the companies in your sales workspace.":"Manage the people connected to your companies and opportunities."}
      actions={<Editor entity={entity}/>}/>
    <div className="list-toolbar">
      <div className="row toolbar-top"><div className="tabs" aria-label="Record status">
        <Button variant="ghost" className={!archive?"tab active":"tab"} onClick={()=>setQuery("archived","")}>Active</Button>
        <Button variant="ghost" className={archive?"tab active":"tab"} onClick={()=>setQuery("archived","yes")}>Archived</Button>
      </div>
      {opportunity&&!archive&&<div className="segmented" aria-label="Opportunity view">
        <Button variant="ghost" className={!board?"active":""} aria-pressed={!board} onClick={()=>setQuery("view","")}><List size={15}/> List</Button>
        <Button variant="ghost" className={board?"active":""} aria-pressed={board} onClick={()=>setQuery("view","board")}><Columns3 size={15}/> Board</Button>
      </div>}</div>
      <div className="filter-bar">
        <Filter name="Owner" value={owner} choices={choices} onChange={value=>setQuery("owner",value)}/>
        {opportunity&&<>
          <Filter name="Stage" value={query.stage||"all"} choices={[all("All stages"),...options(stages)]} onChange={value=>setQuery("stage",value)}/>
          <Filter name="Priority" value={query.priority||"all"} choices={[all("All priorities"),...options(priorities)]} onChange={value=>setQuery("priority",value)}/>
        </>}
        {(company||opportunity)&&<Filter name="Relationship" value={query.relationship||"all"} choices={[all("All relationships"),...options(relationships)]} onChange={value=>setQuery("relationship",value)}/>}
        {opportunity&&<><Filter name="Attention" value={query.attention||"all"} choices={[all("All"),{value:"yes",label:"Needs attention"}]} onChange={value=>setQuery("attention",value)}/>
          <Filter name="RFP" value={query.rfp||"all"} choices={[all("All"),{value:"yes",label:"RFP only"},{value:"no",label:"No RFP"}]} onChange={value=>setQuery("rfp",value)}/></>}
        <Button variant="ghost" onClick={()=>setQuery("clear","")}>Clear filters</Button>
      </div>
    </div>
    {board?<div className="board">{stages.map(stage=><BoardColumn key={stage} stage={stage} rows={rows.filter(row=>row.stage===stage &&
      (isOpen(row)||Boolean(row.closed_date&&quarter(row.closed_date)===quarter(today())))).sort((a,b)=>sortOpp(state,a,b))} drag={drag} setDrag={setDrag}/>)}</div>
      :<DataTable rows={rows} columns={columns} keyOf={row=>row.id} defaultSort={opportunity?(a,b)=>sortOpp(state,a,b):(a,b)=>compare(a.name,b.name)}
        empty={<Empty action={!archive?<Editor entity={entity}/>:undefined}>{archive?"No archived records.":"No "+titleText.toLowerCase()+" match these filters."}</Empty>}/>}
  </>
}

export function Timeline({entity,row,extra}:{entity:Entity;row:Row;extra?:ReactNode}) {
  const {state,actor,open,act,say}=useCRM()
  const editor=(entry?:Entry,remove=false)=>open({
    title:remove?"Delete note":entry?"Edit note":"Add note",
    description:remove?"Delete this note from the timeline?":undefined,
    fields:remove?[]:[{key:"text",label:"Note",type:"textarea",required:true}],
    initial:{text:entry?.detail||""},submit:remove?"Delete note":"Save note",
    run:values=>act({action:"note",entity,id:row.id,values:{...values,entry:entry?.id,remove}}),after:()=>say(remove?"Note deleted.":"Note saved."),
  })
  return <Card title="Timeline" action={<Button onClick={()=>editor()}><Plus size={14}/> Add note</Button>}>
    {extra}
    {row.timeline.length?<div className="timeline">{[...row.timeline].sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(entry=><article key={entry.id}>
      <span className="timeline-dot"/><div><div className="row timeline-meta">
        <strong>{label(entry.entry_type)}</strong><span>{userName(state,entry.actor)} · {displayDate(entry.created_at)}{entry.updated_at?" · Edited":""}</span>
      </div><p>{entry.detail}</p></div>
      {entry.entry_type==="note"&&entry.actor===actor&&<div className="row"><Button variant="ghost" onClick={()=>editor(entry)}>Edit</Button><Button variant="ghost" onClick={()=>editor(entry,true)}>Delete</Button></div>}
    </article>)}</div>:<Empty>No timeline entries yet.</Empty>}
  </Card>
}
function ValuesGrid({items}:{items:[string,ReactNode][]}) {
  return <dl className="details-grid">{items.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value||"—"}</dd></div>)}</dl>
}
function LinkRows({rows,entity,empty}:{rows:Row[];entity:Entity;empty:string}) {
  return rows.length?<div className="linked-list">{rows.map(row=><div className="row split" key={row.id}><Anchor href={"/"+entity+"/"+row.id}>{row.name}</Anchor>
    {row.stage&&<StageBadge stage={row.stage}/>} {row.archived&&<Badge>Archived</Badge>}</div>)}</div>:<Empty>{empty}</Empty>
}
function NextActionCard({row}:{row:Row}) {
  const {open,act,say}=useCRM()
  const control=(mode:"edit"|"remove"|"complete")=>open({
    title:mode==="edit"?(row.next_action?"Edit next action":"Add next action"):mode==="remove"?"Remove next action":"Complete next action",
    initial:row.next_action||{},description:mode==="remove"?"This action is kept in the timeline.":undefined,
    fields:mode==="edit"?[
      {key:"type",type:"select",required:true,options:options(actionTypes)},{key:"due_date",type:"date",required:true},
      {key:"note",type:"textarea"},
    ]:mode==="complete"?[{key:"outcome",type:"textarea",label:"Outcome note"}]:[],
    submit:mode==="edit"?"Save action":mode==="remove"?"Remove action":"Complete action",
    run:values=>act({action:"next_action",entity:"opportunities",id:row.id,values:{...values,mode}}),
    after:()=>say("Next action updated."),
  })
  return <Card title="Next action" action={<Button onClick={()=>control("edit")}>{row.next_action?"Edit action":"Add action"}</Button>}>
    {row.next_action?<><ActionValue row={row}/>{row.next_action.note&&<p className="note-text">{row.next_action.note}</p>}
      <div className="row detail-actions"><Button variant="primary" onClick={()=>control("complete")}><Check size={15}/> Complete</Button>
        <Button variant="ghost" onClick={()=>control("remove")}>Remove</Button></div></>:<Empty>{isOpen(row)?"No next action":"No upcoming action."}</Empty>}
  </Card>
}
function ContactLinks({row}:{row:Row}) {
  const {state,open,act}=useCRM()
  const control=(prior?:{contact:string;role:string},remove=false)=>open({
    title:remove?"Unlink contact":prior?"Edit contact role":"Link a contact",
    initial:{...prior},description:remove?"Unlink this contact from the opportunity?":undefined,
    fields:remove?[]:[
      {key:"contact",type:"select",options:recordsOptions(state.contacts.filter(item=>item.company===row.company || item.id===prior?.contact),prior?.contact),show:()=>!prior},
      {key:"first_name",required:true,show:values=>!values.contact&&!prior},
      {key:"last_name",required:true,show:values=>!values.contact&&!prior},
      {key:"role",required:true,type:"select",options:options(contactRoles)},
    ],
    submit:remove?"Unlink contact":"Save link",run:values=>act({action:"contact_link",entity:"opportunities",id:row.id,values:{...values,remove}}),
  })
  return <Card title="Linked contacts" action={<Button onClick={()=>control()}><Plus size={15}/> Link contact</Button>}>
    {row.linked_contacts?.length?<div className="linked-list">{row.linked_contacts.map(link=>{
      const person=findRow(state,"contacts",link.contact)
      if(!person)return null
      return <div key={link.contact} className="row split"><div><Anchor href={"/contacts/"+person.id}>{person.name}</Anchor> <Badge>{label(link.role)}</Badge>
        {person.archived&&<Badge>Archived</Badge>}{person.company!==row.company&&<small> · {person.company?"Now at "+(findRow(state,"companies",person.company)?.name||"another company"):"No company"}</small>}</div>
        <div className="row"><Button variant="ghost" onClick={()=>control(link)}>Edit</Button><Button variant="ghost" aria-label={"Unlink "+person.name} onClick={()=>control(link,true)}><X size={15}/></Button></div>
      </div>
    })}</div>:<Empty>No linked contacts.</Empty>}
  </Card>
}
export function RecordPage({entity:entityInput,row}:{entity:Entity;row:Row}) {
  const entity=entityInput as RecordType
  const {state,open,act,say}=useCRM()
  const changeStage=useStage(row)
  const company=entity==="companies"
  const contact=entity==="contacts"
  const related=company?state.opportunities.filter(opp=>opp.company===row.id):
    state.opportunities.filter(opp=>opp.linked_contacts?.some(link=>link.contact===row.id))
  const project=linkedProject(state,row.id)
  const archive=()=>open({
    title:row.archived?"Restore "+title(entity):"Archive "+title(entity),
    description:row.archived?"Return this record to the active list?":"This record will be hidden from active lists and search. You can restore it later.",
    submit:row.archived?"Restore":"Archive",run:()=>act({action:"archive",entity,id:row.id,values:{archived:!row.archived}}),
    after:()=>say(row.archived?"Record restored.":"Record archived."),
  })
  const rfp=()=>open({
    title:row.rfp?"Remove RFP flag":"Start an RFP response",initial:{question_round:true},
    description:row.rfp?"Remove the RFP flag from this opportunity?":"Enter the customer's key dates and select independent reviewers.",
    fields:row.rfp?[]:rfpFields(state,row.owner),submit:row.rfp?"Remove flag":"Start response",
    run:values=>act({action:"save",entity,id:row.id,values:{...values,rfp:!row.rfp}}),
  })
  return <>
    <Back area={entity}/>
    <PageHead title={row.name} description={company?<CompanyName id={row.id} link={false} size={40}/>:<CompanyName id={row.company} size={40}/>}
      actions={<><Editor entity={entity} row={row}/><Button onClick={archive}>{row.archived?"Restore":"Archive"}</Button></>}>
      <div className="row detail-badges">{row.archived&&<Badge>Archived</Badge>}{row.stage&&<StageBadge stage={row.stage}/>}<RfpBadge row={row}/></div>
    </PageHead>
    <div className="detail-grid">
      <Card title="Details" action={row.stage?<label className="inline-select">Stage <select aria-label="Change opportunity stage" value={row.stage}
        onChange={event=>changeStage(event.target.value as Stage)}>{stages.map(stage=><option key={stage} value={stage}>{label(stage)}</option>)}</select></label>:undefined}>
        <ValuesGrid items={company?[
          ["Website",row.website],["Industry",row.industry],["Size",label(row.size)],["Country",row.country],["City",row.city],
          ["Relationship",label(row.relationship)],["Owner",userName(state,row.owner)],["Invoice email",row.invoice_email],
          ["Customer reference",row.customer_reference],["Payment term (days)",row.payment_term_days??"—"],
        ]:contact?[
          ["First name",row.first_name],["Last name",row.last_name],["Email",row.email],["Phone",row.phone],
          ["Job title",row.job_title],["Company",<CompanyName key="company" id={row.company}/>],["Owner",userName(state,row.owner)],
        ]:[
          ["Company",<CompanyName key="company" id={row.company}/>],["Owner",userName(state,row.owner)],["Priority",label(row.priority)],
          ["Deal value",formatMoney(row.deal_value)],["Expected close date",asDateWarn(row.expected_close_date)],["Win percentage",row.win_percentage==null?"—":row.win_percentage+"%"],
          ["Estimated project start date",displayDate(row.project_start_date)],["Estimated project end date",displayDate(row.project_end_date)],
          ["Propositions",row.propositions?.map(id=>state.propositions.find(item=>item.id===id)?.name).filter(Boolean).join(", ")],
          ["Closed date",displayDate(row.closed_date)],["Closing reason",label(row.closing_reason)],["Closing note",row.closing_note],
        ]}/>
        {!company&&!contact&&isOpen(row)&&!row.archived&&<div className="detail-actions">
          <Button disabled={Boolean(runningProcess(state,row.id,"rfp_response"))} onClick={rfp}>{row.rfp?"Remove RFP flag":"Mark as formal RFP"}</Button>
          {runningProcess(state,row.id,"rfp_response")&&<small> Cancel the RFP response to remove the flag.</small>}</div>}
      </Card>
      {!company&&!contact&&<NextActionCard row={row}/>}
      {company&&<Card title="Contacts" action={<Editor entity="contacts" defaults={{company:row.id}}/>}>
        <LinkRows entity="contacts" rows={state.contacts.filter(item=>item.company===row.id&&!item.archived)} empty="No contacts at this company."/>
      </Card>}
      {(company||contact)&&<Card title="Opportunities" action={company?<Editor entity="opportunities" defaults={{company:row.id}}/>:undefined}>
        {contact?<div className="linked-list">{related.length?related.map(opp=><div className="row split" key={opp.id}>
          <Anchor href={"/opportunities/"+opp.id}>{opp.name}</Anchor><Badge>{label(opp.linked_contacts?.find(link=>link.contact===row.id)?.role)}</Badge></div>):<Empty>No linked opportunities.</Empty>}</div>
          :<LinkRows entity="opportunities" rows={related.filter(opp=>!opp.archived)} empty="No opportunities at this company."/>}
      </Card>}
      {!company&&!contact&&<ContactLinks row={row}/>}
      {company&&<AktaProfile row={row}/>}
      {!contact&&<ProcessSummary row={row} entity={entity}/>}
      {project&&<Card title="Project"><Anchor href={"/projects/"+project.id}>{project.name}</Anchor> <Badge>{label(project.status)}</Badge>
        <ValuesGrid items={[["Delivery period",displayDate(project.start_date)+" – "+displayDate(project.end_date)],["Staffing",(project.roles?.filter(role=>role.employee).length||0)+" of "+(project.roles?.length||0)+" filled"]]}/><TeamStrip roles={project.roles||[]}/></Card>}
    </div>
    <Timeline entity={entity} row={row} extra={row.next_action?<div className="upcoming"><strong>Upcoming</strong><ActionValue row={row}/></div>:undefined}/>
  </>
}
