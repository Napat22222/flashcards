"use strict";

// เมื่อแก้ไขไฟล์เว็บ ให้เปลี่ยน v1 เป็น v2, v3 ตามลำดับ
const CACHE_PREFIX = "flashcard-pwa-";
const CACHE_NAME = CACHE_PREFIX + "v1";
const SCOPE = self.registration.scope;
const PAGE = new URL("./index.html", SCOPE).href;

const APP_FILES = [
  "./index.html",
  "./style.css",
  "./script.js",
  "./pwa.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
].map(path => new URL(path, SCOPE).href);

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(APP_FILES))
  );
});

// ไม่ skipWaiting เพื่อไม่ให้ไฟล์เก่าและใหม่ปะปนระหว่างใช้งาน
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names.filter(name =>
        name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME
      ).map(name => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  const scopeURL = new URL(SCOPE);

  if (request.method !== "GET" ||
      url.origin !== scopeURL.origin ||
      !url.pathname.startsWith(scopeURL.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    // ใช้หน้า HTML และไฟล์แอปจาก Cache รุ่นเดียวกัน
    if (request.mode === "navigate") {
      const page = await cache.match(PAGE);
      if (page) return page;
    }

    const cached = await cache.match(request);
    if (cached) return cached;

    try {
      return await fetch(request);
    } catch {
      return new Response("ไม่พบไฟล์ขณะออฟไลน์", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});
