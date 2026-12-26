/* Short clips inside a screen: <figure class="feed clip"> (controls under the picture) or "feed loop" (controls over it),
   with <video data-src>, a .reel-btn and optionally a .clip-sound button.
   A clip loops muted while its screen is open; the sound button restarts it from the beginning with sound. */
(function () {
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function en() { return document.documentElement.lang === 'en'; }

  document.querySelectorAll('.feed.clip, .feed.loop').forEach(function (feed) {
    var slide = feed.closest('.slide'), video = feed.querySelector('video'),
        btn = feed.querySelector('.reel-btn'), snd = feed.querySelector('.clip-sound');
    var active = false, stopped = reduced;

    function labels() {
      var on = !video.paused, loud = on && !video.muted;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-label', en() ? (on ? 'Pause video' : 'Play video') : (on ? 'Зупинити відео' : 'Відтворити відео'));
      if (snd) {
        snd.textContent = en() ? (loud ? 'Mute' : 'Play with sound') : (loud ? 'Вимкнути звук' : 'Дивитися зі звуком');
        snd.setAttribute('aria-pressed', loud);
      }
    }
    function play() {
      if (!video.src) video.src = video.dataset.src;
      var p = video.play();
      if (p) p.catch(labels);   /* autoplay refused: the poster and the buttons stay */
    }
    function sync() {
      if (active && !stopped && !document.hidden) play(); else video.pause();
    }
    function open(id) {
      active = id === slide.id;
      if (!active) { video.muted = true; stopped = reduced; }
      sync();
    }

    video.addEventListener('playing', function () { feed.classList.add('live'); labels(); });
    video.addEventListener('pause', labels);
    video.addEventListener('volumechange', labels);
    btn.addEventListener('click', function () { stopped = !video.paused; sync(); });
    if (snd) snd.addEventListener('click', function () {
      if (!video.paused && !video.muted) { video.muted = true; return; }
      video.muted = false; stopped = false;
      if (video.readyState) video.currentTime = 0;
      sync();
    });
    document.addEventListener('slide:change', function (e) { open(e.detail.id); });
    document.addEventListener('visibilitychange', sync);
    document.addEventListener('lang:change', labels);
    labels();
    var here = document.querySelector('.slide.active');
    if (here) open(here.id);
  });
})();
