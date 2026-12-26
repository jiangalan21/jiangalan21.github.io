// The void: drifting dust and slow streams of light behind every page.
// Decorative only: aria-hidden, no pointer events, still under reduced motion.
(function () {
  var layer = document.createElement('div');
  layer.className = 'void';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML =
    '<svg class="void-streams" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" fill="none">' +
      '<path class="haze" d="M-100 610 C 250 470, 560 760, 900 600 S 1420 450, 1750 560"/>' +
      '<path class="thread" d="M-100 610 C 250 470, 560 760, 900 600 S 1420 450, 1750 560"/>' +
      '<path class="thread faint" d="M-100 660 C 300 560, 600 800, 940 660 S 1440 540, 1750 620"/>' +
      '<path class="haze wide" d="M-100 700 C 320 640, 640 840, 980 720 S 1460 640, 1750 710"/>' +
    '</svg>';
  var rand = function (n) { var x = Math.sin(n * 9301 + 49297) * 233280; return x - Math.floor(x); };
  for (var i = 0; i < 70; i++) {
    var d = document.createElement('span');
    var o = (0.12 + rand(i + 3) * 0.5).toFixed(2);
    d.className = 'dust';
    d.style.cssText = 'left:' + (rand(i) * 100).toFixed(2) + '%;top:' + (rand(i + 99) * 100).toFixed(2) + '%;' +
      'width:' + (1 + rand(i + 7) * 1.8).toFixed(1) + 'px;height:' + (1 + rand(i + 7) * 1.8).toFixed(1) + 'px;' +
      'opacity:' + o + ';--o:' + o + ';animation-duration:' + (3 + rand(i + 5) * 5).toFixed(1) + 's;' +
      'animation-delay:' + (rand(i + 11) * -6).toFixed(1) + 's';
    layer.appendChild(d);
  }
  document.body.prepend(layer);
})();
