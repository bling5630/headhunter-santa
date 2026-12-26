// Headhunter Santa: opening page.
// Every piece of ad or answer text is added with textContent, never as HTML.
(function () {
  "use strict";

  var LIST_KEY = "headhunter-santa-list";
  var MAX_LIST = 20;
  var SVG = "http://www.w3.org/2000/svg";
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  var body = document.body;
  var card = document.getElementById("card");
  var speech = document.getElementById("speech");
  var elfSays = document.getElementById("elf-says");
  var voiceRow = document.getElementById("voice-row");
  var voiceButton = document.getElementById("voice-button");
  var voiceNote = document.getElementById("voice-note");
  var status = document.getElementById("status");

  var currentAd = window.SantaSamples.naughty.ad;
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

  // The one function the real AI will replace. It resolves to
  // {score, verdict, roast, reasons: [{quote, comment}], rewrite}
  // and rejects when Santa cannot judge the ad.
  function judge(ad) {
    var sample = findSample(ad);
    if (!sample) {
      return Promise.reject(new Error("not-connected"));
    }
    return Promise.resolve(sample.answer);
  }

  // ---------- Santa's list (this browser only) ----------

  function loadList() {
    try {
      var data = JSON.parse(localStorage.getItem(LIST_KEY));
      if (!Array.isArray(data)) { return []; }
      return data.filter(function (row) {
        return row && typeof row.title === "string" &&
          Number.isInteger(row.score) && row.score >= 0 && row.score <= 10 &&
          (row.verdict === "naughty" || row.verdict === "nice");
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

  function remember(title, answer) {
    var list = loadList();
    var previous = list[0] || null;
    var rest = list.filter(function (row) { return row.title !== title; });
    rest.unshift({ title: title, score: answer.score, verdict: answer.verdict });
    saveList(rest);
    return previous && previous.title !== title ? previous : null;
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

  function show(options) {
    run += 1;
    stopVoice();
    body.dataset.mood = options.mood;
    body.dataset.scene = options.scene || "calm";
    speech.textContent = options.says;
    elfSays.textContent = options.elf;
    voiceRow.hidden = !options.voice;
    voiceNote.textContent = "";
    status.textContent = "";
    card.replaceChildren.apply(card, options.content);
    if (options.focus !== false) {
      var heading = card.querySelector("h2");
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      if (window.matchMedia("(max-width: 899px)").matches) {
        document.getElementById("stage").scrollIntoView({ block: "start" });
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

  function plain(line) { return [line]; }

  function highlighter(reasons) {
    var quotes = reasons.map(function (r) { return r.quote; }).filter(Boolean);
    return function (line) {
      var parts = [];
      var rest = line;
      while (rest) {
        var best = null;
        quotes.forEach(function (quote) {
          var at = rest.toLowerCase().indexOf(quote.toLowerCase());
          if (at !== -1 && (!best || at < best.at)) { best = { at: at, length: quote.length }; }
        });
        if (!best) { break; }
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
    return ad.trim().split("\n").slice(1).join("\n").trim();
  }

  function sampleTag() {
    return el("p", "sample-tag", "Sample ad, prepared answer");
  }

  // ---------- Screens ----------

  function openingScreen(focusBox) {
    var form = el("form");
    var heading = el("h2", "", "Put your job ad here");
    heading.id = "ad-heading";
    var box = el("textarea", "ad-box");
    box.id = "ad";
    box.name = "ad";
    box.rows = 9;
    box.maxLength = 6000;
    box.spellcheck = false;
    box.setAttribute("aria-labelledby", "ad-heading");
    box.setAttribute("aria-describedby", "ad-note ad-error");
    box.value = currentAd;

    var error = el("p", "error");
    error.id = "ad-error";
    error.setAttribute("role", "alert");

    var ask = el("button", "button main big", "Ask Santa");
    ask.type = "submit";

    function load(name) {
      return function () {
        box.value = window.SantaSamples[name].ad;
        error.textContent = "";
        box.focus();
      };
    }

    var note = el("p", "note", [
      el("strong", "", "Early version: "),
      "Santa's real brain isn't connected yet. He can only judge the two sample ads. ",
      "Please don't paste real candidate or client data."
    ]);
    note.id = "ad-note";

    form.append(
      heading,
      box,
      error,
      el("div", "row", [ask, el("span", "aside", "He is honest. You may cry.")]),
      el("div", "row samples", [
        el("span", "", "Try a sample:"),
        button("Naughty ad", "small", load("naughty")),
        button("Nice ad", "small", load("nice")),
        button("Santa's list", "small", function () { currentAd = box.value; listScreen(); })
      ]),
      note
    );

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!box.value.trim()) {
        error.textContent = "Santa can't judge an empty page. Put an ad in the box.";
        box.focus();
        return;
      }
      currentAd = box.value;
      ask.disabled = true;
      askSanta(currentAd);
    });

    show({
      mood: "grumpy",
      says: "Ho ho… oh. A recruiter. Show me your job ad. I have read worse. Probably.",
      elf: "Psst. Put the salary in!",
      content: [form],
      focus: focusBox !== undefined
    });
    if (focusBox === "gap") {
      var gap = /\[[^\]\n]+\]/.exec(box.value);
      box.focus({ preventScroll: true });
      if (gap) { box.setSelectionRange(gap.index, gap.index + gap[0].length); }
      status.textContent = "Replace every [gap] with a real fact.";
    }
  }

  function askSanta(ad) {
    judge(ad).then(function (answer) {
      readingScreen(ad, answer);
    }, function () {
      notConnectedScreen(ad);
    });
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
      set: function (percent) {
        fill.setAttribute("stroke-dasharray", percent + " 200");
        number.textContent = percent + "%";
        bar.setAttribute("aria-valuenow", String(percent));
      }
    };
  }

  function readingScreen(ad, answer) {
    var sample = findSample(ad);
    var cane = candyCane();
    var checks = el("ul", "checks");
    var id = show({
      mood: "reading",
      says: "Hmm. Let me find my glasses. And my patience.",
      elf: "Uh-oh. He put his glasses on.",
      content: [
        sampleTag(),
        el("h2", "", "Santa is reading…"),
        el("h3", "", titleOf(ad)),
        adText(withoutTitle(ad), plain),
        cane.node,
        checks
      ]
    });

    var percent = 0;
    var step = reducedMotion.matches ? 25 : 1;
    var wait = reducedMotion.matches ? 600 : 34;
    cane.set(0);

    (function tick() {
      if (id !== run) { return; }
      var due = Math.min(sample.checks.length, Math.floor(percent / 28));
      while (checks.children.length < due) {
        var item = sample.checks[checks.children.length];
        checks.append(el("li", "", [item[0] + " ", el("strong", "", item[1])]));
      }
      if (percent >= 100) {
        setTimeout(function () { if (id === run) { verdictScreen(ad, answer); } }, 500);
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

  function verdictScreen(ad, answer) {
    var nice = answer.verdict === "nice";
    var title = titleOf(ad);
    var previous = remember(title, answer);

    var reasons = el("ul", "reasons " + answer.verdict);
    answer.reasons.forEach(function (reason) {
      reasons.append(el("li", "", [
        el("strong", "", "“" + reason.quote + "”"),
        el("span", "", reason.comment)
      ]));
    });

    var content = [
      el("div", "verdict-top", [sampleTag(), stamp(answer)]),
      el("h2", "", title),
      adText(withoutTitle(ad), highlighter(answer.reasons))
    ];
    content[2].classList.add(answer.verdict);
    content.push(reasons);

    if (nice && previous) {
      content.push(el("p", "then-now", [
        el("span", previous.verdict, "Last time: " + previous.score),
        el("span", "arrow", "→"),
        el("span", answer.verdict, "Now: " + answer.score)
      ]));
    }

    var actions = el("div", "row actions");
    if (answer.rewrite) {
      actions.append(button("Show me a better ad", "main", function () { betterScreen(answer); }));
    } else {
      actions.append(button("See Santa's list", "main", listScreen));
    }
    actions.append(button("Try another ad", "", function () { currentAd = ""; openingScreen("box"); }));
    content.push(actions);

    show({
      mood: nice ? "happy" : "angry",
      scene: nice ? "nice" : "naughty",
      says: answer.roast,
      elf: nice ? "A " + answer.score + "! Presents for HR!" : "Coal is ready, boss!",
      voice: true,
      content: content
    });
  }

  function betterScreen(answer) {
    var rewrite = answer.rewrite;
    var copied = el("p", "note");
    copied.setAttribute("role", "status");
    show({
      mood: "kind",
      says: "I fixed it. No rock stars, no family. Now tell people what you pay.",
      elf: "Ooh, he fixed it.",
      voice: true,
      content: [
        el("p", "sample-tag", "Santa's version (sample)"),
        el("h2", "", gaps(titleOf(rewrite))),
        adText(withoutTitle(rewrite), gaps),
        el("p", "gap-help", "Pink gaps are facts Santa doesn't know. He won't make them up, so you fill them in."),
        el("div", "row actions", [
          button("Fill the gaps and ask again", "main", function () {
            currentAd = rewrite;
            openingScreen("gap");
          }),
          button("Copy the ad", "", function () {
            if (!navigator.clipboard) {
              copied.textContent = "This browser blocked copying. Select the text and copy it yourself.";
              return;
            }
            navigator.clipboard.writeText(rewrite).then(function () {
              copied.textContent = "Copied. The [gaps] are in square brackets.";
            }, function () {
              copied.textContent = "This browser blocked copying. Select the text and copy it yourself.";
            });
          }),
          button("See a filled-in sample", "", function () {
            currentAd = window.SantaSamples.nice.ad;
            openingScreen("box");
          })
        ]),
        copied
      ]
    });
  }

  function notConnectedScreen(ad) {
    show({
      mood: "kind",
      says: "I can't judge this one yet. My real brain isn't connected. I won't pretend.",
      elf: "He's still a sample Santa!",
      content: [
        el("h2", "", "Santa hasn't judged this ad"),
        el("p", "", "This early version only has answers for the two sample ads. Your ad stayed in this browser and was not sent anywhere."),
        el("h3", "", "Your ad"),
        el("div", "quoted", adText(ad.trim(), plain)),
        el("div", "row actions", [
          button("Back to my ad", "main", function () { openingScreen("box"); }),
          button("Load the naughty sample", "", function () {
            currentAd = window.SantaSamples.naughty.ad;
            openingScreen("box");
          }),
          button("Load the nice sample", "", function () {
            currentAd = window.SantaSamples.nice.ad;
            openingScreen("box");
          })
        ])
      ]
    });
  }

  function listScreen() {
    var list = loadList();
    var content = [el("h2", "fancy", "Santa's list")];
    if (list.length) {
      var rows = el("ul", "santa-list");
      list.forEach(function (row) {
        rows.append(el("li", "", [
          el("span", "list-title", row.title),
          el("span", "list-score", row.score + "/10"),
          el("span", "list-verdict " + row.verdict, row.verdict === "nice" ? "Nice" : "Naughty")
        ]));
      });
      content.push(rows);
    } else {
      content.push(el("p", "", "The list is empty. Very suspicious."));
    }
    content.push(el("p", "note", "For now these are sample ads only. The list is kept in this browser and nowhere else."));
    var actions = el("div", "row actions", [
      button("Judge a new ad", "main", function () { openingScreen("box"); })
    ]);
    if (list.length) {
      actions.append(button("Clear the list", "", function () {
        try { localStorage.removeItem(LIST_KEY); } catch (error) { /* nothing stored */ }
        listScreen();
      }));
    }
    content.push(actions);
    show({
      mood: "kind",
      says: "I check it twice. I also remember everything. Especially the ninjas.",
      elf: "I sharpen the pencils.",
      content: content
    });
  }

  // ---------- Santa's voice (the browser's own) ----------

  function stopVoice() {
    body.classList.remove("speaking");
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
    voiceButton.textContent = "Stop";
  });
  if ("speechSynthesis" in window) { window.speechSynthesis.getVoices(); }
  window.addEventListener("pagehide", stopVoice);

  // ---------- Fairy lights ----------

  (function lights() {
    var svg = document.getElementById("lights");
    var colours = ["#ffd23f", "#ff4fa0", "#58c4ff", "#7ddb57"];
    var wire = document.createElementNS(SVG, "path");
    var d = "M0 6";
    for (var x = 0; x < 2560; x += 80) { d += "q40 34 80 0"; }
    wire.setAttribute("d", d);
    wire.setAttribute("class", "wire");
    svg.append(wire);
    for (var i = 0; i < 64; i += 1) {
      var bulb = document.createElementNS(SVG, "g");
      var low = i % 2 === 1;
      bulb.setAttribute("transform", "translate(" + (i * 40) + " " + (low ? 23 : 6) + ")");
      bulb.setAttribute("class", "bulb blink-" + (i % 4));
      var cap = document.createElementNS(SVG, "rect");
      cap.setAttribute("x", "-4"); cap.setAttribute("y", "-1");
      cap.setAttribute("width", "8"); cap.setAttribute("height", "8");
      cap.setAttribute("fill", "#2a0a10");
      var glass = document.createElementNS(SVG, "path");
      glass.setAttribute("d", "M-6 7h12c5 9 0 17-6 20c-6-3-11-11-6-20z");
      glass.setAttribute("fill", colours[i % 4]);
      glass.setAttribute("class", "glass");
      bulb.append(cap, glass);
      svg.append(bulb);
    }
  })();

  openingScreen();
})();
