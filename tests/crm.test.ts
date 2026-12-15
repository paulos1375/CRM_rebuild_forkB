import test from "node:test"
import assert from "node:assert/strict"
import {applyCommand,missingGates,refreshEscalations,RuleError} from "../lib/domain.ts"
import {bookedFte,domain,employeeScore,findRow,linkedProject,needsAttention,runningProcess} from "../lib/model.ts"
import {seed} from "../lib/seed.ts"

const at="2026-12-15T12:00:00Z"
const kickoff={
  stage:"won",expected_close_date:"2026-12-23",propositions:["software_factory"],deal_value:0,
  project_start_date:"2027-01-19",project_end_date:"2027-03-15",win_percentage:70,closing_reason:"solution_fit",
}
const rfpInput={
  rfp:true,question_round:false,submission_deadline:"2027-01-06",reviewer:"u-nina",approver:"u-oliver",
}

test("skipped pipeline stages are checked together and Lost can be reached from New",()=>{
  const state=seed(new Date(at))
  const opportunity=findRow(state,"opportunities","opportunity-1")!
  assert.deepEqual(missingGates(opportunity,"won"),["expected_close_date","propositions","deal_value","project_start_date","project_end_date","win_percentage"])
  assert.throws(()=>applyCommand(state,{action:"stage",entity:"opportunities",id:opportunity.id,actor:"u-maya",values:{stage:"won",closing_reason:"price"}},at),RuleError)
  applyCommand(state,{action:"stage",entity:"opportunities",id:opportunity.id,actor:"u-maya",values:{stage:"lost",closing_reason:"price"}},at)
  assert.equal(opportunity.closed_date,"2026-12-15")
  assert.equal(needsAttention(opportunity),false)
  assert.ok(runningProcess(state,opportunity.id,"lost_deal_followup"))
})

test("winning, leaving Won and winning again suspend and reuse the same delivery project",()=>{
  const state=seed(new Date(at))
  const id="opportunity-5"
  const move=(values:Record<string,unknown>)=>applyCommand(state,{action:"stage",entity:"opportunities",id,actor:"u-maya",values},at)
  move(kickoff)
  const project=linkedProject(state,id)!
  const first=runningProcess(state,id,"project_start")!
  assert.equal(findRow(state,"companies","company-5")?.relationship,"customer")
  assert.equal(project.start_date,kickoff.project_start_date)
  assert.ok(first.tasks.some(task=>task.key==="invoice"))
  assert.throws(()=>move({stage:"qualified"}),/Confirm suspension/)
  move({stage:"qualified",confirm_suspend:true})
  assert.equal(project.status,"suspended")
  assert.equal(first.status,"cancelled")
  assert.equal(findRow(state,"opportunities",id)?.closed_date,"")
  move({stage:"won",closing_reason:"price"})
  assert.equal(linkedProject(state,id)?.id,project.id)
  assert.equal(project.status,"active")
  assert.ok(runningProcess(state,id,"project_start")?.tasks.some(task=>task.key==="invoice"))
})

test("independent review is assigned to another user and persists through closing the opportunity",()=>{
  const state=seed(new Date(at))
  const id="opportunity-1"
  assert.throws(()=>applyCommand(state,{action:"start_process",entity:"opportunities",id,actor:"u-nina",values:{type:"proposal_review",reviewer:"u-nina"}},at),/different/)
  const process=applyCommand(state,{action:"start_process",entity:"opportunities",id,actor:"u-nina",values:{type:"proposal_review",reviewer:"u-oliver"}},at)
  assert.equal(state.processes.find(item=>item.id===process)?.owner,"u-nina")
  applyCommand(state,{action:"stage",entity:"opportunities",id,actor:"u-nina",values:{stage:"lost",closing_reason:"price"}},at)
  assert.equal(runningProcess(state,id,"proposal_review")?.id,process)
})

test("an RFP without a question round uses the true deadline, preserves manual due dates and saves No-bid",()=>{
  const state=seed(new Date(at))
  const id="opportunity-1"
  applyCommand(state,{action:"save",entity:"opportunities",id,actor:"u-maya",values:rfpInput},at)
  const process=runningProcess(state,id,"rfp_response")!
  assert.equal(process.tasks.some(task=>task.stage==="questions"),false)
  const submit=process.tasks.find(task=>task.key==="submit")!
  assert.equal(submit.due_date,"2027-01-05")
  const task=(item:string,values:Record<string,unknown>)=>applyCommand(state,{action:"task_update",id:process.id,actor:"u-maya",values:{...values,task:item}},at)
  task(submit.id,{mode:"edit",assignee:"u-maya",due_date:"2027-01-04"})
  applyCommand(state,{action:"rfp_dates",id:process.id,actor:"u-maya",values:{submission_deadline:"2027-01-14"}},at)
  assert.equal(submit.due_date,"2027-01-04")
  const bid=process.tasks.find(item=>item.key==="bid")!
  const answer={mode:"done",panel:["u-maya","u-nina"],strategic_fit:"weak",requirements:"not_met",chance:"low",
    fit_reason:"Fit",requirements_reason:"Gaps",chance_reason:"Chance",decision_reason:"Capacity",decision:"no_bid"}
  assert.throws(()=>task(bid.id,answer),/Confirm/)
  task(bid.id,{...answer,confirm_no_bid:true})
  assert.equal(process.status,"cancelled")
  assert.equal(process.cancel_reason,"No-bid: Capacity")
  assert.equal(findRow(state,"opportunities",id)?.stage,"new")
})

test("staffing uses all the required skills and one technology, and only counts overlapping active projects",()=>{
  const state=seed(new Date(at))
  const employee=state.employees[0]
  employee.levels={"item-0":3,"item-10":2}
  const requirements=[{item:"item-0",minimum_level:3},{item:"item-10",minimum_level:2},{item:"item-11",minimum_level:4}]
  assert.equal(employeeScore(state,employee,requirements),5)
  assert.equal(employeeScore(state,employee,[...requirements,{item:"item-1",minimum_level:1}]),-1)
  const project=state.projects[0]
  project.roles=[{id:"role-a",employee:employee.id,fte:0.6,required_items:requirements}]
  assert.equal(bookedFte(state,employee.id,project.start_date!,project.end_date!),0.6)
  project.status="suspended"
  assert.equal(bookedFte(state,employee.id,project.start_date!,project.end_date!),0)
})

test("escalation is idempotent and logged against the opportunity",()=>{
  const state=seed(new Date(at))
  const id="opportunity-1"
  applyCommand(state,{action:"stage",entity:"opportunities",id,actor:"u-maya",values:{stage:"lost",closing_reason:"price"}},at)
  const process=runningProcess(state,id,"lost_deal_followup")!
  assert.equal(refreshEscalations(state,"2026-12-23T12:00:00Z"),true)
  const count=process.history.length
  assert.ok(process.escalated)
  assert.equal(refreshEscalations(state,"2026-12-23T12:00:00Z"),false)
  assert.equal(process.history.length,count)
})

test("website domains are normalized without forwarding credentials, paths or query strings",()=>{
  assert.equal(domain("https://someone:password@www.Example.com:8443/path?q=123"),"example.com")
  assert.equal(domain("ftp://example.com"),"")
  assert.equal(domain("example.co.uk/path"),"example.co.uk")
})

test("appearance palettes preserve contrast for text, accents and statuses",async()=>{
  const {readFile}=await import("node:fs/promises")
  const css=await readFile(new URL("../app/globals.css",import.meta.url),"utf8")
  const defaults=css.match(/:root\s*\{([^}]+)\}/)?.[1]||""
  const values=(block:string)=>Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[\da-f]{3,6})\b/gi)].map(match=>[match[1],match[2]]))
  const luminance=(input:string)=>{
    const hex=input.length===4?input.slice(1).split("").map(part=>part+part).join(""):input.slice(1)
    return [0,2,4].map(position=>parseInt(hex.slice(position,position+2),16)/255)
      .map(value=>value<=0.04045?value/12.92:((value+0.055)/1.055)**2.4)
      .reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0)
  }
  const ratio=(ink:string,paper:string)=>{
    const a=luminance(ink),b=luminance(paper)
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
  }
  const defaultColors=values(defaults)
  const palettes=[["Mono",defaults],...[...css.matchAll(/\.workspace\[data-theme="([^"]+)"\]\s*\{([^}]+)\}/g)].map(match=>[match[1],match[2]])]
  assert.equal(palettes.length,8)
  for(const [name,block] of palettes){
    const c={...defaultColors,...values(block)}
    const combos=[["ink","surface"],["dim","surface"],["accent-ink","accent"],["dim","accent-soft"],
      ["positive","positive-bg"],["lost","lost-bg"],["warn","warn-bg"],["overdue","surface"]]
    if(c.header)combos.push(["header-dim","header"],["header-ink","header"])
    for(const [foreground,background] of combos)assert.ok(ratio(c[foreground],c[background])>=4.5,name+" "+foreground+"/"+background)
  }
})
