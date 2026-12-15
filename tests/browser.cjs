const assert = require("node:assert/strict")
const http = require("node:http")
const path = require("node:path")
const { mkdir } = require("node:fs/promises")
const { spawn } = require("node:child_process")
const { chromium } = require("playwright")
const root=path.dirname(__dirname)
const folder=path.join(root,"screenshots")
const appPort=Number(process.env.CRM_TEST_PORT || 3317)
const fixturePort=appPort+1
const base="http://127.0.0.1:"+appPort
const passphrase="browser-fixture-passphrase"
const paid=[]
const fixture=http.createServer((request,response)=>{
  const url=new URL(request.url,"http://127.0.0.1:"+fixturePort)
  response.setHeader("Content-Type","application/json")
  if(url.pathname.endsWith("/search/")){
    response.end(JSON.stringify({data:[
      {uuid:"fixture-a",name:"Microsoft",website:"microsoft.com",company_status:"Public",product_category:"Software"},
      {uuid:"fixture-b",name:"Microsoft unrelated",website:"unrelated.example",company_status:"Private"},
    ],credits_consumed:0}))
  } else {
    paid.push({id:url.searchParams.get("company"),sections:url.searchParams.get("sections")})
    response.end(JSON.stringify({data:{firmographic:{name:"Microsoft",website:"microsoft.com",headcount_range:"10001+"},
      industry:{industry:[{code:"fixture-industry",label:"Technology",is_primary:true}]},
      location:{hq:{city:"Redmond",country:"USA"}},technology:{core_technology:"Cloud computing"}},credits_consumed:9}))
  }
})
async function waitForServer(server) {
  for (let attempt=0;attempt<80;attempt++) {
    if (server.exitCode!==null) throw Error("The test server exited before starting.")
    const response=await fetch(base+"/api/workspace").catch(()=>null)
    if(response?.status===401) return
    await new Promise(resolve=>setTimeout(resolve,125))
  }
  throw Error("The test server did not start.")
}
async function run(){
  await mkdir(folder,{recursive:true})
  await new Promise((resolve,reject)=>{fixture.once("error",reject);fixture.listen(fixturePort,"127.0.0.1",resolve)})
  const server=spawn(process.execPath,[require.resolve("next/dist/bin/next"),"start","--hostname","127.0.0.1","--port",String(appPort)],{
    cwd:root,env:{...process.env,VERCEL:"",CRM_TEST_STORE:"memory",SITE_PASSPHRASE:passphrase,AKTA_API_KEY:"fixture",
      AKTA_BASE_URL:"http://127.0.0.1:"+fixturePort,LOGO_DEV_TOKEN:"",LOGO_DEV_API_KEY:"",NEXT_TELEMETRY_DISABLED:"1"},
    stdio:"ignore",
  })
  let browser
  const errors=[]
  try{
    await waitForServer(server)
    browser=await chromium.launch({headless:true,args:process.env.CRM_BROWSER_SINGLE_PROCESS==="1"?["--single-process","--disable-features=MachPortRendezvous"]:[]})
    const browserContext=await browser.newContext({viewport:{width:1440,height:1000},
      httpCredentials:{username:"crm",password:passphrase}})
    const page=await browserContext.newPage()
    page.setDefaultTimeout(9000)
    page.on("pageerror",error=>errors.push(error.message))
    const unauthenticated=await fetch(base+"/api/workspace")
    assert.equal(unauthenticated.status,401)
    await page.goto(base+"/opportunities")
    await page.getByRole("heading",{name:"Opportunities",exact:true}).waitFor()
    await page.getByRole("link",{name:"Digital delivery platform"}).waitFor()
    await page.screenshot({path:path.join(folder,"crm-opportunities.png"),fullPage:true})
    await page.getByRole("button",{name:"Board",exact:true}).click()
    await page.locator(".board-column").first().waitFor()
    assert.equal(await page.locator(".board-column").count(),6)
    await page.screenshot({path:path.join(folder,"crm-board.png"),fullPage:true})
    await page.getByRole("link",{name:"Customer portal discovery"}).click()
    await page.getByLabel("Change opportunity stage").selectOption("qualified")
    await page.getByRole("heading",{name:"Move to Qualified"}).waitFor()
    await page.getByLabel("Expected close date").fill("2027-01-21")
    await page.getByLabel("Software Factory",{exact:true}).check()
    await page.getByRole("button",{name:"Move opportunity"}).click()
    await page.getByRole("dialog").waitFor({state:"hidden"})
    assert.equal(await page.getByLabel("Change opportunity stage").inputValue(),"qualified")
    await page.getByRole("button",{name:"Add action",exact:true}).click()
    await page.locator("#field-type").selectOption("follow_up")
    await page.getByLabel("Due date").fill("2027-01-10")
    await page.getByRole("button",{name:"Save action"}).click()
    await page.getByRole("button",{name:"Complete",exact:true}).click()
    await page.getByLabel("Outcome note").fill("Verified the next-action workflow.")
    await page.getByRole("button",{name:"Complete action"}).click()
    await page.getByText("Outcome: Verified the next-action workflow.",{exact:false}).waitFor()
    await page.getByRole("button",{name:"Proposal review",exact:true}).click()
    await page.getByLabel("Independent reviewer").selectOption("u-oliver")
    await page.getByRole("button",{name:"Start process",exact:true}).click()
    await page.getByRole("heading",{name:"Proposal review",exact:true}).waitFor()
    await page.getByRole("button",{name:"Done",exact:true}).click()
    await page.getByText("Task completed.",{exact:true}).waitFor()
    await page.screenshot({path:path.join(folder,"crm-process.png"),fullPage:true})
    await page.goto(base+"/companies/company-0")
    await page.getByRole("button",{name:"AKTA Profile",exact:true}).click()
    await page.getByRole("radio").waitFor()
    assert.equal(await page.getByRole("radio").count(),1)
    assert.equal(paid.length,0)
    await page.getByRole("button",{name:"Confirm and fetch profile"}).click()
    await page.getByText("AKTA profile saved.",{exact:true}).waitFor()
    assert.equal(paid.length,1)
    assert.equal(paid[0].id,"fixture-a")
    assert.equal(paid[0].sections.split(",").length,6)
    await page.goto(base+"/settings")
    await page.getByRole("button",{name:"Ocean",exact:true}).click()
    await page.getByText("Appearance saved.",{exact:true}).waitFor()
    await page.reload()
    assert.equal(await page.locator(".workspace").getAttribute("data-theme"),"Ocean")
    await page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Projects",exact:true}).click()
    await page.getByRole("button",{name:"New project",exact:true}).first().click()
    await page.locator("#field-name").fill("Verification project")
    await page.getByLabel("Start date").fill("2027-01-12")
    await page.getByLabel("End date").fill("2027-02-20")
    await page.getByRole("button",{name:"Create project"}).click()
    await page.getByRole("heading",{name:"Verification project"}).waitFor()
    await page.getByRole("button",{name:"Add role"}).click()
    await page.locator("#field-item-0").selectOption("1")
    await page.getByRole("button",{name:"Save",exact:true}).click()
    await page.getByText("Business analysis 1+",{exact:true}).waitFor()
    await page.getByRole("button",{name:"Pick employee"}).click()
    const pick=page.locator("#field-employee")
    const first=await pick.locator("option").nth(1).getAttribute("value")
    await pick.selectOption(first)
    await page.getByRole("button",{name:"Save",exact:true}).click()
    await page.locator(".role-line a").waitFor()
    await page.goto(base+"/employees/employee-0")
    const sharp=require("sharp")
    const image=await sharp({create:{width:8,height:8,channels:3,background:"#d46c36"}}).png().toBuffer()
    await page.locator("input[type=file]").setInputFiles({name:"portrait.png",mimeType:"image/png",buffer:image})
    await page.getByText("Picture saved.",{exact:true}).waitFor()
    await page.locator(".page-description img").waitFor()
    await page.getByRole("button",{name:"Remove picture"}).click()
    await page.getByText("Picture removed.",{exact:true}).waitFor()
    assert.deepEqual(errors,[])
    console.log("Browser smoke passed: passphrase, pipeline list and board, stage gates, action completion, proposal process, confirmed AKTA fixture, settings persistence, project staffing, employee image upload and removal.")
  } finally {
    if(browser) await browser.close()
    server.kill()
    await new Promise(resolve=>fixture.close(resolve))
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
