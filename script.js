(() => {
  "use strict";

  const KEY = "thai-flashcards-v1";
  const MAX = 500;
  const $ = id => document.getElementById(id);
  const el = {
    form: $("deckForm"), name: $("deckName"), bulk: $("bulkInput"),
    count: $("wordCount"), alert: $("formAlert"), save: $("saveBtn"),
    list: $("deckList"), deckCount: $("deckCount"),
    libraryEmpty: $("libraryEmpty"), title: $("activeDeckName"),
    counter: $("cardCounter"), progress: $("progressTrack"),
    fill: $("progressFill"), empty: $("emptyStage"), practice: $("practice"),
    motion: $("cardMotion"), card: $("flashcard"),
    frontFace: $("frontFace"), backFace: $("backFace"),
    front: $("frontText"), back: $("backText"),
    prev: $("prevBtn"), next: $("nextBtn"), flip: $("flipBtn"),
    shuffle: $("shuffleBtn"), start: $("startBtn"),
    status: $("liveStatus"), toast: $("toast")
  };

  let decks = [], activeId = null, order = [], index = 0;
  let flipped = false, busy = false, timer = null, toastTimer = null;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  function notify(text, error = false) {
    clearTimeout(toastTimer);
    el.toast.textContent = text;
    el.toast.classList.toggle("error", error);
    el.toast.hidden = false;
    toastTimer = setTimeout(() => el.toast.hidden = true, error ? 6500 : 3500);
  }

  function showError(text, animate = true) {
    el.alert.textContent = text;
    el.alert.hidden = false;
    if (animate) {
      el.alert.classList.remove("animate");
      void el.alert.offsetWidth;
      el.alert.classList.add("animate");
    }
  }

  function lines(text) {
    return text.split(/\r\n|\n|\r/)
      .map((raw, i) => ({ raw, line: i + 1 }))
      .filter(item => item.raw.trim());
  }

  function updateCount() {
    const count = lines(el.bulk.value).length;
    const over = count > MAX;
    const wasOver = el.alert.dataset.kind === "limit" && !el.alert.hidden;
    el.count.textContent = `${count} / ${MAX} คำ`;
    el.count.classList.toggle("over", over);
    el.bulk.setAttribute("aria-invalid", String(over));
    el.save.disabled = over;
    if (over) {
      el.alert.dataset.kind = "limit";
      showError(`เกินกำหนด ${count - MAX} คำ กรุณาลดให้เหลือไม่เกิน ${MAX} คำ`, !wasOver);
    } else {
      el.alert.hidden = true;
      delete el.alert.dataset.kind;
    }
  }

  function parse(items) {
    const cards = [], invalid = [];
    for (const item of items) {
      // ตรวจ Tab ก่อน trim เพื่อไม่ให้คู่ที่ขาดคำศัพท์ถูกตีความผิด
      const tab = item.raw.indexOf("\t");
      const position = tab >= 0 ? tab : item.raw.search(/[-:,]/);
      if (position < 0) {
        invalid.push(item.line);
        continue;
      }
      const word = item.raw.slice(0, position).trim();
      const meaning = item.raw.slice(position + 1).trim();
      if (!word || !meaning) invalid.push(item.line);
      else cards.push({ word, meaning });
    }
    return { cards, invalid };
  }

  function validDeck(deck) {
    return deck && typeof deck.id === "string" && deck.id &&
      typeof deck.name === "string" && deck.name.trim() &&
      deck.name.length <= 100 && Array.isArray(deck.cards) &&
      deck.cards.length > 0 && deck.cards.length <= MAX &&
      deck.cards.every(card =>
        card && typeof card.word === "string" && card.word.trim() &&
        typeof card.meaning === "string" && card.meaning.trim()
      );
  }

  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || !Array.isArray(data.decks)) {
        throw new Error("Invalid data");
      }
      const ids = new Set();
      decks = data.decks.filter(deck => {
        if (!validDeck(deck) || ids.has(deck.id)) return false;
        ids.add(deck.id);
        return true;
      });
      activeId = decks.some(deck => deck.id === data.activeId)
        ? data.activeId : decks[0]?.id ?? null;
      if (decks.length !== data.decks.length) {
        notify("บางชุดมีข้อมูลไม่สมบูรณ์ จึงไม่นำมาแสดง", true);
      }
    } catch {
      notify("อ่านข้อมูลไม่ได้ เบราว์เซอร์อาจปิดกั้นพื้นที่จัดเก็บ หรือข้อมูลเสียหาย", true);
    }
  }

  function persist(nextDecks, nextId) {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        version: 1, decks: nextDecks, activeId: nextId
      }));
      return true;
    } catch {
      notify("บันทึกไม่ได้ พื้นที่จัดเก็บอาจเต็มหรือถูกปิดกั้น กรุณาตรวจสอบเบราว์เซอร์", true);
      return false;
    }
  }

  function currentDeck() {
    return decks.find(deck => deck.id === activeId);
  }

  function renderLibrary() {
    el.list.replaceChildren();
    el.deckCount.textContent = `${decks.length} ชุด`;
    el.libraryEmpty.hidden = decks.length > 0;

    for (const deck of decks) {
      const row = document.createElement("div");
      row.className = "deck-row";
      row.classList.toggle("active", deck.id === activeId);

      const select = document.createElement("button");
      select.type = "button";
      select.className = "deck-select";
      select.dataset.id = deck.id;
      select.setAttribute("aria-pressed", String(deck.id === activeId));
      select.setAttribute("aria-label", `เลือกชุด ${deck.name} ${deck.cards.length} คำ`);

      const name = document.createElement("span");
      name.className = "deck-name";
      name.textContent = deck.name;
      const size = document.createElement("span");
      size.className = "deck-size";
      size.textContent = `${deck.cards.length} คำ`;
      select.append(name, size);

      select.addEventListener("click", () => {
        if (activeId === deck.id) return;
        if (!persist(decks, deck.id)) return;
        activeId = deck.id;
        loadDeck();
        renderLibrary();
        const replacement = Array.from(el.list.querySelectorAll(".deck-select"))
          .find(button => button.dataset.id === deck.id);
        replacement?.focus();
      });

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "delete-btn";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `ลบชุด ${deck.name}`);
      remove.addEventListener("click", () => deleteDeck(deck.id));

      row.append(select, remove);
      el.list.append(row);
    }
  }

  function deleteDeck(id) {
    const deck = decks.find(item => item.id === id);
    if (!deck || !confirm(`ลบชุด “${deck.name}” หรือไม่?\nเมื่อลบแล้วจะกู้คืนไม่ได้`)) return;
    const next = decks.filter(item => item.id !== id);
    const nextId = activeId === id ? next[0]?.id ?? null : activeId;
    if (!persist(next, nextId)) return;
    const changed = nextId !== activeId;
    decks = next;
    activeId = nextId;
    if (changed) loadDeck();
    renderLibrary();
    (el.list.querySelector(".deck-select") || el.name).focus();
    notify("ลบชุดบัตรคำแล้ว");
  }

  function cancelNavigation() {
    clearTimeout(timer);
    timer = null;
    busy = false;
    el.motion.className = "card-motion";
  }

  function animate(name) {
    el.motion.className = "card-motion";
    void el.motion.offsetWidth;
    el.motion.classList.add(name);
  }

  function setFlipped(value, announce = false) {
    flipped = value;
    el.card.classList.toggle("flipped", value);
    el.card.setAttribute("aria-pressed", String(value));
    el.frontFace.setAttribute("aria-hidden", String(value));
    el.backFace.setAttribute("aria-hidden", String(!value));
    const card = currentDeck()?.cards[order[index]];
    if (!card) return;
    const label = value ? "ความหมาย" : "คำศัพท์";
    const text = value ? card.meaning : card.word;
    el.card.setAttribute("aria-label", `${label}: ${text} กดเพื่อพลิกบัตร`);
    if (announce) el.status.textContent = `${label}: ${text}`;
  }

  function controls() {
    el.prev.disabled = busy || !order.length || index === 0;
    el.next.disabled = busy || !order.length || index === order.length - 1;
    el.flip.disabled = busy || !order.length;
    el.shuffle.disabled = busy || order.length < 2;
    el.card.setAttribute("aria-disabled", String(busy || !order.length));
  }

  function renderCard() {
    const deck = currentDeck();
    const card = deck?.cards[order[index]];
    if (!card) return;
    const inner = el.card.querySelector(".card-inner");
    inner.style.transition = "none";
    el.front.textContent = card.word;
    el.back.textContent = card.meaning;
    el.front.scrollTop = el.back.scrollTop = 0;
    setFlipped(false);
    void inner.offsetWidth;
    inner.style.transition = "";

    el.counter.textContent = `ใบที่ ${index + 1} / ${order.length}`;
    const progress = (index + 1) / order.length * 100;
    el.fill.style.width = `${progress}%`;
    el.progress.setAttribute("aria-valuenow", String(Math.round(progress)));
    el.progress.setAttribute("aria-valuetext", `ใบที่ ${index + 1} จาก ${order.length}`);
    el.status.textContent = `ใบที่ ${index + 1} จาก ${order.length} คำศัพท์: ${card.word}`;
    controls();
  }

  function loadDeck() {
    cancelNavigation();
    const deck = currentDeck();
    index = 0;
    order = [];
    el.empty.hidden = Boolean(deck);
    el.practice.hidden = !deck;
    el.counter.hidden = !deck;
    el.progress.hidden = !deck;
    if (!deck) {
      el.title.textContent = "พร้อมเรียนรู้คำใหม่ไหม?";
      el.fill.style.width = "0%";
      el.progress.setAttribute("aria-valuenow", "0");
      el.progress.removeAttribute("aria-valuetext");
      el.front.textContent = el.back.textContent = "";
      setFlipped(false);
      el.card.setAttribute("aria-label", "พลิกบัตรคำ");
      controls();
      return;
    }
    el.title.textContent = deck.name;
    order = deck.cards.map((_, i) => i);
    renderCard();
    animate("deal");
  }

  function flip() {
    if (busy || !order.length) return;
    setFlipped(!flipped, true);
  }

  function move(direction) {
    const next = index + direction;
    if (busy || !order.length || next < 0 || next >= order.length) return;
    busy = true;
    controls();
    animate(direction > 0 ? "exit-next" : "exit-prev");
    timer = setTimeout(() => {
      index = next;
      renderCard();
      animate(direction > 0 ? "enter-next" : "enter-prev");
      timer = setTimeout(() => {
        busy = false;
        timer = null;
        controls();
      }, reduced.matches ? 0 : 300);
    }, reduced.matches ? 0 : 170);
  }

  function shuffle() {
    if (busy || order.length < 2) return;
    const old = order.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (order.every((value, i) => value === old[i])) {
      const j = 1 + Math.floor(Math.random() * (order.length - 1));
      [order[0], order[j]] = [order[j], order[0]];
    }
    index = 0;
    renderCard();
    animate("deal");
    notify("สุ่มลำดับแล้ว เริ่มจากใบที่ 1");
  }

  el.form.addEventListener("submit", event => {
    event.preventDefault();
    el.alert.hidden = true;
    const name = el.name.value.trim();
    const input = lines(el.bulk.value);
    if (!name) {
      showError("กรุณาระบุชื่อชุดบัตรคำ");
      el.name.focus();
      return;
    }
    if (!input.length) {
      showError("กรุณาเพิ่มคำศัพท์และความหมายอย่างน้อย 1 คู่");
      el.bulk.focus();
      return;
    }
    if (input.length > MAX) {
      updateCount();
      return;
    }
    const { cards, invalid } = parse(input);
    if (invalid.length) {
      const more = invalid.length > 8 ? ` และอีก ${invalid.length - 8} บรรทัด` : "";
      showError(`ตรวจสอบบรรทัดที่ ${invalid.slice(0, 8).join(", ")}${more}: ต้องมีคำศัพท์และความหมาย คั่นด้วย - : , หรือ Tab`);
      el.bulk.setAttribute("aria-invalid", "true");
      el.bulk.focus();
      return;
    }
    const id = typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const deck = { id, name, cards, createdAt: new Date().toISOString() };
    const next = [deck, ...decks];
    if (!persist(next, id)) return;
    decks = next;
    activeId = id;
    el.form.reset();
    updateCount();
    renderLibrary();
    loadDeck();
    notify(`บันทึกชุด “${name}” แล้ว ${cards.length} คำ`);
  });

  el.bulk.addEventListener("input", updateCount);
  el.name.addEventListener("input", () => {
    if (el.alert.dataset.kind !== "limit") el.alert.hidden = true;
  });
  el.card.addEventListener("click", flip);
  el.flip.addEventListener("click", flip);
  el.prev.addEventListener("click", () => move(-1));
  el.next.addEventListener("click", () => move(1));
  el.shuffle.addEventListener("click", shuffle);
  el.start.addEventListener("click", () => {
    el.name.scrollIntoView({ behavior: reduced.matches ? "auto" : "smooth", block: "center" });
    el.name.focus({ preventScroll: true });
  });

  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing ||
        event.ctrlKey || event.metaKey || event.altKey || !currentDeck()) return;
    const target = event.target;
    if (target instanceof Element &&
        (target.closest("input, textarea, select") || target.isContentEditable)) return;

    if (event.key === "Enter" || event.key === " " || event.code === "Space") {
      if (target instanceof Element &&
          target.closest("button, a, [role='button']") && target !== el.card) return;
      event.preventDefault();
      if (!event.repeat) flip();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      if (!event.repeat) move(event.key === "ArrowRight" ? 1 : -1);
    }
  });

  read();
  renderLibrary();
  loadDeck();
  updateCount();
})();
