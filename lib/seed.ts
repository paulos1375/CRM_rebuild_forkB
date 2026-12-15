import {actionTypes,defaultAppearance,plusDays,priorities,today,type Entry,type Process,type Row,type Stage,type State} from "./model.ts"
import {buildTasks} from "./templates.ts"

export function seed(now = new Date()):State {
  const day = today(now)
  const users = [
    {id:"u-maya",name:"Maya Chen",initials:"MC"},
    {id:"u-oliver",name:"Oliver Reed",initials:"OR"},
    {id:"u-nina",name:"Nina Patel",initials:"NP"},
    {id:"u-elliot",name:"Elliot Brown",initials:"EB"},
  ]
  const companies = [
    ["Microsoft","microsoft.com","Seattle","United States"],["Apple","apple.com","Cupertino","United States"],
    ["Amazon","amazon.com","Seattle","United States"],["Walmart","walmart.com","Bentonville","United States"],
    ["Alphabet","abc.xyz","Mountain View","United States"],["Oracle","oracle.com","Austin","United States"],
    ["Cisco","cisco.com","San Jose","United States"],["Adobe","adobe.com","San Jose","United States"],
    ["Intel","intel.com","Santa Clara","United States"],["Walmart US","walmart.com","Bentonville","United States"],
  ]
  const first = ["Amelia","Noah","Isla","Theo","Sofia","Miles","Ivy","Leo","Mila","Sam","Ruby","Jamie","Lena"]
  const last = ["Harlow","West","Voss","Lane","Vale","Wynn","Shaw","Pike","Ames","Wells","Ives","Quinn","Park"]
  const history = (id:string,owner:string,detail:string):Entry[] =>
    [{id:id+"-created",entry_type:"created",detail,actor:owner,created_at:now.toISOString()}]
  const row = (id:string,name:string,owner:string):Row => ({
    id,name,owner,created_at:now.toISOString(),created_by:owner,updated_at:now.toISOString(),
    archived:false,timeline:history(id,owner,"Created " + name),
  })
  const propositions = ["Software Factory","Craft Database","First Digital Project","Digital Transformation"]
    .map(name=>({id:name.toLowerCase().replaceAll(" ","_"),name,active:true}))
  const skills = ["Business analysis","Digital transformation","Software development","AI-driven development","Architecture","Testing","Cloud and infrastructure","Security","Project management","UX design"]
  const tech = ["Azure","AWS","Google Cloud Platform","OutSystems","Mendix"]
  const items = [...skills.map(name=>({name,kind:"skill"})),...tech.map(name=>({name,kind:"technology"}))]
    .map((item,i)=>({...item,id:"item-"+i,active:true}))
  const organizationRows = companies.map(([name,website,city,country],i)=>({
    ...row("company-"+i,name,users[i%4].id),website,city,country,size:"1000_plus",relationship:i<3 || i===9?"customer":"prospect",
    archived:i===9,
  }))
  const contacts = Array.from({length:25},(_,i)=>{
    const first_name = first[i%first.length]
    const last_name = last[(i+Math.floor(i/first.length)*3)%last.length]
    return {...row("contact-"+i,first_name+" "+last_name,users[i%4].id),first_name,last_name,
      company:i===24?"":"company-"+(i===10?5:i%10),email:first_name.toLowerCase()+"."+last_name.toLowerCase()+"@example.com",
      phone:"+1 202 555 "+String(100+i).padStart(4,"0"),job_title:["Technology Director","Head of Delivery","Operations Lead"][i%3],archived:i===20}
  })
  const names = [
    "Digital delivery platform","Customer portal discovery","Operations data redesign","Supplier onboarding","AI enablement pilot",
    "Service workflow rollout","Reporting consolidation","Field operations app","Knowledge base migration","Automation roadmap",
    "Cloud assessment","Sales analytics workspace","Customer support revamp","Data governance workshop","Partner portal",
    "Delivery operating model","Inventory planning","Security discovery","Project intake tooling","Platform modernization",
  ]
  const stages:Stage[] = ["proposal","new","qualified","won","negotiation","new","proposal","qualified","negotiation","lost",
    "qualified","new","proposal","negotiation","won","lost","qualified","proposal","new","lost"]
  const opportunities = names.map((name,i):Row=>{
    const stage = stages[i]
    const closed = stage==="won" || stage==="lost"
    const gated = ["proposal","negotiation","won"].includes(stage)
    const owner = users[(i<8||i===9?0:i%4)].id
    const id = "opportunity-"+i
    const expected = stage==="new"?"":plusDays(day,10+i*3)
    const timeline = history(id,owner,"Created " + name)
    if (i===0) timeline.unshift({id:"seed-complete",actor:owner,created_at:now.toISOString(),entry_type:"next_action_completed",detail:"Call decision maker. Outcome: stakeholder confirmed the review date."})
    if (i===11) timeline.unshift({id:"seed-reopened",actor:owner,created_at:now.toISOString(),entry_type:"reopened",detail:"Reopened from Lost. Previous reason: Timing."})
    const companyIndex = i===9 ? 9 : i===14 ? 1 : i%9
    return {...row(id,name,owner),timeline,stage,company:"company-"+companyIndex,priority:priorities[i%3],
      expected_close_date:expected,deal_value:gated?36000+i*7000:null,win_percentage:stage==="won"?100:stage==="negotiation"?70:null,
      project_start_date:gated?plusDays(day,21+i):"",project_end_date:gated?plusDays(day,100+i):"",
      propositions:expected?[propositions[i%4].id,...(i===0?[propositions[1].id]:[])]:[],
      closed_date:closed?(i===19?plusDays(day,-110):day):"",
      closing_reason:stage==="won"?"solution_fit":stage==="lost"?"timing":"",rfp:false,
      next_action:[1,5,7,9,11,14,16,19].includes(i)?null:{
        type:actionTypes[i%5],due_date:plusDays(day,i===15?-2:i===3?8:i%4===0?-3:5+i),note:"",
      },
      linked_contacts:i===0?[{contact:"contact-0",role:"decision_maker"},{contact:"contact-10",role:"decision_maker"},
        {contact:"contact-20",role:"champion"}]:[],
    }
  })
  const employees = ["Avery Morgan","Robin Blake","Casey Flynn","Jordan Ellis","Taylor Woods","Drew Bell"].map((name,i)=>({
    ...row("employee-"+i,name,users[0].id),active:true,
    levels:Object.fromEntries(items.filter((_,j)=>(i+j)%3===0).map((item,j)=>[item.id,1+(i+j)%4])),
  }))
  const projects:Row[] = opportunities.filter(item=>item.stage==="won").map((opp,i)=>({
    ...row("project-"+i,opp.name,opp.owner),kind:"external",opportunity:opp.id,company:opp.company,
    lead:opp.owner,start_date:opp.project_start_date,end_date:opp.project_end_date,status:"active",roles:[],
  }))
  projects.push({...row("project-internal","Quarterly delivery enablement",users[0].id),kind:"internal",opportunity:undefined,
    company:undefined,lead:users[0].id,start_date:day,end_date:plusDays(day,60),status:"active",roles:[]})
  const processes:Process[]=opportunities.filter(opp=>opp.stage==="won").map((opp,index):Process=>{
    const start=plusDays(day,index===0?-1:-25)
    const started_at=start+"T10:00:00Z"
    const ended_at=plusDays(start,16)+"T14:00:00Z"
    const id="seed-process-"+index
    const tasks=buildTasks("project_start",start,start,opp.owner,"",false).map((task,i)=>({
      ...task,id:id+"-"+i,
      ...(index?{status:"done" as const,closed_at:task.due_date+"T14:00:00Z",closed_by:opp.owner}:{})
    }))
    return {id,opportunity:opp.id,type:"project_start",status:index?"completed":"running",stage:index?"start":"kickoff",
      template_version:1,new_customer:false,owner:opp.owner,tasks,history:[{id:id+"-start",actor:opp.owner,
        entry_type:"process_started",detail:"Project start started",created_at:started_at,process:id}],
      started_at,ended_at:index?ended_at:undefined,stages_completed:index?{kickoff:plusDays(start,2)+"T14:00:00Z",
        scheduling:plusDays(start,7)+"T14:00:00Z",start:ended_at}:{}}
  })
  const staffing=projects.find(project=>project.id==="project-0")
  if(staffing)staffing.roles=[{id:"sample-role",fte:0.6,required_items:[{item:"item-0",minimum_level:1}],employee:"employee-0"}]
  return {users,companies:organizationRows,contacts,opportunities,employees,projects,propositions,items,industries:[],
    processes,appearance:{...defaultAppearance},our_company:{name:"",logo:""},akta_requests:[]}
}
