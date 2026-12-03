#!/usr/bin/env node
"use strict";

// Exercises the real useGameStore expedition actions with a minimal React hook host.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");

let hookIndex = 0;
const hookSlots = [];
const hookHost = {
  useRef(initial) { const index=hookIndex++; if(!(index in hookSlots)) hookSlots[index]={current:initial}; return hookSlots[index]; },
  useState(initial) { const index=hookIndex++; if(!(index in hookSlots)) hookSlots[index]=typeof initial==="function"?initial():initial; return [hookSlots[index],next=>{hookSlots[index]=typeof next==="function"?next(hookSlots[index]):next;}]; },
  useEffect() { hookIndex++; },
  useCallback(callback) { hookIndex++; return callback; }
};
const originalLoad=Module._load;
Module._load=function(request,parent,isMain){if(request==="react")return hookHost;if(request==="react-dom")return{flushSync:callback=>callback()};return originalLoad.call(this,request,parent,isMain);};
require.extensions[".ts"]=(module,filename)=>{const source=fs.readFileSync(filename,"utf8");const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX},fileName:filename}).outputText;module._compile(output,filename);};

const { WORLD_CLOCK }=require("../src/lib/worldTime.ts");
const { SIVEN_EXPEDITION_ROUTES, sanitizeSivenExpeditionState }=require("../src/lib/simulation.ts");
let fakeNow=WORLD_CLOCK.anchorUtcMs+6*60*60*1000; // 12:00 in-world; Siven is present.
const realNow=Date.now;Date.now=()=>fakeNow;
const { useGameStore }=require("../src/lib/store.ts");
function renderStore(){hookIndex=0;return useGameStore();}
function pass(message){console.log("PASS "+message);}
function patchState(patch){hookSlots[1]={...hookSlots[1],...patch};return renderStore();}
function request(prefix){return prefix+":"+Math.random().toString(36).slice(2,10);}
function choose(game,routeId,index,choiceId,useSupply=false){const route=SIVEN_EXPEDITION_ROUTES.find(r=>r.id===routeId);const obstacle=route.obstacles[index];return game.resolveSivenExpeditionObstacle(obstacle.id,choiceId,useSupply,request("step"));}

try{
  let game=renderStore();
  assert.equal(game.currentRegion,"outskirts");
  assert.equal(game.sivenExpedition.current,null);
  assert.equal(game.npcStates.siven.status,"normal");
  pass("Siven is available in the existing Outskirts / Old Edge world state");

  const goldBefore=game.gold;
  const invalid=game.startSivenExpedition("sealed-gate",["not-owned-instance"],null,request("invalid"));
  assert.equal(invalid.success,false);
  game=renderStore();
  assert.equal(game.gold,goldBefore);
  assert.equal(game.sivenExpedition.current,null);
  pass("unowned equipment preflight rejected without cost or state mutation");

  game=patchState({gold:10});
  const noFunds=game.startSivenExpedition("sealed-gate",[game.equipment.weapon.instanceId],null,request("funds"));
  assert.equal(noFunds.success,false);
  game=renderStore();
  assert.equal(game.gold,10);
  assert.equal(game.sivenExpedition.current,null);
  game=patchState({gold:12540});
  pass("insufficient-gold preflight rejected without consuming cost or items");

  assert.equal(SIVEN_EXPEDITION_ROUTES.length,3);
  assert.notEqual(SIVEN_EXPEDITION_ROUTES[0].riskModifier,SIVEN_EXPEDITION_ROUTES[2].riskModifier);
  assert.notEqual(SIVEN_EXPEDITION_ROUTES[0].obstacles.length,SIVEN_EXPEDITION_ROUTES[1].obstacles.length);
  pass("three authored Old Edge routes expose distinct risk and obstacle profiles");

  const weapon=game.equipment.weapon;
  const armor=game.equipment.armor;
  const boots=game.equipment.boots;
  const smoke=game.inventory.find(item=>item.itemId==="smokePhial");
  assert.ok(weapon&&armor&&boots&&smoke);
  const startGold=game.gold;
  const started=game.startSivenExpedition("sealed-gate",[weapon.instanceId,armor.instanceId,boots.instanceId],smoke.instanceId,request("start"));
  assert.equal(started.success,true,started.message);
  game=renderStore();
  assert.equal(game.gold,startGold-40);
  assert.equal(game.sivenExpedition.current.status,"active");
  assert.equal(game.sivenExpedition.current.selectedSupplyInstanceId,smoke.instanceId);
  assert.equal(game.sivenExpedition.current.selectedGear.length,3);
  pass("expedition starts once with actual equipment and inventory instances; existing 40-gold cost is charged");

  const first=choose(game,"sealed-gate",0,"brace-stone",true);
  assert.equal(first.success,true,first.message);
  game=renderStore();
  assert.equal(game.sivenExpedition.current.decisions[0].score,9);
  assert.equal(game.sivenExpedition.current.decisions[0].success,true);
  assert.equal(game.inventory.some(item=>item.instanceId===smoke.instanceId),false);
  assert.equal(game.sivenExpedition.current.selectedSupplyInstanceId,null);
  assert.deepEqual(game.sivenExpedition.current.resolvedObstacleIds,["gate-seam"]);
  pass("selected gear changes the check; chosen supply is consumed exactly once on use");

  const duplicateRequest="siven-duplicate-obstacle";
  const duplicate=game.resolveSivenExpeditionObstacle("gate-seam","brace-stone",true,duplicateRequest);
  assert.equal(duplicate.success,false);
  const stale=game.resolveSivenExpeditionObstacle("gate-seam","brace-stone",false,request("stale"));
  assert.equal(stale.success,false);
  game=renderStore();
  assert.equal(game.sivenExpedition.current.decisions.length,1);
  assert.equal(game.inventory.some(item=>item.instanceId===smoke.instanceId),false);
  pass("duplicate and stale obstacle actions cannot replay progress or restore consumed inventory");

  // Simulate save serialization and load-time migration/sanitization while mid-expedition.
  const saved=JSON.parse(JSON.stringify(game.sivenExpedition));
  const restored=sanitizeSivenExpeditionState(saved);
  assert.equal(restored.current.status,"active");
  assert.equal(restored.current.obstacleIndex,1);
  assert.equal(restored.current.selectedSupplyInstanceId,null);
  hookSlots[1]={...hookSlots[1],sivenExpedition:restored};
  game=renderStore();
  assert.equal(game.sivenExpedition.current.resolvedObstacleIds.length,1);
  assert.equal(game.inventory.some(item=>item.instanceId===smoke.instanceId),false);
  pass("mid-expedition save round-trip preserves route, progress and consumed item state");

  const second=choose(game,"sealed-gate",1,"compare-mark",false);
  assert.equal(second.success,true,second.message);
  game=renderStore();
  assert.equal(game.sivenExpedition.current.status,"partial");
  assert.equal(game.sivenExpedition.current.decisions.length,2);
  assert.equal(game.sivenExpedition.current.rewardClaimed,false);
  assert.ok(game.worldMemories.some(memory=>memory.tags.includes("siven-expedition")&&memory.tags.includes("partial")));
  assert.ok(game.journal.some(item=>item.title==="Expedíció lezárult"));
  assert.ok(game.narrativeState.dynamic.events.some(event=>event.tags.includes("siven-expedition")&&event.tags.includes("partial")));
  assert.ok(game.gmMessages.some(message=>message.title==="A Szem rögzítette a feltárást"));
  pass("partial outcome updates journal, world memory, Dynamic Layer and Eye observation");

  const goldBeforeClaim=game.gold;
  const claim=game.claimSivenExpeditionReward("siven-claim-once");
  assert.equal(claim.success,true,claim.message);
  game=renderStore();
  assert.equal(game.gold,goldBeforeClaim+game.sivenExpedition.current.rewardGold);
  assert.equal(game.sivenExpedition.current.rewardClaimed,true);
  const duplicateClaim=game.claimSivenExpeditionReward("siven-claim-once");
  assert.equal(duplicateClaim.success,false);
  const secondClaim=game.claimSivenExpeditionReward(request("claim-again"));
  assert.equal(secondClaim.success,false);
  game=renderStore();
  assert.equal(game.gold,goldBeforeClaim+game.sivenExpedition.current.rewardGold);
  pass("partial reward can be claimed once only; repeated claims cannot duplicate gold");

  // A new run can begin after settlement; no daily or energy gate is consulted.
  const highStats={...game.baseStats};
  for(const key of Object.keys(highStats)) highStats[key]=30;
  game=patchState({baseStats:highStats});
  const successStart=game.startSivenExpedition("weathered-wall",[weapon.instanceId,armor.instanceId,boots.instanceId],null,request("success-run"));
  assert.equal(successStart.success,true,successStart.message);
  game=renderStore();
  assert.equal(game.sivenExpedition.current.routeId,"weathered-wall");
  for(let i=0;i<3;i++){const route=SIVEN_EXPEDITION_ROUTES.find(r=>r.id==="weathered-wall");const choice=route.obstacles[i].choices[0];const r=choose(game,"weathered-wall",i,choice.id,false);assert.equal(r.success,true,r.message);game=renderStore();}
  assert.equal(game.sivenExpedition.current.status,"success");
  assert.ok(game.sivenExpedition.current.rewardGold>0);
  assert.ok(game.sivenExpedition.current.rewardGold<40,"No successful run may return more than the existing 40-gold entry cost");
  pass("high-stat prepared expedition reaches success, but the reward cap prevents repeatable gold profit");

  const successGold=game.gold;
  const successClaim=game.claimSivenExpeditionReward(request("success-claim"));
  assert.equal(successClaim.success,true);
  game=renderStore();
  assert.equal(game.gold,successGold+game.sivenExpedition.current.rewardGold);
  pass("successful expedition reward is settled through the single-claim path");

  const retreatStart=game.startSivenExpedition("sealed-gate",[weapon.instanceId],null,request("retreat-run"));
  assert.equal(retreatStart.success,true,retreatStart.message);
  game=renderStore();
  const retreat=game.retreatSivenExpedition(request("retreat"));
  assert.equal(retreat.success,true);
  game=renderStore();
  assert.equal(game.sivenExpedition.current.status,"retreated");
  assert.equal(game.sivenExpedition.current.rewardGold,0);
  pass("player can retreat at any active step without receiving a reward");

  const zeroStats={...game.baseStats};
  for(const key of Object.keys(zeroStats)) zeroStats[key]=0;
  game=patchState({baseStats:zeroStats});
  const failStart=game.startSivenExpedition("silent-well",[weapon.instanceId],null,request("fail-run"));
  assert.equal(failStart.success,true,failStart.message);
  game=renderStore();
  const well=SIVEN_EXPEDITION_ROUTES.find(r=>r.id==="silent-well");
  for(let i=0;i<well.obstacles.length;i++){const choice=well.obstacles[i].choices[0];const r=choose(game,"silent-well",i,choice.id,false);assert.equal(r.success,true,r.message);game=renderStore();}
  assert.equal(game.sivenExpedition.current.status,"failed");
  assert.equal(game.sivenExpedition.current.rewardGold,0);
  assert.equal(game.sivenExpedition.current.rewardClaimed,true);
  pass("high-risk failure yields no guaranteed reward and cannot be farmed for profit");

  console.log("Siven expedition runtime: PASS");
}catch(error){
  console.error("Siven expedition runtime: FAIL");
  console.error(error&&error.stack?error.stack:error);
  process.exitCode=1;
}finally{Date.now=realNow;Module._load=originalLoad;}
