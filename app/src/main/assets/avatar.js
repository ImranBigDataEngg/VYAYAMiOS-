"use strict";
const avatarIcons = { mountain: "🏔️", tiger: "🐯", eagle: "🦅" };
const avatarForm = document.querySelector("#avatarForm");
const avatarDialog = document.querySelector("#avatarSetup");
function avatarLabel() {
  const image = state.headshot && /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(state.headshot)
    ? '<img class="avatar-headshot" alt="" src="' + state.headshot + '">'
    : (avatarIcons[state.avatar] || "");
  return image + " <span>Training avatar</span>";
}
function openAvatar() {
  if (avatarDialog.open) return;
  const previous = previewProfile || state.trainingProfile || {};
  for (const key of ["goal", "equipment"]) {
    const picker = avatarForm.elements[key];
    picker.replaceChildren(...Object.entries(Programs.fields[key].choices).map(
      ([value, label]) => new Option(label, value)
    ));
    picker.value = previous[key] || (key === "goal" ? "fitness" : "bell");
  }
  avatarForm.querySelector("#avatarChoices").innerHTML = "<legend>Choose an avatar</legend>" +
    Object.entries(avatarIcons).map(([id, symbol]) =>
      '<label><input type="radio" name="avatar" value="' + id + '" aria-label="' +
      id[0].toUpperCase() + id.slice(1) + '" ' +
      ((state.avatar || "mountain") === id ? "checked" : "") + ">" + symbol + "</label>"
    ).join("");
  document.querySelector("#avatarExtraTools").innerHTML = extraToolFields(previous);
  syncExtraTools();
  resetPhotoDraft();
  avatarDialog.showModal();
}
// The main equipment is not "additional": hide (and clear) its duplicate checkbox.
function syncExtraTools() {
  const primary = avatarForm.elements.equipment.value;
  for (const box of avatarForm.querySelectorAll('[name="extraTools"]')) {
    const same = box.value === primary;
    box.closest("label").hidden = same;
    if (same) box.checked = false;
  }
}
avatarForm.elements.equipment.addEventListener("change", syncExtraTools);
function skipAvatar() {
  if (!state.avatarSeen) change(s => { s.avatarSeen = true; });
  avatarDialog.close();
}
document.querySelector("#skipAvatar").onclick = skipAvatar;
avatarDialog.addEventListener("cancel", event => { event.preventDefault(); skipAvatar(); });
avatarForm.addEventListener("submit", event => {
  event.preventDefault();
  const {avatar, goal, equipment} = Object.fromEntries(new FormData(avatarForm));
  const profile = {experience:"new", days:"2", minutes:"15", ...state.trainingProfile,
    ...previewProfile, goal, equipment, extraTools: new FormData(avatarForm).getAll("extraTools")};
  if (!Object.hasOwn(avatarIcons, avatar) || !Programs.valid(profile)) return;
  if (change(s => { s.headshot = draftPhoto; s.avatar = avatar; s.avatarSeen = true; s.trainingProfile = profile; })) {
    previewProfile = null;
    avatarDialog.close();
    render();
  }
});

const cameraView = document.querySelector("#photoCamera");
const preview = document.querySelector("#photoPreview");
const photoFile = document.querySelector("#photoFile");
const statusPhoto = document.querySelector("#photoStatus");
const takePhoto = document.querySelector("#takePhoto");
const removePhoto = document.querySelector("#removePhoto");
let draftPhoto = "", photoGeneration = 0, photoStream;
function stopPhotoCamera() {
  ++photoGeneration;
  if (photoStream) photoStream.getTracks().forEach(track => track.stop());
  photoStream = null;
  cameraView.srcObject = null;
  cameraView.hidden = true;
  takePhoto.hidden = true;
  avatarForm.querySelector('[type="submit"]').disabled = false;
}
function showPhoto(data) {
  draftPhoto = data;
  if (data) preview.src = data;
  else preview.removeAttribute("src");
  preview.hidden = removePhoto.hidden = !data;
}
function resetPhotoDraft() {
  stopPhotoCamera();
  showPhoto(state.headshot || "");
  statusPhoto.textContent = "";
  photoFile.value = "";
}
function thumbnail(source, width, height) {
  const size = Math.min(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 320;
  canvas.getContext("2d").drawImage(source, (width-size)/2, (height-size)/2, size, size, 0, 0, 320, 320);
  return canvas.toDataURL("image/jpeg", 0.85);
}
document.querySelector("#startPhoto").onclick = async () => {
  stopPhotoCamera();
  const generation = photoGeneration;
  statusPhoto.textContent = "";
  window.stopCoach();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"user"}}, audio:false});
    if (generation !== photoGeneration || !avatarDialog.open) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    photoStream = cameraView.srcObject = stream;
    cameraView.hidden = false;
    await cameraView.play();
    if (generation === photoGeneration) takePhoto.hidden = false;
  } catch (_) {
    if (generation !== photoGeneration) return;
    stopPhotoCamera();
    statusPhoto.textContent = "Camera unavailable. Choose a photo from your gallery.";
  }
};
takePhoto.onclick = () => {
  if (!cameraView.videoWidth || !cameraView.videoHeight) return;
  showPhoto(thumbnail(cameraView, cameraView.videoWidth, cameraView.videoHeight));
  stopPhotoCamera();
};
document.querySelector("#choosePhoto").onclick = () => {
  stopPhotoCamera();
  statusPhoto.textContent = "";
  photoFile.value = "";
  photoFile.click();
};
photoFile.onchange = async () => {
  const file = photoFile.files[0];
  if (!file) return;
  stopPhotoCamera();
  const generation = photoGeneration;
  avatarForm.querySelector('[type="submit"]').disabled = true;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (generation === photoGeneration && avatarDialog.open)
      showPhoto(thumbnail(img, img.naturalWidth, img.naturalHeight));
  } catch (_) {
    if (generation === photoGeneration) statusPhoto.textContent = "This photo could not be opened. Choose another image.";
  } finally {
    URL.revokeObjectURL(url);
    if (generation === photoGeneration) avatarForm.querySelector('[type="submit"]').disabled = false;
  }
};
removePhoto.onclick = () => { stopPhotoCamera(); showPhoto(""); statusPhoto.textContent = ""; };
avatarDialog.addEventListener("close", stopPhotoCamera);
document.addEventListener("visibilitychange", () => { if (document.hidden) stopPhotoCamera(); });
