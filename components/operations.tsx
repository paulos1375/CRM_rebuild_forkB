"use client"

import {useState,type ReactNode} from "react"
import {AlertTriangle,Check,ChevronRight,Clock,GitBranch,Plus,Upload} from "lucide-react"
import {Anchor,Back,CompanyName,DataTable,Filter,PageHead,Person,recordsOptions,useCRM,userOptions} from "./crm"
import {Badge,Button,Card,Empty,Field,options,type FieldSpec} from "./ui/primitives"
import {rfpFields,Timeline,useStage} from "./records"
import {templates} from "../lib/templates"
import {
  appearanceValues,bookedFte,displayDate,employeeScore,findRow,formatMoney,isOpen,label,linkedProject,nextDate,overdue,
  processStatuses,processTypes,projectStatuses,quarter,runningProcess,today,userName,type Appearance,type Process,type ProcessType,
  type RoleNeed,type Row,type Task,type Values,
} from "../lib/model"

const all=(name:string)=>({value:"all",label:name})
const levels=["None","Novice","Intermediate","Advanced","Expert"]
const nameOrder=(a:Row,b:Row)=>a.name.localeCompare(b.name)
const statusTone=(status?:string)=>status==="completed"?"success":status==="cancelled"?"lost":status==="suspended"?"warning":""
export function TeamStrip({roles}:{roles:RoleNeed[]}) {
  const {state}=useCRM()
  const ids=[...new Set(roles.map(role=>role.employee).filter(Boolean))]
  if (!ids.length) return null
  return <div className="team-strip">{ids.slice(0,8).map(id=>{
    const row=findRow(state,"employees",id)
    return row?<Anchor key={row.id} href={"/employees/"+row.id} title={row.name+(!row.active?" (Inactive)":"")} ariaLabel={row.name}>
      <Person key={row.picture} name={row.name} avatar={row.picture}/></Anchor>:null
  })}{ids.length>8&&<a href="#roles" className="avatar round" aria-label="Show all project roles">+{ids.length-8}</a>}</div>
}
function EmployeeName({row,size=26}:{row:Row;size?:number}) {
  return <Anchor className="identity" href={"/employees/"+row.id}><Person key={row.picture} name={row.name} avatar={row.picture} size={size}/>{row.name}</Anchor>
}
function ImageControl({target,kind}:{target:string;kind:"picture"|"logo"}) {
  const {actor,state,update,say}=useCRM()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState("")
  const exists=target==="our-company"?state.our_company.logo:findRow(state,"employees",target)?.picture
  async function save(file?:File) {
    if (busy) return
    const input=new FormData()
    input.set("target",target);input.set("actor",actor)
    if (file) input.set("file",file)
    else input.set("remove","true")
    setBusy(true);setError("")
    try {
      const response=await fetch("/api/image",{method:"POST",body:input})
      const data=await response.json()
      if (!response.ok) throw new Error(data.error||"Upload failed.")
      update(data.state);say(file?label(kind)+" saved.":label(kind)+" removed.")
    } catch (issue) {setError(issue instanceof Error?issue.message:"The image could not be updated.")}
    finally {setBusy(false)}
  }
  return <div className="image-actions"><div className="row"><label className="button secondary upload">
    <Upload size={15}/>{busy?"Saving…":(exists?"Replace ":"Upload ")+kind}
    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>{
      const file=event.target.files?.[0];event.target.value="";if(file)void save(file)
    }}/></label>{exists&&<Button disabled={busy} variant="ghost" onClick={()=>void save()}>Remove {kind}</Button>}</div>
    {error&&<p className="error" role="alert">{error}</p>}</div>
}
export function Employees() {
  const {state,location,setQuery,open,act,go}=useCRM()
  const query=location.query
  const rows=state.employees.filter(row=>{
    const level=query.item&&query.item!=="all"?(row.levels?.[query.item]||0):0
    return (query.status!=="active"||row.active) && (query.status!=="inactive"||!row.active) &&
      (!query.item||query.item==="all"||level>=Math.max(1,Number(query.level)||1))
  })
  const add=()=>open({
    title:"Add employee",fields:[{key:"name",required:true}],submit:"Add employee",
    run:values=>act({action:"save",entity:"employees",values}),after:result=>go("/employees/"+(result as {id:string}).id),
  })
  return <><PageHead title="Employees" description="Skills, technologies and staffing availability." actions={<Button variant="primary" onClick={add}><Plus size={16}/> Add employee</Button>}/>
    <div className="filter-bar">
      <Filter name="Item" value={query.item||"all"} choices={[all("All items"),...state.items.map(item=>({value:item.id,label:item.name}))]} onChange={value=>setQuery("item",value)}/>
      <Filter name="Minimum level" value={query.level||"1"} choices={levels.slice(1).map((level,i)=>({value:String(i+1),label:level}))} onChange={value=>setQuery("level",value)}/>
      <Filter name="Status" value={query.status||"all"} choices={[all("All statuses"),...options(["active","inactive"])]} onChange={value=>setQuery("status",value)}/>
    </div><DataTable rows={rows} keyOf={row=>row.id} defaultSort={nameOrder} columns={[
      {key:"name",title:"Name",value:row=>row.name,render:row=><EmployeeName row={row}/>},
      {key:"skills",title:"Skills and technologies",render:row=><div className="chips">{Object.entries(row.levels||{}).sort((a,b)=>b[1]-a[1]).map(([id,level])=><Badge key={id}>{state.items.find(item=>item.id===id)?.name} · {level}</Badge>)}</div>},
      {key:"active",title:"Status",value:row=>Number(row.active),render:row=><Badge>{row.active?"Active":"Inactive"}</Badge>},
    ]}/></>
}
export function EmployeePage({row}:{row:Row}) {
  const {state,open,act,say}=useCRM()
  const edit=()=>open({title:"Edit employee",initial:row,fields:[{key:"name",required:true},{key:"active",type:"check"}],
    run:values=>act({action:"save",entity:"employees",id:row.id,values}),after:()=>say("Employee updated.")})
  const level=(item?:string)=>open({
    title:item?"Change level":"Add a skill or technology",initial:{item,level:row.levels?.[item||""]||1},
    fields:[{key:"item",label:"Skill or technology",type:"select",required:true,show:()=>!item,options:state.items
      .filter(option=>option.active&&!row.levels?.[option.id]).map(option=>({value:option.id,label:option.name}))},
      {key:"level",type:"select",required:true,options:levels.map((label,i)=>({value:String(i),label}))}],
    run:values=>act({action:"level",entity:"employees",id:row.id,values}),
  })
  const day=today()
  const booked=bookedFte(state,row.id,day,day)
  const roles=state.projects.flatMap(project=>(project.roles||[]).filter(role=>role.employee===row.id).map(role=>({project,role})))
  return <><Back area="employees"/><PageHead title={row.name} description={<span className="identity">
    <Person key={row.picture} name={row.name} avatar={row.picture} size={56}/><Badge>{row.active?"Active":"Inactive"}</Badge>
    <Badge tone={booked>1?"warning":""}>{booked.toFixed(1)} FTE booked today</Badge></span>} actions={<Button onClick={edit}>Edit employee</Button>}/>
    <ImageControl target={row.id} kind="picture"/>
    <div className="detail-grid">{["skill","technology"].map(kind=><Card key={kind} title={kind==="skill"?"Skills":"Technologies"} action={<Button onClick={()=>level()}><Plus size={15}/> Add item</Button>}>
      <div className="linked-list">{Object.entries(row.levels||{}).filter(([id])=>state.items.find(item=>item.id===id)?.kind===kind).sort((a,b)=>b[1]-a[1])
        .map(([id,value])=><div key={id} className="row split"><span>{state.items.find(item=>item.id===id)?.name}</span><Button onClick={()=>level(id)}>{levels[value]}</Button></div>)}</div>
    </Card>)}</div>
    <Card title="Projects"><div className="linked-list">{roles.length?roles.map(({project,role})=><div className="row split" key={role.id}>
      <Anchor href={"/projects/"+project.id}>{project.name}</Anchor><RoleRequirements role={role}/>
      <span>{label(project.kind)} · {role.fte.toFixed(1)} FTE · {displayDate(project.start_date)} – {displayDate(project.end_date)}</span>
    </div>):<Empty>No project assignments.</Empty>}</div></Card>
  </>
}

function useProjectEditor(row?:Row) {
  const {state,actor,go,act,open,say}=useCRM()
  return ()=>open({
    title:row?"Edit project":"New project",initial:{kind:"internal",lead:actor,...row},
    fields:[
      ...(!row?[{key:"kind",type:"select" as const,options:options(["internal","external"]),required:true}]:[]),
      {key:"name",required:true},{key:"lead",type:"select",required:true,options:userOptions(state)},
      {key:"company",type:"select",required:true,show:values=>values.kind==="external",options:recordsOptions(state.companies,row?.company)},
      {key:"start_date",type:"date",required:true},{key:"end_date",type:"date",required:true},
    ],
    submit:row?"Save changes":"Create project",run:values=>act({action:"save",entity:"projects",id:row?.id,values}),after:result=>{
      if(!row)go("/projects/"+(result as {id:string}).id)
      say(row?"Project updated.":"Project created.")
    },
  })
}
function ProjectCompany({row}:{row:Row}) {
  const {state}=useCRM()
  if (row.kind==="external") return <CompanyName id={row.company}/>
  if (!state.our_company.name) return null
  return <span className="identity"><Person key={state.our_company.logo} name={state.our_company.name} avatar={state.our_company.logo} round={false}/>{state.our_company.name}</span>
}
function ProjectDate({row}:{row:Row}) {
  return <div className="stack"><span>{displayDate(row.start_date)} – {displayDate(row.end_date)}</span>
    {row.status==="active"&&overdue(row.end_date)&&<span className="warning inline-icon"><AlertTriangle size={13}/> Past end date</span>}</div>
}
function loadWarning(state:ReturnType<typeof useCRM>["state"],row:Row,role:RoleNeed) {
  return Boolean(row.status==="active"&&role.employee&&bookedFte(state,role.employee,row.start_date||"",row.end_date||"")>1)
}
export function Projects() {
  const {state,location,setQuery}=useCRM()
  const query=location.query
  const status=query.status||"active"
  const rows=state.projects.filter(row=>row.status===status && (!query.kind||query.kind==="all"||query.kind===row.kind) &&
    (!query.lead||query.lead==="all"||query.lead===row.lead))
  const create=useProjectEditor()
  return <><PageHead title="Projects" description="Delivery periods, project teams and role needs." actions={<Button variant="primary" onClick={create}><Plus size={16}/> New project</Button>}/>
    <div className="tabs list-toolbar">{projectStatuses.map(value=><Button key={value} variant="ghost" className={"tab "+(value===status?"active":"")}
      onClick={()=>setQuery("status",value)}>{label(value)}</Button>)}</div>
    <div className="filter-bar"><Filter name="Kind" value={query.kind||"all"} choices={[all("All kinds"),...options(["external","internal"])]} onChange={value=>setQuery("kind",value)}/>
      <Filter name="Lead" value={query.lead||"all"} choices={[all("All leads"),...userOptions(state)]} onChange={value=>setQuery("lead",value)}/></div>
    <DataTable rows={rows} keyOf={row=>row.id} defaultSort={nameOrder} columns={[
      {key:"name",title:"Name",value:row=>row.name,render:row=><div className="stack"><Anchor href={"/projects/"+row.id} className="record-link">{row.name}</Anchor>
        <ProjectCompany row={row}/>{row.kind==="external"&&!row.opportunity&&<small>No opportunity</small>}</div>},
      {key:"kind",title:"Kind",value:row=>row.kind||"",render:row=>label(row.kind)},
      {key:"period",title:"Delivery period",value:row=>row.start_date||"",render:row=><ProjectDate row={row}/>},
      {key:"staffing",title:"Staffing",value:row=>row.roles?.filter(role=>role.employee).length||0,render:row=><div className="stack">
        <span>{row.roles?.filter(role=>role.employee).length||0} of {row.roles?.length||0} filled</span><TeamStrip roles={row.roles||[]}/>
        {row.roles?.some(role=>loadWarning(state,row,role))&&<span className="warning">Over-allocated</span>}</div>},
      {key:"lead",title:"Lead",value:row=>userName(state,row.lead),render:row=>userName(state,row.lead)},
      {key:"status",title:"Status",value:row=>row.status||"",render:row=><Badge tone={statusTone(row.status)}>{label(row.status)}</Badge>},
    ]} empty={<Empty action={<Button onClick={create}>New project</Button>}>No {status} projects.</Empty>}/>
  </>
}
function RoleRequirements({role}:{role:RoleNeed}) {
  const {state}=useCRM()
  const items=role.required_items.map(req=>({req,item:state.items.find(value=>value.id===req.item)}))
  return <span className="chips">{items.filter(part=>part.item?.kind==="skill").map(({req,item})=><Badge key={req.item}>{item?.name} {req.minimum_level}+</Badge>)}
    {items.some(part=>part.item?.kind==="technology")&&<Badge>{items.filter(part=>part.item?.kind==="technology").map(({req,item})=>item?.name+" "+req.minimum_level+"+").join(" or ")}</Badge>}</span>
}
function Roles({project}:{project:Row}) {
  const {state,open,act,say}=useCRM()
  const roles=project.roles||[]
  const canEdit=project.status==="active"
  function edit(role?:RoleNeed) {
    const active=state.items.filter(item=>item.active||role?.required_items.some(value=>value.item===item.id))
    const init:Values={fte:role?.fte??1}
    for(const requirement of role?.required_items||[])init[requirement.item]=requirement.minimum_level
    open({title:role?"Edit role need":"Add role need",initial:init,
      description:"Every required skill must match. If several technologies are selected, one must match.",
      fields:[{key:"fte",label:"FTE share",type:"select",required:true,options:[0.2,0.4,0.6,0.8,1].map(value=>({value:String(value),label:value.toFixed(1)}))},
        ...active.map((item):FieldSpec=>({key:item.id,label:item.name,type:"select",options:[{value:"",label:"Not required"},...levels.slice(1).map((label,i)=>({value:String(i+1),label}))]}))],
      run:values=>act({action:"role",entity:"projects",id:project.id,values:{role:role?.id,fte:values.fte,
        required_items:active.filter(item=>Number(values[item.id])>0).map(item=>({item:item.id,minimum_level:Number(values[item.id])}))}}),
    })
  }
  function pick(role:RoleNeed) {
    const candidates=state.employees.map(employee=>({employee,score:employeeScore(state,employee,role.required_items)}))
      .filter(part=>part.score>=0).sort((a,b)=>b.score-a.score||nameOrder(a.employee,b.employee))
    if (!candidates.length) {
      open({title:"Pick an employee",description:"No employee has the required skills and technologies.",submit:"Edit role need",
        run:async()=>undefined,after:()=>edit(role)})
      return
    }
    open({title:"Pick an employee",initial:{employee:role.employee||""},fields:[
      {key:"employee",type:"select",options:[{value:"",label:"Unfilled"},...candidates.map(({employee})=>({
        value:employee.id,label:employee.name+" · "+bookedFte(state,employee.id,project.start_date||"",project.end_date||"",role.id).toFixed(1)+" FTE booked · "+
          role.required_items.map(req=>(state.items.find(item=>item.id===req.item)?.name||"")+" "+(employee.levels?.[req.item]||0)).join(", "),
      }))]},
    ],run:values=>act({action:"role",entity:"projects",id:project.id,values:{role:role.id,employee:values.employee}}),after:()=>say("Staffing updated.")})
  }
  function remove(role:RoleNeed) {
    open({title:"Remove role need",description:"This role and its staffing assignment will be removed.",submit:"Remove role",
      run:()=>act({action:"remove_role",entity:"projects",id:project.id,values:{role:role.id}})})
  }
  return <Card id="roles" title="Roles needed" action={canEdit?<Button onClick={()=>edit()}><Plus size={14}/> Add role</Button>:undefined}>
    {roles.length?<div className="roles-list">{roles.map(role=>{
      const employee=findRow(state,"employees",role.employee)
      return <div key={role.id} className="role-line"><div className="stack"><RoleRequirements role={role}/><small>{role.fte.toFixed(1)} FTE</small></div>
        <div className="stack">{employee?<EmployeeName row={employee}/>:<span className="warning">Not filled</span>}
          {employee&&employeeScore(state,employee,role.required_items)<0&&<small className="warning">No longer meets the requirements</small>}
          {loadWarning(state,project,role)&&<small className="warning">Over-allocated</small>}</div>
        {canEdit&&<div className="row"><Button onClick={()=>pick(role)}>{role.employee?"Change pick":"Pick employee"}</Button>
          <Button variant="ghost" onClick={()=>edit(role)}>Edit</Button><Button variant="ghost" onClick={()=>remove(role)}>Remove</Button></div>}
      </div>
    })}</div>:<Empty>No role needs yet.</Empty>}
  </Card>
}
export function ProjectPage({row}:{row:Row}) {
  const {state,open,act}=useCRM()
  const edit=useProjectEditor(row)
  const status=(next:string)=>open({
    title:({active:"Resume project",suspended:"Suspend project",completed:"Complete project",cancelled:"Cancel project"})[next]||"Change project status",
    description:next==="completed"?"Completing this project makes it read-only.":undefined,
    fields:next==="suspended"||next==="cancelled"?[{key:"reason",type:"textarea",required:true}]:[],
    run:values=>act({action:"project_status",entity:"projects",id:row.id,values:{...values,status:next}}),
  })
  const opp=findRow(state,"opportunities",row.opportunity)
  const process=opp&&state.processes.find(item=>item.opportunity===opp.id&&item.type==="project_start"&&item.status==="running")
  return <><Back area="projects"/><PageHead title={row.name} description={<ProjectCompany row={row}/>}
    actions={row.status==="active"?<><Button onClick={edit}>Edit project</Button><Button onClick={()=>status("suspended")}>Suspend</Button>
      <Button variant="primary" onClick={()=>status("completed")}>Complete project</Button>
      {!row.opportunity&&<Button variant="ghost" onClick={()=>status("cancelled")}>Cancel project</Button>}</>:row.status==="suspended"?<Button variant="primary" onClick={()=>status("active")}>Resume project</Button>:undefined}>
    <div className="row detail-badges"><Badge>{label(row.kind)}</Badge><Badge tone={statusTone(row.status)}>{label(row.status)}</Badge>
      <span>Lead · {userName(state,row.lead)}</span><TeamStrip roles={row.roles||[]}/></div></PageHead>
    <Card title="Delivery period" action={row.status==="active"?<Button onClick={edit}>Edit dates</Button>:undefined}>
      <ProjectDate row={row}/>{row.status_reason&&<p>{row.status_reason}</p>}{opp&&<div className="row detail-actions">
        <Anchor href={"/opportunities/"+opp.id}>{opp.name}</Anchor>{process&&<Anchor href={"/processes/"+process.id}>Project start</Anchor>}</div>}
    </Card>
    <Roles project={row}/><Timeline entity="projects" row={row}/>
  </>
}

const openTasks=(process:Process)=>process.tasks.filter(task=>task.status==="open")
const activeTasks=(process:Process)=>openTasks(process).filter(task=>task.stage===process.stage)
const mandatoryProgress=(process:Process)=>process.tasks.filter(task=>task.mandatory&&task.status!=="open").length
function Progress({process}:{process:Process}) {
  const total=process.tasks.filter(task=>task.mandatory).length
  const finished=mandatoryProgress(process)
  return <span className="progress-value"><progress value={finished} max={total||1}/><span>{finished}/{total}</span></span>
}
function ProcessLabel({process}:{process:Process}) {
  return <div className="row"><Badge tone={statusTone(process.status)}>{label(process.status)}</Badge>{process.status==="running"&&process.escalated&&<Badge tone="warning">Escalated</Badge>}
    {process.status==="running"&&openTasks(process).some(task=>overdue(task.due_date))&&<Badge tone="overdue">Overdue</Badge>}</div>
}
function useStart(row:Row) {
  const {actor,state,open,act,go}=useCRM()
  return (type:ProcessType)=>open({
    title:"Start "+label(type).toLowerCase(),initial:{question_round:true},
    fields:type==="rfp_response"?rfpFields(state,row.owner):[
      {key:"reviewer",label:"Independent reviewer",type:"select",required:true,options:userOptions(state,actor)},
    ],submit:"Start process",run:values=>act({action:"start_process",entity:"opportunities",id:row.id,values:{...values,type}}),
    after:result=>go("/processes/"+(result as {id:string}).id),
  })
}
export function ProcessSummary({row,entity}:{row:Row;entity:string}) {
  const {state}=useCRM()
  const start=useStart(row)
  const ids=entity==="companies"?state.opportunities.filter(opp=>opp.company===row.id).map(opp=>opp.id):[row.id]
  const processes=state.processes.filter(process=>ids.includes(process.opportunity))
  const review=entity==="opportunities"&&isOpen(row)&&!row.archived&&!runningProcess(state,row.id,"proposal_review")
  const rfp=entity==="opportunities"&&isOpen(row)&&row.rfp&&!row.archived&&!runningProcess(state,row.id,"rfp_response")
  return <Card title="Processes" action={review||rfp?<div className="row">
    {review&&<Button onClick={()=>start("proposal_review")}><Plus size={14}/> Proposal review</Button>}
    {rfp&&<Button onClick={()=>start("rfp_response")}><Plus size={14}/> RFP response</Button>}</div>:undefined}>
    {processes.length?<div className="linked-list">{processes.map(process=><div key={process.id} className="row split">
      <Anchor href={"/processes/"+process.id}>{label(process.type)}{entity==="companies"?" · "+findRow(state,"opportunities",process.opportunity)?.name:""}</Anchor>
      <ProcessLabel process={process}/></div>)}</div>:<Empty>No processes yet.</Empty>}
  </Card>
}
function ModelMap({type}:{type:ProcessType}) {
  return <div className="model-map">{templates[type].stages.map(stage=><div key={stage}><h3>{label(stage)}</h3>
    <ul>{templates[type].tasks.filter(task=>task.stage===stage).map(task=><li key={task.key}>{task.title}
      <small>{task.from?(task.offset<0?Math.abs(task.offset)+" days before ":task.offset+" days after ")+
        (task.from==="decision"?"start or earlier if questions close first":task.from+" date"):task.offset+" days after start"}
      {task.independent?" · Independent review":""}</small></li>)}</ul></div>)}</div>
}
export function Processes() {
  const {state,actor,location,setQuery}=useCRM()
  const query=location.query
  const status=query.status||"running"
  const owner=query.owner||"my"
  const statuses=[...processStatuses,"models"]
  const rows=state.processes.filter(process=>process.status===status && (owner==="all"||process.owner===(owner==="my"?actor:owner)) &&
    (!query.stage||query.stage==="all"||process.stage===query.stage) && (!query.type||query.type==="all"||process.type===query.type) &&
    (query.overdue!=="yes"||openTasks(process).some(task=>overdue(task.due_date))) && (query.escalated!=="yes"||process.escalated))
  const running=state.processes.filter(process=>process.status==="running")
  const complete=state.processes.filter(process=>process.status==="completed"&&process.ended_at&&quarter(today(process.ended_at?new Date(process.ended_at):undefined))===quarter(today())).length
  return <><PageHead title="Processes" description={running.length+" running · "+running.filter(process=>openTasks(process).some(task=>overdue(task.due_date))).length+
    " overdue · "+running.filter(process=>process.escalated).length+" escalated · "+complete+" completed this quarter"}/>
    <div className="tabs list-toolbar">{statuses.map(value=><Button variant="ghost" key={value} onClick={()=>setQuery("status",value)}
      className={"tab "+(status===value?"active":"")}>{value==="models"?"Process models":label(value)}</Button>)}</div>
    {status==="models"?<div className="stack">{processTypes.map(type=><Card key={type} title={label(type)}><ModelMap type={type}/></Card>)}</div>:<>
      <div className="filter-bar">
        <Filter name="Owner" value={owner} choices={[{value:"my",label:"My processes"},all("All owners"),...userOptions(state)]} onChange={value=>setQuery("owner",value)}/>
        <Filter name="Type" value={query.type||"all"} choices={[all("All types"),...options(processTypes)]} onChange={value=>setQuery("type",value)}/>
        <Filter name="Stage" value={query.stage||"all"} choices={[all("All stages"),...options([...new Set(Object.values(templates).flatMap(template=>template.stages))])]} onChange={value=>setQuery("stage",value)}/>
        <Filter name="Overdue" value={query.overdue||"all"} choices={[all("All"),{value:"yes",label:"Overdue only"}]} onChange={value=>setQuery("overdue",value)}/>
        <Filter name="Escalated" value={query.escalated||"all"} choices={[all("All"),{value:"yes",label:"Escalated only"}]} onChange={value=>setQuery("escalated",value)}/>
      </div><DataTable rows={rows} keyOf={process=>process.id} defaultSort={(a,b)=>status==="running"?
        Number(Boolean(b.escalated))-Number(Boolean(a.escalated))||Number(overdue(nextDate(b)))-Number(overdue(nextDate(a)))||(nextDate(a)||"9999").localeCompare(nextDate(b)||"9999"):
        (b.ended_at||"").localeCompare(a.ended_at||"")} columns={[
        {key:"opportunity",title:"Opportunity",value:process=>findRow(state,"opportunities",process.opportunity)?.name||"",render:process=>{
          const row=findRow(state,"opportunities",process.opportunity)
          return <div className="stack"><Anchor href={"/processes/"+process.id} className="record-link">{row?.name}</Anchor><CompanyName id={row?.company}/></div>
        }},
        {key:"type",title:"Type",value:process=>process.type,render:process=>label(process.type)},
        {key:"stage",title:"Stage",value:process=>process.stage,render:process=><div className="stack"><span>{label(process.stage)}</span>
          {status==="running"&&<small>{activeTasks(process).length} open{activeTasks(process).length?": "+activeTasks(process).slice(0,2).map(task=>task.title).join(", "):""}</small>}</div>},
        {key:"progress",title:"Progress",value:mandatoryProgress,render:process=><Progress process={process}/>},
        {key:"due",title:status==="running"?"Next due":"Ended",value:process=>status==="running"?nextDate(process)||"9999":process.ended_at||"",
          render:process=>displayDate(status==="running"?nextDate(process):process.ended_at)},
        {key:"owner",title:"Owner",value:process=>userName(state,process.owner),render:process=>userName(state,process.owner)},
        {key:"started",title:"Started",value:process=>process.started_at,render:process=>displayDate(process.started_at)},
        {key:"flags",title:"Status",render:process=><ProcessLabel process={process}/>},
      ]} empty={<Empty>No {status} processes match these filters.</Empty>}/>
    </>}
  </>
}
export function MyTasks() {
  const {state,actor,location,setQuery}=useCRM()
  const query=location.query
  const owner=query.assignee||"my"
  const status=query.status||"open"
  const rows=state.processes.flatMap(process=>process.tasks
    .filter(task=>(owner==="all"||task.assignee===(owner==="my"?actor:owner)) && (status==="all"||task.status===status) &&
      (task.status!=="open"||process.status==="running") && (query.overdue!=="yes"||overdue(task.due_date)) &&
      (!query.type||query.type==="all"||query.type===process.type) && (!query.stage||query.stage==="all"||query.stage===task.stage))
    .map(task=>({process,task,opp:findRow(state,"opportunities",process.opportunity)})))
  return <><PageHead title="My tasks" description="Follow up on the work assigned to you across processes."/>
    <div className="filter-bar"><Filter name="Assignee" value={owner} choices={[{value:"my",label:"My tasks"},all("All assignees"),...userOptions(state)]} onChange={value=>setQuery("assignee",value)}/>
      <Filter name="Status" value={status} choices={[all("All statuses"),...options(["open","done","skipped"])]} onChange={value=>setQuery("status",value)}/>
      <Filter name="Process type" value={query.type||"all"} choices={[all("All types"),...options(processTypes)]} onChange={value=>setQuery("type",value)}/>
      <Filter name="Stage" value={query.stage||"all"} choices={[all("All stages"),...options([...new Set(Object.values(templates).flatMap(template=>template.stages))])]} onChange={value=>setQuery("stage",value)}/>
      <Filter name="Overdue" value={query.overdue||"all"} choices={[all("All tasks"),{value:"yes",label:"Overdue only"}]} onChange={value=>setQuery("overdue",value)}/></div>
    <DataTable rows={rows} keyOf={item=>item.task.id} defaultSort={(a,b)=>a.task.due_date.localeCompare(b.task.due_date)} columns={[
      {key:"task",title:"Task",value:item=>item.task.title,render:item=><Anchor href={"/processes/"+item.process.id+"?task="+item.task.id} className="record-link">{item.task.title}</Anchor>},
      {key:"opportunity",title:"Opportunity",value:item=>item.opp?.name||"",render:item=><div className="stack">{item.opp?.name}<CompanyName id={item.opp?.company}/></div>},
      {key:"type",title:"Process",value:item=>item.process.type,render:item=>label(item.process.type)},
      {key:"stage",title:"Stage",value:item=>item.task.stage,render:item=>label(item.task.stage)},
      {key:"due",title:"Due date",value:item=>item.task.due_date,render:item=><span className={overdue(item.task.due_date)&&item.task.status==="open"?"overdue":""}>{displayDate(item.task.due_date)}</span>},
      {key:"assignee",title:"Assignee",value:item=>userName(state,item.task.assignee),render:item=>userName(state,item.task.assignee)},
      {key:"status",title:"Status",value:item=>item.task.status,render:item=><Badge tone={item.task.status==="done"?"success":""}>{label(item.task.status)}</Badge>},
    ]} empty={<Empty>No tasks match these filters.</Empty>}/>
  </>
}

function taskFields(task:Task,state:ReturnType<typeof useCRM>["state"]):FieldSpec[] {
  const notes:FieldSpec={key:"note",type:"textarea"}
  const date=(key:string):FieldSpec=>({key,type:"date",required:true})
  switch(task.key) {
    case "announce": return [{...notes,label:"Paste the text of the email you sent",required:true}]
    case "communicate": return [{key:"recipients",label:"Email addresses"},{...notes,label:"Paste the text of the email you sent",required:true}]
    case "invoice": return [{key:"invoice_email",type:"email",required:true},{key:"customer_reference"},{key:"payment_term_days",type:"number",min:0,max:365}]
    case "dates": return [date("start_date"),date("end_date"),notes]
    case "contract": return [date("contract_signed_date"),{key:"reference",label:"Contract or order reference"},notes]
    case "meeting": return [date("meeting_date"),{key:"attendees"},notes]
    case "handover": return [{key:"lead",label:"Delivery lead",type:"select",options:userOptions(state),required:true},{...notes,label:"Handover note",required:true}]
    case "register": return [{key:"reference",required:true},{key:"documents",label:"Where the documents are kept",required:true},
      {key:"deal_value",label:"Estimated contract value (€)",type:"number",min:0},{key:"expected_close_date",label:"Customer decision date",type:"date"},notes]
    case "bid": return [{key:"panel",label:"Panel members",type:"multi",required:true,options:[...userOptions(state),...recordsOptions(state.employees.filter(row=>row.active))]},
      {key:"strategic_fit",type:"select",required:true,options:options(["strong","partial","weak"])},{key:"fit_reason",label:"Why take part in this tender?",type:"textarea",required:true},
      {key:"requirements",type:"select",required:true,options:options(["fully_met","met_with_gaps","not_met"])},{key:"requirements_reason",label:"Requirements and gaps",type:"textarea",required:true},
      {key:"chance",label:"Chance of winning",type:"select",required:true,options:options(["high","medium","low"])},{key:"chance_reason",label:"Explain our chances",type:"textarea",required:true},
      {key:"decision",type:"select",required:true,options:options(["bid","no_bid"])},{key:"decision_reason",type:"textarea",required:true},
      {key:"bid_reason",label:"Explain why the panel decides to bid anyway",type:"textarea",required:true,show:values=>values.decision==="bid"&&(values.requirements==="not_met"||values.chance==="low")},
      {key:"confirm_no_bid",label:"I confirm that No-bid cancels the process",type:"check",required:true,show:values=>values.decision==="no_bid"}]
    case "feedback": return [{...notes,required:true}]
    case "submit": return [{...notes,label:"How and when the response was submitted",required:true}]
    default: return [notes]
  }
}
function TaskFocus({task,process,opp,project}:{task:Task;process:Process;opp:Row;project?:Row}) {
  const {state,actor,open,act,say}=useCRM()
  const closeStage=useStage(opp)
  const company=findRow(state,"companies",opp.company)
  const writable=process.status==="running"&&task.status==="open"
  const defaultValues:Values=task.key==="invoice"?{invoice_email:company?.invoice_email,customer_reference:company?.customer_reference,payment_term_days:company?.payment_term_days}:
    task.key==="dates"?{start_date:project?.start_date,end_date:project?.end_date}:
    task.key==="handover"?{lead:project?.lead}:task.key==="bid"?{panel:[actor]}:{}
  const [input,setInput]=useState<Values>(defaultValues)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState("")
  const fields=taskFields(task,state)
  const missing=fields.some(field=>(!field.show||field.show(input))&&field.required&&
    (field.type==="check"?!input[field.key]:field.type==="multi"?!Array.isArray(input[field.key])||!(input[field.key] as unknown[]).length:!String(input[field.key]??"").trim()))
  const blocked=task.key==="roles"&&!project?.roles?.length?"Add at least one role need first.":
    task.key==="staff"&&(!project?.roles?.length||project.roles.some(role=>!role.employee))?"Pick an employee for every role need first.":
    task.key==="touch"&&!opp.next_action?"Set a next action on the opportunity first.":
    task.independent&&task.assignee!==actor?"Only the independent reviewer can complete this task.":
    task.key==="bid"&&process.owner!==actor?"The process owner records the decision.":""
  const run=(mode:string,values:Values)=>act({action:"task_update",id:process.id,values:{...values,task:task.id,mode}})
  const complete=async()=>{
    setSaving(true);setError("")
    try {
      await run("done",input)
      say("Task completed.")
      if(input.decision==="no_bid") open({title:"Close opportunity as Lost?",description:"The no-bid decision has been recorded and the process cancelled.",
        submit:"Close as Lost",run:async()=>undefined,after:()=>closeStage("lost")})
    } catch (issue) {setError(issue instanceof Error?issue.message:"Task could not be completed.")}
    finally {setSaving(false)}
  }
  const edit=()=>open({title:"Edit task",initial:{assignee:task.assignee,due_date:task.due_date},
    fields:[{key:"assignee",type:"select",required:true,options:userOptions(state,task.independent?process.owner:"")},{key:"due_date",type:"date",required:true}],
    run:values=>run("edit",values)})
  const skip=()=>open({title:"Skip task",fields:[{key:"note",label:"Reason",type:"textarea",required:task.mandatory}],
    submit:"Skip task",run:values=>run("skip",values)})
  const communicate=task.key==="announce"||task.key==="communicate"
  const recipients=opp.linked_contacts?.filter(link=>link.role==="decision_maker").map(link=>findRow(state,"contacts",link.contact)?.email).filter(Boolean).join(", ")
  const subject=task.key==="announce"?"We won "+opp.name+" at "+company?.name:"Thank you, "+company?.name
  const copy=task.key==="announce"?("Good news: "+company?.name+" has chosen us for "+opp.name+(opp.deal_value==null?"":" with a value of "+formatMoney(opp.deal_value))+
    ". "+userName(state,opp.owner)+" led the deal. Scheduling and kickoff are next."):
    "Thank you for choosing us for "+opp.name+". We are looking forward to working with you. Next, we will agree the dates and the team with you, and plan the kickoff."
  const [draft,setDraft]=useState(copy)
  const [draftSubject,setDraftSubject]=useState(subject)
  return <div className="stack focus-panel">
    <Card title={task.title} action={writable?<div className="row"><Button onClick={edit}>Edit task</Button><Button variant="ghost" onClick={skip}>Skip</Button></div>:undefined}>
      <div className="row task-meta"><Badge tone={task.status==="done"?"success":""}>{label(task.status)}</Badge><span>{userName(state,task.assignee)}</span>
        <span className={overdue(task.due_date)&&writable?"overdue":""}>Due {displayDate(task.due_date)}</span>{task.mandatory&&<Badge>Mandatory</Badge>}
        {task.independent&&<Badge>Independent review</Badge>}</div>
      {task.description&&<p>{task.description}</p>}
      {writable?<form className="task-form" onSubmit={event=>{event.preventDefault();void complete()}}>
        {communicate&&<div className="message-preview stack"><Field field={{key:"draft_subject",label:"Draft subject"}} value={draftSubject} onChange={value=>setDraftSubject(String(value))}/>
          <Field field={{key:"draft_message",label:"Draft message",type:"textarea"}} value={draft} onChange={value=>setDraft(String(value))}/>
          {task.key==="communicate"&&recipients&&<p>Recipients · {recipients}</p>}<Button onClick={()=>void navigator.clipboard.writeText(draftSubject+"\n\n"+draft).then(()=>say("Draft copied.")).catch(()=>say("Clipboard unavailable."))}>Copy draft</Button></div>}
        {task.key==="touch"&&<Anchor href={"/opportunities/"+opp.id}>Open opportunity to set a next action</Anchor>}
        {fields.filter(field=>!field.show||field.show(input)).map(field=><Field key={field.key} field={field} value={input[field.key]}
          onChange={value=>setInput(previous=>({...previous,[field.key]:value}))}/>)}
        {error&&<p className="error" role="alert">{error}</p>}
        <div className="row"><Button variant="primary" type="submit" disabled={saving||missing||Boolean(blocked)}><Check size={15}/>{saving?"Saving…":"Done"}</Button>
          {(blocked||missing)&&<small>{blocked||"Fill in the required fields to finish."}</small>}</div>
      </form>:<div className="stack"><p>{task.closed_at?label(task.status)+" "+displayDate(task.closed_at)+" by "+userName(state,task.closed_by):"This process is read-only."}</p>
        {task.closing_note&&<p>{task.closing_note}</p>}{task.answers&&<TaskAnswers answers={task.answers}/>}</div>}
    </Card>
    {project && ["roles","staff","dates"].includes(task.key) && <Roles project={project}/>}
  </div>
}
function TaskAnswers({answers}:{answers:Values}) {
  const {state}=useCRM()
  return <dl className="details-grid">{Object.entries(answers).filter(([,value])=>value!==null&&value!=="").map(([key,value])=><div key={key}>
    <dt>{label(key)}</dt><dd>{key==="panel"&&Array.isArray(value)?value.map(id=>findRow(state,"employees",id)?.name||userName(state,id)).join(", "):String(value)}</dd>
  </div>)}</dl>
}
const daysBetween=(first:string,second:string)=>Math.round((Date.parse(second+"T12:00:00Z")-Date.parse(first+"T12:00:00Z"))/86400000)

function ProcessHistory({process}:{process:Process}) {
  const {state}=useCRM()
  const flow=templates[process.type].stages
  return <Card title="History"><div className="history-stages">
    {flow.map((stage,index)=>{
      const start=index===0?process.started_at:process.stages_completed[flow[index-1]]
      const end=process.stages_completed[stage]
      const until=end || (process.stage===stage?process.ended_at:undefined)
      const elapsed=start?daysBetween(today(new Date(start)),until?today(new Date(until)):today()):null
      return <section key={stage}><h3>{label(stage)}</h3>
        <p className="subtle">{start?"Started "+displayDate(start):"Pending"}{end?" · Completed "+displayDate(end):""}
          {elapsed===null?"":" · "+elapsed+(elapsed===1?" day":" days")}</p>
        <div className="linked-list">{process.tasks.filter(task=>task.stage===stage).map(task=>{
          const closed=task.closed_at?today(new Date(task.closed_at)):""
          const late=closed?daysBetween(task.due_date,closed):0
          return <div key={task.id}>
            <strong>{task.title}</strong><p className="subtle">Planned {displayDate(task.due_date)}{closed?
              " · "+label(task.status)+" "+displayDate(closed)+" by "+userName(state,task.closed_by)+(late>0?" · "+late+" days late":" · On time"):""}</p>
            {task.closing_note&&<p>{task.closing_note}</p>}{task.answers&&<TaskAnswers answers={task.answers}/>}
          </div>
        })}</div>
      </section>
    })}
  </div><div className="linked-list">{[...process.history].sort((a,b)=>a.created_at.localeCompare(b.created_at)).map(entry=><div key={entry.id}>
    <strong>{entry.detail}</strong><p className="subtle">{userName(state,entry.actor)} · {displayDate(entry.created_at)}</p></div>)}</div></Card>
}

export function ProcessPage({id}:{id:string}) {
  const {state,location,setQuery,open,act}=useCRM()
  const process=state.processes.find(item=>item.id===id)
  const opp=process&&findRow(state,"opportunities",process.opportunity)
  if (!process||!opp) return <><Back area="processes"/><Empty>Process not found.</Empty></>
  const project=linkedProject(state,opp.id)
  const running=process.status==="running"
  const flow=templates[process.type].stages
  const selected=location.query.task
  const next=activeTasks(process)[0]||openTasks(process)[0]
  const task=process.tasks.find(item=>item.id===selected)||(selected?undefined:next||process.tasks[0])
  const openAction=(action:string)=>()=>{
    const configs:Record<string,{title:string;initial?:Values;fields:FieldSpec[]}>={
      task_add:{title:"Add task",initial:{stage:process.stage,assignee:process.owner},fields:[{key:"title",required:true},{key:"description",type:"textarea"},
        {key:"stage",type:"select",options:options(flow.slice(flow.indexOf(process.stage))),required:true},{key:"assignee",type:"select",options:userOptions(state),required:true},
        {key:"due_date",type:"date",required:true}]},
      process_owner:{title:"Change process owner",initial:{owner:process.owner},fields:[{key:"owner",type:"select",options:userOptions(state),required:true}]},
      process_cancel:{title:"Cancel process",fields:[{key:"reason",type:"textarea",required:true}]},
      rfp_dates:{title:"Change key dates",initial:process.rfp,fields:rfpFields(state,process.owner,undefined,true)},
    }
    open({...configs[action],run:values=>act({action,id,values})})
  }
  return <><Back area="processes"/><PageHead title={label(process.type)} description={<span className="row">
    <Anchor href={"/opportunities/"+opp.id}>{opp.name}</Anchor><CompanyName id={opp.company}/></span>}
    actions={running?<><Button onClick={openAction("task_add")}><Plus size={15}/> Add task</Button><Button onClick={openAction("process_owner")}>Change owner</Button>
      <Button variant="ghost" onClick={openAction("process_cancel")}>Cancel process</Button></>:undefined}>
    <div className="row detail-badges"><ProcessLabel process={process}/><span>Owner · {userName(state,process.owner)}</span><span>Started {displayDate(process.started_at)}</span><Progress process={process}/></div></PageHead>
    {process.rfp&&<Card title="RFP dates" action={running?<Button onClick={openAction("rfp_dates")}>Change dates</Button>:undefined}>
      <div className="row wrap"><span>Questions · {displayDate(process.rfp.question_deadline)}</span><span>Submission · {displayDate(process.rfp.submission_deadline)}</span>
        <span>Presentation · {displayDate(process.rfp.presentation_date)}</span></div></Card>}
    <div className="process-layout">
      <aside className="task-nav card">
        <Button variant="ghost" className={"task-tab "+(selected==="collected"?"active":"")} onClick={()=>setQuery("task","collected")}>Collected so far <ChevronRight size={14}/></Button>
        {flow.map(stage=><section key={stage}><h2>{label(stage)} {process.stages_completed[stage]&&<Check size={14}/>}</h2>
          {process.tasks.filter(item=>item.stage===stage).map(item=><Button key={item.id} variant="ghost"
            className={"task-tab "+(task?.id===item.id?"active":"")} onClick={()=>setQuery("task",item.id)}>
            {item.status==="done"?<Check size={15}/>:<Clock size={15} className={overdue(item.due_date)&&item.status==="open"?"overdue":""}/>}
            <span>{item.title}<small>{label(item.status)} · {displayDate(item.due_date)}</small></span></Button>)}
          {!process.tasks.some(item=>item.stage===stage)&&<small>Not needed</small>}</section>)}
        <Button variant="ghost" className="task-tab" onClick={()=>setQuery("task","map")}><GitBranch size={16}/> Process map</Button>
        <Button variant="ghost" className="task-tab" onClick={()=>setQuery("task","history")}>History</Button>
      </aside>
      {selected==="map"?<Card title="Process map"><ModelMap type={process.type}/></Card>:
        selected==="history"?<ProcessHistory process={process}/>:
        selected==="collected"?<Card title="Collected so far">
          {project&&<div className="stack"><ProjectDate row={project}/><TeamStrip roles={project.roles||[]}/><Anchor href={"/projects/"+project.id}>View delivery details</Anchor></div>}
          <div className="linked-list">{process.tasks.map(item=><div key={item.id}><strong>{item.title}</strong>
            <p className="subtle">{item.status==="open"?"Still to complete":label(item.status)}</p>{item.closing_note&&<p>{item.closing_note}</p>}{item.answers&&<TaskAnswers answers={item.answers}/>}</div>)}</div>
        </Card>:task?<TaskFocus key={task.id} task={task} process={process} opp={opp} project={project}/>:<Empty>No tasks to display.</Empty>}
    </div>
  </>
}

export function Settings() {
  const {state,open,act,say}=useCRM()
  const [busy,setBusy]=useState(false)
  const [companyName,setCompanyName]=useState(state.our_company.name)
  const appearance=async(key:string,value:string)=>{
    setBusy(true)
    try {await act({action:"appearance",values:{[key]:value}});say("Appearance saved.")}
    catch (error) {say(error instanceof Error?error.message:"Could not save appearance.")}
    finally {setBusy(false)}
  }
  const catalog=(key:"propositions"|"items",id?:string,kind?:string)=>{
    const item=state[key].find(value=>value.id===id)
    open({title:(item?"Edit ":"Add ")+(key==="propositions"?"proposition":kind==="technology"?"technology":"skill"),
      initial:{name:item?.name||"",active:item?.active??true},
      fields:[{key:"name",required:true},{key:"active",type:"check"}],
      run:values=>act({action:"catalog",values:{...values,id,kind,catalog:key}}),
    })
  }
  const prefs=Object.entries(appearanceValues) as [keyof Appearance,string[]][]
  return <><PageHead title="Settings" description="Shared preferences and lists for the sales workspace."/>
    <div className="detail-grid">
      <Card title="Appearance"><div className="theme-grid">{appearanceValues.theme.map(theme=><button type="button" className={"theme-tile "+(theme===state.appearance.theme?"active":"")}
        data-preview={theme} key={theme} aria-pressed={theme===state.appearance.theme} disabled={busy} onClick={()=>void appearance("theme",theme)}>
        <span className="theme-swatch"/>{theme}</button>)}</div>
        <div className="pref-grid">{prefs.filter(([key])=>key!=="theme").map(([key,values])=><Filter key={key} name={label(key)}
          value={state.appearance[key]} choices={values.map(value=>({value,label:value}))} onChange={value=>void appearance(key,value)}/>)}</div>
      </Card>
      <Card title="Our company"><form className="row wrap" onSubmit={event=>{event.preventDefault();void act({action:"our_company",values:{name:companyName}}).then(()=>say("Company name saved.")).catch(error=>say(error.message))}}>
        <Field field={{key:"our_company_name",label:"Name of our company"}} value={companyName} onChange={value=>setCompanyName(String(value))}/>
        <Button type="submit">Save name</Button></form><ImageControl target="our-company" kind="logo"/>
        {state.our_company.name&&<div className="identity"><Person key={state.our_company.logo} name={state.our_company.name} avatar={state.our_company.logo}
          round={false} size={40}/><strong>{state.our_company.name}</strong></div>}
      </Card>
      <Card title="Propositions" action={<Button onClick={()=>catalog("propositions")}><Plus size={15}/> Add proposition</Button>}>
        <div className="linked-list">{state.propositions.map(item=><div key={item.id} className="row split"><span>{item.name} {!item.active&&<Badge>Inactive</Badge>}</span>
          <Button variant="ghost" onClick={()=>catalog("propositions",item.id)}>Edit</Button></div>)}</div>
      </Card>
      <Card title="Skills and technologies">{["skill","technology"].map(kind=><section key={kind} className="settings-group">
        <div className="row split"><h3>{kind==="skill"?"Skills":"Technologies"}</h3><Button onClick={()=>catalog("items",undefined,kind)}><Plus size={15}/> Add {kind}</Button></div>
        <div className="linked-list">{state.items.filter(item=>item.kind===kind).map(item=><div key={item.id} className="row split">
          <span>{item.name} {!item.active&&<Badge>Inactive</Badge>} <small> · {state.employees.filter(row=>(row.levels?.[item.id]||0)>0).length} employees</small></span>
          <Button variant="ghost" onClick={()=>catalog("items",item.id,kind)}>Edit</Button></div>)}</div>
      </section>)}</Card>
    </div></>
}
