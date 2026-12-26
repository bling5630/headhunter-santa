// A short music-box "Jingle Bells" (1857, public domain), played with Web Audio.
// No sound file and no request: every note is made here in the browser.
(function () {
  "use strict";

  var VOLUME = 0.16;
  var QUIET = 0.04; // while Santa speaks
  var BEAT = 0.3;
  // [note, beats]; "-" is a rest. The last chord closes the tune.
  var TUNE = [
    ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["E5", 1], ["E5", 2],
    ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
    ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5], ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5],
    ["G5", 1], ["G5", 1], ["F5", 1], ["D5", 1], ["C5", 4]
  ];
  // One soft low note at the start of each half bar.
  var BASS = ["C4", "G4", "C4", "G4", "C4", "E4", "C4", "G4", "F4", "C4", "C4", "G4", "G4", "B4", "C4", "C4"];
  var STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  var context = null;
  var master = null;
  var endTimer = 0;
  var playing = false;
  var quiet = false;
  var onChange = function () {};

  function pitch(name) {
    return 440 * Math.pow(2, (STEPS[name[0]] + (Number(name[1]) + 1) * 12 - 69) / 12);
  }

  function pluck(frequency, at, loudness) {
    [[1, 1], [3, 0.18], [6.2, 0.05]].forEach(function (partial) {
      var tone = context.createOscillator();
      var volume = context.createGain();
      tone.frequency.value = frequency * partial[0];
      volume.gain.setValueAtTime(0.0001, at);
      volume.gain.exponentialRampToValueAtTime(loudness * partial[1], at + 0.008);
      volume.gain.exponentialRampToValueAtTime(0.0001, at + 1.3 / Math.sqrt(partial[0]));
      tone.connect(volume).connect(master);
      tone.start(at);
      tone.stop(at + 1.4);
    });
  }

  function stop() {
    clearTimeout(endTimer);
    if (context) { context.close().catch(function () {}); }
    context = null;
    master = null;
    if (playing) { playing = false; onChange(false); }
  }

  function play() {
    var Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || playing) { return; }
    context = new Audio();
    context.resume().catch(function () {});
    master = context.createGain();
    master.gain.value = quiet ? QUIET : VOLUME;
    master.connect(context.destination);
    var start = context.currentTime + 0.08;
    var beats = 0;
    TUNE.forEach(function (note) {
      pluck(pitch(note[0]) * 2, start + beats * BEAT, 0.8);
      beats += note[1];
    });
    BASS.forEach(function (name, i) { pluck(pitch(name), start + i * 2 * BEAT, 0.35); });
    playing = true;
    onChange(true);
    endTimer = setTimeout(stop, (beats * BEAT + 1.2) * 1000);
  }

  window.SantaMusic = {
    play: play,
    stop: stop,
    isPlaying: function () { return playing; },
    setQuiet: function (on) {
      quiet = on;
      if (master) { master.gain.setTargetAtTime(on ? QUIET : VOLUME, context.currentTime, 0.15); }
    },
    whenChanged: function (callback) { onChange = callback; }
  };
})();
