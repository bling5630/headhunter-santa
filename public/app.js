// Headhunter Santa: opening page.
// Every piece of ad or answer text is added with textContent, never as HTML.
(function () {
  "use strict";

  var LIST_KEY = "headhunter-santa-list";
  var MAX_LIST = 20;
  var MAX_AD = 10000;
  var SERVER_SECONDS = 25; // the server gives up after this long
  var TAGS = { sample: "Sample answer", pretend: "Pretend answer", openrouter: "Santa's AI answer" };
  var SVG = "http://www.w3.org/2000/svg";
  var NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  var body = document.body;
  var card = document.getElementById("card");
  var speech = document.getElementById("speech");
  var elfSays = document.getElementById("elf-says");
  var voiceRow = document.getElementById("voice-row");
  var voiceButton = document.getElementById("voice-button");
  var voiceNote = document.getElementById("voice-note");
  var status = document.getElementById("status");

  var GAP = /\[[^\]\n]+\?\]/; // a gap Santa left: a question in square brackets
  var currentAd = ""; // the box starts empty; the samples are one click away
  var retryOf = null; // title of the ad whose better version is in the box
  var onOpening = true;
  var mode = ""; // "pretend" or "openrouter", told by the server
  var run = 0; // increases on every screen change, so old timers stop

  // ---------- Judging ----------

  function normalise(text) {
    return text.replace(/\s+/g, " ").trim();
  }

  function findSample(ad) {
    var wanted = normalise(ad);
    return ["naughty", "nice"].map(function (name) {
      return window.SantaSamples[name];
    }).find(function (sample) {
      return normalise(sample.ad) === wanted;
    });
  }

  // Sends an ad to Santa's server. Resolves to {mode, answer} or rejects with
  // {code, wait}. The server has already checked the answer.
  function judge(ad) {
    var last = earlierTry(titleOf(ad));
    var stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, (SERVER_SECONDS + 7) * 1000);
    return fetch("api/judge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      redirect: "error",
      signal: stop.signal,
      body: JSON.stringify({ ad: ad, last: last ? { title: last.title.slice(0, 80), score: last.score } : null })
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (response.ok && data.answer) { return data; }
        throw { code: data.error || "ai_failed", wait: Number(response.headers.get("Retry-After")) || 0 };
      });
    }).catch(function (error) {
      if (stop.signal.aborted) { throw { code: "too_slow", wait: 0 }; }
      throw error.code && typeof error.code === "string" ? error : { code: "offline", wait: 0 };
    }).finally(function () { clearTimeout(timer); });
  }

  function privacyNote() {
    if (mode === "openrouter") {
      return "Santa's brain is rented. Your ad flies to OpenRouter and to Anthropic, who run the AI model. " +
        "When you try the same ad again, the title and score of your earlier try go too. " +
        "So keep names, phone numbers and other personal data off the sleigh.";
    }
    return (mode === "pretend"
      ? "Pretend mode: the real AI is off, so answers to your own ads are only pretend. Once it is on, "
      : "") + (mode ? "ads fly" : "Ads fly") +
      " to OpenRouter and the company that runs the AI model. So keep names, phone numbers and other personal data off the sleigh.";
  }

  // The same notice in one line. The full text opens under it.
  function privacyShort() {
    if (mode === "openrouter") { return "Your ad flies to OpenRouter and Anthropic. No personal data, please."; }
    return (mode === "pretend" ? "Pretend mode: the real AI is off. " : "Ads fly to OpenRouter and an AI company. ") +
      "No personal data, please.";
  }

  // ---------- Santa's list (this browser only) ----------

  function isText(value) { return typeof value === "string"; }

  // What Santa found when he read his own better version again. Comes from the
  // server or from the saved list, so every part is checked before use.
  var CHECK_STATES = ["clean", "fixed", "unsure", "unchecked"];
  function cleanCheck(check) {
    if (!check || CHECK_STATES.indexOf(check.state) === -1) { return null; }
    return {
      state: check.state,
      doubts: (Array.isArray(check.doubts) ? check.doubts : []).filter(function (doubt) {
        return isText(doubt) && doubt && doubt.length <= 200;
      }).slice(0, 6),
      removed: Number.isInteger(check.removed) && check.removed > 0 && check.removed <= 6 ? check.removed : 0
    };
  }

  // The saved ad and answer, so the ornament can show the verdict again.
  // Rows saved before this was kept have neither, and get no ornament.
  function keptAnswer(row) {
    var answer = row.answer;
    if (!isText(row.ad) || !row.ad || !answer || !isText(answer.roast) || !Array.isArray(answer.reasons)) { return null; }
    return {
      score: row.score,
      verdict: row.verdict,
      roast: answer.roast,
      reasons: answer.reasons.filter(function (reason) {
        return reason && isText(reason.quote) && isText(reason.comment) && (reason.title === undefined || isText(reason.title));
      }),
      rewrite: isText(answer.rewrite) ? answer.rewrite : "",
      check: cleanCheck(answer.check),
      marks: Array.isArray(answer.marks) ? answer.marks.filter(isText) : undefined
    };
  }

  function loadList() {
    try {
      var data = JSON.parse(localStorage.getItem(LIST_KEY));
      if (!Array.isArray(data)) { return []; }
      return data.filter(function (row) {
        return row && typeof row.title === "string" &&
          Number.isInteger(row.score) && row.score >= 0 && row.score <= 10 &&
          (row.verdict === "naughty" || row.verdict === "nice");
      }).map(function (row) {
        var answer = keptAnswer(row);
        return {
          title: row.title,
          score: row.score,
          verdict: row.verdict,
          note: typeof row.note === "string" ? row.note : "",
          ad: answer ? row.ad : "",
          source: Object.hasOwn(TAGS, row.source) ? row.source : "pretend",
          answer: answer
        };
      }).slice(0, MAX_LIST);
    } catch (error) {
      return [];
    }
  }

  function saveList(list) {
    try {
      localStorage.setItem(LIST_KEY, JSON.stringify(list.slice(0, MAX_LIST)));
    } catch (error) {
      // Private browsing or full storage: Santa just forgets.
    }
  }

  // The earlier try of this ad, if there is one: a row with the same title, or
  // the ad whose better version the visitor is working on. An unrelated ad is
  // never compared, so "Last time" always means the same job.
  function earlierTry(title) {
    var list = loadList();
    function titled(wanted) {
      return list.filter(function (row) { return row.title === wanted; })[0] || null;
    }
    return titled(title) || (retryOf ? titled(retryOf) : null);
  }

  function remember(title, answer, ad, source) {
    var list = loadList();
    var previous = earlierTry(title);
    var rest = list.filter(function (row) { return row.title !== title; });
    // The same ad with the same score is not a new try.
    if (previous && previous.title === title && previous.score === answer.score) { previous = null; }
    var better = previous && previous.score < answer.score;
    rest.unshift({
      title: title,
      score: answer.score,
      verdict: answer.verdict,
      note: (better ? "Was a " + previous.score + ". " : "") + (answer.listNote || ""),
      ad: ad,
      source: source,
      answer: { roast: answer.roast, reasons: answer.reasons, rewrite: answer.rewrite, check: answer.check, marks: answer.marks }
    });
    saveList(rest);
    return previous;
  }

  // ---------- Small helpers ----------

  function el(tag, className, children) {
    var node = document.createElement(tag);
    if (className) { node.className = className; }
    [].concat(children === undefined ? [] : children).forEach(function (child) {
      node.append(child); // strings become text nodes
    });
    return node;
  }

  function button(label, kind, onClick) {
    var node = el("button", "button " + kind, label);
    node.type = "button";
    node.addEventListener("click", onClick);
    return node;
  }

  function titleOf(ad) {
    var line = ad.split("\n").map(function (l) { return l.trim(); }).find(Boolean) || "Untitled ad";
    return line.length > 80 ? line.slice(0, 79) + "…" : line;
  }

  // The first line is the title, unless the ad is one long block of text.
  function headingOf(ad) {
    return ad.trim().split("\n")[0].length > 80 ? "Your job ad" : titleOf(ad);
  }

  // Every screen that can be drawn again is kept here, so the browser's Back
  // and Forward buttons move between screens and do not leave the page.
  var screens = [];
  var current = -1; // where in `screens` the visitor is now
  var restoring = false;

  window.addEventListener("popstate", function (event) {
    var again = event.state && screens[event.state.screen];
    current = again ? event.state.screen : current;
    restoring = true;
    try {
      if (again) { again(); } else { openingScreen(); }
    } finally {
      restoring = false;
    }
  });

  function show(options) {
    run += 1;
    onOpening = Boolean(options.opening);
    stopVoice();
    body.dataset.mood = options.mood;
    body.dataset.scene = options.scene || "calm";
    speech.textContent = options.says;
    elfSays.textContent = options.elf;
    voiceRow.hidden = !options.voice;
    voiceNote.textContent = "";
    status.textContent = "";
    card.replaceChildren.apply(card, options.content);
    // Every screen but the first has a way back to the first, whatever happened.
    if (!onOpening) {
      card.prepend(el("p", "links back", button("\u2190 Start again", "link", function () {
        // After a problem the ad got no score, so it stays in the box.
        if (!options.keepAd) { currentAd = ""; retryOf = null; }
        openingScreen("box");
      })));
    }
    // Waiting screens have no `again`: going back skips them.
    // `sameScreen`: the screen only changed a little, such as a list one row shorter.
    if (options.again && !restoring) {
      if (options.sameScreen && current >= 0) {
        screens[current] = options.again;
      } else {
        screens.push(options.again);
        current = screens.length - 1;
        try {
          history[screens.length === 1 ? "replaceState" : "pushState"]({ screen: current }, "");
        } catch (error) { /* no history here: the buttons on the page still work */ }
      }
    }
    if (options.focus !== false) {
      var heading = card.querySelector("h2");
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      // A new screen starts at its top. On a phone always; on a wide screen
      // only if the visitor had scrolled past the top of the stage.
      var stage = document.getElementById("stage");
      if (window.matchMedia("(max-width: 899px)").matches || stage.getBoundingClientRect().top < 0) {
        stage.scrollIntoView({ block: "start" });
      }
    }
    return run;
  }

  // Splits text into paragraphs and lines, and lets `decorate` style each line.
  function adText(text, decorate) {
    var box = el("div", "ad-text");
    text.split(/\n\s*\n/).forEach(function (block) {
      var p = el("p");
      block.split("\n").forEach(function (line, index) {
        if (index) { p.append(el("br")); }
        decorate(line).forEach(function (part) { p.append(part); });
      });
      box.append(p);
    });
    return box;
  }

  // A long text shows only its first lines, with a link that opens the rest.
  // `size` is "short" (while waiting) or "tall" (under a verdict). A text that
  // fits anyway gets no link.
  function folded(node, size) {
    var toggle = button("Show the whole ad", "link", function () { set(!wrap.classList.contains("closed")); });
    var wrap = el("div", "fold closed " + size, [node, el("p", "links fold-link", toggle)]);
    var hiddenMarks = 0; // highlighted parts below the fold
    function set(closed) {
      wrap.classList.toggle("closed", closed);
      toggle.textContent = !closed ? "Show less" : "Show the whole ad" +
        (hiddenMarks ? " (" + hiddenMarks + (hiddenMarks === 1 ? " marked part is" : " marked parts are") + " further down)" : "");
      toggle.setAttribute("aria-expanded", String(!closed));
    }
    // Opens the ad and brings the part with these words into view.
    wrap.open = function (words) {
      set(false);
      var marks = [].slice.call(node.querySelectorAll("mark"));
      var wanted = typeof words === "string" && words ? marks.filter(function (mark) {
        return words.indexOf(mark.textContent) !== -1 || mark.textContent.indexOf(words) !== -1;
      })[0] : null;
      if (wanted) { wanted.scrollIntoView({ block: "center", behavior: reducedMotion.matches ? "auto" : "smooth" }); }
    };
    set(true);
    // Measured once it is on the page: a short ad needs no fold.
    requestAnimationFrame(function () {
      if (node.scrollHeight <= node.clientHeight + 6) {
        wrap.classList.remove("closed");
        wrap.classList.add("fits");
        return;
      }
      var edge = node.getBoundingClientRect().bottom - 30; // the last lines fade out
      hiddenMarks = [].filter.call(node.querySelectorAll("mark"), function (mark) {
        return mark.getBoundingClientRect().top > edge;
      }).length;
      set(true);
    });
    return wrap;
  }

  // "Pay: ..." becomes a bold label and the rest of the line.
  function labelled(decorate) {
    return function (line) {
      var match = /^(Pay|Hours|Also|Place|Location|Benefits|Tasks|You need|What you need|Requirements|Next steps):/.exec(line);
      if (!match) { return decorate(line); }
      return [el("strong", "", match[0])].concat(decorate(line.slice(match[0].length)));
    };
  }

  function plain(line) { return [line]; }

  function highlighter(answer) {
    var quotes = answer.marks || answer.reasons.map(function (r) { return r.quote; }).filter(Boolean);
    return function (line) {
      var parts = [];
      var rest = line;
      while (rest) {
        var best = null;
        quotes.forEach(function (quote) {
          var at = rest.toLowerCase().indexOf(quote.toLowerCase());
          if (at !== -1 && (!best || at < best.at)) { best = { at: at, length: quote.length }; }
        });
        if (!best || !best.length) { break; }
        if (best.at) { parts.push(rest.slice(0, best.at)); }
        parts.push(el("mark", "", rest.slice(best.at, best.at + best.length)));
        rest = rest.slice(best.at + best.length);
      }
      if (rest) { parts.push(rest); }
      return parts;
    };
  }

  function gaps(line) {
    return line.split(/(\[[^\]\n]+\])/).filter(Boolean).map(function (part) {
      return /^\[.+\]$/.test(part) ? el("span", "gap", part.slice(1, -1)) : part;
    });
  }

  function withoutTitle(ad) {
    var lines = ad.trim().split("\n");
    return lines[0].length > 80 ? ad.trim() : lines.slice(1).join("\n").trim();
  }

  function sourceTag(source) {
    return el("p", "sample-tag", TAGS[source]);
  }

  // ---------- Screens ----------

  function openingScreen(focusBox) {
    var form = el("form");
    var heading = el("h2", "label-sign", "Put your job ad here");
    heading.id = "ad-heading";
    var box = el("textarea", "ad-box");
    box.id = "ad";
    box.name = "ad";
    box.rows = 5;
    box.spellcheck = false;
    box.placeholder = "Paste a job ad here. No ad at hand? Try a sample below.";
    box.setAttribute("aria-labelledby", "ad-heading");
    box.setAttribute("aria-describedby", "ad-short ad-note ad-error");
    box.value = currentAd;

    var error = el("p", "error");
    error.id = "ad-error";
    error.setAttribute("role", "alert");

    var ask = el("button", "button main big", "Ask Santa");
    ask.type = "submit";

    var warnedAbout = null; // the text the visitor was already warned about

    function load(name) {
      return function () {
        retryOf = null;
        clearRow.hidden = false;
        box.value = window.SantaSamples[name].ad;
        error.textContent = "";
        box.focus();
      };
    }

    var note = el("p", "", privacyNote());
    note.id = "ad-note";
    // The privacy note, written as a gift tag from the elves.
    var flake = document.createElementNS(SVG, "svg");
    flake.setAttribute("viewBox", "0 0 24 24");
    flake.setAttribute("class", "snowflake");
    flake.setAttribute("aria-hidden", "true");
    var arms = document.createElementNS(SVG, "path");
    // Three lines through the middle, each with a small "v" near both ends.
    arms.setAttribute("d", "M12 2v20M3.300 7l17.400 10M3.300 17l17.400-10" +
      "M9.500 4l2.500 2.500L14.500 4M9.500 20l2.500-2.500 2.500 2.500" +
      "M3.800 10.200l3.400-.900-.900-3.400M20.200 13.800l-3.400.900.900 3.400" +
      "M3.800 13.800l3.400.900-.900 3.400M20.200 10.200l-3.400-.900.900-3.400");
    flake.append(arms);
    // Closed, the tag shows the notice in one line. A click opens the full text.
    var short = el("span", "elf-tag-short", privacyShort());
    short.id = "ad-short";
    var tag = el("details", "elf-tag", [
      el("summary", "", [flake, el("strong", "elf-tag-title", "The elves\u2019 small print"), short,
        el("span", "elf-tag-more", "Read it all")]),
      note
    ]);

    var clear = button("Clear the box", "link", function () {
      box.value = "";
      currentAd = "";
      retryOf = null;
      error.textContent = "";
      clearRow.hidden = true;
      box.focus();
    });
    // Written like the warning by the Ask Santa button, with an angel where that one has a Krampus.
    var clearRow = el("span", "aside clear-aside", [clear, tinyFace("angel", "0 0 36 27", ANGEL)]);
    clearRow.hidden = !box.value;
    box.addEventListener("input", function () { clearRow.hidden = !box.value; });

    form.append(
      el("div", "box-top", [heading, clearRow]),
      box,
      error,
      el("div", "row ask", [ask, warning()]),
      tag,
      el("p", "links scribbles", [
        button("Naughty sample", "link", load("naughty")),
        button("Nice sample", "link", load("nice")),
        button("Santa's list", "link", function () { currentAd = box.value; listScreen(); }),
        button("How Santa judges", "link", function () { currentAd = box.value; rulesScreen(); })
      ])
    );

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!box.value.trim()) {
        error.textContent = "Santa can't judge an empty page. Put an ad in the box.";
        box.focus();
        return;
      }
      if (box.value.length > MAX_AD) {
        error.textContent = "That is " + box.value.length.toLocaleString("en") +
          " characters. Santa reads 10,000 at most. Cut the poems.";
        box.focus();
        return;
      }
      var open = box.value.match(new RegExp(GAP.source, "g")) || [];
      if (open.length && warnedAbout !== box.value) {
        warnedAbout = box.value;
        error.textContent = (open.length === 1 ? "There is still one [gap]" : "There are still " + open.length + " [gaps]") +
          " in your ad. Fill " + (open.length === 1 ? "it" : "them") + " in, or press \u201cAsk Santa\u201d again to send it as it is.";
        var first = GAP.exec(box.value);
        box.focus();
        box.setSelectionRange(first.index, first.index + first[0].length);
        return;
      }
      currentAd = box.value;
      ask.disabled = true;
      askSanta(currentAd);
    });

    var gap = focusBox === "gap" ? GAP.exec(box.value) : null;
    show({
      mood: "grumpy",
      says: gap
        ? "Your turn. Every [gap] in square brackets wants a real fact from you. Then ask me again."
        : "Ho ho… oh. A recruiter. Show me your job ad. I have read worse. Probably.",
      elf: gap ? "He left you homework." : "Psst. Put the salary in!",
      content: [form],
      opening: true,
      focus: focusBox !== undefined,
      again: function () { openingScreen(); }
    });
    if (focusBox === "gap") {
      box.focus({ preventScroll: true });
      if (gap) {
        heading.textContent = "Fill the gaps in your ad";
        box.setSelectionRange(gap.index, gap.index + gap[0].length);
        error.textContent = "The first gap is marked. Type over it, then do the next one.";
      }
    }
  }

  function askSanta(ad) {
    var sample = findSample(ad);
    if (sample) { readingScreen(ad, sample.answer); } else { waitingScreen(ad); }
  }

  function candyCane() {
    var svg = document.getElementById("cane-template").content.firstElementChild.cloneNode(true);
    var fill = svg.querySelector("[data-fill]");
    var number = el("p", "percent", "0%");
    number.setAttribute("aria-hidden", "true");
    var bar = el("div", "cane", [svg, number]);
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", "Santa is reading");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    return {
      node: bar,
      set: function (percent, words) {
        fill.setAttribute("stroke-dasharray", percent + " 200");
        number.textContent = words || percent + "%";
        bar.setAttribute("aria-valuenow", String(Math.round(percent)));
        if (words) { bar.setAttribute("aria-valuetext", words); }
      }
    };
  }

  // A real wait: nobody knows how far the AI is, so the cane shows the time
  // used out of the 25 seconds allowed, and says so.
  function waitingScreen(ad) {
    var cane = candyCane();
    var checks = el("ul", "checks few", el("li", "", [
      "Waiting for his answer… ", el("strong", "", SERVER_SECONDS + " seconds at most")
    ]));
    var id = show({
      mood: "reading",
      says: "Hmm. Let me read this. Nobody talk to me.",
      elf: "Uh-oh. He put his glasses on.",
      content: [
        el("h2", "", "Santa is reading…"),
        cane.node,
        checks,
        el("h3", "", headingOf(ad)),
        folded(adText(withoutTitle(ad), plain), "short")
      ]
    });
    var started = performance.now();
    var waiting = true;

    (function tick() {
      if (id !== run || !waiting) { return; }
      var seconds = Math.min(SERVER_SECONDS, (performance.now() - started) / 1000);
      cane.set(seconds / SERVER_SECONDS * 100, Math.floor(seconds) + " s");
      setTimeout(tick, reducedMotion.matches ? 1000 : 100);
    })();

    judge(ad).then(function (data) {
      waiting = false;
      if (id !== run) { return; }
      cane.set(100, "Done!");
      checks.append(el("li", "", ["Checking his quotes and numbers… ", el("strong", "", "done")]));
      data.answer.check = cleanCheck(data.check);
      if (data.answer.check && data.answer.check.state !== "unchecked") {
        checks.append(el("li", "", ["Reading his own better version again… ", el("strong", "", "done")]));
      }
      setTimeout(function () {
        if (id !== run) { return; }
        mode = data.mode;
        data.answer.listNote = (mode === "pretend" ? "" : data.answer.note) || "Pretend answer.";
        verdictScreen(ad, data.answer, mode);
      }, 700);
    }).catch(function (problem) {
      waiting = false;
      if (id === run) { problemScreen(problem); }
    });
  }

  function readingScreen(ad, answer) {
    var sample = findSample(ad);
    var cane = candyCane();
    var tag = sourceTag("sample");
    tag.classList.add("reading-tag");
    var checks = el("ul", "checks");
    var id = show({
      mood: "reading",
      says: sample.reading,
      elf: "Uh-oh. He put his glasses on.",
      content: [
        tag,
        el("h2", "", "Santa is reading…"),
        cane.node,
        checks,
        el("h3", "", titleOf(ad)),
        folded(adText(withoutTitle(ad), plain), "short")
      ]
    });

    var percent = 0;
    var step = reducedMotion.matches ? 25 : 1;
    var wait = reducedMotion.matches ? 600 : 34;
    cane.set(0);

    (function tick() {
      if (id !== run) { return; }
      sample.checks.forEach(function (check, index) {
        if (percent >= 5 + index * 28 && !checks.children[index]) {
          checks.append(el("li", "", check[0]));
        }
        if (percent >= 28 + index * 28 && checks.children[index].children.length === 0) {
          checks.children[index].append(" ", el("strong", "", check[1]));
        }
      });
      if (percent >= 100) {
        setTimeout(function () { if (id === run) { verdictScreen(ad, answer, "sample"); } }, 500);
        return;
      }
      percent = Math.min(100, percent + step);
      cane.set(percent);
      setTimeout(tick, wait);
    })();
  }

  function stamp(answer) {
    return el("p", "stamp " + answer.verdict, [
      el("span", "stamp-word", answer.verdict === "nice" ? "Nice" : "Naughty"),
      " ",
      el("span", "stamp-score", answer.score + "/10")
    ]);
  }

  function arrow() {
    var svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 52 22");
    svg.setAttribute("class", "arrow");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "to");
    var line = document.createElementNS(SVG, "path");
    line.setAttribute("d", "M3 11h45M36 3l12 8-12 8");
    svg.append(line);
    return svg;
  }

  // Small faces drawn in the page's own style: [path, fill, stroke if not ink].
  var KRAMPUS = [ // Santa's grumpy rival, sticking his tongue out
    ["M8 10C3 8 2 4 4 1c2 3 4 4 7 5zM20 10c5-2 6-6 4-9-2 3-4 4-7 5z", "#ffe9a8"],      // horns
    ["M14 6c6 0 10 4 10 10s-4 10-10 10S4 22 4 16 8 6 14 6z", "#8a4b2a"],                 // head
    ["M3 15l-2.500 3 4 1zM25 15l2.500 3-4 1z", "#8a4b2a"],                                  // ears
    ["M9 14.500a1.700 1.700 0 1 0 3.400 0a1.700 1.700 0 1 0-3.400 0zM15.600 14.500a1.700 1.700 0 1 0 3.400 0a1.700 1.700 0 1 0-3.400 0z", "#ffd23f"], // eyes
    ["M7.500 11l5 2M20.500 11l-5 2M8.500 19.500c3.500 3 7.500 3 11 0", "none"],                // brows and grin
    ["M12.500 21.500c0 4 .800 7 2 7s2-3 1.500-7z", "#e8243c"]                                // tongue
  ];
  var ANGEL = [ // the Krampus's opposite: wings, a halo and a quiet smile
    ["M12 16C7 5 0 7 1 14c1 6 6 9 12 7zM24 16c5-11 12-9 11-2-1 6-6 9-12 7z", "#fff"],             // wings
    ["M5 13c2 2 4 3 7 3M31 13c-2 2-4 3-7 3", "none", "#b9c6d6"],                                  // feathers
    ["M18 9c4.700 0 8 3.600 8 8s-3.300 8-8 8-8-3.600-8-8 3.300-8 8-8z", "#f7bd96"],                  // head
    ["M10.200 16c.600-7.500 15-7.500 15.600 0-3.400-3.200-12.200-3.200-15.600 0z", "#ffd23f"],              // hair
    ["M11.500 4.500a6.500 2.200 0 1 0 13 0a6.500 2.200 0 1 0-13 0z", "none", "#f0a51f"],               // halo
    ["M13.600 18c.800-1.300 2.100-1.300 2.900 0M19.500 18c.800-1.300 2.100-1.300 2.900 0M15 21c1.800 1.600 4.200 1.600 6 0", "none"] // eyes and smile
  ];

  function tinyFace(className, viewBox, parts) {
    var svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("class", className);
    svg.setAttribute("aria-hidden", "true");
    parts.forEach(function (part) {
      var path = document.createElementNS(SVG, "path");
      path.setAttribute("d", part[0]);
      path.setAttribute("fill", part[1]);
      if (part[2]) { path.setAttribute("stroke", part[2]); }
      svg.append(path);
    });
    return svg;
  }

  // The warning next to the "Ask Santa" button: a scribble with a curly arrow
  // that points at the button, and a tiny Krampus after the last word.
  function warning() {
    var svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 46 30");
    svg.setAttribute("class", "scribble-arrow");
    svg.setAttribute("aria-hidden", "true");
    var line = document.createElementNS(SVG, "path");
    line.setAttribute("d", "M43 6C32 0 22 4 26 12c3 6 11 2 7-4C28 1 12 6 5 19M4 9l1 10 10-3");
    svg.append(line);
    var krampus = tinyFace("krampus", "0 0 28 30", KRAMPUS);
    return el("span", "aside", [svg, el("span", "aside-words", "He is honest. You may cry."), krampus]);
  }

  // `fromList`: shown again from Santa's list, so nothing new is remembered.
  // `seen`: drawn again after Back, so the list is not touched a second time.
  function verdictScreen(ad, answer, source, fromList, seen) {
    var nice = answer.verdict === "nice";
    var title = titleOf(ad);
    var previous = seen ? seen.previous : fromList ? null : remember(title, answer, ad, source);
    function again() { verdictScreen(ad, answer, source, fromList, { previous: previous }); }

    var text = adText(withoutTitle(ad), labelled(highlighter(answer)));
    text.classList.add(answer.verdict);
    var fold = folded(text, "tall");

    var reasons = el("ul", "reasons " + answer.verdict);
    answer.reasons.forEach(function (reason) {
      var item = el("li", "", [
        el("strong", "", reason.title || (reason.quote ? "“" + reason.quote + "”" : "Missing")),
        el("span", "", reason.comment)
      ]);
      // The quoted words may be in the folded part of the ad: a click shows them.
      if (reason.quote) {
        item.classList.add("points");
        item.title = "Show this part in the ad";
        item.addEventListener("click", function () { fold.open(reason.quote); });
      }
      reasons.append(item);
    });

    var content = [
      el("div", "verdict-top", [sourceTag(source), stamp(answer)]),
      el("h2", "", headingOf(ad)),
      fold
    ];
    if (answer.reasons.length) { content.push(reasons); }

    if (nice && previous) {
      content.push(el("p", "then-now", [
        el("span", previous.verdict, "Last time: " + previous.score),
        arrow(),
        el("span", answer.verdict, "Now: " + answer.score)
      ]));
    }

    var actions = el("div", "row actions");
    if (answer.rewrite) {
      actions.append(button("Show me a better ad", "main", function () { betterScreen(answer, source, again, title); }));
    } else if (!fromList) {
      actions.append(button("See Santa's list", "main", listScreen));
    }
    actions.append(fromList
      ? button("Back to Santa's list", answer.rewrite ? "" : "main", listScreen)
      : button("Try another ad", "", function () { currentAd = ""; retryOf = null; openingScreen("box"); }));
    content.push(actions);

    show({
      mood: nice ? "happy" : "angry",
      scene: nice ? "nice" : "naughty",
      says: nice && previous && previous.score < answer.score && answer.roastAgain
        ? answer.roastAgain.replace("{last}", String(previous.score))
        : answer.roast,
      elf: nice ? (answer.score === 8 ? "An " : "A ") + NUMBERS[answer.score] + "! Presents for HR!" : "Coal is ready, boss!",
      voice: true,
      content: content,
      again: again
    });
  }

  // Says honestly how far Santa got when he read his own version again.
  function selfCheck(check) {
    if (!check) { return ""; }
    if (check.state === "clean") {
      return el("p", "self-check", "Santa read his own version again and did not spot anything he made up. He can still be wrong.");
    }
    if (check.state === "fixed") {
      return el("p", "self-check", "Santa read his own version again, caught " +
        (check.removed === 1 ? "1 thing" : check.removed + " things") + " he had made up, and took " +
        (check.removed === 1 ? "it" : "them") + " out. He can still have missed something.");
    }
    if (check.state === "unsure" && check.doubts.length) {
      return el("div", "self-check doubt", [
        el("p", "", "Santa read his own version again. He is not sure these parts were in your ad, so check them:"),
        el("ul", "", check.doubts.map(function (doubt) { return el("li", "", "“" + doubt + "”"); }))
      ]);
    }
    return el("p", "self-check doubt", "Santa could not read his own version again this time. Check it against your ad.");
  }

  // `toVerdict` draws the verdict this better version belongs to.
  // `adTitle` is the title of the ad that this version improves.
  function betterScreen(answer, source, toVerdict, adTitle) {
    var rewrite = answer.rewrite;
    var sample = source === "sample";
    var hasGaps = /\[[^\]\n]+\]/.test(rewrite);
    var copied = el("p", "note");
    copied.setAttribute("role", "status");
    var state = answer.check ? answer.check.state : "";
    show({
      mood: "kind",
      says: sample
        ? "I fixed it. No rock stars, no family. Now tell people what you pay."
        : state === "fixed" ? "I fixed it. Then I caught myself making things up, and I cut that out."
        : state === "unsure" ? "I fixed it. But I do not trust myself here. Check the parts I marked."
        : hasGaps ? "I fixed it. Now you fill the gaps. I don't invent facts." : "I fixed it. Read it before you post it.",
      elf: "Ooh, he fixed it.",
      voice: true,
      content: [
        el("p", "sample-tag", "Santa's version (" + (source === "openrouter" ? "AI" : source) + ")"),
        el("h2", "", gaps(titleOf(rewrite))),
        selfCheck(answer.check),
        adText(withoutTitle(rewrite), labelled(gaps)),
        el("p", "gap-help", !hasGaps ? "Santa can be wrong. Check every fact before you use this ad." : "Pink gaps are facts Santa doesn't know. He won't make them up, so you fill them in."),
        // The buttons stay at the bottom edge of the window under a long ad.
        el("div", "pinned", [el("div", "row actions", [
          button(hasGaps ? "Fill the gaps and ask again" : "Ask Santa again", "main", function () {
            currentAd = rewrite;
            retryOf = adTitle || null;
            openingScreen("gap");
          }),
          button("Copy the ad", "", function () {
            if (!navigator.clipboard) {
              copied.textContent = "This browser blocked copying. Select the text and copy it yourself.";
              return;
            }
            navigator.clipboard.writeText(rewrite).then(function () {
              copied.textContent = hasGaps ? "Copied. The [gaps] are in square brackets." : "Copied.";
            }, function () {
              copied.textContent = "This browser blocked copying. Select the text and copy it yourself.";
            });
          }),
          // The verdict is the screen before this one, so this is the same as the browser's Back.
          toVerdict ? button("Back to the verdict", "", function () {
            if (current > 0) { history.back(); } else { toVerdict(); }
          }) : ""
        ]), copied]),
        sample ? el("p", "links", button("See a filled-in sample", "link", function () {
          currentAd = window.SantaSamples.nice.ad;
          retryOf = adTitle || null;
          openingScreen("box");
        })) : ""
      ],
      again: function () { betterScreen(answer, source, toVerdict, adTitle); }
    });
  }

  // What went wrong, in Santa's words: [he says, the elf says, title, what to do].
  var PROBLEMS = {
    too_long: ["This is not an ad. This is a novel.", "My arms hurt.", "The ad is too long",
      "Santa reads 10,000 characters at most. Please make it shorter."],
    empty_ad: ["You gave me an empty page. Bold.", "Did it melt?", "The page is empty", "Put a job ad in the box."],
    too_many: ["Enough! I also have other people to insult.", "He needs a cookie.", "Santa needs a break",
      "You can show him five ads in ten minutes. {wait}"],
    daily_limit: ["I am done for today. Even I have office hours.", "He is asleep.", "Santa has finished for today",
      "He judged all the ads he can in one day. Please come back tomorrow."],
    busy: ["There is a queue. Yes, for you too.", "Take a number!", "Santa is busy", "Please try again in a minute."],
    too_slow: ["I fell asleep. Your ad did that.", "Wake up, boss!", "That took too long",
      "Santa had no answer in time, so the page stopped waiting. You can try again."],
    no_credit: ["The elves forgot to pay my bill.", "Oops. That was me.", "Santa's credit is used up",
      "He can't judge new ads right now. The two sample ads still work."],
    bad_answer: ["I wrote nonsense. I will not show you that.", "I checked it. It was bad.", "Santa's answer failed the check",
      "Something in it was wrong, for example a quote that is not in your ad. So there is no score. You can try again."],
    offline: ["Hello? Hello! I can't hear you.", "Is it the wifi?", "No connection to Santa",
      "Check your internet connection and try again."],
    ai_failed: ["Something broke at the North Pole.", "It wasn't me!", "Santa can't answer right now",
      "The problem is on Santa's side, not in your ad. Please try again later."]
  };

  function waitWords(seconds) {
    if (!seconds) { return "Please try again later."; }
    var minutes = Math.ceil(seconds / 60);
    return "Try again in " + (minutes === 1 ? "one minute." : minutes + " minutes.");
  }

  function problemScreen(problem) {
    var words = Object.hasOwn(PROBLEMS, problem.code) ? PROBLEMS[problem.code] : PROBLEMS.ai_failed;
    show({
      mood: "kind",
      says: words[0],
      elf: words[1],
      content: [
        el("h2", "", words[2]),
        adText(words[3].replace("{wait}", waitWords(problem.wait)) +
          "\n\nYour ad got no score. It is still in the box.", plain),
        el("div", "row actions", [
          button("Back to my ad", "main", function () { openingScreen("box"); }),
          button("Load the naughty sample", "", function () {
            currentAd = window.SantaSamples.naughty.ad;
            openingScreen("box");
          })
        ])
      ],
      keepAd: true,
      again: function () { problemScreen(problem); }
    });
  }

  function iconButton(template, label, hint, onClick) {
    var node = button(document.getElementById(template).content.firstElementChild.cloneNode(true), "icon", onClick);
    node.setAttribute("aria-label", label);
    node.title = hint;
    // The word under the picture says what the button does.
    var word = el("span", "icon-word", hint);
    word.setAttribute("aria-hidden", "true");
    return el("span", "icon-with-word", [node, word]);
  }

  // The ornament shows the verdict again; the snowman takes the row off the list.
  function rowActions(row) {
    var actions = el("span", "list-actions");
    if (row.answer) {
      actions.append(iconButton("ornament-template", "View " + row.title, "View", function () {
        verdictScreen(row.ad, row.answer, row.source, true);
      }));
    }
    actions.append(iconButton("snowman-template", "Delete " + row.title, "Delete", function () {
      saveList(loadList().filter(function (other) { return other.title !== row.title; }));
      listScreen(true);
      status.textContent = "Deleted “" + row.title + "” from the list.";
    }));
    return actions;
  }

  // ---------- How Santa judges: his rules and where they come from ----------

  // One place for the rules and their sources, so the two parts cannot drift apart.
  var SOURCES = {
    pragmatic: { name: "Gergely Orosz, The Pragmatic Engineer: Job Ads to Hire Software Engineers",
      link: "https://blog.pragmaticengineer.com/job-ads-for-software-engineers/",
      about: "2022. What worked and what failed in about 100 posts on his job board." },
    posthog_ads: { name: "Charles Cook, PostHog: Obvious and non-obvious ways to write great job ads",
      link: "https://posthog.com/founders/write-great-job-ads",
      about: "2024. How a software company writes its own ads." },
    posthog_posts: { name: "Jina Yoon, PostHog: 10x job posts for 10x engineers",
      link: "https://posthog.com/newsletter/10x-job-posts",
      about: "2026. Real ads from software companies, taken apart." },
    interviewing: { name: "Aline Lerner, interviewing.io: How to write (actually) good job descriptions",
      link: "https://interviewing.io/blog/how-to-write-good-job-descriptions",
      about: "2021. Attract the right people; do not try to keep others out." },
    larson: { name: "Will Larson: Your hiring funnel",
      link: "https://lethain.com/hiring-funnel/",
      about: "2018. Describe the work honestly, in its best light." },
    majors: { name: "Charity Majors: In Praise of \u201cNormal\u201d Engineers",
      link: "https://charity.wtf/2025/06/19/in-praise-of-normal-engineers/",
      about: "2025. Why the hunt for \u201c10x\u201d heroes is the wrong hunt." },
    lopp: { name: "Michael Lopp, Rands in Repose: Wanted",
      link: "https://randsinrepose.com/archives/wanted/",
      about: "2010. Good people join when you keep telling them they are wanted." },
    bock: { name: "Laszlo Bock in Wired: Here\u2019s Google\u2019s Secret to Hiring the Best People",
      link: "https://www.wired.com/2015/04/hire-like-google/",
      about: "2015. Years of experience say little about how someone will do. A sample of the work says most." },
    hightower: { name: "Kelsey Hightower on the Humans+Tech podcast",
      link: "https://www.buzzsprout.com/800381/9624854",
      about: "2021. Ads that asked for endless years of experience kept him from applying at all." },
    latent: { name: "Latent Space: How To Hire AI Engineers",
      link: "https://www.latent.space/p/hiring",
      about: "2024, with James Brady and Adam Wiggins of Elicit. They look for real projects, side projects included." },
    tokyodev: { name: "Paul McMahon, TokyoDev: Writing Developer Job Postings",
      link: "https://www.tokyodev.com/articles/writing-developer-job-posting",
      about: "2015. A developer job board on what developers read." },
    holloway: { name: "Ozzie Osman, Holloway Guide to Technical Recruiting and Hiring: Job Descriptions",
      link: "https://holloway.com/g/technical-recruiting-hiring/sections/job-descriptions",
      about: "2019. A handbook written by hiring managers." },
    openai: { name: "OpenAI: Interview Guide",
      link: "https://openai.com/interview-guide/",
      about: "An AI lab that lists its hiring steps and how long each takes." },
    anthropic: { name: "Anthropic: Guidance on Candidates\u2019 AI Usage",
      link: "https://www.anthropic.com/candidate-ai-guidance",
      about: "2025. An AI lab that tells applicants the rules of each step before they start." },
    fly: { name: "Fly.io: Our Hiring Process",
      link: "https://fly.io/docs/hiring/hiring",
      about: "Every hiring step, told before you apply. No interviews and no resumes." },
    eu: { name: "European Commission: New EU rules on pay transparency explained",
      link: "https://commission.europa.eu/news-and-media/news/new-eu-rules-pay-transparency-explained-2026-06-05_en",
      about: "June 2026. Each EU country applies the rules in its own way and time." },
    govuk: { name: "GOV.UK: Make job descriptions inclusive",
      link: "https://www.gov.uk/government/publications/make-job-descriptions-inclusive/make-job-descriptions-inclusive",
      about: "March 2026. Also says: check what an AI writes for you." }
  };

  var RULES = [
    { name: "Say the pay.", from: ["pragmatic", "posthog_ads", "eu"],
      text: "A number or a range. \u201cCompetitive\u201d reads as low." },
    { name: "Say the hours and the place.", from: ["posthog_ads", "holloway"],
      text: "For remote jobs, also the time zones." },
    { name: "Use a plain title and plain words.", from: ["posthog_posts", "majors", "govuk"],
      text: "No ninjas, no 10x heroes, no jargon, nothing that fits only some people." },
    { name: "Show the real work.", from: ["posthog_posts", "interviewing", "larson", "latent"],
      text: "Real tasks or projects, not lines any company could write." },
    { name: "Ask for little.", from: ["pragmatic", "interviewing", "bock", "hightower", "latent", "tokyodev", "govuk"],
      text: "Only true deal-breakers. Things done beat years served. Santa marks a long list; you decide what to cut." },
    { name: "Name real benefits.", from: ["posthog_ads"],
      text: "\u201cFast-paced\u201d is not a benefit. Five exact ones beat ten empty ones." },
    { name: "Sell the job, not the company.", from: ["pragmatic", "interviewing", "lopp", "holloway"],
      text: "What the person will own and learn comes first. The company story stays short." },
    { name: "Say what happens next.", from: ["pragmatic", "posthog_ads", "tokyodev", "openai", "anthropic", "fly"],
      text: "The hiring steps, and about how long they take." }
  ];

  function sourceLink(key) {
    var link = el("a", "", SOURCES[key].name);
    link.href = SOURCES[key].link;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function rulesScreen() {
    var keys = Object.keys(SOURCES);
    var content = [
      el("h2", "fancy", "How Santa judges"),
      el("ol", "rules steps", [
        el("li", "", "He scores your ad from 0 to 10 with the eight rules below."),
        el("li", "", "For a naughty ad he writes a better one. A fact you did not give stays a [gap] for you to fill."),
        el("li", "", "He reads his own version again and cuts what he made up. He is an AI and can still be wrong, so check it.")
      ]),
      el("h3", "", "His rules"),
      el("ol", "rules", RULES.map(function (rule) {
        return el("li", "", [
          el("strong", "", rule.name), " " + rule.text + " ",
          el("span", "rule-from", rule.from.map(function (key) {
            return keys.indexOf(key) + 1;
          }).sort(function (a, b) { return a - b; }).map(function (n) { return "[" + n + "]"; }).join(" "))
        ]);
      })),
      el("h3", "", "Where the rules come from"),
      el("p", "note", "Santa did not make the rules up. The numbers after each rule point to these pages."),
      el("ol", "rules sources", keys.map(function (key) {
        return el("li", "", [sourceLink(key), el("span", "source-about", " " + SOURCES[key].about)]);
      })),
      el("p", "note", "Their authors did not make, check or approve Headhunter Santa. Not legal advice."),
      el("div", "row actions", [
        button("Back to my ad", "main", function () { openingScreen("box"); })
      ])
    ];
    show({
      mood: "kind",
      says: "I did not make these rules up. People who hire for a living did. I only shout them.",
      elf: "He reads a lot, you know.",
      content: content,
      again: rulesScreen
    });
  }

  // `sameScreen`: drawn again after a row was deleted or the list was cleared.
  function listScreen(sameScreen) {
    var list = loadList();
    var rows = el("ul", "santa-list");
    (list.length ? list : window.SantaSamples.exampleList).forEach(function (row) {
      var item = el("li", "", [
        el("span", "list-ad", [
          el("strong", "list-title", row.title),
          el("span", "list-note", row.note)
        ]),
        el("span", "list-score", row.score + "/10"),
        el("span", "list-verdict " + row.verdict, row.verdict === "nice" ? "Nice" : "Naughty")
      ]);
      if (list.length) { item.append(rowActions(row)); }
      rows.append(item);
    });
    var content = [
      el("h2", "fancy", "Santa's list"),
      rows,
      el("p", "note", list.length
        ? "Only ads judged in this browser. The list stays here and nowhere else."
        : "These five are made-up examples. Your own ads will take their place.")
    ];
    var actions = el("div", "row actions", [
      button("Judge a new ad", "main", function () { retryOf = null; openingScreen("box"); })
    ]);
    if (list.length) {
      // Clearing cannot be undone, so it takes two clicks on the same button.
      var sure = false;
      var clear = button("Clear the list", "", function () {
        if (!sure) {
          sure = true;
          clear.textContent = "Yes, delete all " + list.length;
          clear.classList.add("danger");
          status.textContent = "This deletes " + (list.length === 1 ? "the one ad" : "all " + list.length + " ads") +
            " on your list and cannot be undone. Click the button again to do it.";
          return;
        }
        try { localStorage.removeItem(LIST_KEY); } catch (error) { /* nothing stored */ }
        listScreen(true);
        status.textContent = "The list is empty now.";
      });
      actions.append(clear);
    }
    content.push(actions);
    show({
      mood: "kind",
      says: "I check it twice. I also remember everything. Especially the ninjas.",
      elf: "I sharpen the pencils.",
      content: content,
      again: function () { listScreen(); },
      sameScreen: sameScreen === true
    });
  }

  // ---------- Santa's voice (the browser's own) ----------

  function stopVoice() {
    body.classList.remove("speaking");
    window.SantaMusic.setQuiet(false);
    voiceButton.textContent = "Hear Santa say it";
    if ("speechSynthesis" in window) { window.speechSynthesis.cancel(); }
  }

  // Only voices that live on this device: online voices would send the text away.
  function localVoice() {
    var voices = window.speechSynthesis.getVoices().filter(function (v) {
      return v.localService && /^en/i.test(v.lang);
    });
    return voices.find(function (v) { return /daniel|arthur|george|fred|alex/i.test(v.name); }) || voices[0];
  }

  voiceButton.addEventListener("click", function () {
    if (body.classList.contains("speaking")) { stopVoice(); return; }
    var voice = "speechSynthesis" in window ? localVoice() : null;
    if (!voice) {
      voiceNote.textContent = "This browser has no English voice of its own.";
      return;
    }
    var words = new SpeechSynthesisUtterance(speech.textContent);
    words.voice = voice;
    words.lang = voice.lang;
    words.pitch = 0.6;
    words.rate = 0.95;
    words.onend = words.onerror = stopVoice;
    window.speechSynthesis.speak(words);
    body.classList.add("speaking");
    window.SantaMusic.setQuiet(true);
    voiceButton.textContent = "Stop";
  });
  if ("speechSynthesis" in window) { window.speechSynthesis.getVoices(); }
  window.addEventListener("pagehide", stopVoice);

  // ---------- Music ----------

  (function music() {
    var toggle = document.getElementById("music-button");
    var label = document.getElementById("music-label");
    var decided = false; // true once the tune has started or the button was used

    window.SantaMusic.whenChanged(function (on) {
      toggle.setAttribute("aria-pressed", String(on));
      label.textContent = on ? "Music on" : "Music off";
    });
    toggle.addEventListener("click", function () {
      decided = true;
      if (window.SantaMusic.isPlaying()) { window.SantaMusic.stop(); } else { window.SantaMusic.play(); }
    });
    // The first click on the opening page starts the tune, once.
    document.addEventListener("click", function (event) {
      if (decided || !onOpening || toggle.contains(event.target)) { return; }
      decided = true;
      window.SantaMusic.play();
    }, true);
    window.addEventListener("pagehide", window.SantaMusic.stop);
  })();

  // ---------- Fairy lights ----------

  // One design for both strings: a wire that hangs in loops, a bulb at the
  // bottom of every loop, four colours that blink in turn.
  function stringOfLights(svg, loops) {
    var colours = ["#ffd23f", "#ff4fa0", "#58c4ff", "#7ddb57"];
    var wire = document.createElementNS(SVG, "path");
    var d = "M0 6";
    for (var i = 0; i < loops; i += 1) { d += "q40 " + (i % 2 ? 44 : 26) + " 80 0"; }
    wire.setAttribute("d", d);
    wire.setAttribute("class", "wire");
    svg.append(wire);
    for (i = 0; i < loops; i += 1) {
      var bulb = document.createElementNS(SVG, "circle");
      bulb.setAttribute("cx", String(40 + i * 80));
      bulb.setAttribute("cy", i % 2 ? "36" : "27");
      bulb.setAttribute("r", "10.5");
      bulb.setAttribute("fill", colours[i % 4]);
      bulb.setAttribute("class", "bulb blink-" + (i % 4));
      svg.append(bulb);
    }
  }

  stringOfLights(document.getElementById("lights"), 32);

  // The same string, smaller, along the top edge of the job ad window.
  (function cardLights() {
    var svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 1920 60");
    svg.setAttribute("class", "card-lights");
    svg.setAttribute("aria-hidden", "true");
    stringOfLights(svg, 24);
    card.before(el("div", "card-lights-box", svg));
  })();

  openingScreen();

  // Ask the server which AI is on, so the note under the box is true.
  fetch("api/status", { credentials: "same-origin" }).then(function (response) { return response.json(); }).then(function (data) {
    if (data.mode !== "pretend" && data.mode !== "openrouter") { return; }
    mode = data.mode;
    var note = document.getElementById("ad-note");
    if (note) { note.textContent = privacyNote(); }
    var short = document.getElementById("ad-short");
    if (short) { short.textContent = privacyShort(); }
  }).catch(function () { /* the note already gives the careful version */ });
})();
