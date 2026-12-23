/* Text splitting, smooth scrolling, scroll scenes, cursor effects and the copy button. */
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const root = document.documentElement;
// If heat.js fails to load, everything else still works.
const background = typeof heat === "undefined" ? { x: 0, y: 0, level: 0, speed: 0, touch() {}, draw() {} } : heat;
if (!still) root.classList.add("move");

/* ---------- Split text into animated pieces ---------- */
{
  let i = 0;
  const letters = (el, from) => {
    let n = from;
    const text = el.textContent;
    el.innerHTML = text.split(" ").map((w) => `<span class="w">${[...w].map((c) => `<b style="--i:${n++}">${c}</b>`).join("")}</span>`).join(" ");
    return n;
  };
  for (const el of $$("[data-letters]")) i = letters(el, i);
  for (const el of $$("[data-rise]")) { el.setAttribute("aria-label", el.textContent); letters(el, 0); }
  for (const el of $$("[data-words]")) el.innerHTML = el.textContent.split(" ").map((w) => `<span>${w}</span>`).join(" ");
  $$(".deck ul, .code").forEach((list) => [...list.children].forEach((li, n) => li.style.setProperty("--i", n)));
  $$(".story p").forEach((p, n) => p.style.setProperty("--w", `${n * 0.09}s`));
}

/* ---------- Reveal things once as they come into view ---------- */
{
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("on"); seen.unobserve(e.target); }
  }, { rootMargin: "0px -12% -12% -12%" });
  $$("[data-in], [data-rise], .deck article").forEach((el) => seen.observe(el));
}

/* ---------- Smooth mouse-wheel scrolling ---------- */
const wheel = { goal: 0, at: 0, on: false };
if (!still && matchMedia("(hover: hover) and (pointer: fine)").matches) {
  addEventListener("wheel", (e) => {
    if (e.ctrlKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (!wheel.on) { wheel.goal = wheel.at = scrollY; wheel.on = true; }
    const step = e.deltaMode === 1 ? e.deltaY * 36 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
    wheel.goal = clamp(wheel.goal + step, 0, root.scrollHeight - innerHeight);
  }, { passive: false });
  // Links, keys and the scrollbar take over straight away.
  for (const type of ["keydown", "pointerdown"]) addEventListener(type, () => (wheel.on = false));
}
const moveWheel = (dt) => {
  if (!wheel.on) return;
  wheel.at += (wheel.goal - wheel.at) * (1 - Math.exp(-dt * 9));
  if (Math.abs(wheel.goal - wheel.at) < 0.5) { wheel.at = wheel.goal; wheel.on = false; }
  scrollTo({ top: wheel.at, behavior: "instant" });
};

/* ---------- Scroll scenes ---------- */
const nav = $(".nav"), hero = $(".hero"), say = $(".say"), photo = $(".photo"), skills = $(".skills"), deck = $(".deck");
const years = $(".years"), timeline = $(".timeline");
const words = $$(".statement span"), cards = $$(".deck article"), jobs = $$(".timeline li"), sections = $$("main > section");
const links = new Map($$(".nav nav a").map((a) => [a.hash.slice(1), a]));
// Where the background's hot spot sits in each section: x, y, strength.
const spots = { top: [0.72, 0.62, 0.72], about: [0.88, 0.78, 0.5], skills: [0.12, 0.85, 0.55], experience: [0.2, 0.42, 0.62], projects: [0.12, 0.12, 0.5], education: [0.1, 0.2, 0.45], contact: [0.86, 0.28, 0.8] };
let spot = spots.top, lastY = scrollY, travel = 0, slid = 0;

const layout = () => {
  const run = !still && innerWidth > 900 && innerHeight >= 620;
  skills.classList.toggle("run", run);
  travel = run ? Math.max(0, deck.offsetWidth - root.clientWidth) : 0;
  skills.style.height = run ? `${innerHeight + travel * 1.15}px` : "";
};

const scene = () => {
  const y = scrollY, vh = innerHeight, vw = root.clientWidth, run = travel > 0;
  // Read every position first, then write, so the browser lays out only once.
  const tops = sections.map((s) => s.getBoundingClientRect().top);
  const sayBox = say.getBoundingClientRect(), photoBox = photo.getBoundingClientRect(), lineBox = timeline.getBoundingClientRect();
  const cardBoxes = cards.map((c) => c.getBoundingClientRect());
  const jobBoxes = jobs.map((j) => j.getBoundingClientRect());
  const full = root.scrollHeight - vh;

  root.style.setProperty("--read", clamp(y / full));
  nav.classList.toggle("solid", y > 60);
  if (Math.abs(y - lastY) > 4) { nav.classList.toggle("away", y > lastY && y > 200); lastY = y; }

  let now = 0;
  tops.forEach((t, i) => { if (t < vh * 0.5) now = i; });
  if (y >= full - 2) now = sections.length - 1;
  spot = spots[sections[now].id];
  for (const [id, a] of links) id === sections[now].id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");

  const near = tops.slice(1).map((t) => 1 - t / vh).sort((a, b) => Math.abs(a - 0.5) - Math.abs(b - 0.5));
  // The first border waits below the screen until you start scrolling.
  background.seams = [near[0], near[1]].map((s) => s - 0.45 * clamp(1 - y / (vh * 0.4)));
  if (still) return;

  hero.style.setProperty("--leave", clamp(y / (vh * 0.9)));

  const read = clamp((vh * 0.55 - sayBox.top) / (sayBox.height - vh * 0.6));
  words.forEach((w, i) => w.style.setProperty("--o", clamp((read * (words.length + 6) - i) / 6).toFixed(3)));

  photo.style.setProperty("--s", clamp((vh * 0.98 - photoBox.top) / (vh * 0.55)).toFixed(4));

  // The cards were measured before this move, so carry the difference into their tilt.
  const slide = run ? clamp(-tops[2] / (travel * 1.15)) * travel : 0, moved = slide - slid;
  slid = slide;
  if (run) deck.style.setProperty("--x", slide);
  cards.forEach((card, i) => {
    if (run) {
      const off = clamp((cardBoxes[i].left + cardBoxes[i].width / 2 - moved - vw / 2) / vw, -1, 1);
      card.style.setProperty("--t", off.toFixed(4));
      card.style.setProperty("--a", Math.abs(off).toFixed(4));
    } else if (cards[i + 1]) {
      const covered = clamp(1 - (cardBoxes[i + 1].top - cardBoxes[i].top) / card.offsetHeight);
      card.style.setProperty("--k", (1 - covered * 0.06).toFixed(4));
    }
  });

  let nearest = 0, best = Infinity;
  jobBoxes.forEach((b, i) => {
    const off = Math.abs(b.top + b.height / 2 - vh / 2) / vh;
    if (off < best) { best = off; nearest = i; }
    jobs[i].style.setProperty("--f", vw > 900 ? clamp(1.35 - off * 2.3, 0.2, 1).toFixed(3) : 1);
  });
  years.style.setProperty("--y", nearest ? 2 : 0);
  timeline.style.setProperty("--fill", clamp((vh * 0.55 - lineBox.top) / lineBox.height).toFixed(4));
};

/* ---------- Cursor: warm trail, letters that lift, buttons that lean ---------- */
const mouse = { x: -999, y: -999 };
const titles = $$("h1, [data-rise]").map((el) => ({ el, seen: false, letters: [...el.querySelectorAll("b")].map((b) => ({ b, y: 0 })) }));
const hovers = matchMedia("(hover: hover)").matches;
if (!still) {
  addEventListener("pointermove", (e) => {
    background.touch(e.clientX / innerWidth, 1 - e.clientY / innerHeight);
    if (e.pointerType !== "touch") { mouse.x = e.clientX; mouse.y = e.clientY; }
  }, { passive: true });
  root.addEventListener("pointerleave", () => (mouse.x = mouse.y = -999));
  const inView = new IntersectionObserver((es) => es.forEach((e) => (titles.find((t) => t.el === e.target).seen = e.isIntersecting)));
  titles.forEach((t) => inView.observe(t.el));
  if (hovers)
    for (const el of $$(".button, .quiet")) {
      el.addEventListener("pointermove", (e) => {
        const b = el.getBoundingClientRect();
        el.style.transform = `translate(${(e.clientX - b.left - b.width / 2) * 0.22}px, ${(e.clientY - b.top - b.height / 2) * 0.3}px)`;
      });
      el.addEventListener("pointerleave", () => (el.style.transform = ""));
    }
}
const liftLetters = (dt) => {
  if (!hovers) return;
  for (const t of titles) {
    if (!t.seen) continue;
    const boxes = t.letters.map((l) => l.b.getBoundingClientRect());
    t.letters.forEach((l, i) => {
      const r = boxes[i], size = r.height || 1;
      const dx = (mouse.x - r.left - r.width / 2) / size, dy = (mouse.y - r.top - size / 2 + l.y) / size;
      const goal = -size * 0.13 * Math.exp(-(dx * dx * 2.4 + dy * dy * 1.6));
      l.y += (goal - l.y) * (1 - Math.exp(-dt * 8));
      if (Math.abs(l.y) < 0.05) l.y = 0;
      l.b.style.translate = l.y ? `0 ${l.y.toFixed(2)}px` : "";
    });
  }
};

/* ---------- Main loop ---------- */
const snapSpot = () => ([background.x, background.y, background.level] = spot);
layout(); scene(); snapSpot();
addEventListener("load", () => { layout(); scene(); });
document.fonts?.ready.then(() => { layout(); scene(); });
if (still) {
  const paint = () => { scene(); snapSpot(); background.draw(8, 0); };
  paint();
  addEventListener("scroll", paint, { passive: true });
  addEventListener("resize", () => { layout(); paint(); });
} else {
  addEventListener("resize", () => { layout(); scene(); });
  addEventListener("scroll", scene, { passive: true });
  let last = performance.now(), time = 8, before = scrollY;
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now; time += dt;
    moveWheel(dt);
    // The heat flows to its next place instead of jumping, and ripples when you scroll fast.
    const ease = 1 - Math.exp(-dt * 2.2);
    background.x += (spot[0] - background.x) * ease;
    background.y += (spot[1] - background.y) * ease;
    background.level += (spot[2] - background.level) * ease;
    const speed = clamp((scrollY - before) / dt / 3000, -1, 1);
    before = scrollY;
    background.speed += (speed - background.speed) * (1 - Math.exp(-dt * 5));
    background.draw(time, dt);
    liftLetters(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/* ---------- Copy email ---------- */
{
  const button = $("#copy-email");
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText("janshello15@gmail.com");
      button.textContent = "Copied";
    } catch {
      button.textContent = "Couldn't copy";
    }
    setTimeout(() => (button.textContent = "Copy email"), 1800);
  };
}
