export const TTL=7*24*60*60*1000;
export const MODES=["two","three","four","five","ox","text"];
export const choices=m=>m==="ox"?["O","X"]:m==="text"?[]:Array.from({length:{two:2,three:3,four:4,five:5}[m]||0},(_,i)=>String(i+1));
export function createRoom(secret,now=Date.now()){return {secret,created:now,expires:now+TTL,round:0,mode:null,open:false,ended:false,players:{},answers:{},graded:{},history:[]}}
export function expired(r,now=Date.now()){return !r||r.expires<=now}
export function join(r,id,name){
 if(r.ended)throw Error("종료된 방입니다.");
 if(r.players[id])return;
 if(Object.keys(r.players).length>=40)throw Error("최대 40명까지 참여할 수 있습니다.");
 name=String(name||"").trim().slice(0,24);
 if(!name)throw Error("이름 또는 번호를 입력하세요.");
 r.players[id]={name,score:0};
}
export function nextRound(r,mode){
 if(!MODES.includes(mode))throw Error("지원하지 않는 유형입니다.");
 if(r.ended)throw Error("종료된 방입니다.");
 if(r.round)r.history.push({round:r.round,mode:r.mode,answers:r.answers,graded:r.graded});
 if(r.history.length>150)r.history.shift();
 r.mode=mode;r.round++;r.open=true;r.answers={};r.graded={};
}
export function submit(r,id,round,answer){
 if(!r.open||round!==r.round||r.ended)throw Error("답안 접수가 마감되었거나 새 문제로 넘어갔습니다.");
 if(!r.players[id])throw Error("참여자가 아닙니다.");
 if(Object.hasOwn(r.answers,id))return;
 answer=String(answer??"").trim().slice(0,200);
 if(!answer||(r.mode!=="text"&&!choices(r.mode).includes(answer)))throw Error("유효한 답안을 입력하세요.");
 r.answers[id]=answer;
}
export function award(r,ids){
 if(!r.round)return;
 for(const id of ids){if(r.players[id]&&Object.hasOwn(r.answers,id)&&!r.graded[id]){r.graded[id]=true;r.players[id].score++;}}
}
export function snapshot(r,role,id){
 const base={round:r.round,mode:r.mode,open:r.open,ended:r.ended,expires:r.expires,count:Object.keys(r.players).length,submitted:Object.keys(r.answers).length};
 if(role==="teacher")return {...base,players:Object.entries(r.players).map(([id,p])=>({id,...p,answer:r.answers[id]??null,graded:!!r.graded[id]}))};
 return {...base,me:r.players[id]??null,answer:r.answers[id]??null,graded:!!r.graded[id]};
}
