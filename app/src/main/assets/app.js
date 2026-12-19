"use strict";
const privacyParagraphs = [
  "Your saved profile photo stays on this device. You can remove it in Training avatar.",
  "ImranI builds VYAYAM. VYAYAM stores language and training preferences, routines, workout results, body measurements and movement targets in the app's private local storage. Optional TV browser sharing uses the local Wi-Fi network to share the current guide and timer while the app is open. The app does not transmit this journal to the developer or share it with other companies.",
  "Camera practice is optional. When you start it, Android asks for camera permission. VYAYAM processes frames on the phone to estimate poses. Camera frames are transient and are not recorded or uploaded. You can use workout logging and the exercise guides with camera permission denied.",
  "Data remains on the device until you clear app storage or uninstall the app. Android backup is disabled. To delete all journal data, open Android Settings → Apps → VYAYAM → Storage → Clear storage. Revoke camera access under the app's Permissions settings.",
  "For questions, contact the developer through the VYAYAM project's GitHub Issues page. Avoid including private workout or health information in a public issue.",
];
if (window.vyayamPlatform === "ios") {
  // iOS wording for the two platform-specific paragraphs (English until translated).
  privacyParagraphs[2] =
    "Camera practice is optional. When you start it, iOS asks for camera permission. VYAYAM processes frames on the phone to estimate poses. Camera frames are transient and are not recorded or uploaded. You can use workout logging and the exercise guides with camera permission denied.";
  privacyParagraphs[3] =
    "Data remains on the device until you delete the app. VYAYAM keeps its journal out of iCloud and computer backups. To delete all journal data, delete VYAYAM from your iPhone or iPad. Revoke camera access in Settings → VYAYAM.";
}
const key = "vyayam.training.v1";
let state,
  storageFailed = false;
try {
  const stored = localStorage.getItem(key);
  state = stored ? JSON.parse(stored) : V.fresh();
  if (
    state.version !== 1 ||
    !Array.isArray(state.routines) ||
    !Array.isArray(state.history) ||
    !Array.isArray(state.measurements)
  )
    throw Error();
} catch {
  state = V.fresh();
  storageFailed = true;
}
let coachMode = "carry";
const targetFor = (id) => state.targets?.[id] ?? 45;
let page = state.active ? "session" : "train",
  selected = null,
  draft = null,
  site = "Waist",
  returnPage = "train",
  editorParent = "train",
  noticeTimer;
const app = document.querySelector("#app"),
  dialog = document.querySelector("#dialog"),
  nav = document.querySelector("#nav");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ],
  );
const paths = {
  train: "M4 9v6m4-9v12m8-12v12m4-9v6M8 12h8",
  history: "M4 10a8 8 0 1 1 1 7M4 4v6h6m2-2v5l3 2",
  coach: "M3 8V4h4m10 0h4v4m0 8v4h-4m-10 0H3v-4m5-3 4-3 4 3m-4-3v7m0-11v.1",
  measure: "m3 15 12-12 6 6L9 21zM13 6l3 3m-7 1 2 2m-6 2 3 3",
  book: "M5 3h13a1 1 0 0 1 1 1v16H6a2 2 0 0 1-2-2V5a2 2 0 0 1 1-2m-1 14c0-1 1-2 2-2h13M8 7h7",
  bell: "M8 10C4 2 20 2 16 10m-8 0c-5 4-4 10 4 10s9-6 4-10z",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  plus: "M12 5v14m-7-7h14",
};
const icon = (k) =>
  '<svg class="lineicon" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  paths[k] +
  '"/></svg>';
function toast(msg) {
  const el = document.querySelector("#notice");
  el.textContent = msg;
  el.className = "show";
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (el.className = ""), 4200);
}
function change(fn) {
  if (storageFailed) {
    toast("Storage is unavailable. Reload after checking WebView storage.");
    return false;
  }
  const next = V.copy(state);
  try {
    fn(next);
    localStorage.setItem(key, JSON.stringify(next));
    state = next;
    return true;
  } catch (e) {
    toast(e.message || "Could not save.");
    return false;
  }
}
const localDay = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
function date(v) {
  const iso = new Date(v).toISOString();
  return `<time datetime="${iso}">${esc(Languages.date(iso))}</time>`;
}
function go(p, id) {
  if(page === "yoga" && p !== page) Yoga.pause();
  if (p !== "profile" && p !== "recommendations") previewProfile = null;
  stopCoach();
  MovementGuides.close();
  if (dialog.open) dialog.close();
  page = p;
  selected = id ?? null;
  render();
  scrollTo(0, 0);
}
function btn(label, act, cls = "btn", attrs = "") {
  return (
    '<button type="button" class="' +
    cls +
    '" data-act="' +
    act +
    '" ' +
    attrs +
    ">" +
    label +
    "</button>"
  );
}
function content(value, userText = false) {
  return userText ? '<bdi translate="no">' + esc(value) + "</bdi>" : esc(value);
}
function userTitle(item) {
  const id = item.routineId || item.id;
  return (
    item.userNamed ||
    !(
      /^(quick-|suggested-)/.test(id) || ["foundation", "strength"].includes(id)
    )
  );
}
function heading(k, t, userText = false) {
  return (
    '<div class="eyebrow">' + k + "</div><h1>" + content(t, userText) + "</h1>"
  );
}
function section(t, action = "") {
  return '<div class="section"><h2>' + t + "</h2>" + action + "</div>";
}
function listItem(
  i,
  title,
  sub,
  act,
  id = "",
  gold = false,
  userText = false,
  timestamp = null,
) {
  return btn(
    '<span class="tile ' +
      (gold ? "gold" : "") +
      '">' +
      icon(i) +
      '</span><span class="text"><strong>' +
      content(title, userText) +
      "</strong><small>" +
      (timestamp === null ? "" : date(timestamp) + " · ") +
      esc(sub) +
      '</small></span><span class="chev" aria-hidden="true">›</span>',
    act,
    "item",
    'data-id="' + esc(id) + '"',
  );
}
const back = () => btn("‹ &nbsp; Back", "back", "back");
const count = (r) => r.moves.reduce((n, m) => n + m.sets * (m.each ? 2 : 1), 0);
const descriptor = (r) =>
  r.moves.length + " exercises · " + count(r) + " set entries";
const restText = (n) =>
  Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
const fmt = (n) => Number(n.toFixed(2)).toString();
function showDialog(html) {
  document.querySelector("#dialogBody").innerHTML = html;
  dialog.showModal();
}
function overview() {
  const r = V.quickRoutine(state.trainingProfile),
    active = state.active;
  const recent = state.history.reduce(
    (n, s) => n + V.rows(s).filter((x) => x.done).length,
    0,
  );
  return (
    heading("Training journal", "Training floor") +
    '<article class="hero"><img src="bell.webp" alt=""><span class="tag">' +
    (active ? "SESSION IN PROGRESS" : "10-MINUTE STARTER") +
    "</span><h2>" +
    content(active ? active.name : r.name, active && userTitle(active)) +
    "</h2><p>" +
    esc(
      active
        ? "Your logged sets are saved."
        : (Programs.fields.equipment.choices[r.id.slice(6)]) +
            " · " +
            r.moves.map((m) => m.name).join(", "),
    ) +
    "</p>" +
    btn(
      (active ? "Resume workout" : "Start 10-minute session") +
        " " +
        icon("arrow"),
      active ? "resume" : "quickStart",
      "btn",
      'data-id="' + esc(r.id) + '"',
    ) +
    "</article>" +
    '<div class="plan-entry">' +
    icon("book") +
    '<div><h2>Routine suggestions</h2><p class="sub">' +
    (Programs.valid(state.trainingProfile)
      ? "Your weekly plan is ready to review."
      : "Find routines for your goal, equipment and schedule.") +
    "</p></div>" +
    btn(
      Programs.valid(state.trainingProfile) ? "View my plan" : "Build my plan",
      Programs.valid(state.trainingProfile) ? "recommendations" : "profile",
      "outline",
    ) +
    "</div>" +
    btn(state.yogaSession ? "Resume yoga practice" : "Yoga practice", "yoga", "outline") +
    '<label>Ready-made goal plans<select id="focusGoal"><option value="">Choose a goal</option>' +
    Object.entries(Programs.goalChoices)
      .map(([id, label]) => '<option value="' + id + '">' + label + "</option>")
      .join("") +
    "</select></label>" +
    btn(avatarLabel(), "avatar", "outline") + btn("App tour", "tour", "link") +
    section("Your routines", btn(icon("plus") + " Create", "create", "link")) +
    state.routines
      .map((r, i) =>
        listItem(
          "book",
          r.name,
          descriptor(r),
          "routine",
          r.id,
          i % 2 === 1,
          userTitle(r),
        ),
      )
      .join("") +
    section("Training totals") +
    '<div class="grid"><div class="metric"><small>Workouts saved</small><b>' +
    state.history.length +
    '</b></div><div class="metric"><small>Sets logged</small><b>' +
    recent +
    "</b></div></div>"
  );
}
function startExerciseButton(move, index = null) {
  return '<button type="button" class="btn" data-start-exercise="' + esc(move.guideId || move.id) +
    '" data-reps="' + (Number(move.target) || (move.unit === "sec" ? 20 : 8)) +
    '" data-sets="' + (Number(move.sets) || 1) + '" data-unit="' + esc(move.unit) +
    '" data-each="' + Boolean(move.each) + '" data-name="' + esc(move.name) + '"' +
    (index === null ? "" : ' data-session-index="' + index + '"') + '>Start exercise</button>';
}
function exerciseGuideCard(move, start = startExerciseButton(move), video = "") {
  const detail = move.stance ? move.sanskrit + " · " + move.stance
    : move.pattern + " · " + (move.each ? "Per side" : "Both sides");
  const poster = '<span class="film-thumb"><img loading="lazy" src="guides/' +
    esc(move.id) + '.webp" alt="' + esc(move.name) + '"></span>';
  return '<article class="film-card">' + video + '<div class="film-heading">' +
    (video ? "" : poster) + '<div><strong>' + esc(move.name) + '</strong><small>' +
    esc(detail) + '</small></div></div><div class="actions">' + start +
    MovementGuides.button(move.id) + '</div><details><summary>Form cue</summary><p>' +
    esc(move.cue) + '</p></details>' + Anatomy.panel(move) + '</article>';
}
function routineDetail() {
  const r = state.routines.find((r) => r.id === selected);
  return (
    back() +
    heading("Routine", r.name, userTitle(r)) +
    '<div class="summary"><b>' +
    descriptor(r) +
    "</b>" +
    icon("book") +
    "</div>" +
    '<div class="actions">' +
    btn(
      state.active ? "Resume active workout" : "Start workout",
      state.active ? "resume" : "start",
    ) +
    btn("Edit routine", "edit", "outline") +
    "</div>" +
    section("Exercises") +
    r.moves
      .map(
        (m, i) =>
          '<article class="panel"><span class="kicker">' +
          String(i + 1).padStart(2, "0") +
          " / " +
          esc(m.pattern) +
          "</span><h3>" +
          content(m.name, m.pattern === "Custom") +
          "</h3><p>" +
          prescription(m) +
          "</p>" +
          startExerciseButton(m) + MovementGuides.button(m.guideId || m.id) +
          "<details><summary>Form cue</summary><p>" +
          content(m.cue, m.pattern === "Custom" && m.cue !== "No cue added.") + "</p></details>" +
          Anatomy.panel(m) +
          "</article>",
      )
      .join("")
  );
}
function prescription(m) {
  return (
    m.sets +
    " × " +
    m.target +
    " " +
    m.unit +
    (m.each ? " per side" : "") +
    " · " +
    m.rest +
    "s rest"
  );
}
function guideChoice(move, index) {
  if (MovementGuides.has(move.id)) return "";
  const options = V.catalog
    .filter((m) => MovementGuides.has(m.id))
    .map(
      (m) =>
        '<option value="' +
        m.id +
        '" ' +
        (m.id === move.guideId ? "selected" : "") +
        ">" +
        esc(m.name) +
        "</option>",
    )
    .join("");
  return (
    '<label>Reference guide (optional)<select data-move="' +
    index +
    '" data-field="guideId"><option value="">No linked guide</option>' +
    options +
    "</select></label>"
  );
}
function editor() {
  return (
    back() +
    heading("Routine builder", draft.id ? "Edit routine" : "New routine") +
    '<label>Routine name<input id="routineName" maxlength="80" placeholder="Routine name" value="' +
    esc(draft.name) +
    '"></label>' +
    draft.moves
      .map(
        (m, i) =>
          '<article class="panel"><div class="section start"><h3>' +
          content(m.name, m.pattern === "Custom") +
          '</h3><div class="tools">' +
          (i
            ? btn(
                "↑",
                "up",
                "iconbtn",
                'aria-label="Move exercise up" data-index="' + i + '"',
              )
            : "") +
          btn(
            "×",
            "removeMove",
            "iconbtn",
            'aria-label="Remove exercise" data-index="' + i + '"',
          ) +
          '</div></div><p class="minor">' +
          esc(m.each ? "Each side" : "Both sides") +
          " · " +
          esc(m.unit) +
          '</p><div class="fields">' +
          [
            ["sets", "Sets", 1, 20],
            ["target", m.unit === "sec" ? "Seconds" : "Reps", 1, 999],
            ["rest", "Rest (s)", 0, 600],
          ]
            .map(
              ([f, label, min, max]) =>
                "<label>" +
                label +
                '<input type="number" inputmode="numeric" min="' +
                min +
                '" max="' +
                max +
                '" data-move="' +
                i +
                '" data-field="' +
                f +
                '" value="' +
                esc(m[f]) +
                '"></label>',
            )
            .join("") +
          "</div>" +
          guideChoice(m, i) +
          "</article>",
      )
      .join("") +
    '<div class="actions">' +
    btn(icon("plus") + " Add exercise", "library", "outline") +
    btn("Save routine", "saveRoutine") +
    "</div>"
  );
}
function library() {
  showDialog(
    '<h2>Add exercise</h2><p class="minor">Single kettlebell</p>' +
      V.catalog
        .filter((m) => m.equipment === "bell")
        .map((m) =>
          listItem(
            "bell",
            m.name,
            m.pattern + " · " + (m.each ? "Per side" : "Two hands / centered"),
            "addMove",
            m.id,
          ),
        )
        .join("") +
      '<p class="minor">Bodyweight</p>' +
      V.catalog
        .filter((m) => m.equipment === "body")
        .map((m) => listItem("train", m.name, m.pattern, "addMove", m.id))
        .join("") +
      ["db","bar","band"].map(tool => '<p class="minor">' + Programs.fields.equipment.choices[tool] + '</p>' +
        V.catalog.filter(m => m.equipment === tool).map(m => listItem("train", m.name, m.pattern, "addMove", m.id)).join("")).join("") +
      btn("Add custom exercise", "custom", "outline"),
  );
}
function makeCustom() {
  document.querySelector("#dialogBody").innerHTML =
    '<h2>Custom exercise</h2><label>Name<input id="exName" maxlength="80"></label><div class="fields"><label>Log<select id="exUnit"><option>reps</option><option>sec</option></select></label><label>Sides<select id="exSide"><option value="">Together</option><option value="each">Left and right</option></select></label></div><label>Form cue<input id="exCue" maxlength="200" placeholder="Optional"></label>' +
    btn("Add to routine", "addCustom");
}
function sessionView() {
  const s = state.active;
  if (!s) return overview();
  const total = V.rows(s),
    done = total.filter((x) => x.done).length;
  return (
    heading("Live workout", s.name, userTitle(s)) +
    '<div class="summary"><b>' +
    done +
    " / " +
    total.length +
    ' sets logged</b><span id="timer" role="timer"></span></div>' +
    s.exercises
      .map(
        (m, i) =>
          '<article class="panel"><div class="kicker">' +
          esc(m.pattern) +
          "</div><h2>" +
          content(m.name, m.pattern === "Custom") +
          '</h2>' + startExerciseButton(m, i) + '<button type="button" class="outline" data-pace="' + i + '">Rep timer</button><details><summary>Form cues</summary><p>' +
          content(m.cue, m.pattern === "Custom" && m.cue !== "No cue added.") +
          "</p>" +
          MovementGuides.button(m.guideId || m.id) +
          (m.id === "carry" || RangePractice.modes[m.id]
            ? btn(
                "Open form coach",
                "coachFromSession",
                "outline",
                'data-id="' + esc(m.id) + '"',
              )
            : "") +
          "</details>" +
          Anatomy.panel(m) +
          '<div class="setrow head"><span>SET</span><span>KG</span><span>' +
          m.unit.toUpperCase() +
          "</span><span>LOG</span></div>" +
          m.rows
            .map(
              (r, j) =>
                '<div class="setrow ' +
                (r.done ? "done" : "") +
                '"><b>' +
                r.set +
                " " +
                r.side +
                "</b>" +
                ["kg", "amount"]
                  .map(
                    (f) =>
                      '<input type="number" inputmode="' +
                      (f === "kg" ? "decimal" : "numeric") +
                      '" step="' +
                      (f === "kg" ? "0.01" : "1") +
                      '" aria-label="' +
                      esc(m.name) +
                      " set " +
                      r.set +
                      " " +
                      r.side +
                      " " +
                      (f === "kg" ? "kilograms" : m.unit) +
                      '" data-ex="' +
                      i +
                      '" data-row="' +
                      j +
                      '" data-value="' +
                      f +
                      '" value="' +
                      esc(r[f]) +
                      '">',
                  )
                  .join("") +
                btn(
                  r.done ? "✓" : "○",
                  "toggle",
                  "check",
                  'aria-pressed="' +
                    r.done +
                    '" aria-label="' +
                    (r.done ? "Unlog" : "Log") +
                    " " +
                    esc(m.name) +
                    " set " +
                    r.set +
                    " " +
                    r.side +
                    '" data-ex="' +
                    i +
                    '" data-row="' +
                    j +
                    '"',
                ) +
                "</div>",
            )
            .join("") +
          "</article>",
      )
      .join("") +
    '<div class="actions">' +
    btn("Finish workout", "finish") +
    btn("Discard session", "discard", "outline") +
    "</div>"
  );
}
function history() {
  return (
    heading("Training journal", "Workout history") + Yoga.historyPanel() +
    (state.history.length
      ? state.history
          .map((s) =>
            listItem(
              "history",
              s.name,
              V.rows(s).filter((x) => x.done).length + " sets logged",
              "record",
              s.id,
              false,
              userTitle(s),
              s.ended,
            ),
          )
          .join("")
      : '<div class="empty"><h3>Your first session goes here</h3><p>Finish a workout to review its loads, reps and times.</p>' +
        btn("View routines", "train", "outline") +
        "</div>")
  );
}
function record() {
  const s = state.history.find((x) => x.id === selected);
  return (
    back() +
    heading("Completed workout", s.name, userTitle(s)) +
    '<div class="summary"><b>' +
    date(s.ended) +
    "</b><span>" +
    Math.max(1, Math.round((s.ended - s.started) / 60000)) +
    " min</span></div>" +
    s.exercises
      .map(
        (m) =>
          '<article class="panel"><h3>' +
          content(m.name, m.pattern === "Custom") +
          "</h3>" +
          m.rows
            .map(
              (r) =>
                '<div class="historyline"><span>Set ' +
                r.set +
                " " +
                r.side +
                "</span><b>" +
                (r.done
                  ? fmt(r.kg) + " kg × " + r.amount + " " + m.unit
                  : "Skipped") +
                "</b></div>",
            )
            .join("") +
          "</article>",
      )
      .join("")
  );
}
const sites = ["Waist", "Chest", "Hip", "Upper arm", "Thigh"];
function measurements() {
  const values = V.bySite(state, site),
    factor = state.unit === "in" ? 2.54 : 1,
    display = (cm) => fmt(cm / factor);
  return (
    heading("Body journal", "Dimensions") +
    '<div class="fields"><label>Body site<select id="site">' +
    sites
      .map(
        (o) =>
          "<option " + (o === site ? "selected" : "") + ">" + o + "</option>",
      )
      .join("") +
    '</select></label><label>Unit<select id="unit">' +
    ["cm", "in"]
      .map(
        (o) =>
          "<option " +
          (o === state.unit ? "selected" : "") +
          ">" +
          o +
          "</option>",
      )
      .join("") +
    "</select></label></div>" +
    '<div class="grid"><div class="metric"><small>Latest ' +
    esc(site) +
    "</small><b>" +
    (values[0] ? display(values[0].cm) : "—") +
    "</b>" +
    state.unit +
    '</div><div class="metric"><small>Since previous</small><b>' +
    (values[1]
      ? (values[0].cm > values[1].cm ? "+" : "") +
        display(values[0].cm - values[1].cm)
      : "—") +
    "</b>" +
    state.unit +
    "</div></div>" +
    section("Add measurement") +
    '<form id="measureForm" class="panel"><div class="fields"><label>' +
    esc(site) +
    " (" +
    state.unit +
    ')<input required type="number" min=".01" step="any" id="reading" inputmode="decimal"></label><label>Date<input required id="day" type="date" max="' +
    localDay() +
    '" value="' +
    localDay() +
    '"></label></div><button class="btn">Save measurement</button></form>' +
    section(site + " history") +
    (values.length
      ? '<div class="panel">' +
        values
          .map(
            (x) =>
              '<div class="historyline"><span>' +
              date(x.day + "T12:00:00") +
              "</span><b>" +
              display(x.cm) +
              " " +
              state.unit +
              "</b></div>",
          )
          .join("") +
        "</div>"
      : '<p class="sub">No measurements recorded yet.</p>')
  );
}
function coachView() {
  const range = RangePractice.modes[coachMode];
  const modeControl =
    '<label>Practice<select id="mode"><option value="carry">Suitcase carry · shoulder posture</option>' +
    Object.entries(RangePractice.modes)
      .map(
        ([id, m]) =>
          '<option value="' +
          id +
          '" ' +
          (id === coachMode ? "selected" : "") +
          ">" +
          esc(m[0]) +
          " · " +
          m[1] +
          " range</option>",
      )
      .join("") +
    "</select></label>";
  const targetControl = range
    ? "<label>Personal " +
      range[1] +
      ' bend target (degrees)<input id="romTarget" type="number" inputmode="numeric" step="1" min="15" max="140" value="' +
      targetFor(coachMode) +
      '"></label><p class="minor">Measured from your starting position. Choose a comfortable practice target. The initial 45° is an example.</p>'
    : "";
  const setup =
    "Prop the phone level, facing you. Start without the bell and keep your shoulders and hips in view. Hold still to calibrate, then pick up your bell.";
  return (
    (returnPage === "session"
      ? btn("‹ &nbsp; Return to workout", "resume", "back")
      : "") +
    heading("Movement practice", "Form coach") +
    modeControl +
    '<div class="panel"><span class="tag dark">' +
    (range ? "Side view" : "Front view") +
    "</span><h2>" +
    esc(range ? range[0] : "Suitcase carry in place") +
    "</h2><p>" +
    (range
      ? esc(range[2]) +
        " <span>First practice without load. Hold the starting position still, then bend and return.</span>"
      : esc(setup)) +
    "</p>" +
    MovementGuides.button(coachMode) +
    targetControl +
    '<div class="stage"><video id="camera" muted playsinline autoplay></video><div class="guide" aria-hidden="true"></div></div><label>Framing guide width <output id="guideValue">' +
    state.guide +
    '%</output><input id="guide" type="range" min="55" max="95" value="' +
    state.guide +
    '"></label><p class="feedback" id="feedback" role="status">Camera is off. Frames stay on this device.</p><div class="actions">' +
    btn("Start camera", "camera", "btn", 'id="startCamera"') +
    btn("Stop camera", "stopCamera", "outline") +
    '</div><p class="minor">Angles are estimates from a single camera. Camera placement, loose clothing and occlusion can affect feedback.</p></div>' +
    section("Movement guides") +
    '<div class="guide-library">' +
    V.catalog
      .filter((m) => MovementGuides.has(m.id))
      .map(m => exerciseGuideCard(m))
      .join("") +
    "</div>"
  );
}
let previewProfile = null;
function extraToolFields(profile) {
  return '<fieldset><legend>Additional equipment</legend>' + Object.entries(Programs.fields.equipment.choices)
    .filter(([id]) => id !== "body").map(([id,label]) => '<label><input type="checkbox" name="extraTools" value="' + id + '"' +
      (profile.extraTools?.includes(id) ? " checked" : "") + '> ' + label + '</label>').join("") + '</fieldset>';
}
function profileView() {
  const previous = previewProfile || state.trainingProfile || {};
  const controls = Object.entries(Programs.fields)
    .map(([key, field]) => {
      const options = Object.entries(field.choices)
        .map(
          ([value, label]) =>
            '<option value="' +
            value +
            '" ' +
            (previous[key] === value ? "selected" : "") +
            ">" +
            label +
            "</option>",
        )
        .join("");
      return (
        "<label>" +
        field.label +
        '<select name="' +
        key +
        '" required><option value="">Choose an option</option>' +
        options +
        "</select></label>"
      );
    })
    .join("");
  return (
    back() +
    heading("Routine suggestions", "Training profile") +
    '<form class="panel profile-form" id="profileForm"><p>Choose your preferences to build a weekly strength plan. Your answers stay on this device.</p>' +
    controls + extraToolFields(previous) +
    '<button class="btn">Show my routines</button></form>'
  );
}
function goalEstimate(weekly, months, hours = 10) {
  if (!Number.isFinite(weekly) || weekly < 1 || weekly > 10080) return "";
  const start = new Date(), end = new Date(start);
  end.setDate(1);
  end.setMonth(end.getMonth() + months + 1, 0);
  end.setDate(Math.min(start.getDate(), end.getDate()));
  if (!Number.isFinite(hours) || hours < 1 || hours > 1000) return "";
  const milestone = new Date(start);
  milestone.setDate(start.getDate() + Math.ceil(hours * 420 / weekly));
  const days = Math.round((end - start) / 86400000);
  return Languages.translate("Training hours") + " · " + (weekly * days / 420).toLocaleString(document.documentElement.lang,{maximumFractionDigits:1}) +
    " · " + Languages.date(end) + " · " + Languages.translate("Training milestone") + " · " + Languages.date(milestone);
}
document.addEventListener("input", e => {
  if (["weeklyBudget","planningMonths","targetHours"].includes(e.target.id))
    document.querySelector("#goalEstimate").textContent = goalEstimate(Number(document.querySelector("#weeklyBudget").value), Number(document.querySelector("#planningMonths").value), Number(document.querySelector("#targetHours").value));
});
function planView() {
  const p = previewProfile || state.trainingProfile;
  const plan = Programs.suggest(p, V.catalog);
  const labels = Programs.fields;
  const allSaved = plan.every((r) =>
    state.routines.some((saved) => saved.id === r.id),
  );
  const explanation =
    Programs.focusedGoals[p.goal]?.note ||
    (Programs.inventory(p).some(id => ["db","bar","band"].includes(id)) ? "Your plan uses your selected equipment." : p.equipment === "body"
      ? "With no equipment, this plan uses the two bodyweight movements in your library."
      : "The sessions use one kettlebell. For rows, brace your free hand on a stable support.");
  const prescriptionNote =
    p.experience === "new"
      ? "Start with one or two sets and a load you can control."
      : "Up to three sets fit into each session, depending on your time budget.";
  return (
    back() +
    heading("Routine suggestions", "Your weekly plan") +
    (state.avatar ? btn(avatarLabel(), "avatar", "outline") : "") +
    '<div class="panel plan-overview"><h2>' +
    labels.goal.choices[p.goal] +
    "</h2><p>" +
    labels.experience.choices[p.experience] +
    " · " +
    Programs.inventory(p).map(id => labels.equipment.choices[id]).join(" · ") +
    "</p><p><strong>" +
    labels.days.choices[p.days] +
    " per week · " +
    p.minutes +
    " min available</strong></p><p>" +
    explanation +
    " <span>" +
    prescriptionNote +
    "</span>" +
    "</p>" +
    '<p class="minor">Suggested days can move to fit your week. Leave recovery time between sessions. Session times are estimates.</p>' +
    '<fieldset><legend>Goal estimate</legend><label>Weekly training minutes<input id="weeklyBudget" type="number" min="1" max="10080" value="' + Number(p.minutes)*Number(p.days) + '"></label>' +
    '<label>Target training hours<input id="targetHours" type="number" min="1" max="1000" value="10"></label>' +
    '<label>Planning period<select id="planningMonths"><option value="1">1 month</option><option value="2">2 months</option><option value="3">3 months</option></select></label>' +
    '<p id="goalEstimate" aria-live="polite">' + goalEstimate(Number(p.minutes)*Number(p.days),1) + '</p><small>Review your progress on this date. Physical results vary.</small></fieldset>' +
    btn("Edit training profile", "profile", "outline") +
    "</div>" +
    btn(
      state.active ? "Resume workout" : "Start first workout",
      state.active ? "resume" : "startPlan",
    ) +
    plan
      .map((r) => {
        const saved = state.routines.find((item) => item.id === r.id);
        return (
          '<article class="panel plan-session"><span class="tag dark">' +
          r.schedule +
          "</span><h2>" +
          esc(r.name.split(" · ")[0]) +
          '</h2><p class="minor">About ' +
          r.estimatedMinutes +
          " min</p>" +
          "<ul>" +
          r.moves
            .map(
              (m) =>
                "<li><strong>" +
                esc(m.name) +
                "</strong><small>" +
                prescription(m) +
                "</small>" +
                startExerciseButton(m) +
                "<details><summary>Form cue</summary><p>" +
                    esc(m.cue) +
                    "</p></details>" +
                    MovementGuides.button(m.id) + Anatomy.panel(m) +
                "</li>",
            )
            .join("") +
          "</ul>" +
          (saved
            ? btn(
                "Open saved routine",
                "routine",
                "outline",
                'data-id="' + r.id + '"',
              )
            : "") +
          "</article>"
        );
      })
      .join("") +
    (allSaved
      ? '<p class="summary">All suggested routines are in your library.</p>'
      : btn("Add suggested routines", "adoptPlan"))
  );
}
function render() {
  const views = {
    train: overview,
    yoga: Yoga.view,
    profile: profileView,
    recommendations: planView,
    routine: routineDetail,
    edit: editor,
    session: sessionView,
    history,
    record,
    measure: measurements,
    coach: coachView,
  };
  app.innerHTML = views[page]();
  if (storageFailed)
    app.insertAdjacentHTML(
      "afterbegin",
      '<p role="alert">Saved data could not be opened. Changes are disabled to preserve it.</p>',
    );
  const current =
    {
      routine: "train",
      yoga: "train",
      edit: "train",
      session: "train",
      record: "history",
      profile: "train",
      recommendations: "train",
    }[page] || page;
  nav.innerHTML = [
    ["train", "Train"],
    ["coach", "Coach"],
    ["history", "History"],
    ["measure", "Dimensions"],
  ]
    .map(([id, label]) =>
      btn(
        '<span class="navicon">' + icon(id) + "</span>" + label,
        id,
        id === current ? "selected" : "",
        id === current ? 'aria-current="page"' : "",
      ),
    )
    .join("");
  if (page === "coach") updateGuide();
  tick();
}
function tick() {
  Yoga.tick();
  const el = document.querySelector("#timer");
  if (el && state.active) {
    const seconds = Math.max(
      0,
      Math.ceil((state.active.restUntil - Date.now()) / 1000),
    );
    el.textContent = seconds ? "Rest " + restText(seconds) : "Ready";
  }
}
function updateGuide() {
  const el = document.querySelector(".guide");
  if (el) el.style.left = el.style.right = (100 - state.guide) / 2 + "%";
}
function backAction() {
  if (!document.querySelector("#dailyQuote").open) {
    if (document.querySelector("#appTour").open) { Tour.finish(); return true; }
  }
  const avatarDialog = document.querySelector("#avatarSetup");
  if (avatarDialog.open && !document.querySelector("#dailyQuote").open) { skipAvatar(); return true; }
  const scanner = document.querySelector("#tvScanner");
  if (scanner.open) { scanner.close(); return true; }
  const quote = document.querySelector("#dailyQuote");
  if (quote.open) {
    quote.close();
    return true;
  }
  if (document.querySelector("#paceDialog").open) {
    document.querySelector("#paceDialog").close();
    return true;
  }
  if (MovementGuides.isOpen()) {
    MovementGuides.close();
    return true;
  }
  if (dialog.open) {
    dialog.close();
    return true;
  }
  if (page === "edit") {
    if (draft.id) go("routine", draft.id);
    else go(editorParent);
    return true;
  }
  if (page === "profile" && selected === "recommendations") {
    go("recommendations");
    return true;
  }
  if (page === "record") {
    go("history");
    return true;
  }
  if (page === "coach" && returnPage === "session" && state.active) {
    go("session");
    return true;
  }
  if (page !== "train") {
    go("train");
    return true;
  }
  return false;
}
window.vyayamBack = backAction;
document.addEventListener("input", (e) => {
  const t = e.target;
  if (page === "edit" && t.id === "routineName") {
    draft.name = t.value;
    draft.userNamed = true;
  }
  if (page === "edit" && t.dataset.move !== undefined)
    draft.moves[+t.dataset.move][t.dataset.field] = t.value;
  if (page === "session" && t.dataset.value) {
    const f = t.dataset.value,
      valid = V.valid(
        t.value,
        f === "kg" ? 0 : 1,
        f === "kg" ? 1000 : 999,
        f !== "kg",
      );
    t.setCustomValidity(
      valid
        ? ""
        : Languages.translate(
            f === "kg"
              ? "Enter a valid load from 0 to 1000 kg."
              : "Enter a valid whole amount from 1 to 999.",
          ),
    );
    if (valid)
      change((s) => {
        s.active.exercises[+t.dataset.ex].rows[+t.dataset.row][f] = +t.value;
      });
  }
  if (t.id === "guide") {
    if (
      change((s) => {
        s.guide = +t.value;
      })
    ) {
      document.querySelector("#guideValue").textContent = state.guide + "%";
      updateGuide();
      cameraRun?.coach.reset();
      cameraRun?.range.reset();
    }
  }
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "focusGoal" && Object.hasOwn(Programs.goalChoices, t.value)) {
    previewProfile = {
      experience: "new",
      equipment: "body",
      days: "2",
      minutes: "15",
      ...state.trainingProfile,
      goal: t.value,
    };
    go("recommendations");
    return;
  }
  if (t.id === "mode") {
    stopCoach();
    coachMode = t.value;
    render();
    return;
  }
  if (t.id === "romTarget") {
    if (!V.valid(t.value, 15, 140, true)) {
      t.value = targetFor(coachMode);
      toast("Choose a target from 15° to 140°.");
      return;
    }
    if (
      change((s) => {
        s.targets ??= {};
        s.targets[coachMode] = +t.value;
      })
    ) {
      cameraRun?.range.reset();
      toast("Range target saved.");
    }
  }
  if (t.id === "site") {
    site = t.value;
    render();
  }
  if (t.id === "unit") {
    change((s) => {
      s.unit = t.value;
    });
    render();
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.id === "profileForm") {
    e.preventDefault();
    const profile = Object.fromEntries(new FormData(e.target));
    profile.extraTools = new FormData(e.target).getAll("extraTools");
    if (
      Programs.valid(profile) &&
      change((s) => {
        s.trainingProfile = profile;
      })
    ) {
      previewProfile = null;
      go("recommendations");
    }
    return;
  }
  if (e.target.id !== "measureForm") return;
  e.preventDefault();
  const day = document.querySelector("#day").value;
  if (day > localDay()) {
    toast("Choose today or an earlier date.");
    return;
  }
  if (
    change((s) =>
      V.reading(s, site, document.querySelector("#reading").value, s.unit, day),
    )
  ) {
    render();
    toast("Measurement saved.");
  }
});
function validSetInputs() {
  const invalid = app.querySelector("input:invalid");
  if (invalid) {
    invalid.reportValidity();
    invalid.focus();
    return false;
  }
  return true;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const a = b.dataset.act,
    id = b.dataset.id,
    i = +b.dataset.index;
  if (["train", "coach", "history", "measure"].includes(a)) {
    returnPage = "train";
    go(a);
    return;
  }
  if (a === "yoga") { go("yoga"); return; }
  if (a === "tour") { Tour.open(); return; }
  if (a === "avatar") { openAvatar(); return; }
  if (a === "profile" || a === "recommendations") {
    go(a, a === "profile" ? page : null);
    return;
  }
  if (a === "quickStart" || a === "startPlan") {
    if (state.active) {
      go("session");
      return;
    }
    if (
      change((s) => {
        if (a === "quickStart") {
          V.start(s, V.quickRoutine(s.trainingProfile));
          return;
        }
        const [first] = Programs.suggest(
          previewProfile || s.trainingProfile,
          V.catalog,
        );
        Programs.add(s, [first]);
        V.start(
          s,
          s.routines.find((r) => r.id === first.id),
        );
      })
    )
      go("session");
    return;
  }
  if (a === "privacy") {
    showDialog(
      "<h2>VYAYAM privacy policy</h2>" +
        privacyParagraphs.map((text) => "<p>" + esc(text) + "</p>").join(""),
    );
    return;
  }
  if (a === "adoptPlan") {
    const plan = Programs.suggest(
      previewProfile || state.trainingProfile,
      V.catalog,
    );
    if (change((s) => Programs.add(s, plan))) {
      render();
      toast("Suggested routines saved.");
    }
    return;
  }
  if (a === "back") {
    backAction();
    return;
  }
  if (a === "routine" || a === "record") {
    go(a, id);
    return;
  }
  if (a === "resume") {
    go("session");
    return;
  }
  if (a === "create" || a === "edit") {
    editorParent = "train";
    draft =
      a === "edit"
        ? V.copy(state.routines.find((x) => x.id === selected))
        : { id: null, name: "", moves: [] };
    go("edit");
    return;
  }
  if (a === "removeMove") {
    draft.moves.splice(i, 1);
    render();
    return;
  }
  if (a === "up") {
    [draft.moves[i - 1], draft.moves[i]] = [draft.moves[i], draft.moves[i - 1]];
    render();
    return;
  }
  if (a === "library") {
    library();
    return;
  }
  if (a === "custom") {
    makeCustom();
    return;
  }
  if (a === "addMove" || a === "addCustom") {
    let m;
    if (a === "addCustom") {
      const name = document.querySelector("#exName").value.trim();
      if (!name) {
        toast("Enter an exercise name.");
        return;
      }
      m = {
        id: V.uid(),
        name,
        pattern: "Custom",
        unit: document.querySelector("#exUnit").value,
        each: !!document.querySelector("#exSide").value,
        cue: document.querySelector("#exCue").value.trim() || "No cue added.",
      };
    } else m = V.catalog.find((x) => x.id === id);
    draft.moves.push({
      ...m,
      sets: 2,
      target: m.unit === "sec" ? 30 : 8,
      rest: 60,
    });
    dialog.close();
    render();
    return;
  }
  if (a === "saveRoutine") {
    if (!draft.name.trim() || !draft.moves.length) {
      toast("Name the routine and add an exercise.");
      return;
    }
    if (
      draft.moves.some(
        (m) =>
          !V.valid(m.sets, 1, 20, true) ||
          !V.valid(m.target, 1, 999, true) ||
          !V.valid(m.rest, 0, 600, true),
      )
    ) {
      toast("Use 1–20 sets, 1–999 reps or seconds, and 0–600 seconds rest.");
      return;
    }
    const r = V.copy(draft);
    r.id = r.id || V.uid();
    r.name = r.name.trim();
    for (const m of r.moves)
      for (const f of ["sets", "target", "rest"]) m[f] = Number(m[f]);
    if (
      change((s) => {
        const j = s.routines.findIndex((x) => x.id === r.id);
        if (j >= 0) s.routines[j] = r;
        else s.routines.push(r);
      })
    ) {
      go("routine", r.id);
      toast("Routine saved.");
    }
    return;
  }
  if (a === "start") {
    if (
      change((s) =>
        V.start(
          s,
          s.routines.find((x) => x.id === selected),
        ),
      )
    )
      go("session");
    return;
  }
  if (a === "toggle") {
    if (!validSetInputs()) return;
    const ex = +b.dataset.ex,
      row = +b.dataset.row;
    if (
      change((s) => {
        const m = s.active.exercises[ex],
          r = m.rows[row];
        r.done = !r.done;
        if (r.done) {
          s.active.restUntil = Date.now() + m.rest * 1000;
          s.active.restSource = [ex, row];
        } else if (String(s.active.restSource) === String([ex, row]))
          s.active.restUntil = 0;
      })
    )
      render();
    return;
  }
  if (a === "finish" || a === "discard") {
    if (a === "finish" && !validSetInputs()) return;
    const total = V.rows(state.active),
      done = total.filter((r) => r.done).length;
    if (a === "finish" && !done) {
      toast("Log at least one set before finishing.");
      return;
    }
    showDialog(
      "<h2>" +
        (a === "finish" ? "Save this workout?" : "Discard this workout?") +
        '</h2><p class="minor">' +
        (a === "finish"
          ? done +
            " of " +
            total.length +
            " sets logged. Remaining sets will be marked skipped."
          : "The current session and its logged sets will be removed.") +
        '</p><div class="actions">' +
        btn("Keep training", "dismiss", "outline") +
        btn(a === "finish" ? "Save workout" : "Discard", "confirm" + a) +
        "</div>",
    );
    return;
  }
  if (a === "dismiss") {
    dialog.close();
    return;
  }
  if (a === "confirmfinish") {
    const sid = state.active?.id;
    if (sid && change((s) => V.finish(s))) {
      go("record", sid);
      toast("Workout saved.");
    }
    return;
  }
  if (a === "confirmdiscard") {
    if (
      change((s) => {
        s.active = null;
      })
    )
      go("train");
    return;
  }
  if (a === "coachFromSession") {
    coachMode = id;
    returnPage = "session";
    go("coach");
    return;
  }
  if (a === "camera") {
    startCoach();
    return;
  }
  if (a === "stopCamera") {
    stopCoach();
  }
});
render();
setInterval(tick, 500);

fetch("release.json")
  .then((response) => {
    if (!response.ok) throw Error();
    return response.json();
  })
  .then((release) => {
    for (const node of document.querySelectorAll("[data-release]"))
      node.textContent = "VYAYAM v" + release.name + " · Build " + release.code;
  })
  .catch(() => {
    for (const node of document.querySelectorAll("[data-release]"))
      node.textContent = "Version unavailable";
  });
