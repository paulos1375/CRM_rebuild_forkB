export const stages = ["new", "qualified", "proposal", "negotiation", "won", "lost"] as const
export const priorities = ["high", "medium", "low"] as const
export const relationships = ["prospect", "customer"] as const
export const sizes = ["1_10", "11_50", "51_200", "201_1000", "1000_plus"] as const
export const actionTypes = ["call_decision_maker", "schedule_meeting", "send_proposal", "follow_up", "prepare_for_meeting", "other"] as const
export const contactRoles = ["decision_maker", "influencer", "champion", "budget_holder", "user", "other"] as const
export const wonReasons = ["price", "relationship", "expertise_or_references", "speed", "solution_fit", "other"] as const
export const lostReasons = ["price", "competitor", "no_budget", "stalled_or_no_decision", "timing", "not_a_fit", "other"] as const
export const projectStatuses = ["active", "suspended", "completed", "cancelled"] as const
export const processTypes = ["project_start", "proposal_review", "lost_deal_followup", "rfp_response"] as const
export const processStatuses = ["running", "completed", "cancelled"] as const
export const themes = ["Mono", "Mono Contrast", "Slate", "Ocean", "Teal", "Forest", "Sunset", "Plum"]
export const appearanceValues = {
  theme: themes, corners: ["Square", "Standard", "Round"],
  density: ["Compact", "Standard", "Comfortable"], background: ["White", "Tint"],
  table: ["Plain", "Striped"], font: ["Geist", "Inter", "Serif headings"],
}
export const defaultAppearance = {theme: "Mono", corners: "Standard", density: "Standard", background: "White", table: "Plain", font: "Geist"}

export type Stage = typeof stages[number]
export type ProcessType = typeof processTypes[number]
export type Entity = "opportunities" | "companies" | "contacts" | "employees" | "projects"
export type Catalog = "propositions" | "items"
export type Appearance = typeof defaultAppearance
export type User = {id: string; name: string; initials: string}
export type Option = {id:string; name:string; active:boolean; kind?:string; code?:string}
export type Entry = {id:string; entry_type:string; detail:string; actor:string; created_at:string; updated_at?:string; process?:string}
export type NextAction = {type:string; due_date:string; note:string}
export type ContactLink = {contact:string; role:string}
export type Requirement = {item:string; minimum_level:number}
export type RoleNeed = {id:string; fte:number; required_items:Requirement[]; employee:string}
export type Row = {
  id:string; name:string; owner:string; created_at:string; created_by:string; updated_at:string; archived:boolean;
  timeline:Entry[];
  company?:string; first_name?:string; last_name?:string; email?:string; phone?:string; job_title?:string;
  website?:string; industry?:string; size?:string; country?:string; city?:string; relationship?:string;
  invoice_email?:string; customer_reference?:string; payment_term_days?:number|null;
  stage?:Stage; priority?:string; deal_value?:number|null; expected_close_date?:string; project_start_date?:string;
  project_end_date?:string; win_percentage?:number|null; propositions?:string[];
  closing_reason?:string; closing_note?:string; closed_date?:string; next_action?:NextAction|null;
  linked_contacts?:ContactLink[]; rfp?:boolean;
  active?:boolean; levels?:Record<string,number>; picture?:string;
  kind?:string; opportunity?:string; lead?:string; start_date?:string; end_date?:string;
  status?:string; status_reason?:string; ended_at?:string; roles?:RoleNeed[];
  akta?:AktaProfile;
}
export type AktaProfile = {company_id:string; fetched_at:string; sections:Record<string,unknown>}
export type AktaRequest = {id:string; company:string; month:string; credits:number; status:"pending"|"answered"|"failed"; started_at:string}
export type Task = {
  id:string; key:string; stage:string; title:string; description:string; assignee:string; due_date:string;
  mandatory:boolean; status:"open"|"done"|"skipped"; independent?:boolean; moved_by_hand?:boolean;
  escalated?:boolean; closing_note?:string; closed_at?:string; closed_by?:string; answers?:Values;
}
export type RfpDetails = {
  question_round:boolean; question_deadline:string; submission_deadline:string; presentation_date:string;
  reviewer:string; approver:string;
}
export type Process = {
  id:string; opportunity:string; type:ProcessType; owner:string; status:"running"|"completed"|"cancelled";
  stage:string; template_version:number; new_customer:boolean; started_at:string; ended_at?:string;
  cancel_reason?:string; tasks:Task[]; history:Entry[]; stages_completed:Record<string,string>;
  rfp?:RfpDetails; escalated?:boolean;
}
export type State = Record<Entity, Row[]> & {
  users: User[]; propositions:Option[]; items:Option[]; industries:Option[]; processes:Process[];
  appearance:Appearance; our_company:{name:string; logo:string}; akta_requests:AktaRequest[];
}
export type Values = Record<string, unknown>
export type Command = {action:string; actor:string; entity?:Entity; id?:string; values?:Values}

const words:Record<string,string> = {
  rfp_response:"RFP response", questions:"Ask questions", lost_deal_followup:"Lost deal follow-up",
  follow_up:"Follow up", "1_10":"1–10", "11_50":"11–50", "51_200":"51–200",
  "201_1000":"201–1,000", "1000_plus":"1,000+", expertise_or_references:"Expertise or references",
  stalled_or_no_decision:"Stalled or no decision", no_budget:"No budget", not_a_fit:"Not a fit",
  expected_close_date:"Expected close date", project_start_date:"Estimated project start date",
  project_end_date:"Estimated project end date", win_percentage:"Win percentage", propositions:"Propositions",
}
export const label = (key = "") => words[key] || key.replace(/_/g," ").replace(/^./, c=>c.toUpperCase())
export const today = (now = new Date()) => new Intl.DateTimeFormat("en-CA",{
  timeZone:"Europe/Amsterdam", year:"numeric", month:"2-digit", day:"2-digit",
}).format(now)
export function plusDays(date:string, days:number) {
  const utc = new Date(date + "T12:00:00Z")
  utc.setUTCDate(utc.getUTCDate()+days)
  return utc.toISOString().slice(0,10)
}
export function displayDate(value?:string) {
  if (!value) return "—"
  const date = new Date(value.length === 10 ? value + "T12:00:00Z" : value)
  return new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"Europe/Amsterdam"}).format(date)
}
export const formatMoney = (value:number|null|undefined, compact = false) => value == null ? "—" :
  new Intl.NumberFormat("en-IE",{style:"currency",currency:"EUR",minimumFractionDigits:0,maximumFractionDigits:compact?1:0,notation:compact?"compact":"standard"}).format(value)
export const isOpen = (row:Row) => row.stage !== "won" && row.stage !== "lost"
export const overdue = (date?:string, now = today()) => Boolean(date && date < now)
export const needsAttention = (row:Row) => row.next_action ? overdue(row.next_action.due_date) : isOpen(row)
export const quarter = (date:string) => date.slice(0,4) + "-" + Math.ceil(Number(date.slice(5,7))/3)
export const findRow = (state:State, entity:Entity, id?:string) => state[entity].find(row=>row.id === id)
export const userName = (state:State, id?:string) => state.users.find(user=>user.id === id)?.name || "—"
export const linkedProject = (state:State, id:string) => state.projects.find(project=>project.opportunity === id)
export const runningProcess = (state:State, id:string, type:ProcessType) =>
  state.processes.find(process=>process.opportunity === id && process.type === type && process.status === "running")
export const initials = (name:string) => {
  const parts = name.trim().split(/\s+/)
  return (parts[0]?.[0] || "") + (parts.length > 1 ? parts.at(-1)?.[0] || "" : "")
}
export const domain = (website?:string) => {
  if (!website) return ""
  try {
    const url = new URL(website.includes("://") ? website : "https://" + website)
    return /^https?:$/.test(url.protocol) && /^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(url.hostname)
      ? url.hostname.toLowerCase().replace(/^www\./, "") : ""
  } catch { return "" }
}
export const visible = (items:Row[], archived = false) => items.filter(item=>item.archived === archived)
export const nameKey = (name:string) => name.trim().toLowerCase()
export const nextDate = (process:Process) => process.tasks.filter(task=>task.status === "open").map(task=>task.due_date).sort((a,b)=>a.localeCompare(b))[0]
export function employeeScore(state:State, employee:Row, requirements:Requirement[]) {
  const levels = employee.levels || {}
  const skills = requirements.filter(item=>state.items.find(value=>value.id===item.item)?.kind==="skill")
  const tech = requirements.filter(item=>state.items.find(value=>value.id===item.item)?.kind==="technology")
  const matches = (item:Requirement) => (levels[item.item] || 0) >= item.minimum_level
  if (!employee.active || !skills.every(matches) || (tech.length && !tech.some(matches))) return -1
  return skills.reduce((sum,item)=>sum+(levels[item.item]||0),0) + Math.max(0,...tech.filter(matches).map(item=>levels[item.item]))
}
export function bookedFte(state:State, employee:string, start:string, end:string, exclude?:string) {
  return Math.round(10 * state.projects.filter(project=>project.status==="active" &&
    (project.start_date || "")<=end && (project.end_date || "")>=start)
    .flatMap(project=>project.roles || [])
    .filter(role=>role.employee===employee && role.id!==exclude)
    .reduce((sum,role)=>sum+role.fte,0))/10
}
