// SMELearn prototype · App shell, demo switcher and boot
// ---------------- shell ----------------
const render=()=>{parse();const root=$("#root");
 if(st.role==="student"&&!st.signedIn){root.innerHTML=st.invitee?V.invited():V.signin();return}
 if(st.role==="student"&&!st.onboarded){root.innerHTML=V.onboard();return}
 const r=st.role,v=R.v;let body,title="",back=null;
 const map={student:{dashboard:V.dashboard_student,courses:V.courses_student,grades:V.grades_student},instructor:{dashboard:V.dashboard_instructor,courses:V.courses_instructor},admin:{courses:V.courses_instructor}};
 const fn=map[r]?.[v]||V[v]||V[defView()]||(()=>"");body=fn();
 if(v==="course")back=["courses","Courses"];if(v==="assign"){const a=A(R.p[0]);back=["course",a?.c+"-assignments",a?C(a.c).name:"Back"]}if(v==="subs"){const a=A(R.p[0]);back=["course",a?.c+"-assignments",a?C(a.c).name:"Back"]}if(v==="grade"){const [ga,gn]=(R.p[0]||"").split("~");back=r==="grader"?["gstudent",A(ga)?.c+"-"+STU.indexOf(gn),gn]:["subs",ga,"Submissions"]}if(v==="gcourse")back=["gcourses","","Courses"];if(v==="gstudent")back=["gcourse",R.p[0],C(R.p[0])?.name];
 title={gcourse:C(R.p[0])?.name,gstudent:STU[+R.p[1]],grade:(R.p[0]||"").split("~")[1],course:C(R.p[0])?.name,assign:A(R.p[0])?.title,subs:A(R.p[0])?.title}[v]||(NAV[r]().find(n=>n[0]===v)||[,,v==="settings"?"Settings":""])[2];
 const nav=NAV[r](),sc=sideCourses();const cur=v==="course"||v==="gcourse"||v==="gstudent"?"c:"+R.p[0]:v==="grade"&&r==="grader"?"c:"+A((R.p[0]||"").split("~")[0])?.c:v;
 root.innerHTML=`<div class="app"><aside class="side"><div class="brand">SMELearn</div><nav class="nav" aria-label="Main">${nav.map(([k,ic,l,n])=>`<button type="button" class="ni" data-a="nav" data-x="${k}" aria-current="${cur===k||(k==="courses"&&v==="course"&&!sc.some(c=>c.id===R.p[0]))?"page":"false"}">${I(ic)}${l}${n?`<span class="cnt">${n}</span>`:""}</button>`).join("")}${sc.length?`<div class="lab">${r==="student"?"My courses":r==="grader"?"Grading":"Teaching"}</div>`+sc.map(c=>`<button type="button" class="ni" data-a="open-course" data-x="${c.id}" aria-current="${cur==="c:"+c.id||((v==="assign"||v==="subs")&&A(R.p[0])?.c===c.id)?"page":"false"}"><span class="dot" style="background:${avc(c.name)}"></span>${esc(c.name)}</button>`).join(""):""}</nav><button type="button" class="ni" data-a="nav" data-x="settings" aria-current="${v==="settings"?"page":"false"}" style="margin-top:auto">${I("gear_alt")}Settings</button><div class="me" style="margin-top:4px">${AV(meName())}<div><b>${esc(meName())}</b><small>${r[0].toUpperCase()+r.slice(1)}</small></div></div></aside>
 <main class="main" id="main"><div class="top" id="top">${back?`<button type="button" class="back" data-a="back" data-x="${back.join("|")}">${I("chevron_left")}${esc(back[2]||back[1])}</button>`:""}<span class="tt">${esc(title||"")}</span><span class="sp"></span></div>${body}</main>
 <nav class="tabbar" aria-label="Main">${[...nav.slice(0,4),["settings","gear_alt","Settings"]].map(([k,ic,l])=>`<button type="button" data-a="nav" data-x="${k}" aria-current="${cur===k?"page":"false"}">${I(ic)}${l}</button>`).join("")}</nav></div>`;
 const sel=document.querySelector(".side .ni[aria-current=page]");if(sel&&window.__nav!==undefined&&window.__nav!==cur)sel.classList.add("breathe");window.__nav=cur;
 onScroll()};
const onScroll=()=>{const t=$("#top");if(t)t.classList.toggle("sc",scrollY>40)};
addEventListener("scroll",onScroll,{passive:true});

// demo switcher
const demo=document.createElement("div");demo.className="demo";demo.setAttribute("role","group");demo.setAttribute("aria-label","View prototype as");
const drawDemo=()=>{demo.innerHTML=`<span>View as</span>${["student","grader","instructor","admin"].map(r=>`<button type="button" data-role="${r}" aria-pressed="${st.role===r}">${r[0].toUpperCase()+r.slice(1)}</button>`).join("")}<button type="button" data-role="reset" title="Start the demo over">${I("arrow_counterclockwise")}</button>`};
document.body.appendChild(demo);drawDemo();
demo.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const r=b.dataset.role;if(r==="reset"){st=initial();seedSubs();st.enroll.ml7="enrolled";for(const k in ui)delete ui[k];nav("student-dashboard");drawDemo();render();toast("Demo reset","", "arrow_counterclockwise");return}st.role=r;$("#toasts").innerHTML="";for(const k in ui)delete ui[k];nav(r+"-"+defView());drawDemo()});

// boot
const onRoute=()=>{const was=st.role;if(!ROUTE.includes("-grade-"))Object.values(st.subs).forEach(o=>{if(o.held===st.me.grader.name)o.held=null});render();if(st.role!==was)drawDemo();scrollTo(0,0)};
const fromAddress=()=>{const h=location.hash.slice(1);if(h&&h!==ROUTE){ROUTE=h;onRoute()}};
addEventListener("hashchange",fromAddress);addEventListener("popstate",fromAddress);
ROUTE=location.hash.slice(1)||"student-dashboard";
try{if(!location.hash)history.replaceState(null,"","#"+ROUTE)}catch(_){}
render();
