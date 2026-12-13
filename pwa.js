(() => {
  "use strict";

  const button = document.getElementById("installBtn");
  const help = document.getElementById("installHelp");
  const status = document.getElementById("offlineStatus");
  const standaloneQuery = matchMedia("(display-mode: standalone)");
  let pendingPrompt = null;

  function standalone() {
    return standaloneQuery.matches || navigator.standalone === true;
  }

  function updateDisplay() {
    if (standalone()) {
      button.hidden = true;
      help.textContent = "เปิดใช้งานจากไอคอนแอปแล้ว";
    }
  }

  updateDisplay();
  standaloneQuery.addEventListener("change", updateDisplay);

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    pendingPrompt = event;
    if (!standalone()) button.hidden = false;
  });

  button.addEventListener("click", async () => {
    if (!pendingPrompt) return;
    const prompt = pendingPrompt;
    pendingPrompt = null;
    button.disabled = true;
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      help.textContent = "กรุณาใช้เมนูเบราว์เซอร์เพื่อเพิ่มแอปบนหน้าจอหลัก";
    } finally {
      button.hidden = true;
      button.disabled = false;
    }
  });

  window.addEventListener("appinstalled", () => {
    pendingPrompt = null;
    button.hidden = true;
    help.textContent = "ติดตั้งแล้ว เปิดแอปจากไอคอนบนหน้าจอได้เลย";
  });

  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  if (ios && !standalone()) {
    help.textContent = "บน iPhone / iPad: เปิดใน Safari → แชร์ → เพิ่มไปยังหน้าจอโฮม";
  }

  if (location.protocol === "file:") {
    status.textContent = "กำลังเปิดจากไฟล์: ต้องนำเว็บขึ้น HTTPS เพื่อเปิดโหมดออฟไลน์และติดตั้ง PWA";
    return;
  }

  if (!("serviceWorker" in navigator) || !window.isSecureContext) {
    status.textContent = "โหมดออฟไลน์ต้องใช้เบราว์เซอร์ที่รองรับ และเปิดผ่าน HTTPS หรือ localhost";
    return;
  }

  let offlineReady = false;

  function updateNetworkStatus() {
    if (offlineReady) {
      status.textContent = navigator.onLine
        ? "พร้อมใช้งานออฟไลน์บนอุปกรณ์นี้"
        : "ขณะนี้ออฟไลน์ — ฝึกบัตรคำต่อได้";
    }
  }

  window.addEventListener("online", updateNetworkStatus);
  window.addEventListener("offline", updateNetworkStatus);

  function markReady() {
    offlineReady = true;
    updateNetworkStatus();
  }

  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./sw.js");
      if (registration.active) markReady();

      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && registration.waiting) {
            status.textContent = "มีเวอร์ชันใหม่ ปิดแอปทุกหน้าต่างแล้วเปิดอีกครั้งเพื่ออัปเดต";
          } else if (worker.state === "redundant" && !registration.active) {
            status.textContent = "เตรียมโหมดออฟไลน์ไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตและไฟล์เว็บไซต์";
          }
        });
      });

      await navigator.serviceWorker.ready;
      markReady();

      if (registration.waiting) {
        status.textContent = "มีเวอร์ชันใหม่ ปิดแอปทุกหน้าต่างแล้วเปิดอีกครั้งเพื่ออัปเดต";
      }
    } catch {
      status.textContent = "เปิดโหมดออฟไลน์ไม่ได้ กรุณาตรวจสอบไฟล์เว็บไซต์และการตั้งค่าเบราว์เซอร์";
    }
  });
})();
