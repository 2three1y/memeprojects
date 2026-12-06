/* Dictation: listen-and-type game with a Nostr-style command bar. Vanilla JS, no tracking, no network calls. */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  const PHRASES = [
    { text: "The quick brown fox jumps over the lazy dog", blunder: "Only one fox was harmed, and it was a mild fox." },
    { text: "Never gonna give you up", blunder: "Rickrolled by your own spelling." },
    { text: "I am not a robot, I promise", blunder: "The robot sends its regards." },
    { text: "Just one more episode", blunder: "It is 3 AM. It was never just one." },
    { text: "The printer is on fire again", blunder: "Call IT. Or the fire department." },
    { text: "My houseplant has better taste in music", blunder: "The plant files a formal complaint." }
  ];
  const SPICY = [
    { text: "Well that was a complete waste of my time", blunder: "Mildly unhinged. The chaos goblin approves." },
    { text: "Nobody asked for your hot take", blunder: "Your hot take has been noted and filed under nope." },
    { text: "I did not cry, my eyes were just watering", blunder: "Sure. And the printer was never on fire." }
  ];
  const GIBBERISH = ["flimpwort", "zarnoodle", "crumbleflux", "snorkelbeam", "voodlesap"];
  const CENSOR = [
    { raw: "well that was a complete waste of my time", mild: "well that was a complete ***** of my time" },
    { raw: "nobody asked for your hot take", mild: "nobody asked for your hot ****" }
  ];

  const state = { mode: "normal", gibberish: false, terminal: false, censored: false, current: null, round: 1, hintLevel: 0, sfx: false, speech: true, rate: 1, volume: 0.8, voice: "" };
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  const pick = list => list[Math.floor(Math.random() * list.length)];

  function announce(text) {
    const el = $("#announcer");
    el.textContent = "";
    requestAnimationFrame(() => { el.textContent = text; });
    log(text);
  }

  function log(text) {
    const box = $("#command-log");
    if (!box) return;
    box.textContent += (box.textContent ? "\n" : "") + text;
    box.scrollTop = box.scrollHeight;
  }

  function speak(text) {
    if (!state.speech || !("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = state.rate;
    u.volume = state.volume;
    const v = speechSynthesis.getVoices().find(x => x.name === state.voice);
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }

  function tone(ok) {
    if (!state.sfx) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = ok ? 880 : 220;
      g.gain.value = 0.08 * state.volume;
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.18);
    } catch (e) { /* audio unavailable: silently skip */ }
  }

  function nextRound() {
    const pool = state.mode === "spicy" ? SPICY : PHRASES;
    let candidates = pool;
    if (state.gibberish) candidates = pool.concat(GIBBERISH.map(g => ({ text: g, blunder: "That word means nothing, and that is the point." })));
    state.current = pick(candidates);
    state.hintLevel = 0;
    state.censored = false;
    $("#guess-input").value = "";
    $("#round-info").textContent = `Round ${state.round}`;
    $("#feedback").textContent = "";
    speak(state.current.text);
    announce(`Round ${state.round}. Listen and type what you hear.`);
  }

  function setMode(mode) {
    state.mode = mode;
    document.body.classList.toggle("spicy", mode === "spicy");
    $("#mode-badge").textContent = mode === "spicy" ? "Spicy Mode" : "Normal Mode";
    $("#spicy-controls").hidden = mode !== "spicy";
    $$('input[name=game-mode]').forEach(r => { r.checked = r.value === mode; });
    announce(`${mode === "spicy" ? "Spicy" : "Normal"} mode selected.`);
    nextRound();
  }

  function check() {
    const guess = $("#guess-input").value;
    if (!state.current) return;
    const ok = norm(guess) === norm(state.current.text);
    tone(ok);
    if (ok) {
      $("#feedback").textContent = "Correct. Next round.";
      announce("Correct.");
      state.round += 1;
      nextRound();
    } else {
      $("#feedback").textContent = "Not quite. Try again, or use Hint or Play Audio.";
      announce("Not quite. Try again.");
    }
  }

  function hint() {
    if (!state.current) return;
    state.hintLevel = Math.min(state.hintLevel + 1, state.current.text.split(" ").length);
    const words = state.current.text.split(" ");
    const shown = words.map((w, i) => (i < state.hintLevel ? w : "_".repeat(w.length))).join(" ");
    $("#feedback").textContent = `Hint: ${shown}`;
    announce(`Hint: ${shown}`);
  }

  function censor() {
    if (!state.current || state.mode !== "spicy") return;
    const item = CENSOR.find(c => c.raw === state.current.text.toLowerCase());
    if (!item) { announce("Nothing to censor in this round."); return; }
    state.censored = !state.censored;
    const shown = state.censored ? item.mild : item.raw;
    $("#feedback").textContent = shown;
    announce(state.censored ? `Censored: ${shown}` : `Raw: ${shown}`);
  }

  function blunder() {
    if (!state.current) return;
    $("#feedback").textContent = state.current.blunder;
    announce(state.current.blunder);
  }

  function toggleGibberish(on) {
    state.gibberish = on;
    $("#gibberish").checked = on;
    announce(`Include Gibberish ${on ? "on" : "off"}.`);
  }

  function toggleTerminal() {
    state.terminal = !state.terminal;
    document.body.classList.toggle("terminal-mode", state.terminal);
    const b = $("#terminal-toggle");
    b.textContent = state.terminal ? "Switch to Web UI" : "Switch to Terminal Mode";
    b.setAttribute("aria-pressed", String(state.terminal));
    announce(state.terminal ? "Terminal mode on." : "Web UI mode on.");
  }

  /* Command bar: scoped help and game commands */
  const HELP = {
    global: [
      "help: show this list",
      "dictation help: how to play Dictation",
      "cheater help: how RU a Cheater? works (switch to it with the app mode selector)",
      "evaluate help: how Persona Evaluator works (switch to it with the app mode selector)",
      "mode normal | mode spicy: change game mode",
      "gibberish on | gibberish off: include made-up words",
      "guess <text>: submit an answer",
      "hint, play, skip, next: round controls",
      "terminal: toggle terminal and Web UI mode",
      "settings: open settings",
      "disclaimer: open the legal disclaimer"
    ],
    dictation: [
      "Listen with Play Audio, then type exactly what you heard and press Check.",
      "Hint reveals one more word each time.",
      "Skip moves to the next phrase.",
      "Spicy mode adds Censor Mild / Raw, Reveal Blunder, and Next Disaster.",
      "Gibberish adds made-up words to the rounds."
    ],
    cheater: ["Cheater help: pick RU a Cheater? in the app mode selector to get verdicts.", "Its chaos levels are Standard and Spicy. Spicy requires confirming a warning."],
    evaluate: ["Evaluate help: pick Persona Evaluator in the app mode selector.", "Pick a title, then choose Evaluate persona."]
  };

  function runCommand(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    log(`> ${cmd}`);
    const lower = cmd.toLowerCase();
    const head = lower.split(/\s+/)[0];
    const arg = cmd.slice(cmd.indexOf(" ") + 1).trim();

    if (lower === "help" || lower === "?") return HELP.global.forEach(line => log(line));
    if (lower === "dictation help") return HELP.dictation.forEach(line => log(line));
    if (lower === "cheater help") return HELP.cheater.forEach(line => log(line));
    if (lower === "evaluate help" || lower === "evaluator help") return HELP.evaluate.forEach(line => log(line));
    if (lower === "mode normal") return setMode("normal");
    if (lower === "mode spicy") return setMode("spicy");
    if (lower === "gibberish on") return toggleGibberish(true);
    if (lower === "gibberish off") return toggleGibberish(false);
    if (head === "guess") {
      if (!arg || arg.toLowerCase() === cmd.toLowerCase()) return announce("Usage: guess <text>");
      $("#guess-input").value = arg;
      return check();
    }
    if (lower === "hint") return hint();
    if (lower === "play" || lower === "reread" || lower === "re-read") return state.current && speak(state.current.text);
    if (lower === "skip" || lower === "next") { state.round += 1; return nextRound(); }
    if (lower === "terminal") return toggleTerminal();
    if (lower === "settings") return openSettings();
    if (lower === "disclaimer") { window.location.href = "./disclaimer.html"; return; }
    announce(`Unknown command: ${cmd}. Type help for a list of commands.`);
  }

  /* Settings */
  function openSettings() {
    const d = $("#settings-dialog");
    d.hidden = false;
    $("#settings-title").focus();
    document.body.classList.add("modal-open");
    announce("Settings opened.");
  }
  function closeSettings() {
    $("#settings-dialog").hidden = true;
    document.body.classList.remove("modal-open");
    $("#settings-open").focus();
    announce("Settings closed.");
  }
  function loadVoices() {
    const sel = $("#voice-select");
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.getVoices().forEach(v => {
      const o = document.createElement("option");
      o.value = v.name;
      o.textContent = `${v.name} (${v.lang})`;
      sel.append(o);
    });
  }

  /* Disclaimer gate: shown first on every launch, focus-trapped until accepted */
  function acceptDisclaimer() {
    $("#disclaimer-dialog").hidden = true;
    $("#game-main").removeAttribute("aria-hidden");
    $("#main-heading").focus();
    announce("Disclaimer accepted. Game started.");
    nextRound();
  }

  function init() {
    const disc = $("#disclaimer-dialog");
    disc.hidden = false;
    $("#game-main").setAttribute("aria-hidden", "true");
    requestAnimationFrame(() => $("#disclaimer-box").focus());
    disc.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.preventDefault(); $("#disclaimer-accept").focus(); return; }
      if (e.key !== "Tab") return;
      const f = [...disc.querySelectorAll("button,a[href]")];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    $("#disclaimer-accept").addEventListener("click", acceptDisclaimer);

    $("#terminal-toggle").addEventListener("click", toggleTerminal);
    $("#settings-open").addEventListener("click", openSettings);
    $("#settings-close").addEventListener("click", closeSettings);
    $("#settings-dialog").addEventListener("keydown", e => {
      if (e.key === "Escape") { e.preventDefault(); closeSettings(); }
    });
    $("#sfx").addEventListener("change", e => { state.sfx = e.target.checked; });
    $("#speech-on").addEventListener("change", e => { state.speech = e.target.checked; });
    $("#voice-select").addEventListener("change", e => { state.voice = e.target.value; });
    $("#rate").addEventListener("input", e => { state.rate = Number(e.target.value); $("#rate-out").textContent = e.target.value; });
    $("#volume").addEventListener("input", e => { state.volume = Number(e.target.value) / 100; $("#volume-out").textContent = e.target.value; });
    if ("speechSynthesis" in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

    $$('input[name=game-mode]').forEach(r => r.addEventListener("change", e => setMode(e.target.value)));
    $("#gibberish").addEventListener("change", e => toggleGibberish(e.target.checked));
    $("#btn-play").addEventListener("click", () => state.current && speak(state.current.text));
    $("#btn-hint").addEventListener("click", hint);
    $("#btn-skip").addEventListener("click", () => { state.round += 1; nextRound(); });
    $("#btn-censor").addEventListener("click", e => { censor(); e.currentTarget.setAttribute("aria-pressed", String(state.censored)); });
    $("#btn-blunder").addEventListener("click", blunder);
    $("#btn-next").addEventListener("click", () => { state.round += 1; nextRound(); });
    $("#guess-form").addEventListener("submit", e => { e.preventDefault(); check(); });
    $("#command-form").addEventListener("submit", e => {
      e.preventDefault();
      const input = $("#command-input");
      runCommand(input.value);
      input.value = "";
    });

    log("Type help to see commands. Commands work at any time.");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
