"use strict";
const Tour = (() => {
  const steps = [
    ["Training avatar", "On Train, choose your goal and equipment in Training avatar. Open View my plan to see routines that fit your choices."],
    ["Watch guide", "Open Coach to browse movements. Watch a guide, read the form cue, or expand Benefits & muscles to see the areas highlighted in cyan."],
    ["Start exercise", "Tap Start exercise for the guide and rep timer. In a workout, log your sets and save the session to History."],
    ["Yoga practice", "Open Yoga practice on Train. Choose a sequence or build your own. Tap Watch guide on a pose to study it, then resume your practice."]
  ];
  const dialog = document.querySelector("#appTour");
  let step = 0, onboarding = false;
  function display() {
    document.querySelector("#tourCount").textContent = (step+1)+" / "+steps.length;
    document.querySelector("#tourTitle").textContent = steps[step][0];
    document.querySelector("#tourText").textContent = steps[step][1];
    document.querySelector("#prevTour").hidden = step===0;
    document.querySelector("#nextTour").textContent = step===steps.length-1 ? "Finish" : "Next";
  }
  function open(first=false) {
    if (dialog.open) return;
    onboarding=first; step=0; display(); dialog.showModal();
  }
  function finish() {
    if (!state.tourSeen) change(s=>{s.tourSeen=true;});
    dialog.close();
    if (onboarding && !state.avatarSeen) openAvatar();
    onboarding=false;
  }
  function afterQuote() {
    if (page!=="train" || state.active || state.yogaSession || document.querySelector("dialog[open]")) return;
    if (!state.tourSeen) open(true);
    else if (!state.avatarSeen) openAvatar();
  }
  document.querySelector("#skipTour").onclick=finish;
  document.querySelector("#prevTour").onclick=()=>{if(step>0) step--; display();};
  document.querySelector("#nextTour").onclick=()=>{if(step===steps.length-1) finish(); else {step++; display();}};
  dialog.addEventListener("cancel",e=>{e.preventDefault();finish();});
  return {open,finish,afterQuote};
})();
