(()=>{
"use strict";
const $=id=>document.getElementById(id), app=$("app"),api=(window.GOLDEN_BELL_API||"").replace(/\/$/,"");
const modeList=[["two","1 · 2","2지선다"],["three","1–3","3지선다"],["four","1–4","4지선다"],["five","1–5","5지선다"],["ox","O ×","OX"],["text","Aa","주관식"]];
let socket,auth,room,kind,state,chosen="",retries=0,reconnectTimer,stopped=false,lastRound=-1,lastScore=0,stream,pdfUrl,noticeTimer;
const key="goldenbell-session-v1", token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,"0")).join("");
const roomId=()=>String(crypto.getRandomValues(new Uint32Array(1))[0]%900000+100000);
const readSession=()=>{try{const s=JSON.parse(localStorage.getItem(key));if(s&&s.expires>Date.now())return s;localStorage.removeItem(key)}catch{}return null};
const saveSession=()=>{try{localStorage.setItem(key,JSON.stringify({...auth,room,expires:state?.expires||Date.now()+604800000}))}catch{}};
function notice(s){$("notice").textContent=s;$("notice").classList.add("show");clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$("notice").classList.remove("show"),4200)}
function connection(s,ok){$("connection").textContent=s;$("connection").className="connection "+(ok?"online":"offline");}
function mount(id){app.replaceChildren($(id).content.cloneNode(true));}
function setupNeeded(){notice("실시간 서버 연결이 아직 설정되지 않았습니다.");}
function landing(){stopped=true;clearTimeout(reconnectTimer);if(socket)socket.close();mount("landing");connection("대기 중",false);const q=new URLSearchParams(location.search).get("room");if(/^\d{6}$/.test(q||""))$("room").value=q;
 const prev=readSession();if(prev?.role==="teacher"){$("resume").hidden=false;$("resume").onclick=()=>enter(prev.room,prev);}
 else if(prev?.role==="student"&&(!q||q===prev.room)){$("room").value=prev.room;$("name").value=prev.name;}
 $("create").onclick=async()=>{if(!api)return setupNeeded();$("create").disabled=true;try{const secret=token();for(let i=0;i<5;i++){const r=roomId(),res=await fetch(api+"/room/"+r+"/create",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({secret})});if(res.status===409)continue;if(!res.ok)throw Error("방 개설에 실패했습니다.");const d=await res.json();enter(r,{role:"teacher",token:secret,expires:d.expires});return;}throw Error("방 번호가 충돌했습니다. 다시 시도해 주세요.")}catch(e){notice(e.message)}finally{if($("create"))$("create").disabled=false}};
 $("join").onsubmit=e=>{e.preventDefault();if(!api)return setupNeeded();const r=$("room").value.trim(),name=$("name").value.trim();if(!/^\d{6}$/.test(r)||!name)return notice("방 번호와 별명을 확인하세요.");const old=readSession();enter(r,{role:"student",name,token:old?.role==="student"&&old.room===r?old.token:token()});};
}
function enter(r,a){room=r;auth=a;kind=a.role;state=null;lastRound=-1;lastScore=0;chosen="";stopped=false;retries=0;mount(kind);if(kind==="teacher")setupTeacher();else setupStudent();connect();}
function connect(){clearTimeout(reconnectTimer);if(stopped)return;connection("연결 중…",false);const url=api.replace(/^http/,"ws")+"/room/"+room+"/socket";socket=new WebSocket(url);
 socket.onopen=()=>{retries=0;socket.send(JSON.stringify({type:"auth",...auth}));connection("인증 중…",false)};
 socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==="state"){state=m.state;saveSession();connection("실시간 연결",true);if(kind==="teacher")renderTeacher();else renderStudent();}else if(m.type==="error"){notice(m.message);if(!state){stopped=true;socket.close();landing();}}else if(m.type==="expired"||m.type==="replaced"){stopped=true;localStorage.removeItem(key);notice(m.type==="expired"?"방이 만료되거나 삭제되었습니다.":"다른 기기에서 접속했습니다.");landing();}};
 socket.onclose=()=>{if(stopped)return;connection("재연결 중",false);if(++retries>6){notice("방을 찾을 수 없거나 서버 연결이 불안정합니다.");landing();return;}reconnectTimer=setTimeout(connect,Math.min(8000,300*2**retries));};
 socket.onerror=()=>connection("연결 확인 중",false);
}
function send(type,data={}){if(socket?.readyState!==WebSocket.OPEN||!state){notice("서버 연결이 복구될 때까지 기다려 주세요.");return false}socket.send(JSON.stringify({type,...data}));return true}
function setupTeacher(){
 $("roomCode").textContent=room.slice(0,3)+" "+room.slice(3);$("inviteCode").textContent=room;
 const url=new URL(location.href);url.search="";url.hash="";url.searchParams.set("room",room);const link=url.href;
 $("inviteLink").textContent=link;$("invite").onclick=()=>{if(window.QRCode&&!$("qr").children.length)new QRCode($("qr"),{text:link,width:184,height:184,correctLevel:QRCode.CorrectLevel.M});$("inviteDialog").showModal()};
 $("copy").onclick=async()=>{try{await navigator.clipboard.writeText(link);notice("입장 링크를 복사했습니다.")}catch{notice("화면의 링크를 직접 복사해 주세요.")}};$("dismiss").onclick=()=>$("inviteDialog").close();
 for(const [id,icon,label] of modeList){const b=document.createElement("button");b.className="mode";b.dataset.mode=id;const strong=document.createElement("b");strong.textContent=icon;b.append(strong,document.createTextNode(label));b.onclick=()=>send("start",{mode:id});$("modes").append(b)}
 $("close").onclick=()=>send("close");$("finish").onclick=()=>{if(confirm("현재 방의 수업을 종료할까요?"))send("end")};
 $("delete").onclick=()=>{if(confirm("이 방의 이름, 답안, 별을 즉시 삭제합니다. 복구할 수 없습니다. 삭제할까요?"))send("delete")};
 $("awardGroup").onclick=()=>{const value=$("group").value;send("award",{ids:state.players.filter(p=>p.answer===value&&!p.graded).map(p=>p.id)})};
 $("export").onclick=()=>{if(!state)return;const escape=v=>'"'+String(v??"").replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';const text=["별명,누적 별,현재 답안",...state.players.map(p=>[p.name,p.score,p.answer].map(escape).join(","))].join("\r\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+text],{type:"text/csv;charset=utf-8"}));a.download="goldenbell-"+room+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)};
 $("share").onclick=async()=>{try{if(!navigator.mediaDevices?.getDisplayMedia)return notice("이 브라우저에서는 화면 미리보기를 지원하지 않습니다.");const fresh=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});stream?.getTracks().forEach(t=>t.stop());stream=fresh;const v=document.createElement("video");v.autoplay=true;v.muted=true;v.playsInline=true;v.srcObject=stream;$("stage").replaceChildren(v)}catch{notice("PPT 창 선택을 취소했거나 권한이 허용되지 않았습니다.")}};
 $("pdf").onchange=e=>{const file=e.target.files[0];if(!file)return;if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl=URL.createObjectURL(file);const f=document.createElement("iframe");f.title="로컬 PDF";f.src=pdfUrl;$("stage").replaceChildren(f)};
}
function renderTeacher(){const s=state;$("count").textContent=s.count+"명 참여";$("subCount").textContent=s.submitted+" / "+s.count;$("bar").style.width=(s.count?s.submitted/s.count*100:0)+"%";$("roundLabel").textContent=s.ended?"수업 종료":s.round?"문제 "+s.round+" · "+(s.open?"접수 중":"마감"):"문제 대기";$("close").disabled=!s.open;$("finish").disabled=s.ended;$("expires").textContent="자동 삭제: "+new Date(s.expires).toLocaleString("ko-KR");$("modes").querySelectorAll("button").forEach(b=>{b.classList.toggle("active",s.mode===b.dataset.mode&&s.open);b.disabled=s.ended});
 const group=$("group"),old=group.value;group.replaceChildren();const set=[...new Set(s.players.filter(p=>p.answer!==null&&!p.graded).map(p=>p.answer))];for(const a of set){const o=document.createElement("option");o.value=a;o.textContent=a+" ("+s.players.filter(p=>p.answer===a&&!p.graded).length+"명)";group.append(o)}if(set.includes(old))group.value=old;$("awardGroup").disabled=!set.length;
 const parent=$("players");parent.replaceChildren();for(const p of s.players){const el=document.createElement("div");el.className="player"+(p.graded?" awarded":"");const name=document.createElement("span");name.textContent=p.name;const answer=document.createElement("strong");answer.textContent=p.answer??"대기";const star=document.createElement("span");star.className="star";star.textContent="★ "+p.score;const b=document.createElement("button");b.textContent=p.graded?"✓ 지급 완료":"★ 별 지급";b.disabled=p.graded||p.answer===null;b.onclick=()=>send("award",{ids:[p.id]});el.append(name,answer,star,b);parent.append(el)}
}
function setupStudent(){$("studentName").textContent=auth.name;$("submit").onclick=()=>{if(chosen&&state?.open&&state.answer===null){$("submit").disabled=true;if(!send("submit",{round:state.round,answer:chosen}))$("submit").disabled=false;else $("studentStatus").textContent="제출 확인 중…";}};$("leave").onclick=()=>{if(confirm("나가도 이 기기에서 다시 입장하면 점수가 유지됩니다. 나갈까요?"))landing()};}
function renderStudent(){const s=state;if(!s.me)return;if(lastRound!==s.round){lastRound=s.round;chosen=""}if(s.answer!==null)chosen=s.answer;
 $("studentName").textContent=s.me.name;$("score").textContent=s.me.score;if(s.me.score>lastScore){const n=$("score").parentElement;n.classList.remove("starflash");void n.offsetWidth;n.classList.add("starflash")}lastScore=s.me.score;$("studentRound").textContent=s.round?"문제 "+s.round:"대기 중";
 const ready=s.open&&!s.ended&&s.answer===null;$("prompt").textContent=s.ended?"수업이 종료되었습니다":!s.round?"선생님을 기다려 주세요":s.answer!==null?"정답 제출 완료!":!s.open?"답안 접수 마감":"정답을 선택하세요";
 const opts=$("options");opts.replaceChildren();if(s.mode==="text"&&s.round){const i=document.createElement("input");i.placeholder="정답 입력";i.maxLength=200;i.value=chosen;i.disabled=!ready;i.oninput=()=>{chosen=i.value;$("submit").disabled=!chosen.trim()};opts.append(i);if(ready)$("prompt").textContent="정답을 입력하세요";}
 else if(s.mode&&s.round){const values=s.mode==="ox"?["O","X"]:Array.from({length:{two:2,three:3,four:4,five:5}[s.mode]||4},(_,i)=>String(i+1));for(const value of values){const b=document.createElement("button");b.textContent=value;b.disabled=!ready;b.classList.toggle("selected",chosen===value);b.onclick=()=>{chosen=value;opts.querySelectorAll("button").forEach(n=>n.classList.toggle("selected",n===b));$("submit").disabled=false};opts.append(b)}}
 $("submit").disabled=!ready||!chosen.trim();$("submit").textContent=s.answer!==null?"✓ 제출 완료":"정답 제출하기";$("studentStatus").textContent=s.graded?"별을 획득했어요!":s.answer!==null?"선생님의 채점을 기다려 주세요.":s.ended?"수고했습니다!":"교실 화면의 문제를 보고 답하세요.";
}
landing();
})();
