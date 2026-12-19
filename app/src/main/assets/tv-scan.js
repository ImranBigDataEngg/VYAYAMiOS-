// Decode on the phone. Only a ticket issued by the active TV receiver is accepted.
(() => {
  const dialog = document.querySelector("#tvScanner");
  const preview = dialog.querySelector("video");
  const message = dialog.querySelector("[role=status]");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", {willReadFrequently: true});
  let generation = 0;
  let stream, timer;
  const stopCamera = () => {
    generation++;
    clearTimeout(timer);
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    preview.srcObject = null;
    preview.hidden = true;
  };
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.addEventListener("close", stopCamera);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && dialog.open) dialog.close();
  });
  window.scanTvCode = async () => {
    stopCamera();
    const run = generation;
    window.stopCoach();
    dialog.showModal();
    message.textContent = "Point the camera at the VYAYAM QR code on your TV.";
    try {
      const camera = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: {ideal: "environment"}, width: {ideal: 960}}, audio: false
      });
      if (run !== generation || !dialog.open) {
        camera.getTracks().forEach(track => track.stop());
        return;
      }
      stream = camera;
      preview.srcObject = camera;
      preview.hidden = false;
      await preview.play();
      async function read() {
        if (run !== generation || !dialog.open) return;
        if (preview.readyState >= 2 && preview.videoWidth) {
          const scale = Math.min(1, 800 / Math.max(preview.videoWidth, preview.videoHeight));
          canvas.width = Math.round(preview.videoWidth * scale);
          canvas.height = Math.round(preview.videoHeight * scale);
          context.drawImage(preview, 0, 0, canvas.width, canvas.height);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
          const qr = jsQR(pixels.data, canvas.width, canvas.height, {inversionAttempts:"dontInvert"});
          if (qr) {
            const match = /^vyayam:tv:([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(qr.data);
            if (match) {
              let paired = false;
              try { paired = (await fetch("/tv-pair?ticket=" + match[1], {cache:"no-store"})).ok; }
              catch (_) {}
              if (run !== generation) return;
              if (paired) {
                stopCamera();
                message.textContent = "TV paired. Close the scanner and start an exercise.";
                return;
              }
              message.textContent = "Code expired or from another phone. Refresh the TV pairing page.";
            } else {
              message.textContent = "Scan the code on the VYAYAM TV pairing page.";
            }
          }
        }
        timer = setTimeout(read, 180);
      }
      read();
    } catch (_) {
      if (run !== generation) return;
      stopCamera();
      message.textContent = "Camera unavailable. Allow camera access and try again, or choose Manual address.";
    }
  };
})();
