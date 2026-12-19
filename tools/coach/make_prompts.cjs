// Writes tools/coach/prompts.json: one text-to-video prompt per catalog exercise
// for an ORIGINAL AI fitness coach (no real person's likeness). Run: node tools/coach/make_prompts.cjs
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..", "..");
const A = path.join(root, "app/src/main/assets/");
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(A + "core.js", "utf8").replace(/\nif \(typeof module[\s\S]*$/, "") + ";this.V=V;", ctx);

const COACH =
  "An original, fictional female fitness coach in her late 20s, athletic build, dark hair in a high ponytail, " +
  "teal fitted training top and black leggings, light grey training shoes. Calm, focused expression.";
const SET =
  "Bright, uncluttered home-gym studio with pale green walls and a light wood floor, soft even daylight. " +
  "Static camera on a tripod at hip height, full body always in frame, 16:9, no cuts, no text, no logos, no music.";
const VIEW = { Yoga: "three-quarter front view", Carry: "front view" };

// Keep only what the camera shows: drop app-logging notes and side switches,
// because each clip shows one side and the app mirrors it for the other.
const visualCue = (cue) =>
  cue.split(/(?<=\.)\s+/).filter((t) => !/\b(log|halfway|switch|other side|change legs|record)\b/i.test(t)).join(" ");

const prompts = ctx.V.catalog.map((m) => {
  const equip = {
    bell: "one black cast-iron kettlebell",
    db: "one hexagonal black dumbbell",
    bar: "an Olympic barbell with black bumper plates",
    band: "a green resistance band",
    body: "no equipment",
  }[m.equipment] || "no equipment";
  const timed = m.unit === "sec";
  const action = timed
    ? `She moves into the position in the first second, holds it steadily with slow breathing from 1 to 5 seconds, then begins to release.`
    : `Exactly one slow, controlled repetition: set-up position until 0.8 s, the working phase until about 3.2 s, then the return phase, ending back at the start at 6 s.`;
  return {
    id: m.id,
    name: m.name,
    prompt:
      `${COACH} She demonstrates the ${m.name}${m.sanskrit ? ` (${m.sanskrit})` : ""} with ${equip}, ` +
      `${VIEW[m.pattern] || "side view"}, textbook-correct form. Form cue: ${visualCue(m.cue)} ${action} ` +
      `Anatomically correct body, two arms and two legs, realistic joints. ${SET}`,
    duration: 6,
    orientation: "landscape",
    audio: false,
  };
});
fs.writeFileSync(path.join(__dirname, "prompts.json"), JSON.stringify(prompts, null, 2) + "\n");
const md = ["# VYAYAM coach video prompts", "",
  "One prompt per exercise. Settings for every clip: 16:9 landscape, 6 to 8 seconds, no audio.",
  "Save each result as `<file name>.mp4` (for example `goblet.mp4`) and send them in any batch size.",
  "If your generator has a negative prompt field, use: extra limbs, extra fingers, warped joints, camera movement, cuts, text, watermark, logo, music.", ""];
prompts.forEach((p, i) => md.push(`## ${i + 1}. ${p.name}`, "", `File name: \`${p.id}.mp4\``, "", "```text", p.prompt, "```", ""));
fs.writeFileSync(path.join(__dirname, "PROMPTS.md"), md.join("\n"));
console.log(`wrote ${prompts.length} prompts`);
