/* Stage reel on the Team screen: a muted looping cut of two school musicals.
   The file loads only when the screen is opened and pauses when it is left.
   To replace the clip: swap assets/stage-reel*.mp4 and update SCENES (seconds). */
(function () {
  var feed = document.getElementById('reel');
  if (!feed) return;
  var video = feed.querySelector('video'), label = feed.querySelector('.reel-label'),
      bar = feed.querySelector('.reel-bar'), btn = feed.querySelector('.reel-btn');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* two rounds in a different order; within a round every number appears only once */
  var BACKSTAGE = ['BACKSTAGE · РОЛЬ: АНТИГЕРОЙ', 'BACKSTAGE · ROLE: ANTIHERO'],
      MOWGLI = ['МАУГЛІ · РОЛЬ: МАУГЛІ', 'MOWGLI · ROLE: MOWGLI'];
  var SCENES = [
    [0, BACKSTAGE],
    [5.1, BACKSTAGE],
    [11.6, MOWGLI],
    [17.18, BACKSTAGE],
    [22.92, MOWGLI],
    [28.1, BACKSTAGE],
    [30.5, MOWGLI],
    [33.7, BACKSTAGE],
    [39.28, MOWGLI],
    [47.82, BACKSTAGE],
    [54.44, MOWGLI],
    [62.66, BACKSTAGE],
    [64.78, MOWGLI],
    [66.98, BACKSTAGE],
    [69.74, MOWGLI]
  ];
  var LENGTH = 77.36, shown = -1, active = false, stopped = reduced;

  var ticks = SCENES.map(function (s, i) {
    var el = document.createElement('i');
    el.style.flexGrow = ((SCENES[i + 1] || [LENGTH])[0] - s[0]).toFixed(2);
    el.appendChild(document.createElement('b'));
    bar.appendChild(el);
    return el.firstChild;
  });

  function en() { return document.documentElement.lang === 'en'; }
  function tick() {
    var t = video.currentTime, n = 0;
    while (n < SCENES.length - 1 && t >= SCENES[n + 1][0]) n++;
    ticks.forEach(function (b, i) {
      var a = SCENES[i][0], z = (SCENES[i + 1] || [LENGTH])[0];
      b.style.transform = 'scaleX(' + Math.max(0, Math.min(1, (t - a) / (z - a))) + ')';
    });
    if (n !== shown) { shown = n; write(); }
  }
  function write() { if (shown >= 0) label.textContent = SCENES[shown][1][en() ? 1 : 0]; }
  function loop() { if (video.paused) return; tick(); requestAnimationFrame(loop); }
  function buttonState() {
    var on = !video.paused;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-label', en() ? (on ? 'Pause video' : 'Play video') : (on ? 'Зупинити відео' : 'Відтворити відео'));
  }
  function play() {
    if (!video.src) video.src = window.innerWidth <= 700 ? video.dataset.srcMobile : video.dataset.src;
    var p = video.play();
    if (p) p.catch(function () { buttonState(); });   /* autoplay refused: the photo and the play button stay */
  }
  function sync() { if (active && !stopped && !document.hidden) play(); else video.pause(); }

  video.addEventListener('playing', function () { feed.classList.add('live'); buttonState(); loop(); });
  video.addEventListener('pause', buttonState);
  video.addEventListener('error', function () { feed.classList.remove('live'); });
  btn.addEventListener('click', function () { stopped = !video.paused; sync(); });
  document.addEventListener('slide:change', function (e) { active = e.detail.id === 'team'; sync(); });
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('lang:change', function () { write(); buttonState(); });
  buttonState();
  /* on a slow first load the screen may already be open before this script arrives */
  var here = document.querySelector('.slide.active');
  if (here && here.id === 'team') { active = true; sync(); }
})();
