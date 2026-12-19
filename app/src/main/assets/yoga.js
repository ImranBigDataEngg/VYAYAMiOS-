"use strict";
const Yoga = (() => {
  const poses = V.catalog.filter(m => m.pattern === "Yoga");
  const sequences = [
    ["Morning mobility", [0,2,8,7]], ["Standing strength", [0,1,0,1]],
    ["Balance and focus", [0,3,0,3]], ["Hip mobility", [4,5,6,4]],
    ["Back mobility", [8,9,7,11]], ["Evening relaxation", [4,6,7,11]]
  ].map(([name, ids]) => ({name, ids, hold:30}));
  let deadline = 0, stance = "", query = "", draft = [];
  const flows = () => [...sequences, ...(state.yogaPlans || [])];
  const action = (id,label) => '<button type="button" class="outline" data-yoga="'+id+'">'+label+'</button>';
  const options = poses.map(({name},i) => '<option value="'+i+'">'+name+'</option>').join("");
  function poseCard(id, inSession=false) {
    const pose=poses[id];
    const video = inSession && deadline
      ? '<video autoplay muted loop playsinline class="yoga-demo" poster="guides/'+pose.id+'.webp" src="tv/'+pose.id+'.mp4"></video>'
      : "";
    const start = inSession
      ? '<button type="button" class="btn" data-yoga="toggle">'+(deadline ? "Pause" : "Start exercise")+'</button>'
      : startExerciseButton({...pose,target:30});
    return exerciseGuideCard(pose, start, video);
  }
  function library() {
    return poses.map((pose,id) => (!stance || pose.stance===stance) &&
      (pose.name+" "+pose.sanskrit).toLowerCase().includes(query.trim().toLowerCase()) ? poseCard(id) : "").join("") || "<p>No matching poses.</p>";
  }
  function historyPanel() {
    const logs = state.yogaLog || [];
    if (!logs.length) return "";
    const totals = new Map();
    for (const entry of logs) totals.set(entry.day,(totals.get(entry.day)||0)+entry.seconds);
    return '<section class="panel"><h2>Yoga practice history</h2>'+Array.from(totals).reverse().map(([day,seconds]) =>
      '<p>'+esc(day)+' · '+seconds+' s</p>').join("")+'</section>';
  }
  function draftList() {
    return draft.map(id=>poses[id].name).join(" → ");
  }
  function view() {
    const active = state.yogaSession;
    if (active) {
      const next = active.ids[active.index+1];
      return back()+heading("Yoga practice",active.name,true)+'<section class="panel"><small>'+ (active.index+1)+' / '+active.ids.length+'</small>'+poseCard(active.ids[active.index],true)+'<output id="yogaClock">'+active.remaining+' s</output><p>'+ (next===undefined?'Final pose':'Next · '+poses[next].name)+'</p><div class="actions">'+action("skip","Skip pose")+action("end","End practice")+'</div></section>';
    }
    return back()+heading("Training floor","Yoga practice")+
      '<h2>Guided sequences</h2>'+flows().map((f,i)=>'<article class="panel"><h3>'+esc(f.name)+'</h3><p>'+f.ids.map(id=>poses[id].name).join(" → ")+'</p><small>'+f.hold+' s per pose'+(f.day?' · '+esc(f.day):'')+'</small><details><summary>Preview poses</summary>'+f.ids.map(id=>MovementGuides.button(poses[id].id, poses[id].name)).join(' ')+'</details> '+action("start-"+i,"Start practice")+'</article>').join("")+
      '<details class="panel"><summary>Plan a practice</summary><form id="yogaBuilder"><label>Practice name<input name="title" maxlength="60" required></label><label>Practice date<input name="day" type="date" required value="'+localDay()+'"></label><label>Seconds per pose<input name="hold" type="number" min="5" max="300" value="30" required></label><label>Pose<select id="yogaPick">'+options+'</select></label>'+action("add","Add pose")+action("undo","Undo last pose")+'<p id="yogaDraft" role="status">'+draftList()+'</p><button class="btn">Save practice</button></form></details>'+
      '<h2>Pose library</h2><label>Search poses<input id="yogaSearch" value="'+esc(query)+'"></label><label>Stance<select id="yogaStance"><option value="">All stances</option>'+Array.from(new Set(poses.map(p=>p.stance))).map(g=>'<option '+(stance===g?'selected':'')+'>'+g+'</option>').join("")+'</select></label><div id="yogaResults" class="guide-library">'+library()+'</div>'+historyPanel();
  }
  function remaining() {
    return deadline ? Math.max(0,Math.ceil((deadline-Date.now())/1000)) : state.yogaSession.remaining;
  }
  function pause() {
    if (!deadline || !state.yogaSession) return;
    const left = remaining();
    deadline = 0;
    change(s=>{s.yogaSession.remaining=left;});
    if(page==="yoga") render();
  }
  function advance() {
    const active = state.yogaSession, elapsed = active.hold-remaining(), running = !!deadline;
    if (!change(s=>{
      const session=s.yogaSession;
      session.seconds+=elapsed;
      if (++session.index === session.ids.length) {
        if(session.seconds>0) (s.yogaLog ||= []).push({day:localDay(),seconds:session.seconds});
        delete s.yogaSession;
      } else session.remaining=session.hold;
    })) return;
    deadline=state.yogaSession && running ? Date.now()+active.hold*1000 : 0;
    render();
  }
  function tick() {
    if (!deadline || page!=="yoga") return;
    const left=remaining();
    if (!left) advance();
    else document.querySelector("#yogaClock").textContent=left+" s";
  }
  document.addEventListener("input",e=>{
    if(e.target.id==="yogaSearch") query=e.target.value;
    else if(e.target.id==="yogaStance") stance=e.target.value;
    else return;
    document.querySelector("#yogaResults").innerHTML=library();
  });
  document.addEventListener("click",e=>{
    const id=e.target.closest("[data-yoga]")?.dataset.yoga;
    if(!id) return;
    if(id.startsWith("start-")) {
      const f=flows()[Number(id.slice(6))];
      if(!change(s=>{s.yogaSession={...f,index:0,remaining:f.hold,seconds:0};})) return;
      deadline=Date.now()+f.hold*1000;
    } else if(id==="toggle") {
      if(deadline) return pause();
      deadline=Date.now()+state.yogaSession.remaining*1000;
    } else if(id==="skip") return advance();
    else if(id==="end") {
      const elapsed=state.yogaSession.seconds+state.yogaSession.hold-remaining();
      if(!change(s=>{
        if(elapsed>0) (s.yogaLog ||= []).push({day:localDay(),seconds:elapsed});
        delete s.yogaSession;
      })) return;
      deadline=0;
    } else {
      if(id==="add") draft.push(Number(document.querySelector("#yogaPick").value));
      if(id==="undo") draft.pop();
      document.querySelector("#yogaDraft").textContent=draftList();
      return;
    }
    render();
  });
  document.addEventListener("submit",e=>{
    if(e.target.id!=="yogaBuilder") return;
    e.preventDefault();
    const values=new FormData(e.target), name=values.get("title").trim();
    if(!name || !draft.length) return toast("Enter a name and add at least one pose.");
    if(change(s=>{(s.yogaPlans ||= []).push({name,ids:[...draft],hold:Number(values.get("hold")),day:values.get("day")});})) {
      draft=[];render();
    }
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden) pause();});
  return {view,tick,pause,historyPanel};
})();
