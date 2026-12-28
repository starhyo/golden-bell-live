import {DurableObject} from "cloudflare:workers";
import {createRoom,expired,join,nextRound,submit,award,snapshot} from "./room.mjs";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"POST,GET,OPTIONS","Access-Control-Allow-Headers":"Content-Type","Cache-Control":"no-store"};
const reply=(data,status=200)=>Response.json(data,{status,headers:cors});
const validToken=t=>typeof t==="string"&&/^[a-f0-9]{32,64}$/.test(t);
export default {async fetch(req,env){
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 const url=new URL(req.url);
 if(url.pathname==="/health")return reply({ok:true});
 const match=url.pathname.match(/^\/room\/(\d{6})\/(create|socket)$/);
 if(!match)return reply({error:"Not found"},404);
 return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(req);
}};
export class Room extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.ctx=ctx;this.sql=ctx.storage.sql;this.sql.exec("CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY, body TEXT NOT NULL)");}
 load(){const row=this.sql.exec("SELECT body FROM room WHERE id=1").toArray()[0];return row?JSON.parse(row.body):null}
 save(r){this.sql.exec("INSERT OR REPLACE INTO room (id,body) VALUES (1,?)",JSON.stringify(r));}
 purge(){for(const ws of this.ctx.getWebSockets()){try{ws.send(JSON.stringify({type:"expired"}));ws.close(1000,"Expired")}catch{}}this.sql.exec("DELETE FROM room");}
 async alarm(){this.purge();await this.ctx.storage.deleteAlarm()}
 async fetch(req){
  const url=new URL(req.url);let r=this.load();
  if(r&&expired(r)){this.purge();r=null;}
  if(url.pathname.endsWith("/create")&&req.method==="POST"){
   if(r)return reply({error:"이미 사용 중인 방 번호"},409);
   let data;try{data=await req.json()}catch{return reply({error:"잘못된 요청"},400)}
   if(!validToken(data.secret))return reply({error:"잘못된 요청"},400);
   if(this.load())return reply({error:"이미 사용 중인 방 번호"},409);
   r=createRoom(data.secret);this.save(r);await this.ctx.storage.setAlarm(r.expires);return reply({expires:r.expires},201);
  }
  if(!url.pathname.endsWith("/socket")||req.headers.get("Upgrade")?.toLowerCase()!=="websocket")return reply({error:"WebSocket required"},426);
  if(!r)return reply({error:"방이 없거나 만료되었습니다."},404);
  if(this.ctx.getWebSockets().length>=100)return reply({error:"접속이 많습니다."},429);
  const pair=new WebSocketPair();const [client,server]=Object.values(pair);
  this.ctx.acceptWebSocket(server);server.serializeAttachment(null);
  return new Response(null,{status:101,webSocket:client});
 }
 send(ws,data){try{ws.send(JSON.stringify(data))}catch{}}
 broadcast(r,all=true,only=null){
  for(const ws of this.ctx.getWebSockets()){const a=ws.deserializeAttachment();if(a&&(all||a.role==="teacher"||a.id===only))this.send(ws,{type:"state",state:snapshot(r,a.role,a.id)});}
 }
 async webSocketMessage(ws,raw){
  let r=this.load();if(expired(r)){if(r)this.purge();else ws.close(1000,"No room");return;}
  if(typeof raw!=="string"||raw.length>4096){this.send(ws,{type:"error",message:"요청이 너무 큽니다."});return;}
  try{
   const msg=JSON.parse(raw);let a=ws.deserializeAttachment();
   if(!a){
    if(msg.type!=="auth"||!validToken(msg.token))throw Error("인증이 필요합니다.");
    if(msg.role==="teacher"){if(msg.token!==r.secret)throw Error("교사 인증 실패");a={role:"teacher",id:"host"};}
    else{const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(msg.token))),v=>v.toString(16).padStart(2,"0")).join("");r=this.load();if(expired(r))throw Error("방이 만료되었습니다.");join(r,hash,msg.name);a={role:"student",id:hash};this.save(r);}
    for(const other of this.ctx.getWebSockets()){const x=other.deserializeAttachment();if(other!==ws&&x&&x.role===a.role&&x.id===a.id){this.send(other,{type:"replaced"});other.close(1000,"Replaced");}}
    ws.serializeAttachment(a);this.broadcast(r,false,a.id);return;
   }
   if(msg.type==="ping"){this.send(ws,{type:"pong"});return}
   if(msg.type==="submit"&&a.role==="student"){submit(r,a.id,msg.round,msg.answer);this.save(r);this.broadcast(r,false,a.id);return;}
   if(a.role!=="teacher")throw Error("교사 전용 기능입니다.");
   if(msg.type==="start")nextRound(r,msg.mode);
   else if(msg.type==="close")r.open=false;
   else if(msg.type==="award"){award(r,Array.isArray(msg.ids)?msg.ids.slice(0,40):[]);}
   else if(msg.type==="end"){r.open=false;r.ended=true;}
   else if(msg.type==="delete"){this.purge();await this.ctx.storage.deleteAlarm();return;}
   else throw Error("지원하지 않는 기능입니다.");
   this.save(r);this.broadcast(r,true);
  }catch(e){this.send(ws,{type:"error",message:String(e.message||"처리 실패").slice(0,100)});}
 }
 async webSocketClose(ws){try{ws.close(1000,"Closed")}catch{}}
 async webSocketError(ws){try{ws.close(1011,"Connection error")}catch{}}
}
