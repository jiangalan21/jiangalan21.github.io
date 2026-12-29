// Projects page: each card's description and "What I learned" start collapsed.
// An arrow button reveals them. Without JS everything stays visible.
(function () {
  var cards = document.querySelectorAll('#software .bg-card');
  cards.forEach(function (card, i) {
    var parts = Array.prototype.filter.call(card.children, function (el) {
      return el.tagName === 'P' || el.classList.contains('learned');
    });
    if (!parts.length) return;
    var wrap = document.createElement('div');
    wrap.className = 'card-details';
    wrap.id = 'card-details-' + i;
    var inner = document.createElement('div');
    inner.className = 'card-details-inner';
    wrap.appendChild(inner);
    parts[0].before(wrap);
    parts.forEach(function (el) { inner.appendChild(el); });

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'details-toggle';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', wrap.id);
    btn.innerHTML = '<span>Details</span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    wrap.before(btn);

    btn.addEventListener('click', function (e) {
      // Cards sit inside links, so keep the click from opening the project.
      e.preventDefault();
      e.stopPropagation();
      var open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      wrap.classList.toggle('open', open);
    });
  });
})();
