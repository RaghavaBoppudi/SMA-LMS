// SMELearn prototype · Helpers, routing, overlays and shared UI pieces
// ---------------- helpers ----------------
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const I=n=>`<i class="f7-icons" aria-hidden="true">${n}</i>`;
const ini=n=>n?n.split(" ").map(x=>x[0]).slice(0,2).join(""):"?";
const avc=n=>COLORS[[...(n||"x")].reduce((a,c)=>a+c.charCodeAt(0),0)%COLORS.length];
const AV=(n,sz=30)=>`<span class="av" style="background:${avc(n)};width:${sz}px;height:${sz}px;font-size:${Math.round(sz*.4)}px">${esc(ini(n))}</span>`;
const C=id=>st.courses.find(c=>c.id===id);
const A=id=>st.assign.find(a=>a.id===id);
const meName=()=>st.me[st.role].name;
const taken=id=>(st.roster[id]||[]).length;
const left=id=>C(id).seats-taken(id);
const fmtTZ=tz=>({"America/New_York":"Eastern","America/Chicago":"Central","America/Denver":"Mountain","America/Los_Angeles":"Pacific","Asia/Kolkata":"India"}[tz]||tz);
const localTime=(t)=>{const tz=st.me.student.tz;const m={"America/New_York":"11:00 AM","America/Chicago":"10:00 AM","America/Denver":"9:00 AM","America/Los_Angeles":"8:00 AM","Asia/Kolkata":"9:30 PM"};return t==="9:30 PM"?(m[tz]||t)+" "+fmtTZ(tz):t};
const log=(k,t,d="")=>st.audit.unshift({w:"Just now",k,t,d});
const myCourses=()=>st.courses.filter(c=>st.enroll[c.id]==="enrolled"||(c.id==="ml7"&&st.enroll.ml7!=="left"));
st.enroll.ml7="enrolled";
const statusOf=(a,n)=>{const s=st.subs[sk(a.id,n)];if(!s)return a.past?"missing":"todo";return s.status};

// ---------------- routing ----------------
let R={v:"dashboard",p:[]};
// Routing keeps the current route in memory, so it also works in previews and
// sandboxed frames that block changing the address bar.
let ROUTE="";
const nav=h=>{ROUTE=h;try{history.pushState(null,"","#"+h)}catch(_){}onRoute()};
const go=(v,...p)=>{nav([st.role,v,...p].join("-"))};
const parse=()=>{let raw=ROUTE;try{raw=decodeURIComponent(raw)}catch(_){}const h=raw.split("-");if(h[0]&&["student","grader","instructor","admin"].includes(h[0])&&h[0]!==st.role){st.role=h[0]}R={v:h[1]||defView(),p:h.slice(2)}};
const defView=()=>({student:"dashboard",grader:"gcourses",instructor:"dashboard",admin:"overview"}[st.role]);

// ---------------- overlays ----------------
let undoT=null;
const toast=(msg,undo,icon="checkmark_circle_fill")=>{$("#toasts").innerHTML="";const t=document.createElement("div");t.className="toast";t.innerHTML=`${I(icon)}<span>${esc(msg)}</span>${undo?'<button type="button">Undo</button>':""}`;$("#toasts").appendChild(t);requestAnimationFrame(()=>t.classList.add("in"));const kill=()=>{t.classList.remove("in");setTimeout(()=>t.remove(),300)};if(undo)t.querySelector("button").onclick=()=>{undo();kill();render()};setTimeout(kill,undo?6000:3500)};
let sheetOk=null,lastFocus=null;
const closeSheet=()=>{const s=$("#layer .scrim");if(!s)return;s.classList.remove("in");setTimeout(()=>{$("#layer").innerHTML="";lastFocus?.focus?.()},250);sheetOk=null};
const sheet=(title,body,ok,onOk,opt={})=>{lastFocus=document.activeElement;$("#layer").innerHTML=`<div class="scrim" data-a="scrim"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sh"><button class="btn t" data-a="close" type="button">Cancel</button><b>${esc(title)}</b><button class="btn ${opt.danger?"dd":"p"} sm" data-a="ok" type="button" ${opt.disabled?"disabled":""}>${esc(ok)}</button></div><div class="sb">${body}</div></div></div>`;sheetOk=onOk;const s=$("#layer .scrim");requestAnimationFrame(()=>s.classList.add("in"));setTimeout(()=>s.querySelector("input:not([readonly]),select,textarea")?.focus(),60);opt.after?.()};
const confirmBox=(title,msg,ok,onOk,red=true)=>{lastFocus=document.activeElement;$("#layer").innerHTML=`<div class="scrim" data-a="scrim"><div class="sheet alert" role="alertdialog" aria-modal="true" aria-label="${esc(title)}"><div class="sb"><h3>${esc(title)}</h3><p>${esc(msg)}</p></div><div class="ab"><button data-a="close" type="button">Cancel</button><button data-a="ok" type="button" class="${red?"red":""}">${esc(ok)}</button></div></div></div>`;sheetOk=onOk;const s=$("#layer .scrim");requestAnimationFrame(()=>s.classList.add("in"));setTimeout(()=>s.querySelector("[data-a=close]").focus(),60)};
const fieldErr=(id,msg)=>{const el=document.getElementById(id);if(!el)return;el.classList.toggle("bad",!!msg);const e=document.getElementById(id+"-e");if(e)e.innerHTML=msg?`${I("exclamationmark_circle")} ${esc(msg)}`:""};
const val=id=>(document.getElementById(id)?.value||"").trim();
const busy=(el,ms,fn)=>{if(!el)return fn();const w=el.innerHTML;el.style.width=el.offsetWidth+"px";el.classList.add("busy");el.innerHTML='<span class="spin"></span>';setTimeout(()=>{el.innerHTML=w;el.style.width="";el.classList.remove("busy");fn()},ms)};

// ---------------- UI pieces ----------------
const PILL=(t,c="")=>`<span class="pill ${c}">${esc(t)}</span>`;
const BTN=(t,a,x="",cls="p",ic="")=>`<button type="button" class="btn ${cls}" data-a="${a}" data-x="${esc(x)}">${ic?I(ic):""}${esc(t)}</button>`;
const ROW=({t,s="",ic="",ict="",rt="",a="",x="",chev=!!a,dim=false,av=""})=>{const tag=a?"button":"div";return `<${tag} ${a?`type="button" data-a="${a}" data-x="${esc(x)}"`:""} class="row${ic||av?" ic":""}${dim?" dim":""}">${av?AV(av,32):ic?`<span class="ico ${ict}">${I(ic)}</span>`:""}<span class="tx"><span class="t1" style="display:block">${t}</span>${s?`<span class="t2" style="display:block">${s}</span>`:""}</span><span class="rt">${rt}${chev?`<i class="f7-icons chev">chevron_right</i>`:""}</span></${tag}>`};
const LIST=rows=>`<div class="list">${rows.join("")}</div>`;
const SEG=(name,opts,cur)=>`<div class="seg" role="group">${opts.map(([v,l])=>`<button type="button" data-a="seg" data-x="${name}|${v}" aria-pressed="${v===cur}">${esc(l)}</button>`).join("")}</div>`;
const SW=(key,on,label)=>`<button type="button" class="sw" role="switch" aria-checked="${on}" aria-label="${esc(label)}" data-a="toggle" data-x="${key}"></button>`;
const HD=(t,s="",eye="")=>`<div class="hd"><h1>${t}</h1><p>${[eye,s].filter(Boolean).join(" · ")||"&nbsp;"}</p></div>`;
const EMPTY=(ic,t,s,btn="")=>`<div class="card empty">${I(ic)}<b>${t}</b><div>${s}</div>${btn?`<div class="mt2">${btn}</div>`:""}</div>`;
const EXT=(k,cls="ok")=>`<span class="ext ${cls}">${esc(k)}</span>`;
const ui={};// per-view transient state
const segv=(n,d)=>ui[n]??d;

// ---------------- navigation per role ----------------
const NAV={
 student:()=>[["dashboard","house","Home"],["courses","book","Courses"],["grades","checkmark_seal","Grades"]],
 grader:()=>[["gcourses","book","Courses",queue().filter(x=>!x.held||x.held===meName()).length||""]],
 instructor:()=>[["dashboard","house","Today"],["courses","book","Courses"]],
 admin:()=>[["overview","square_grid_2x2","Overview"],["users","person_2","People"],["courses","book","Courses"],["reports","chart_bar","Reports"],["audit","list_bullet","Activity log"]]};
const sideCourses=()=>st.role==="grader"?gCourses():st.role==="student"?myCourses():st.role==="instructor"?st.courses.filter(c=>c.inst==="Priya Raman"&&c.status!=="closed"):[];

