#!/usr/bin/env node
"use strict";

const assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const {setTimeout:delay}=require("node:timers/promises");
const {chromium}=require("playwright");

const root=process.cwd();
const port=Number(process.env.SIVEN_E2E_PORT||3211);
const baseUrl=`http://127.0.0.1:${port}`;
let server,browser;

async function waitForServer(url,timeoutMs=90000){
  const end=Date.now()+timeoutMs;let lastError;
  while(Date.now()<end){try{const response=await fetch(url);if(response.status<500)return;}catch(error){lastError=error;}await delay(500);}
  throw new Error("Next.js dev server did not become ready: "+String(lastError||"timeout"));
}
async function readState(page){
  await page.waitForFunction(()=>Boolean(localStorage.getItem("aimorpg-final-demo-v1-29")));
  return page.evaluate(()=>JSON.parse(localStorage.getItem("aimorpg-final-demo-v1-29")));
}
async function waitForState(page,predicate,description){
  await page.waitForFunction(fnSource=>{
    const raw=localStorage.getItem("aimorpg-final-demo-v1-29");
    if(!raw)return false;
    try{return(0,eval)("("+fnSource+")")(JSON.parse(raw));}catch{return false;}
  },predicate.toString(),{timeout:15000}).catch(error=>{throw new Error("Timed out waiting for state: "+description+"\n"+error.message);});
}
async function installClock(page){
  await page.evaluate(()=>{
    const fixedBase=Date.UTC(2026,7,13,6,0,0); // 12:00 in-world; Siven's authored schedule is active.
    const performanceBase=performance.now();
    window.__aimorpgTestNow=fixedBase;
    Date.now=()=>window.__aimorpgTestNow+(performance.now()-performanceBase);
  });
  await delay(350);
}
async function closePrologue(page){
  await delay(800);
  const continueButton=page.locator(".prologue-backdrop .prologue-footer button");
  if(await continueButton.count())await continueButton.click();
  await page.locator(".prologue-backdrop").waitFor({state:"hidden"}).catch(()=>{});
}
async function openSiven(page){
  await page.getByRole("button",{name:"Jelenlegi hely részletei"}).click();
  const district=page.locator(".outskirts-world .district-card").filter({hasText:"Régi Perem"}).first();
  await district.waitFor({state:"visible",timeout:10000});
  await district.click();
  await page.locator(".outskirts-detail .district-people-card").getByRole("button",{name:/Siven/}).click();
  await page.getByRole("dialog",{name:"Siven adatlapja"}).waitFor({state:"visible"});
  await page.locator(".npc-local-modal .npc-function-open").click();
  await page.locator(".siven-expedition-panel").waitFor({state:"visible"});
}
async function main(){
  server=spawn(process.execPath,["node_modules/next/dist/bin/next","dev","--hostname","127.0.0.1","--port",String(port)],{cwd:root,env:{...process.env,NEXT_TELEMETRY_DISABLED:"1"},stdio:["ignore","pipe","pipe"]});
  let serverOutput="";
  server.stdout.on("data",chunk=>{serverOutput+=chunk.toString();});
  server.stderr.on("data",chunk=>{serverOutput+=chunk.toString();});
  await waitForServer(baseUrl);
  browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const page=await context.newPage();
  const pageErrors=[];
  page.on("pageerror",error=>pageErrors.push(error.message));

  await page.goto(baseUrl,{waitUntil:"domcontentloaded"});
  await page.locator("nav.nav-list").waitFor({state:"visible",timeout:30000});
  await closePrologue(page);
  await installClock(page);

  await openSiven(page);
  const before=await readState(page);
  const supply=before.inventory.find(item=>item.itemId==="smokePhial");
  assert.ok(supply,"Expected the authored starting inventory to contain a smoke phial");
  await page.getByLabel("Siven expedíciós úti eszköz").selectOption(supply.instanceId);
  const startButton=page.getByRole("button",{name:/Elindulunk · 40 arany/});
  await startButton.waitFor({state:"visible"});
  await startButton.click();
  await waitForState(page,state=>state.sivenExpedition?.current?.status==="active","expedition start");
  let state=await readState(page);
  assert.equal(state.gold,before.gold-40);
  assert.equal(state.sivenExpedition.current.routeId,"sealed-gate");
  assert.equal(state.sivenExpedition.current.selectedSupplyInstanceId,supply.instanceId);
  assert.equal(state.sivenExpedition.current.selectedGear.length,3);
  console.log("PASS browser: player prepares with actual equipped gear and an inventory instance; 40-gold cost charged once");

  const firstChoice=page.locator(".siven-choice").filter({hasText:"Megfeszítem a követ"});
  await firstChoice.getByRole("button",{name:"Úti eszközzel"}).click();
  await waitForState(page,state=>state.sivenExpedition?.current?.obstacleIndex===1,"first obstacle resolution");
  state=await readState(page);
  assert.equal(state.inventory.some(item=>item.instanceId===supply.instanceId),false);
  assert.equal(state.sivenExpedition.current.selectedSupplyInstanceId,null);
  assert.equal(state.sivenExpedition.current.decisions[0].success,true);
  assert.equal(state.sivenExpedition.current.decisions[0].score,9);
  console.log("PASS browser: equipment and consumed supply affect the obstacle check; used inventory instance is gone");

  // Reload in the middle of the expedition: progress and inventory must not roll back.
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("nav.nav-list").waitFor({state:"visible",timeout:30000});
  await closePrologue(page);
  await installClock(page);
  state=await readState(page);
  assert.equal(state.sivenExpedition.current.status,"active");
  assert.equal(state.sivenExpedition.current.obstacleIndex,1);
  assert.equal(state.inventory.some(item=>item.instanceId===supply.instanceId),false);
  await openSiven(page);
  await page.getByText("A kopott jel",{exact:true}).waitFor({state:"visible"});
  console.log("PASS browser: reload resumes at the next unresolved obstacle without restoring the consumed item");

  const secondChoice=page.locator(".siven-choice").filter({hasText:"Régi mintákhoz mérem"});
  await secondChoice.getByRole("button",{name:"Ezt választom"}).click();
  await waitForState(page,state=>state.sivenExpedition?.current?.status==="partial","partial expedition outcome");
  state=await readState(page);
  assert.equal(state.sivenExpedition.current.decisions.length,2);
  assert.ok(state.worldMemories.some(memory=>memory.tags.includes("siven-expedition")&&memory.tags.includes("partial")));
  assert.ok(state.journal.some(item=>item.title==="Expedíció lezárult"));
  assert.ok(state.narrativeState.dynamic.events.some(event=>event.tags.includes("siven-expedition")&&event.tags.includes("partial")));
  console.log("PASS browser: second player decision resolves to partial success and updates journal, memory and Dynamic Layer");

  const goldBeforeClaim=state.gold;
  await page.getByRole("button",{name:"Elszámolom a jutalmat"}).click();
  await waitForState(page,state=>state.sivenExpedition?.current?.rewardClaimed===true,"single reward claim");
  state=await readState(page);
  assert.equal(state.gold,goldBeforeClaim+state.sivenExpedition.current.rewardGold);
  assert.equal(state.sivenExpedition.current.rewardClaimed,true);
  assert.equal(await page.getByRole("button",{name:"Elszámolom a jutalmat"}).count(),0);
  assert.ok(pageErrors.length===0,"Browser errors: "+pageErrors.join(" | "));
  console.log("PASS browser: expedition reward is settled once; no repeat-claim control remains");
  console.log("Siven expedition player-facing Chromium E2E: PASS");
  await browser.close();
  const closed=new Promise(resolve=>server.once("close",resolve));
  server.kill("SIGTERM");
  await closed;
}
main().catch(async error=>{
  console.error("Siven expedition player-facing Chromium E2E: FAIL");
  console.error(error&&error.stack?error.stack:error);
  if(server){server.kill("SIGTERM");server.stdout?.destroy();server.stderr?.destroy();}
  if(browser)await browser.close().catch(()=>{});
  process.exitCode=1;
});
