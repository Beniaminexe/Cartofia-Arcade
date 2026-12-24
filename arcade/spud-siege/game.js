// The game is one big file, so it is fetched only when somebody starts it.
(function () {
  'use strict';
  var FILE = '/arcade/spud-siege/game.html?v=1', $ = function (id) { return document.getElementById(id); };
  $('preGameStart').onclick = function () {
    this.disabled = true;
    $('preGame').classList.add('hidden');
    $('wait').hidden = false;
    var frame = document.createElement('iframe');
    frame.className = 'sg-frame';
    frame.title = 'Spud Siege';
    frame.allow = 'autoplay';
    frame.onload = function () { $('wait').hidden = true; frame.contentWindow.focus(); };
    frame.src = FILE;
    document.body.append(frame);
    document.body.classList.add('sg-on');
    document.querySelectorAll('header.nav, main').forEach(function (part) { part.inert = true; });
  };
})();
