// Projects page carousel: one section in focus, the others set back to the sides,
// smaller and faded. Left and right arrows move it, and it wraps around.
// Only the focused section's projects are on the page; the rest are hidden.
(function () {
  var carousel = document.querySelector('.carousel');
  if (!carousel) return;
  var stage = carousel.querySelector('.carousel-stage');
  var panels = Array.prototype.slice.call(stage.querySelectorAll('.panel'));
  var n = panels.length;
  var ids = panels.map(function (p) { return p.id; });
  var start = ids.indexOf(location.hash.slice(1));
  var focus = start >= 0 ? start : Math.max(0, ids.indexOf('apps'));
  var pos = []; // each panel's slot: 0 = focus, -1 = left, 1, 2 = right
  var timers = [];

  // First paint: put every section straight into its slot, then fade the whole
  // carousel up like the landing hero (no sliding in from the middle).
  carousel.classList.add('intro', 'ready');
  // Cards here skip the page's scroll-in reveal; the carousel animates them itself.
  carousel.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('is-visible'); });

  function slotOf(i) {
    // With four sections: one on the left, two on the right.
    var r = (i - focus + n) % n;
    return r > n - 2 ? r - n : r;
  }

  function fitHeight() {
    stage.style.height = panels[focus].offsetHeight + 'px';
  }

  function render(animate) {
    timers.forEach(clearTimeout);
    timers = [];
    panels.forEach(function (panel, i) {
      var slot = slotOf(i);
      var prev = pos[i];
      var jumped = animate && prev !== undefined && Math.abs(slot - prev) > 1;
      if (jumped) {
        // Wrapping from one end to the other: fade out, move unseen, fade back in.
        panel.classList.add('jump');
        void panel.offsetWidth;
      }
      panel.dataset.slot = String(slot);
      if (jumped) requestAnimationFrame(function () { requestAnimationFrame(function () { panel.classList.remove('jump'); }); });

      var items = panel.querySelector('.panel-items');
      var active = slot === 0;
      panel.classList.toggle('active', active);
      panel.setAttribute('aria-hidden', active ? 'false' : 'true');
      panel.inert = !active;
      if (active) {
        items.hidden = false;
        panel.classList.remove('leaving');
      } else if (!items.hidden) {
        if (animate) {
          panel.classList.add('leaving');
          timers.push(setTimeout(function () { items.hidden = true; panel.classList.remove('leaving'); }, 260));
        } else {
          items.hidden = true;
        }
      }
      pos[i] = slot;
    });
    fitHeight();
  }

  function move(step) {
    carousel.classList.add('moved');
    focus = (focus + step + n) % n;
    render(true);
    history.replaceState(null, '', '#' + ids[focus]);
  }

  carousel.querySelector('.carousel-arrow.prev').addEventListener('click', function () { move(-1); });
  carousel.querySelector('.carousel-arrow.next').addEventListener('click', function () { move(1); });

  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(fitHeight);
    panels.forEach(function (p) { ro.observe(p); });
  } else {
    window.addEventListener('resize', fitHeight);
  }

  render(false);
  void carousel.offsetWidth;
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { carousel.classList.remove('intro'); });
  });
})();
