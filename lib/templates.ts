import {plusDays, type ProcessType, type RfpDetails, type Task} from "./model.ts"

type TemplateTask = {key:string; stage:string; title:string; offset:number; from?:"question"|"submission"|"presentation"|"decision"; independent?:boolean}
const t = (key:string, stage:string, title:string, offset:number, from?:TemplateTask["from"], independent?:boolean): TemplateTask =>
  ({key,stage,title,offset,from,independent})

export const templates:Record<ProcessType,{stages:string[]; tasks:TemplateTask[]}> = {
  project_start: {stages:["kickoff","scheduling","start"],tasks:[
    t("announce","kickoff","Announce the win internally",1),
    t("communicate","kickoff","Communicate the win to the customer",2),
    t("invoice","kickoff","Register the customer for invoicing",5),
    t("dates","scheduling","Confirm the agreed delivery dates",5),
    t("roles","scheduling","Define the roles needed",6),
    t("staff","scheduling","Pick employees for the roles",7),
    t("contract","start","Prepare the contract and project set-up",10),
    t("meeting","start","Hold the kickoff meeting with the customer",14),
    t("handover","start","Hand over to the delivery lead",15),
  ]},
  proposal_review:{stages:["prepare","review","send"],tasks:[
    t("write_proposal","prepare","Write the proposal",5),t("estimate","prepare","Estimate effort and price",5),
    t("review_proposal","review","Review the proposal",7,undefined,true),
    t("send_proposal","send","Send the proposal to the customer",10),
    t("follow_proposal","send","Follow up with the customer",17),
  ]},
  lost_deal_followup:{stages:["debrief","stay_in_touch"],tasks:[
    t("thank","debrief","Thank the customer and ask for feedback",3),
    t("debrief","debrief","Hold an internal debrief",7),
    t("feedback","stay_in_touch","Note the feedback on the opportunity",14),
    t("touch","stay_in_touch","Set a next action to get back in touch",14),
  ]},
  rfp_response:{stages:["qualify","questions","reply","present"],tasks:[
    t("register","qualify","Register the RFP",1),
    t("check","qualify","Check the requirements against our offer",3),
    t("bid","qualify","Decide bid or no-bid",5,"decision"),
    t("collect_questions","questions","Collect the open questions",-4,"question"),
    t("send_questions","questions","Send the questions to the customer",-1,"question"),
    t("answers","questions","Process the answers",5,"question"),
    t("plan","reply","Plan the response and who writes what",-12,"submission"),
    t("technical","reply","Write the technical and delivery approach",-8,"submission"),
    t("team","reply","Write the team, CVs and references",-8,"submission"),
    t("price","reply","Write the price and commercial terms",-7,"submission"),
    t("legal","reply","Write the legal, security and compliance answers",-6,"submission"),
    t("summary","reply","Write the management summary",-5,"submission"),
    t("response_review","reply","Review the response",-3,"submission",true),
    t("price_review","reply","Approve the price and terms",-2,"submission",true),
    t("submit","reply","Submit the response",-1,"submission"),
    t("follow","present","Follow up with the customer on the evaluation",10,"submission"),
    t("prep_presentation","present","Prepare the presentation",-5,"presentation"),
    t("hold_presentation","present","Hold the presentation",0,"presentation"),
    t("presentation_result","present","Note the outcome and next steps",3,"presentation"),
  ]},
}

export function buildTasks(type:ProcessType,start:string,floor:string,owner:string,reviewer:string,newCustomer:boolean,rfp?:RfpDetails):Task[] {
  return templates[type].tasks.filter(item=>
    (item.key !== "invoice" || newCustomer) &&
    (item.from !== "question" || rfp?.question_round) &&
    (item.from !== "presentation" || rfp?.presentation_date),
  ).map(item=>{
    const from = item.from==="question"?rfp?.question_deadline:item.from==="submission"?rfp?.submission_deadline:
      item.from==="presentation"?rfp?.presentation_date:start
    let due = plusDays(from || start,item.offset)
    if (item.from==="decision" && rfp?.question_round) {
      const earlier=plusDays(rfp.question_deadline,-2)
      if (earlier<due) due=earlier
    }
    if (rfp && due < floor) due = floor
    return {
      id:crypto.randomUUID(),key:item.key,title:item.title,stage:item.stage,due_date:due,description:"",
      assignee:item.independent ? (item.key==="price_review"?rfp?.approver:rfp?.reviewer) || reviewer : owner,
      mandatory:true,status:"open",independent:item.independent,
    }
  })
}
export const urgentTask = (task:Task) =>
  templates.rfp_response.tasks.some(item=>item.key===task.key && item.from==="submission" && item.offset<=0)
