"use strict";
const Anatomy = (() => {
  const maps = {
    "yoga-rest.svg": "Shoulders and hands · relaxation focus",
    "yoga-bridge.svg": "Glutes and hamstrings",
    "yoga-sphinx.svg": "Back extensors and abdominal wall",
    "yoga-catcow.svg": "Abdominals and back extensors",
    "yoga-child.svg": "Upper back and glutes",
    "yoga-butterfly.svg": "Inner thighs",
    "yoga-staff.svg": "Quadriceps and back extensors",
    "yoga-easyseat.svg": "Back extensors and abdominals",
    "yoga-tree.svg": "Glutes and calves",
    "yoga-fold.svg": "Hamstrings and calves",
    "yoga-chair.svg": "Quadriceps and glutes",
    "yoga-mountain.svg": "Quadriceps and calves",
    "halo.svg": "Deltoids, abdominals and obliques",
    "forearm.svg": "Forearms",
    "biceps.svg": "Biceps",
    "calf.svg": "Calves",
    "slide.svg": "Shoulders and trapezius",
    "overhead.svg": "Deltoids and triceps",
    "oblique.svg": "Obliques",
    "abdominal.svg": "Abdominals and obliques",
    squat: "Quadriceps and glutes",
    hinge: "Glutes and hamstrings",
    pull: "Lats, upper back and biceps",
    press: "Chest and triceps",
    carry: "Obliques and forearm muscles",
  };
  const exercises = {
    rest: ["yoga-rest.svg", "Rest with the shoulders and hands supported. Cyan marks places to release tension as you breathe."],
    bridge: ["yoga-bridge.svg", "Pressing the feet down and lifting the hips engages the glutes and backs of the thighs."],
    sphinx: ["yoga-sphinx.svg", "Forearm support allows gentle spinal extension and lengthening through the front of the trunk."],
    catcow: ["yoga-catcow.svg", "Alternating a gentle arch and round practices controlled movement through the spine."],
    child: ["yoga-child.svg", "Sitting back and reaching forward gently lengthens the back and muscles around the hips."],
    butterfly: ["yoga-butterfly.svg", "Letting the knees open gently stretches the inner thighs without pressing the legs down."],
    staff: ["yoga-staff.svg", "An upright seat with extended legs practices thigh engagement and spinal support."],
    easyseat: ["yoga-easyseat.svg", "A comfortable upright seat encourages gentle trunk support and relaxed breathing."],
    tree: ["yoga-tree.svg", "The standing hip and ankle muscles steady the body as weight shifts onto one leg."],
    fold: ["yoga-fold.svg", "A comfortable hip hinge lengthens the backs of the thighs and lower legs."],
    chair: ["yoga-chair.svg", "Bending at the hips and knees builds endurance in the thighs and buttocks."],
    mountain: ["yoga-mountain.svg", "Standing evenly on both feet practices balance and steady leg engagement."],
    dbcurl: ["biceps.svg", "Strengthens the biceps through controlled elbow flexion."],
    dbpress: ["overhead.svg", "Builds overhead pressing strength in the shoulder and triceps."],
    bbcurl: ["biceps.svg", "Builds elbow flexion strength while both hands stabilize a shared load."],
    bblift: ["hinge", "Strengthens the hips and posterior thighs through a loaded hip hinge."],
    bandcurl: ["biceps.svg", "Trains the elbow flexors against progressively increasing band tension."],
    bandpress: ["overhead.svg", "Builds shoulder and triceps strength against elastic resistance."],

    halo: ["halo.svg", "Trains shoulder control as the trunk stays steady under a moving load."],
    swing: ["hinge", "Builds explosive hip extension through the glutes and hamstrings."],
    goodmorning: ["hinge", "Practices the hip hinge while loading the glutes and the backs of the thighs."],
    overheadpress: ["overhead.svg", "Builds overhead pressing strength in the working shoulder and triceps."],

    wristflex: ["forearm.svg", "Trains the forearm muscles that control the wrist against resistance."],
    wristext: ["forearm.svg", "Trains the forearm muscles that control the wrist against resistance."],
    curlhold: ["biceps.svg", "Trains the elbow flexors to bend the arm or maintain a bent position against resistance."],
    selfcurl: ["biceps.svg", "Trains the elbow flexors to bend the arm or maintain a bent position against resistance."],
    curl: ["biceps.svg", "Trains the elbow flexors to bend the arm or maintain a bent position against resistance."],
    calfraise: ["calf.svg", "Strengthens the calf muscles that lift the heel during walking and climbing stairs."],
    wallslide: ["slide.svg", "Practices controlled arm elevation and upward rotation of the shoulder blades."],
    pike: ["overhead.svg", "Builds shoulder and elbow extension strength as the arms press the body away from the floor."],
    sideplank: ["oblique.svg", "Builds lateral trunk endurance by supporting the body against gravity on one side."],
    plank: ["abdominal.svg", "Trains the abdominal muscles to keep the trunk stable during movement or a sustained hold."],
    deadbug: ["abdominal.svg", "Trains the abdominal muscles to keep the trunk stable during movement or a sustained hold."],
    goblet: [
      "squat",
      "Builds leg strength for standing up from a low position. Holding the bell at your chest also gives your trunk a load to brace against.",
    ],
    deadlift: [
      "hinge",
      "Trains hip extension for lifting a load from the floor. Repeated hinges develop strength through the back of the hips and thighs.",
    ],
    row: [
      "pull",
      "Develops pulling strength by drawing the upper arm back and bending the elbow. Supporting the free hand lets each side train against the bell separately.",
    ],
    press: [
      "press",
      "Builds one-arm pressing strength through the chest and triceps. The floor gives the upper arm a consistent stopping point for each repetition.",
    ],
    lunge: [
      "squat",
      "Strengthens the front leg as it lowers and raises your body. Stepping back and returning also challenges balance and control on each side.",
    ],
    carry: [
      "carry",
      "Trains the side of the trunk to resist leaning toward a load. Holding the handle during the march builds grip endurance.",
    ],
    squat: [
      "squat",
      "Builds the leg strength used to sit down and stand back up. Practicing without a weight lets you work on balance and a repeatable depth.",
    ],
    pushup: [
      "press",
      "Develops pressing strength as the chest and arms move the body away from the floor. Keeping a straight plank also trains trunk stability.",
    ],
  };
  function panel(move, expanded = false) {
    const builtin = Object.hasOwn(exercises, move.id);
    const id = builtin ? move.id : move.guideId;
    if (!Object.hasOwn(exercises, id)) return "";
    const [map, benefit] = exercises[id];
    const label = maps[map];
    const title = builtin
      ? "Benefits & muscles"
      : "Reference exercise benefits";
    const reference = builtin
      ? ""
      : '<p class="minor">' +
        V.catalog.find((m) => m.id === id).name +
        " reference</p>";
    return (
      '<details class="anatomy"' +
      (expanded ? " open" : "") +
      "><summary>" +
      title +
      "</summary>" +
      reference +
      "<p>" +
      benefit +
      '</p><figure><img loading="lazy" width="660" height="398" src="muscles/' +
      (map.endsWith(".svg") ? map : map + ".webp") +
      '" alt="Front and back muscle diagram highlighting ' +
      label +
      ' in cyan"><figcaption><span aria-hidden="true"></span>' +
      label +
      "</figcaption></figure></details>"
    );
  }
  return { panel };
})();
