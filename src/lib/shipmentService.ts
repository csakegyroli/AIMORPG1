export type ShipmentHolder="shipper"|"gate-city-intake"|"gate-city-warehouse"|"warehouse-inspection-hold";
export type ShipmentAction="accept"|"hold"|"reject";
export type ShipmentBucket="remaining"|"held";
export type ShipmentLine={id:string;itemId:string;sourceLot:string;declaredQuantity:number;acceptedQuantity:number;rejectedQuantity:number;heldQuantity:number;remainingQuantity:number};
export type ShipmentEvent={id:string;shipmentId:string;lineId:string;eventType:"dispatched"|"accepted"|"held"|"rejected"|"hold_released_accepted"|"hold_released_rejected";quantity:number;fromHolder:ShipmentHolder;toHolder:ShipmentHolder;actor:string;transactionId:string;timestamp:number};
export type Shipment={id:string;senderRef:string;recipientRef:string;status:"dispatched"|"in_progress"|"completed";manifestLines:ShipmentLine[];custodyEvents:ShipmentEvent[];transactions:Record<string,{payload:string;result:"committed";eventIds:string[]}>;createdAt:number;updatedAt:number};
export type ShipmentState={shipments:Record<string,Shipment>};
export type NewShipmentLine={id:string;itemId:string;sourceLot:string;declaredQuantity:number};
export type ShipmentCommandResult={success:boolean;message:string;state:ShipmentState;changed:boolean;duplicate?:boolean;collision?:boolean};
const positive=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
const nonnegative=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const statusOf=(lines:ShipmentLine[]):Shipment["status"]=>lines.every(x=>x.remainingQuantity===0&&x.heldQuantity===0)?"completed":lines.some(x=>x.acceptedQuantity+x.rejectedQuantity+x.heldQuantity>0)?"in_progress":"dispatched";
export function createEmptyShipmentState():ShipmentState{return{shipments:{}}}
export function createShipment(id:string,lines:NewShipmentLine[],known:readonly string[],now=Date.now(),senderRef="gate-city-supplier",recipientRef="gate-city-warehouse"):Shipment|null{
 if(!id.trim()||!senderRef.trim()||!recipientRef.trim()||!lines.length)return null;
 const seen=new Set<string>(),manifestLines:ShipmentLine[]=[];
 for(const x of lines){if(!x.id.trim()||seen.has(x.id)||!known.includes(x.itemId)||!positive(x.declaredQuantity)||!x.sourceLot.trim())return null;seen.add(x.id);manifestLines.push({...x,acceptedQuantity:0,rejectedQuantity:0,heldQuantity:0,remainingQuantity:x.declaredQuantity})}
 const shipment:Shipment={id,senderRef,recipientRef,status:"dispatched",manifestLines,custodyEvents:[],transactions:{},createdAt:now,updatedAt:now};
 for(const line of manifestLines)shipment.custodyEvents.push({id:`${id}:dispatch:${line.id}`,shipmentId:id,lineId:line.id,eventType:"dispatched",quantity:line.declaredQuantity,fromHolder:"shipper",toHolder:"gate-city-intake",actor:"system",transactionId:`${id}:dispatch`,timestamp:now});
 return shipment;
}
export function createInitialShipmentState(known:readonly string[]):ShipmentState{
 const s=createShipment("shipment-gate-001",[{id:"line-gate-001-01",itemId:"warehouseSeal",sourceLot:"lot-rakpart-17",declaredQuantity:8},{id:"line-gate-001-02",itemId:"sealedLedger",sourceLot:"lot-rakpart-18",declaredQuantity:4},{id:"line-gate-001-03",itemId:"merchantInk",sourceLot:"lot-rakpart-19",declaredQuantity:6}],known,1796300000000);
 return s?{shipments:{[s.id]:s}}:createEmptyShipmentState();
}
export function normalizeShipmentState(raw:unknown,known:readonly string[]):ShipmentState{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return createEmptyShipmentState();
 const o=raw as Record<string,unknown>,src=o.shipments&&typeof o.shipments==="object"&&!Array.isArray(o.shipments)?o.shipments as Record<string,unknown>:{},shipments:Record<string,Shipment>={};
 for(const[id,v]of Object.entries(src)){if(!v||typeof v!=="object"||Array.isArray(v))continue;const c=v as Record<string,unknown>;if(c.id!==id||typeof c.senderRef!=="string"||typeof c.recipientRef!=="string"||!Array.isArray(c.manifestLines))continue;
  const lines:ShipmentLine[]=[],ids=new Set<string>();
  for(const z of c.manifestLines){if(!z||typeof z!=="object"||Array.isArray(z))continue;const l=z as Record<string,unknown>;if(typeof l.id!=="string"||ids.has(l.id)||typeof l.itemId!=="string"||!known.includes(l.itemId)||!positive(l.declaredQuantity))continue;const a=nonnegative(l.acceptedQuantity)?l.acceptedQuantity:0,r=nonnegative(l.rejectedQuantity)?l.rejectedQuantity:0,h=nonnegative(l.heldQuantity)?l.heldQuantity:0;if(a+r+h>l.declaredQuantity)continue;ids.add(l.id);lines.push({id:l.id,itemId:l.itemId,sourceLot:typeof l.sourceLot==="string"?l.sourceLot:"legacy-lot",declaredQuantity:l.declaredQuantity,acceptedQuantity:a,rejectedQuantity:r,heldQuantity:h,remainingQuantity:l.declaredQuantity-a-r-h})}
  if(!lines.length)continue;
  const events=Array.isArray(c.custodyEvents)?c.custodyEvents.filter((z):z is ShipmentEvent=>{if(!z||typeof z!=="object"||Array.isArray(z))return false;const e=z as Record<string,unknown>;return typeof e.id==="string"&&e.shipmentId===id&&typeof e.lineId==="string"&&ids.has(e.lineId)&&["dispatched","accepted","held","rejected","hold_released_accepted","hold_released_rejected"].includes(String(e.eventType))&&nonnegative(e.quantity)&&typeof e.actor==="string"&&typeof e.transactionId==="string"&&typeof e.timestamp==="number"&&["shipper","gate-city-intake","gate-city-warehouse","warehouse-inspection-hold"].includes(String(e.fromHolder))&&["shipper","gate-city-intake","gate-city-warehouse","warehouse-inspection-hold"].includes(String(e.toHolder))}).slice(-500):[];
  const txSrc=c.transactions&&typeof c.transactions==="object"&&!Array.isArray(c.transactions)?c.transactions as Record<string,unknown>:{},transactions:Shipment["transactions"]={};
  for(const[txId,rawTx]of Object.entries(txSrc)){if(!txId||!rawTx||typeof rawTx!=="object"||Array.isArray(rawTx))continue;const tx=rawTx as Record<string,unknown>;if(typeof tx.payload==="string"&&tx.result==="committed"&&Array.isArray(tx.eventIds)&&tx.eventIds.every(x=>typeof x==="string"))transactions[txId]={payload:tx.payload,result:"committed",eventIds:(tx.eventIds as string[]).slice(0,100)}}
  shipments[id]={id,senderRef:c.senderRef,recipientRef:c.recipientRef,status:statusOf(lines),manifestLines:lines,custodyEvents:events,transactions,createdAt:typeof c.createdAt==="number"?c.createdAt:0,updatedAt:typeof c.updatedAt==="number"?c.updatedAt:0};
 }
 return{shipments};
}
export function applyShipmentLineAction(state:ShipmentState,input:{shipmentId:string;lineId:string;action:ShipmentAction;quantity:number;transactionId:string;bucket?:ShipmentBucket;actor?:string},known:readonly string[],now=Date.now()):ShipmentCommandResult{
 const bucket=input.bucket??"remaining",payload=JSON.stringify({shipmentId:input.shipmentId,lineId:input.lineId,action:input.action,quantity:input.quantity,bucket,actor:input.actor??"damar"});
 if(!input.transactionId?.trim())return{success:false,message:"Hiányzó tranzakcióazonosító.",state,changed:false};
 if(!["accept","hold","reject"].includes(input.action)||!["remaining","held"].includes(bucket))return{success:false,message:"Érvénytelen raktári művelet vagy custody forrás.",state,changed:false};
 const shipment=state.shipments[input.shipmentId];if(!shipment)return{success:false,message:"Ismeretlen szállítmány.",state,changed:false};
 const prior=shipment.transactions[input.transactionId];if(prior){if(prior.payload!==payload)return{success:false,message:"Tranzakcióütközés: az azonosító már más művelethez tartozik.",state,changed:false,collision:true};return{success:true,message:"Ez a művelet már rögzítve lett; nem történt újabb átadás.",state,changed:false,duplicate:true}}
 const line=shipment.manifestLines.find(x=>x.id===input.lineId);if(!line)return{success:false,message:"Ismeretlen manifest sor.",state,changed:false};
 if(!known.includes(line.itemId))return{success:false,message:"A manifest sor ismeretlen tárgyra hivatkozik.",state,changed:false};
 if(!positive(input.quantity))return{success:false,message:"A mennyiség pozitív egész szám legyen.",state,changed:false};
 if(shipment.status==="completed")return{success:false,message:"A szállítmány már lezárult.",state,changed:false};
 if(bucket==="held"&&input.action==="hold")return{success:false,message:"A visszatartott mennyiséget elfogadni vagy visszautasítani lehet.",state,changed:false};
 const available=bucket==="held"?line.heldQuantity:line.remainingQuantity;if(input.quantity>available)return{success:false,message:"A mennyiség meghaladja az elérhető mennyiséget.",state,changed:false};
 const next={...line};if(bucket==="held"){next.heldQuantity-=input.quantity;if(input.action==="accept")next.acceptedQuantity+=input.quantity;else next.rejectedQuantity+=input.quantity}else if(input.action==="accept")next.acceptedQuantity+=input.quantity;else if(input.action==="hold")next.heldQuantity+=input.quantity;else next.rejectedQuantity+=input.quantity;
 next.remainingQuantity=next.declaredQuantity-next.acceptedQuantity-next.rejectedQuantity-next.heldQuantity;if(next.remainingQuantity<0||next.acceptedQuantity+next.rejectedQuantity+next.heldQuantity>next.declaredQuantity)return{success:false,message:"A manifest mennyiségi invariánsa sérülne.",state,changed:false};
 const from:ShipmentHolder=bucket==="held"?"warehouse-inspection-hold":"gate-city-intake",to:ShipmentHolder=bucket==="held"?(input.action==="accept"?"gate-city-warehouse":"shipper"):input.action==="accept"?"gate-city-warehouse":input.action==="hold"?"warehouse-inspection-hold":"shipper";
 const type:ShipmentEvent["eventType"]=bucket==="held"?(input.action==="accept"?"hold_released_accepted":"hold_released_rejected"):input.action==="accept"?"accepted":input.action==="hold"?"held":"rejected";
 const eventId=`${input.transactionId}:custody:1`,event:ShipmentEvent={id:eventId,shipmentId:shipment.id,lineId:line.id,eventType:type,quantity:input.quantity,fromHolder:from,toHolder:to,actor:input.actor??"damar",transactionId:input.transactionId,timestamp:now};
 const lines=shipment.manifestLines.map(x=>x.id===line.id?next:x),updated:Shipment={...shipment,manifestLines:lines,custodyEvents:[...shipment.custodyEvents,event],status:statusOf(lines),updatedAt:now};
 const outcome=input.action==="accept"?"a Gate City raktár custody-jába került":input.action==="hold"?"ellenőrzési zárolásba került":"visszakerült a szállító custody-jába";
 updated.transactions={...shipment.transactions,[input.transactionId]:{payload,result:"committed" as const,eventIds:[eventId]}};
 const nextState={shipments:{...state.shipments,[shipment.id]:updated}};
 return{success:true,message:`${input.quantity} egység ${outcome}. A játékos inventoryja és aranya nem változott.`,state:nextState,changed:true};
}

export function migrateShipmentState(saveVersion: unknown, raw: unknown, knownItemIds: readonly string[]): ShipmentState {
  return typeof saveVersion !== "number" || saveVersion < 7
    ? createEmptyShipmentState()
    : normalizeShipmentState(raw, knownItemIds);
}
