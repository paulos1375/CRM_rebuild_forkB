import {
  actionTypes, appearanceValues, contactRoles, employeeScore, findRow, isOpen, label, linkedProject,
  lostReasons, nameKey, plusDays, priorities, processTypes, relationships, runningProcess, sizes,
  stages, today, wonReasons, type Command, type Entity, type Entry, type Process, type ProcessType,
  type Requirement, type RfpDetails, type Row, type Stage, type State, type Task, type Values,
} from "./model.ts"
import {buildTasks,templates,urgentTask} from "./templates.ts"

export class RuleError extends Error {
  readonly status:number
  constructor(message:string, status = 400) {
    super(message)
    this.status=status
  }
}
function requireRule(value:unknown, message:string): asserts value {
  if (!value) throw new RuleError(message)
}
const str = (value:unknown) => typeof value === "string" ? value.trim() : ""
const list = (value:unknown) => Array.isArray(value) ? value : []
const strings = (value:unknown) => Array.from(new Set(list(value).map(str).filter(Boolean)))
const valueSet = (value:unknown) => value !== null && value !== undefined && value !== ""
const valuesOf = (value:unknown):Values => typeof value==="object" && value !== null && !Array.isArray(value)? value as Values : {}
const getText = (values:Values,key:string,max=5000,required=false) => {
  const value = str(values[key])
  requireRule((!required || value.length) && value.length<=max, label(key) + (required ? " is required and must be at most " : " must be at most ") + max + " characters.")
  return value
}
const getNumber = (values:Values,key:string,min:number,max:number,whole=true) => {
  if (!valueSet(values[key])) return null
  requireRule(typeof values[key]==="string" || typeof values[key]==="number",label(key)+" is invalid.")
  const num = Number(values[key])
  requireRule(Number.isFinite(num) && num>=min && num<=max && (!whole || Number.isInteger(num)),label(key)+" is invalid.")
  return num
}
const getDate = (values:Values,key:string,required=false) => {
  const value = str(values[key])
  if (!value && !required) return ""
  const date = new Date(value+"T00:00:00Z")
  requireRule(/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10)===value,label(key)+" needs a valid date.")
  return value
}
const choice = <T extends string>(values:Values,key:string,options:readonly T[]) => {
  const value = str(values[key]) as T
  requireRule(options.includes(value),label(key)+" is invalid.")
  return value
}
const getEmail = (values:Values,key:string,required=false) => {
  const value = getText(values,key,320,required)
  const [account,host,...extra]=value.split("@")
  const segments=host?.split(".")||[]
  const valid=Boolean(account && segments.length>1 && segments.every(Boolean) && !extra.length && !/\s/.test(value))
  requireRule(!value || valid,label(key)+" needs a valid email address.")
  return value
}
export function event(actor:string,type:string,detail:string,at:string,process?:string):Entry {
  return {id:crypto.randomUUID(),actor,entry_type:type,detail,created_at:at,process}
}
const addEvent = (row:Row,actor:string,type:string,detail:string,at:string,process?:string) => {
  row.timeline.unshift(event(actor,type,detail,at,process))
  row.updated_at=at
}
const newRow = (name:string,owner:string,actor:string,at:string):Row => ({
  id:crypto.randomUUID(),name,owner,created_at:at,updated_at:at,created_by:actor,archived:false,
  timeline:[event(actor,"created","Created "+name,at)],
})
const checkUser = (state:State,id:string,field="Owner") => {
  requireRule(state.users.some(user=>user.id===id), field+" is required.")
  return id
}
const getRecord = (state:State,entity:Entity,id?:string) => {
  const row = findRow(state,entity,id)
  requireRule(row,"Record not found.")
  return row
}
const checkCompany = (state:State,id:string,old?:string) => {
  const company=getRecord(state,"companies",id)
  requireRule(!company.archived || company.id===old,"Choose an active company.")
  return id
}
const note = (input:Values,key="note",required=false)=>getText(input,key,5000,required)

export function missingGates(row:Row, target:Stage) {
  const fields:string[] = []
  const index = stages.indexOf(target)
  if (target!=="lost" && index>=1) {
    if (!row.expected_close_date) fields.push("expected_close_date")
    if (!row.propositions?.length) fields.push("propositions")
  }
  if (target!=="lost" && index>=2) {
    if (row.deal_value==null) fields.push("deal_value")
    if (!row.project_start_date) fields.push("project_start_date")
    if (!row.project_end_date) fields.push("project_end_date")
  }
  if (target!=="lost" && index>=3 && row.win_percentage==null) fields.push("win_percentage")
  return fields
}

function saveOpportunityFields(state:State,row:Row,input:Values) {
  if ("deal_value" in input) row.deal_value=getNumber(input,"deal_value",0,Number.MAX_SAFE_INTEGER)
  if ("win_percentage" in input) row.win_percentage=getNumber(input,"win_percentage",0,100)
  for (const key of ["expected_close_date","project_start_date","project_end_date"] as const) {
    if (key in input) row[key]=getDate(input,key)
  }
  requireRule(!row.project_start_date || !row.project_end_date || row.project_end_date>=row.project_start_date,
    "Estimated project end date cannot be before start date.")
  if ("propositions" in input) {
    const ids=strings(input.propositions)
    requireRule(ids.every(id=>state.propositions.some(prop=>prop.id===id && (prop.active || row.propositions?.includes(id)))),"Choose active propositions.")
    row.propositions=ids
  }
}

function editRecord(state:State,entity:Entity,old:Row|undefined,values:Values,actor:string,at:string) {
  const source:Values={...old,...values}
  const owner=entity==="employees" ? old?.owner || actor : checkUser(state,str(source.owner)||actor)
  const name=entity==="contacts"
    ? getText(source,"first_name",200,true)+" "+getText(source,"last_name",200,true)
    : getText(source,"name",200,true)
  const row=old||newRow(name,owner,actor,at)
  const previous={...row}
  if (entity==="companies") {
    const duplicate=state.companies.find(candidate=>candidate.id!==row.id && nameKey(candidate.name)===nameKey(name))
    if (duplicate && values.confirm_duplicate!==true) throw new RuleError("A company named "+duplicate.name+" already exists. Save anyway?",409)
    row.relationship=choice({...source,relationship:source.relationship || "prospect"},"relationship",relationships)
    for (const key of ["website","industry","country","city","customer_reference"] as const) row[key]=getText(source,key,key==="website"?500:200)
    if (row.industry && !state.industries.some(item=>nameKey(item.name)===nameKey(row.industry||""))) {
      state.industries.push({id:crypto.randomUUID(),name:row.industry,active:true})
    }
    row.size=valueSet(source.size)?choice(source,"size",sizes):""
    row.invoice_email=getEmail(source,"invoice_email")
    row.payment_term_days=getNumber(source,"payment_term_days",0,365)
  }
  if (entity==="contacts") {
    row.email=getEmail(source,"email")
    const duplicate=row.email && state.contacts.find(candidate=>candidate.id!==row.id && nameKey(candidate.email||"")===nameKey(row.email||""))
    if (duplicate && values.confirm_duplicate!==true) throw new RuleError(duplicate.name+" has the same email address. Save anyway?",409)
    row.first_name=getText(source,"first_name",200,true)
    row.last_name=getText(source,"last_name",200,true)
    row.phone=getText(source,"phone",200)
    row.job_title=getText(source,"job_title",200)
    row.company=str(source.company)
    if (row.company) checkCompany(state,row.company,previous.company)
  }
  if (entity==="opportunities") {
    let company=str(source.company)
    const inline=getText(values,"new_company",200)
    if (!company && inline) company=editRecord(state,"companies",undefined,{name:inline,owner,confirm_duplicate:values.confirm_duplicate},actor,at).id
    row.company=checkCompany(state,company,previous.company)
    row.priority=choice({...source,priority:source.priority||"medium"},"priority",priorities)
    row.stage=previous.stage||"new"
    row.linked_contacts ||= []
    row.propositions ||= []
    saveOpportunityFields(state,row,source)
    if (old) requireRule(!missingGates(row,row.stage).length,"Keep all required fields for this stage.")
    if (!row.rfp && values.rfp===true) {
      requireRule(isOpen(row) && !row.archived,"An RFP can only start on an open opportunity.")
      row.rfp=true
      startProcess(state,{...row,owner}, "rfp_response",values,actor,at)
    } else if (row.rfp && values.rfp===false) {
      requireRule(!runningProcess(state,row.id,"rfp_response"),"Cancel the RFP response to remove the flag.")
      row.rfp=false
    }
  }
  if (entity==="employees") {
    row.active=typeof source.active==="boolean"?source.active:true
    row.levels ||= {}
  }
  row.name=name
  row.owner=owner
  row.updated_at=at
  if (!old) state[entity].push(row)
  if (old && previous.owner!==owner) addEvent(row,actor,"owner_changed","Owner changed to "+state.users.find(user=>user.id===owner)?.name,at)
  if (old && previous.company!==row.company) addEvent(row,actor,"company_changed","Company changed to "+(findRow(state,"companies",row.company)?.name||"none"),at)
  if (old && previous.deal_value!==row.deal_value) addEvent(row,actor,"deal_value_changed","Deal value changed from "+(previous.deal_value??"blank")+" to "+(row.deal_value??"blank"),at)
  return row
}

function processEvent(process:Process,opp:Row,actor:string,type:string,detail:string,at:string) {
  process.history.unshift(event(actor,type,detail,at,process.id))
  addEvent(opp,actor,type,detail,at,process.id)
}
function projectEvent(state:State,project:Row,actor:string,type:string,detail:string,at:string) {
  addEvent(project,actor,type,detail,at)
  const opportunity=findRow(state,"opportunities",project.opportunity)
  if (opportunity) addEvent(opportunity,actor,type,detail,at)
}
function rfpDetails(state:State,input:Values,owner:string,day:string,previous?:RfpDetails):RfpDetails {
  const question_round=previous?.question_round ?? input.question_round!==false
  const submission_deadline=getDate(input,"submission_deadline",true)
  const question_deadline=question_round?getDate(input,"question_deadline",true):""
  const presentation_date=getDate(input,"presentation_date") || previous?.presentation_date || ""
  requireRule(previous || submission_deadline>=plusDays(day,14),"Submission deadline must be at least 14 days away. Use a proposal review for shorter deadlines.")
  requireRule(!question_round || ((previous && question_deadline===previous.question_deadline || question_deadline>=day) && question_deadline<=submission_deadline),"Question deadline must be today or later and before submission.")
  requireRule(!presentation_date || presentation_date>=submission_deadline,"Presentation cannot be before submission.")
  const reviewer=previous?.reviewer || checkUser(state,str(input.reviewer),"Response reviewer")
  const approver=previous?.approver || checkUser(state,str(input.approver),"Price approver")
  requireRule(reviewer!==owner && approver!==owner,"Reviewers must be different from the process owner.")
  return {question_round,submission_deadline,question_deadline,presentation_date,reviewer,approver}
}
function startProcess(state:State,opp:Row,type:ProcessType,input:Values,actor:string,at:string,newCustomer=false) {
  requireRule(!runningProcess(state,opp.id,type),"This process is already running.")
  if (type==="proposal_review") requireRule(isOpen(opp) && !opp.archived,"An open opportunity is required.")
  if (type==="rfp_response") requireRule(opp.rfp && isOpen(opp) && !opp.archived,"An open RFP opportunity is required.")
  const owner=type==="proposal_review" || type==="rfp_response" && input._new_opportunity===true?actor:opp.owner
  const day=today(new Date(at))
  const rfp=type==="rfp_response"?rfpDetails(state,input,owner,day):undefined
  const reviewer=type==="proposal_review"?checkUser(state,str(input.reviewer),"Independent reviewer"):""
  requireRule(!reviewer || reviewer!==owner,"The reviewer must be different from the process owner.")
  const process:Process={
    id:crypto.randomUUID(),opportunity:opp.id,type,owner,stage:templates[type].stages[0],status:"running",
    template_version:1,new_customer:newCustomer,started_at:at,tasks:buildTasks(type,day,day,owner,reviewer,newCustomer,rfp),
    stages_completed:{},history:[],rfp,
  }
  state.processes.push(process)
  processEvent(process,opp,actor,"process_started",label(type)+" started",at)
  return process
}
function cancelProcess(process:Process,opp:Row,actor:string,reason:string,at:string) {
  if (process.status!=="running") return
  process.status="cancelled"
  process.ended_at=at
  process.cancel_reason=reason
  processEvent(process,opp,actor,"process_cancelled",label(process.type)+" cancelled. "+reason,at)
}
function updateProcessStages(process:Process,opp:Row,actor:string,at:string) {
  const flow=templates[process.type].stages
  for (let index=flow.indexOf(process.stage);index<flow.length;index++) {
    const stage=flow[index]
    if (process.tasks.some(task=>task.stage===stage && task.mandatory && task.status==="open")) break
    process.stages_completed[stage]=at
    processEvent(process,opp,actor,"process_stage_completed",label(stage)+" completed",at)
    if (index===flow.length-1) {
      process.status="completed"
      process.ended_at=at
      processEvent(process,opp,actor,"process_completed",label(process.type)+" completed",at)
    } else process.stage=flow[index+1]
  }
}
function changeStage(state:State,row:Row,input:Values,actor:string,at:string) {
  const stage=choice(input,"stage",stages)
  const before=row.stage || "new"
  if (stage===before) return
  const originalClosing=row.closing_reason ? " Previous reason: "+label(row.closing_reason)+(row.closing_note?". "+row.closing_note:"") : ""
  const previousValue=row.deal_value
  saveOpportunityFields(state,row,input)
  const missing=missingGates(row,stage)
  requireRule(!missing.length,"Complete: "+missing.map(label).join(", ")+".")
  const todayDate=today(new Date(at))
  const closing=stage==="won" || stage==="lost"
  if (closing) {
    row.closing_reason=choice(input,"closing_reason",stage==="won"?wonReasons:lostReasons)
    row.closing_note=note(input,"closing_note",row.closing_reason==="other")
    row.closed_date=todayDate
  } else {
    row.closing_reason=""
    row.closing_note=""
    row.closed_date=""
  }
  if (before==="won") {
    const project=linkedProject(state,row.id)
    const process=runningProcess(state,row.id,"project_start")
    requireRule(input.confirm_suspend===true || (!project?.roles?.length && !process),"Confirm suspension of the project and cancellation of the running process.")
    if (project?.status==="active") {
      project.status="suspended"
      project.status_reason="Opportunity no longer won"
      projectEvent(state,project,actor,"project_suspended",project.status_reason,at)
    }
    if (process) cancelProcess(process,row,actor,"Opportunity no longer won",at)
  }
  if ((before==="won" || before==="lost") && !closing) addEvent(row,actor,"reopened","Reopened from "+label(before)+"."+originalClosing,at)
  row.stage=stage
  if (previousValue!==row.deal_value) addEvent(row,actor,"deal_value_changed","Deal value changed from "+(previousValue??"blank")+" to "+(row.deal_value??"blank"),at)
  addEvent(row,actor,"stage_changed",label(before)+" → "+label(stage)+(closing?". "+label(row.closing_reason)+(row.closing_note?". "+row.closing_note:""):""),at)
  if (stage==="won") {
    const company=getRecord(state,"companies",row.company)
    const newCustomer=!state.processes.some(process=>process.type==="project_start" && process.status!=="cancelled" &&
      findRow(state,"opportunities",process.opportunity)?.company===company.id)
    if (company.relationship==="prospect") {
      company.relationship="customer"
      addEvent(company,actor,"relationship_promoted","Promoted to Customer after "+row.name+" was won.",at)
    }
    const project=linkedProject(state,row.id)
    if (!project) {
      const created={...newRow(row.name,row.owner,actor,at),kind:"external",company:row.company,opportunity:row.id,
        lead:row.owner,start_date:row.project_start_date,end_date:row.project_end_date,status:"active",roles:[]}
      state.projects.push(created)
      projectEvent(state,created,actor,"project_created","Project created from "+row.name,at)
    } else if (project.status==="suspended") {
      project.status="active"
      project.status_reason=""
      projectEvent(state,project,actor,"project_resumed","Project resumed after the opportunity was won",at)
    }
    startProcess(state,row,"project_start",{},actor,at,newCustomer)
  }
  if (stage==="lost") {
    const rfp=runningProcess(state,row.id,"rfp_response")
    if (rfp) cancelProcess(rfp,row,actor,"Opportunity no longer open",at)
    startProcess(state,row,"lost_deal_followup",{},actor,at)
  }
  if (before==="lost") {
    const followup=runningProcess(state,row.id,"lost_deal_followup")
    if (followup) cancelProcess(followup,row,actor,"Opportunity no longer lost",at)
  }
}

function saveProject(state:State,row:Row|undefined,input:Values,actor:string,at:string) {
  requireRule(!row || row.status==="active","Only active projects can be edited.")
  const values={...row,...input}
  const kind=row?.kind || choice(values,"kind",["internal","external"])
  const name=getText(values,"name",200,true)
  const lead=checkUser(state,str(values.lead)||actor,"Lead")
  const start_date=getDate(values,"start_date",true)
  const end_date=getDate(values,"end_date",true)
  requireRule(end_date>=start_date,"End date cannot be before start date.")
  const company=kind==="external"?checkCompany(state,str(values.company),row?.company):""
  const project=row || {...newRow(name,lead,actor,at),status:"active",roles:[]}
  const changed=project.start_date!==start_date || project.end_date!==end_date
  Object.assign(project,{name,lead,start_date,end_date,company,kind,updated_at:at})
  if (!row) {
    state.projects.push(project)
    projectEvent(state,project,actor,"project_created","Project created",at)
  } else if (changed) projectEvent(state,project,actor,"project_dates_changed","Delivery dates: "+start_date+" to "+end_date,at)
  return project
}
function saveRole(state:State,project:Row,input:Values,actor:string,at:string,remove=false) {
  requireRule(project.status==="active","Only active projects can be staffed.")
  const roles=project.roles ||= []
  const old=roles.find(role=>role.id===input.role)
  if (remove) {
    requireRule(old,"Role not found.")
    project.roles=roles.filter(role=>role.id!==old.id)
    projectEvent(state,project,actor,"staffing_changed","Role need removed",at)
    return
  }
  const fte=getNumber(input,"fte",0.2,1,false) ?? old?.fte ?? 1
  requireRule([0.2,0.4,0.6,0.8,1].includes(fte),"FTE must be in increments of 0.2.")
  const seen=new Set<string>()
  const requirements:Requirement[] = "required_items" in input ? list(input.required_items).map(value=>{
    const item=valuesOf(value)
    const id=str(item.item)
    requireRule(!seen.has(id) && state.items.some(part=>part.id===id && (part.active || old?.required_items.some(previous=>previous.item===id))),"Choose distinct active items.")
    seen.add(id)
    return {item:id,minimum_level:getNumber(item,"minimum_level",1,4) || 1}
  }) : old?.required_items || []
  requireRule(requirements.some(req=>state.items.some(item=>item.id===req.item && item.kind==="skill")),"Select at least one required skill.")
  const employee="employee" in input?str(input.employee):old?.employee||""
  if (employee && employee!==old?.employee) requireRule(employeeScore(state,getRecord(state,"employees",employee),requirements)>=0,"Choose an active employee who meets the requirements.")
  const role={id:old?.id||crypto.randomUUID(),fte,required_items:requirements,employee}
  project.roles=old?roles.map(item=>item.id===old.id?role:item):[...roles,role]
  projectEvent(state,project,actor,"staffing_changed",old?"Role need updated":"Role need added",at)
}
function projectStatus(state:State,row:Row,input:Values,actor:string,at:string) {
  const target=choice(input,"status",["active","suspended","completed","cancelled"])
  const current=row.status
  requireRule((current==="active" && (target==="suspended" || target==="completed" || target==="cancelled" && !row.opportunity)) ||
    current==="suspended" && target==="active","This project status change is not available.")
  row.status_reason=target==="suspended" || target==="cancelled"?note(input,"reason",true):""
  row.status=target
  row.ended_at=target==="completed"||target==="cancelled"?at:""
  projectEvent(state,row,actor,"project_"+(target==="active"?"resumed":target),label(target)+(row.status_reason?". "+row.status_reason:""),at)
}

function nextAction(row:Row,input:Values,actor:string,at:string) {
  const mode=str(input.mode)
  if (mode==="complete" || mode==="remove") {
    requireRule(row.next_action,"There is no next action.")
    const current=row.next_action
    const outcome=mode==="complete"?note(input,"outcome"):""
    addEvent(row,actor,"next_action_"+(mode==="complete"?"completed":"removed"),
      label(current.type)+" ("+current.due_date+")"+(current.note?". "+current.note:"")+(outcome?". Outcome: "+outcome:""),at)
    row.next_action=null
  } else {
    const type=choice(input,"type",actionTypes)
    row.next_action={type,due_date:getDate(input,"due_date",true),note:note(input,"note",type==="other")}
    addEvent(row,actor,"next_action_changed",label(type)+" due "+row.next_action.due_date,at)
  }
}

function taskAnswers(state:State,process:Process,opp:Row,task:Task,input:Values,actor:string,at:string) {
  const project=linkedProject(state,opp.id)
  const company=findRow(state,"companies",opp.company)
  const answers:Values={}
  switch(task.key) {
    case "announce":
    case "communicate":
      task.closing_note=note(input,"note",true)
      if (task.key==="communicate") answers.recipients=getText(input,"recipients",5000)
      break
    case "invoice":
      requireRule(company,"Company not found.")
      company.invoice_email=getEmail(input,"invoice_email",true)
      company.customer_reference=getText(input,"customer_reference",200)
      company.payment_term_days=getNumber(input,"payment_term_days",0,365)
      company.updated_at=at
      break
    case "dates":
      requireRule(project,"Project not found.")
      saveProject(state,project,input,actor,at)
      break
    case "roles":
      requireRule(project?.start_date && project.end_date && project.roles?.length,"Set delivery dates and add at least one role need.")
      break
    case "staff":
      requireRule(project?.roles?.length && project.roles.every(role=>role.employee),"Pick an employee for every role need.")
      break
    case "contract":
      answers.contract_signed_date=getDate(input,"contract_signed_date",true)
      answers.reference=getText(input,"reference",200)
      break
    case "meeting":
      answers.meeting_date=getDate(input,"meeting_date",true)
      answers.attendees=getText(input,"attendees",200)
      break
    case "handover":
      requireRule(project,"Project not found.")
      project.lead=checkUser(state,str(input.lead),"Delivery lead")
      task.closing_note=note(input,"note",true)
      break
    case "submit":
      requireRule(task.closing_note,"Record how and when the response was submitted.")
      break
    case "feedback":
      requireRule(task.closing_note,"Record the customer's feedback.")
      addEvent(opp,actor,"note",task.closing_note,at)
      break
    case "touch":
      requireRule(opp.next_action,"Set a next action on the opportunity first.")
      break
    case "register":
      answers.reference=getText(input,"reference",200,true)
      answers.documents=getText(input,"documents",200,true)
      answers.deal_value=getNumber(input,"deal_value",0,Number.MAX_SAFE_INTEGER)
      answers.expected_close_date=getDate(input,"expected_close_date")
      if (answers.deal_value!==null && answers.deal_value!==opp.deal_value) {
        addEvent(opp,actor,"deal_value_changed","Deal value changed to "+answers.deal_value,at)
        opp.deal_value=answers.deal_value as number
      }
      if (answers.expected_close_date && answers.expected_close_date!==opp.expected_close_date) {
        opp.expected_close_date=answers.expected_close_date as string
        addEvent(opp,actor,"expected_close_date_changed","Expected close date changed to "+opp.expected_close_date,at)
      }
      break
    case "bid": {
      requireRule(actor===process.owner,"The process owner records the panel decision.")
      const panel=strings(input.panel)
      requireRule(panel.length>=2 && panel.includes(actor) && panel.every(id=>state.users.some(user=>user.id===id) ||
        state.employees.some(employee=>employee.id===id && employee.active)),"Choose at least two active panel members, including yourself.")
      answers.panel=panel
      answers.strategic_fit=choice(input,"strategic_fit",["strong","partial","weak"])
      answers.requirements=choice(input,"requirements",["fully_met","met_with_gaps","not_met"])
      answers.chance=choice(input,"chance",["high","medium","low"])
      for (const field of ["fit_reason","requirements_reason","chance_reason","decision_reason"]) answers[field]=note(input,field,true)
      answers.decision=choice(input,"decision",["bid","no_bid"])
      if (answers.decision==="bid" && (answers.requirements==="not_met" || answers.chance==="low")) {
        answers.bid_reason=note(input,"bid_reason",true)
      }
      if (answers.decision==="no_bid") requireRule(input.confirm_no_bid===true,"Confirm that No-bid cancels the process.")
      break
    }
  }
  if (Object.keys(answers).length) task.answers=answers
}

function updateTask(state:State,process:Process,opp:Row,input:Values,actor:string,at:string) {
  const task=process.tasks.find(item=>item.id===input.task)
  requireRule(task?.status==="open","Choose an open task.")
  const mode=str(input.mode)
  if (mode==="edit") {
    const assignee=checkUser(state,str(input.assignee),"Assignee")
    requireRule(!task.independent || assignee!==process.owner,"An independent review needs a different assignee.")
    const date=getDate(input,"due_date",true)
    if (task.assignee!==assignee) {
      task.assignee=assignee
      processEvent(process,opp,actor,"task_reassigned",task.title+" reassigned to "+state.users.find(user=>user.id===assignee)?.name,at)
    }
    if (task.due_date!==date) {
      processEvent(process,opp,actor,"task_due_date_changed",task.title+" moved from "+task.due_date+" to "+date,at)
      task.due_date=date
      task.moved_by_hand=true
    }
    return
  }
  requireRule(mode==="done" || mode==="skip","Choose how to close the task.")
  requireRule(!task.independent || mode==="skip" || actor===task.assignee,"Only the independent reviewer can complete this task.")
  task.closing_note=note(input,"note",mode==="skip" && task.mandatory)
  if (mode==="done") taskAnswers(state,process,opp,task,input,actor,at)
  task.status=mode==="done"?"done":"skipped"
  task.closed_at=at
  task.closed_by=actor
  processEvent(process,opp,actor,mode==="done"?"task_done":"task_skipped",task.title+(mode==="done"?" completed":" skipped")+
    (task.closing_note?". "+task.closing_note:""),at)
  if (task.answers?.decision==="no_bid") {
    cancelProcess(process,opp,actor,"No-bid: "+task.answers.decision_reason,at)
  } else updateProcessStages(process,opp,actor,at)
}
function processCommand(state:State,command:Command,input:Values,at:string) {
  const actor=command.actor
  const process=state.processes.find(item=>item.id===command.id)
  requireRule(process?.status==="running","Choose a running process.")
  const opp=getRecord(state,"opportunities",process.opportunity)
  if (command.action==="process_cancel") cancelProcess(process,opp,actor,note(input,"reason",true),at)
  if (command.action==="process_owner") {
    const owner=checkUser(state,str(input.owner))
    requireRule(!process.tasks.some(task=>task.status==="open" && task.independent && task.assignee===owner),"Reassign independent reviews before choosing this owner.")
    if (owner!==process.owner) {
      process.owner=owner
      processEvent(process,opp,actor,"process_owner_changed","Process owner changed to "+state.users.find(user=>user.id===owner)?.name,at)
    }
  }
  if (command.action==="process_advance") updateProcessStages(process,opp,actor,at)
  if (command.action==="task_add") {
    const flow=templates[process.type].stages
    const stage=choice(input,"stage",flow)
    requireRule(flow.indexOf(stage)>=flow.indexOf(process.stage),"Add a task to the current or a later stage.")
    const task:Task={id:crypto.randomUUID(),key:"custom",stage,title:getText(input,"title",200,true),description:getText(input,"description"),
      assignee:checkUser(state,str(input.assignee)||process.owner,"Assignee"),due_date:getDate(input,"due_date",true),mandatory:false,status:"open"}
    process.tasks.push(task)
    processEvent(process,opp,actor,"task_added",task.title+" added",at)
  }
  if (command.action==="task_update") updateTask(state,process,opp,input,actor,at)
  if (command.action==="rfp_dates") {
    requireRule(process.rfp,"This process has no RFP dates.")
    const date=today(new Date(at))
    const previous=process.rfp
    process.rfp=rfpDetails(state,input,process.owner,date,previous)
    const updated=buildTasks(process.type,today(new Date(process.started_at)),date,process.owner,"",false,process.rfp)
    for (const template of updated) {
      const task=process.tasks.find(part=>part.key===template.key)
      const baseline=templates.rfp_response.tasks.find(part=>part.key===template.key)
      if (!task) process.tasks.push(template)
      const moved=baseline?.from==="submission"?previous.submission_deadline!==process.rfp.submission_deadline:
        baseline?.from==="presentation"?previous.presentation_date!==process.rfp.presentation_date:
        (baseline?.from==="question"||baseline?.from==="decision")&&previous.question_deadline!==process.rfp.question_deadline
      if (task && moved && task.status==="open" && !task.moved_by_hand && task.due_date!==template.due_date) {
        processEvent(process,opp,actor,"task_due_date_changed",task.title+" moved from "+task.due_date+" to "+template.due_date,at)
        task.due_date=template.due_date
      }
    }
  }
  return process.id
}
function saveCatalog(state:State,input:Values) {
  const catalog=choice(input,"catalog",["items","propositions"])
  const old=state[catalog].find(item=>item.id===input.id)
  const name=getText(input,"name",200,true)
  requireRule(!state[catalog].some(item=>item.id!==old?.id && nameKey(item.name)===nameKey(name)),"This name already exists.")
  const active=typeof input.active==="boolean"?input.active:old?.active??true
  const kind=catalog==="items"?old?.kind || choice(input,"kind",["skill","technology"]):undefined
  if (old) Object.assign(old,{name,active})
  else state[catalog].push({id:crypto.randomUUID(),name,active,kind})
}

export function refreshEscalations(state:State,at = new Date().toISOString()) {
  let changed=false
  const day=today(new Date(at))
  for (const process of state.processes) {
    if (process.status!=="running") continue
    const opportunity=findRow(state,"opportunities",process.opportunity)
    if (!opportunity) continue
    for (const task of process.tasks) {
      if (!task.mandatory || task.status!=="open" || task.escalated) continue
      const urgent=process.type==="rfp_response" && urgentTask(task)
      const threshold=plusDays(task.due_date,urgent?1:3)
      if (urgent?day<threshold:day<=threshold) continue
      task.escalated=true
      process.escalated=true
      changed=true
      processEvent(process,opportunity,process.owner,"process_escalated",task.title+" is overdue",at)
    }
  }
  return changed
}

export function applyCommand(state:State,command:Command,at = new Date().toISOString()):string|undefined {
  const actor=checkUser(state,command.actor,"Current user")
  const input=valuesOf(command.values)
  const entity=command.entity as Entity
  const action=command.action
  if (action==="appearance") {
    for (const [key,allowed] of Object.entries(appearanceValues)) {
      if (key in input) state.appearance[key as keyof typeof state.appearance]=choice(input,key,allowed)
    }
    return
  }
  if (action==="our_company") {
    state.our_company.name=getText(input,"name",200)
    return
  }
  if (action==="catalog") { saveCatalog(state,input); return }
  if (["process_cancel","process_owner","process_advance","task_add","task_update","rfp_dates"].includes(action)) return processCommand(state,command,input,at)
  requireRule(["companies","contacts","opportunities","employees","projects"].includes(entity),"Choose a valid record type.")
  if (action==="save") {
    const old=command.id?getRecord(state,entity,command.id):undefined
    const values={...input,_new_opportunity:!old}
    return (entity==="projects"?saveProject(state,old,values,actor,at):editRecord(state,entity,old,values,actor,at)).id
  }
  const row=getRecord(state,entity,command.id)
  if (action==="archive") {
    requireRule(["companies","contacts","opportunities"].includes(entity),"This record cannot be archived.")
    const archived=input.archived===true
    if (archived && entity==="companies") requireRule(!state.opportunities.some(opp=>opp.company===row.id && !opp.archived && isOpen(opp)),
      "Close or archive open opportunities before archiving this company.")
    if (row.archived!==archived) {
      row.archived=archived
      addEvent(row,actor,archived?"archived":"restored",archived?"Archived":"Restored",at)
    }
  } else if (action==="note") {
    requireRule(["companies","contacts","opportunities","projects"].includes(entity),"Notes are unavailable here.")
    if (!input.entry) addEvent(row,actor,"note",note(input,"text",true),at)
    else {
      const entry=row.timeline.find(item=>item.id===input.entry)
      requireRule(entry?.entry_type==="note" && entry.actor===actor,"Only the author can change this note.")
      if (input.remove===true) row.timeline=row.timeline.filter(item=>item.id!==entry.id)
      else {
        entry.detail=note(input,"text",true)
        entry.updated_at=at
      }
    }
  } else if (entity==="opportunities" && action==="stage") changeStage(state,row,input,actor,at)
  else if (entity==="opportunities" && action==="next_action") nextAction(row,input,actor,at)
  else if (entity==="opportunities" && action==="start_process") {
    const type=choice(input,"type",processTypes)
    requireRule(type==="proposal_review" || type==="rfp_response","This process starts automatically.")
    return startProcess(state,row,type,input,actor,at).id
  } else if (entity==="opportunities" && action==="contact_link") {
    const links=row.linked_contacts ||= []
    let contact=str(input.contact)
    const previous=links.find(item=>item.contact===contact)
    if (input.remove===true) row.linked_contacts=links.filter(link=>link.contact!==contact)
    else {
      const role=choice(input,"role",contactRoles)
      if (!contact) contact=editRecord(state,"contacts",undefined,{first_name:input.first_name,last_name:input.last_name,company:row.company},actor,at).id
      const record=getRecord(state,"contacts",contact)
      requireRule(previous || record.company===row.company && !record.archived,"Choose a contact from this company.")
      if (previous) previous.role=role
      else links.push({contact,role})
    }
  } else if (entity==="employees" && action==="level") {
    const item=state.items.find(value=>value.id===input.item)
    const levels=row.levels ||= {}
    const level=getNumber(input,"level",0,4)
    requireRule(item && (item.active || levels[item.id]) && level!==null,"Select an active skill or technology and a valid level.")
    if (level===0) delete levels[item.id]
    else levels[item.id]=level
  } else if (entity==="projects" && action==="project_status") projectStatus(state,row,input,actor,at)
  else if (entity==="projects" && (action==="role" || action==="remove_role")) saveRole(state,row,input,actor,at,action==="remove_role")
  else throw new RuleError("This action is unavailable.")
  return row.id
}
