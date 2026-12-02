const menuToggleBtn = document.getElementById('menu-toggle-btn');
const mobileMenu = document.getElementById('mobile-menu');

menuToggleBtn.addEventListener('click', () => {
  mobileMenu.classList.toggle('hidden');
});

mobileMenu.querySelectorAll('.mobile-nav-link').forEach((link) => {
  link.addEventListener('click', () => {
    mobileMenu.classList.add('hidden');
  });
});

// Gentle glide-in for content as it scrolls into view
if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const targets = document.querySelectorAll('#about > div, .section-head, .feature-card, .card-effect-5, .see-all, #stuff .w-full');
  document.documentElement.classList.add('js-reveal');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  targets.forEach((el) => { el.classList.add('reveal'); io.observe(el); });
}

// Left scroll rail: a big tick per section header, small ticks between, and a marker for the current position
(function buildScrollRail() {
  const sections = Array.from(document.querySelectorAll('section[id]'));
  if (!sections.length) return;
  const rail = document.createElement('nav');
  rail.className = 'scroll-rail';
  rail.setAttribute('aria-label', 'Page sections');
  document.body.appendChild(rail);

  const SMALL_STEP = 0.05; // a small tick every 5% of the page
  const smallTicks = [];
  for (let f = 0; f <= 1.0001; f += SMALL_STEP) {
    const t = document.createElement('span');
    t.className = 'tick';
    t.style.top = (f * 100) + '%';
    t.dataset.f = f;
    rail.appendChild(t);
    smallTicks.push(t);
  }

  const majors = sections.map((section) => {
    const heading = section.querySelector('.section-head h1, h1');
    const label = section.id === 'about' ? 'About' : (heading ? heading.textContent.trim() : section.id);
    const t = document.createElement('a');
    t.className = 'tick major';
    t.href = '#' + section.id;
    t.setAttribute('aria-label', label);
    t.innerHTML = '<span class="tick-label"></span>';
    t.querySelector('.tick-label').textContent = label;
    rail.appendChild(t);
    return { section, tick: t };
  });

  const marker = document.createElement('span');
  marker.className = 'marker';
  rail.appendChild(marker);

  function layout() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    majors.forEach(({ section, tick }) => {
      const top = section.getBoundingClientRect().top + window.scrollY;
      tick.dataset.f = Math.min(1, top / max);
      tick.style.top = (tick.dataset.f * 100) + '%';
    });
    update();
  }

  function update() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const f = Math.min(1, Math.max(0, window.scrollY / max));
    marker.style.transform = 'translateY(' + (f * rail.clientHeight).toFixed(1) + 'px)';
    smallTicks.forEach((t) => t.classList.toggle('passed', +t.dataset.f <= f));
    let active = majors[0];
    majors.forEach((m) => { if (+m.tick.dataset.f <= f + 0.02) active = m; });
    majors.forEach((m) => m.tick.classList.toggle('active', m === active));
  }

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; update(); });
  }, { passive: true });
  window.addEventListener('resize', layout);
  window.addEventListener('load', layout);
  layout();
})();
