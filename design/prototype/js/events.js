// SMELearn prototype · Event wiring
// ---------------- events ----------------
document.addEventListener("click",e=>{const el=e.target.closest("[data-a]");if(!el)return;const f=ACT[el.dataset.a];if(f){if(el.tagName==="A")return;e.preventDefault();f(el.dataset.x||"",el,e)}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("#layer .scrim"))closeSheet()});
document.addEventListener("change",e=>{const el=e.target,k=el.dataset.change;if(!k)return;
 if(k==="stage")stage(el.files,el.dataset.x);
 if(k==="sel"){const i=+el.dataset.x;ui.sel=ui.sel||[];ui.sel=el.checked?[...ui.sel,i]:ui.sel.filter(x=>x!==i);render()}
 if(k==="tz"){st.me.student.tz=el.value;render();toast(`Times now show in ${fmtTZ(el.value)} Time`)}
 if(k==="remind"){st.prefs.remind=el.value;toast("Saved")}
 if(k==="retention"||k==="maxsize"){st.settings[k]=el.value;log("Courses",`${meName()} changed ${k==="retention"?"upload retention to "+el.value+" days":"max file size to "+el.value+" MB"}`);toast("Saved")}
 if(k==="course-files"){const c=el.dataset.x;[...el.files].forEach(f=>{const it={n:f.name,k:(f.name.split(".").pop()||"").toLowerCase(),s:f.size>1048576?(f.size/1048576).toFixed(1)+" MB":Math.max(1,Math.round(f.size/1024))+" KB",w:"just now",up:true};st.files[c].unshift(it);setTimeout(()=>{it.up=false;render()},1200)});render()}});
document.addEventListener("input",e=>{const el=e.target,k=el.dataset.input;if(!k)return;
 if(k==="rub"){ui.g.rub[+el.dataset.x]=el.value.replace(/\D/g,"");const pos=el.selectionStart;render();const n=document.querySelector(`[data-input=rub][data-x="${el.dataset.x}"]`);n?.focus();try{n.setSelectionRange(pos,pos)}catch(_){}}
 if(k==="fb")ui.g.fb=el.value;
 if(k==="q"){ui.q=el.value;render();const n=document.querySelector("[data-input=q]");n.focus();n.setSelectionRange(n.value.length,n.value.length)}
 if(k==="rubn")ui.rub[+el.dataset.x][0]=el.value;
 if(k==="rubp"){ui.rub[+el.dataset.x][1]=el.value.replace(/\D/g,"")}});
document.addEventListener("submit",e=>{const f=e.target.dataset.form;if(!f)return;e.preventDefault();
 if(f==="onboard"){const n=val("o-name"),p=val("o-phone");let ok=true;if(n.length<2){fieldErr("o-name","Enter your full name");ok=false}else fieldErr("o-name","");if(p&&!/^\+?[0-9 ()-]{7,20}$/.test(p)){fieldErr("o-phone","Use digits, spaces or a leading +");ok=false}else fieldErr("o-phone","");if(!ok)return;Object.assign(st.me.student,{name:n,phone:p,tz:val("o-tz")});st.onboarded=true;nav("student-dashboard");render();toast("You’re all set")}
 if(f==="announce"){const t=val("an-t"),b=val("an-b");fieldErr("an-t",t?"":"Add a title");fieldErr("an-b",b?"":"Write a message");if(!t||!b)return;st.ann.unshift({c:e.target.dataset.x,t,b,w:"Just now"});render();toast("Posted and emailed to students")}});
const dz=e=>e.target.closest?.("[data-drop]");
document.addEventListener("dragover",e=>{const d=dz(e);if(d){e.preventDefault();d.classList.add("over")}});
document.addEventListener("dragleave",e=>{const d=dz(e);if(d)d.classList.remove("over")});
document.addEventListener("drop",e=>{const d=dz(e);if(d){e.preventDefault();d.classList.remove("over");stage(e.dataTransfer.files,R.p[0])}});
