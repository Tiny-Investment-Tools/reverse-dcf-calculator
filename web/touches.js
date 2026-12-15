// Small touches shared by the Tiny Investment Tools calculators. The same file
// is copied into each calculator's repo; change it in one, copy it to all.
//
//   TIT.parse("$1.2bn")          -> 1200000000
//   TIT.parse("1.2bn", 1e6)      -> 1200      (for a box counted in millions)
//   TIT.parse("0.2 + 0.75")      -> 0.95      (fees add up)
//   TIT.nudge(form, steps)       arrow keys nudge numbers in a form
//   TIT.notes(list)              footnotes under an answer, marked once found
//   TIT.found(key)               remember a footnote was found, show the count
//   TIT.word(text, words)        a reply when someone types a word, not a number
//   TIT.copy(text, statusEl)     copy to the clipboard, or show it to copy by hand
(function () {
  "use strict";

  var SUFFIX = { "": 1, k: 1e3, thousand: 1e3, m: 1e6, mm: 1e6, mn: 1e6, million: 1e6,
                 b: 1e9, bn: 1e9, billion: 1e9, t: 1e12, tn: 1e12, trillion: 1e12 };
  var SYMBOLS = /[$£€¥₹₩₣₽₺₪฿]/g;

  // One number, typed any reasonable way: 62000, 62,000, $62k, 1.2m, (1,500),
  // 62.000,50, -3, 7%, 20x. With unit (e.g. 1e6 for a box in millions) a
  // suffix is read relative to it: "1.2bn" in a millions box is 1,200.
  function one(raw, unit) {
    var s = String(raw == null ? "" : raw).trim().toLowerCase();
    if (!s) return NaN;
    s = s.replace(/[−‒–—]/g, "-");
    var neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    s = s.replace(SYMBOLS, "").replace(/[\s_'’ %×]/g, "")
         .replace(/^(usd|eur|gbp|jpy|chf|cad|aud)|(usd|eur|gbp|jpy|chf|cad|aud)$/g, "")
         .replace(/x$/, "");
    if (s.charAt(0) === "-") { neg = !neg; s = s.slice(1); } else if (s.charAt(0) === "+") s = s.slice(1);
    var m = s.match(/^([\d.,]+)([a-z]*)$/);
    if (!m || !(m[2] in SUFFIX)) return NaN;
    var n = m[1];
    if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(n)) n = n.replace(/,/g, "");
    else if (/^\d{1,3}(\.\d{3}){2,}(,\d*)?$|^\d{1,3}(\.\d{3})+,\d*$/.test(n)) n = n.replace(/\./g, "").replace(",", ".");
    else if (/^\d+,\d{1,2}$/.test(n)) n = n.replace(",", ".");
    if (!/^(\d+\.?\d*|\.\d+)$/.test(n)) return NaN;
    var x = parseFloat(n) * (m[2] ? SUFFIX[m[2]] / (unit || 1) : 1);
    return neg ? -x : x;
  }

  // Numbers joined by + are added up, so "0.2 + 0.75 + 0.25" is 1.2.
  function parse(raw, unit) {
    var s = String(raw == null ? "" : raw);
    if (s.indexOf("+") > 0) {
      var total = 0, parts = s.split("+");
      for (var i = 0; i < parts.length; i++) {
        var x = one(parts[i], unit);
        if (!isFinite(x)) return NaN;
        total += x;
      }
      return total;
    }
    return one(s, unit);
  }

  function trim(x, max) {
    var s = x.toFixed(max == null ? 2 : max);
    return s.indexOf(".") >= 0 ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
  }

  // Arrow keys nudge the number in a box: Shift for 10 times the step, Alt
  // for a tenth. steps maps a box's id to its step, or to "money" for about
  // 1% of the amount. A box holding a sum (0.2 + 0.75) is left alone.
  function nudge(form, steps, after) {
    form.addEventListener("keydown", function (ev) {
      if (ev.key !== "ArrowUp" && ev.key !== "ArrowDown") return;
      var el = ev.target, kind = steps[el.id];
      if (!kind || el.value.indexOf("+") > 0) return;
      var x = parse(el.value);
      if (!isFinite(x)) return;
      ev.preventDefault();
      var step = kind === "money" ? Math.pow(10, Math.floor(Math.log10(Math.max(Math.abs(x), 1000))) - 2) : kind;
      if (ev.shiftKey) step *= 10;
      if (ev.altKey) step /= 10;
      x = Math.round((x + (ev.key === "ArrowUp" ? step : -step)) / step) * step;
      var sym = (el.value.match(SYMBOLS) || [""])[0];
      el.value = kind === "money" ? sym + x.toLocaleString("en-US", { maximumFractionDigits: 2 }) : trim(x, 4);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      if (after) after(el);
    });
  }

  // ------------------------------------------------------------ footnotes

  var SYMS = ["†", "‡", "§", "‖", "¶"];
  var shown = {};
  var store = "tit-found-" + location.pathname.replace(/[^a-z0-9]+/gi, "-");
  var total = 0;

  // Give each note a mark (dagger, double dagger...) and return
  // { marks: {at: html}, html: the notes }. A note seen for the first time
  // since it last disappeared gets a brief highlight.
  function notes(list) {
    var marks = {}, now = {};
    list.forEach(function (n, i) {
      n.sym = SYMS[i] || "*";
      marks[n.at] = (marks[n.at] || "") + '<sup class="fn"><a href="#fn-' + n.key + '">' + n.sym + "</a></sup>";
      now[n.key] = true;
      found(n.key);
    });
    var html = list.length ? '<div class="notes">' + list.map(function (n) {
      return '<p class="note' + (shown[n.key] ? "" : " fresh") + '" id="fn-' + n.key + '"><span class="sym">' +
        n.sym + "</span> " + n.html + "</p>";
    }).join("") + "</div>" : "";
    shown = now;
    return { marks: marks, mark: function (at) { return marks[at] || ""; }, html: html };
  }

  function counter(n) { total = n; showFound(); }

  function found(key) {
    try {
      var got = JSON.parse(localStorage.getItem(store) || "{}");
      if (!got[key]) { got[key] = 1; localStorage.setItem(store, JSON.stringify(got)); }
    } catch (e) { /* private browsing: no counter, no harm */ }
    showFound();
  }

  function showFound() {
    var el = document.getElementById("found");
    if (!el || !total) return;
    var n = 0;
    try { n = Object.keys(JSON.parse(localStorage.getItem(store) || "{}")).length; } catch (e) { return; }
    if (!n) return;
    el.hidden = false;
    el.textContent = n >= total ? "You found all " + total + " footnotes. JPMorgan should probably hire you instead."
                                : "Footnotes found: " + Math.min(n, total) + " of " + total + ".";
  }

  // A reply for a word typed where a number should go, or "".
  function word(text, words) {
    var t = String(text || "").trim().toLowerCase();
    if (!t || isFinite(parse(t))) return "";
    for (var i = 0; i < words.length; i++) {
      if (words[i].re.test(t)) { found(words[i].key); return words[i].say; }
    }
    return "";
  }

  // The same replies on every calculator, plus each one's own.
  var WORDS = [
    { key: "tulip", re: /tulip/, say: "Tulip bulbs aren’t accepted here. (Holland, February 1637.) Type a number instead." },
    { key: "jamie", re: /jpm|jpmorgan|dimon|jamie/, say: "Jamie? If that’s really you, there’s a job application on the <a href=\"../../index.html\">home page</a>. Otherwise, a number please." },
    { key: "buffett", re: /buffett|berkshire|omaha/, say: "Rule No. 1 still applies. Type a number." },
    { key: "stonks", re: /stonk|yolo|to the moon|diamond ?hands/, say: "Stonks only go up, apparently. This box only takes numbers." }
  ];

  function copy(text, status) {
    function show(msg) {
      status.textContent = msg;
      setTimeout(function () { if (status.textContent === msg) status.textContent = ""; }, 2500);
    }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { show("Copied."); },
      function () { status.textContent = text; });
    else status.textContent = text;
  }

  // The answer as plain text, for pasting into a note or a chat.
  function answerText(el) {
    var parts = [];
    Array.prototype.forEach.call(el.querySelectorAll("p:not(.note), tr"), function (p) {
      if (p.closest(".notes")) return;
      var cells = p.tagName === "TR" ? Array.prototype.map.call(p.children, function (c) { return c.textContent; }).join(": ") : p.textContent;
      parts.push(cells.replace(/[†‡§‖¶]/g, "").replace(/ /g, " ").replace(/\s+/g, " ").trim());
    });
    return parts.join("\n") + "\n" + location.href;
  }

  // Click an epigraph to see where the quote comes from.
  function epigraph(key) {
    var q = document.querySelector(".epigraph"), note = document.getElementById("epigraph-note");
    if (!q || !note) return;
    q.setAttribute("role", "button");
    q.setAttribute("tabindex", "0");
    q.setAttribute("aria-expanded", "false");
    q.title = "Where is this from?";
    function toggle() {
      note.hidden = !note.hidden;
      q.setAttribute("aria-expanded", String(!note.hidden));
      if (!note.hidden) found(key);
    }
    q.addEventListener("click", toggle);
    q.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggle(); } });
  }

  window.TIT = { parse: parse, trim: trim, nudge: nudge, notes: notes, counter: counter, found: found,
                 word: word, WORDS: WORDS, copy: copy, answerText: answerText, epigraph: epigraph };
})();
