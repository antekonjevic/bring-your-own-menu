// @ts-check
// The only script guests download. The menu works fully without it; it adds:
// 1. On a first visit to the default-language page, a switch to the guest's
//    browser language when the venue has it.
// 2. A highlight in the sticky section nav for the section being read.
// It sets no cookies and stores nothing.
(function () {
  var root = document.documentElement;
  var langs = (root.getAttribute('data-langs') || '').split(' ').filter(Boolean);
  var fallback = root.getAttribute('data-default-lang');
  var current = root.getAttribute('lang');

  // ── 1. First-visit language pick ────────────────────────────────────
  // Only on the default page, and only when the guest did not arrive from
  // this site (so choosing a language with the switcher is always respected;
  // the switcher's links send the referrer whatever policy the host sets).
  var fromHere;
  try {
    fromHere = !!document.referrer && new URL(document.referrer).origin === location.origin;
  } catch {
    fromHere = false;
  }
  if (langs.length > 1 && current === fallback && !fromHere && !/[?&]lang=/.test(location.search)) {
    var wanted = navigator.languages || [navigator.language];
    for (var i = 0; i < wanted.length; i++) {
      var tag = String(wanted[i]).toLowerCase();
      var match = langs.indexOf(tag) >= 0 ? tag : langs.indexOf(tag.split('-')[0]) >= 0 ? tag.split('-')[0] : null;
      if (match === fallback) break;
      if (match) {
        location.replace(match + '/' + location.hash);
        return;
      }
    }
  }

  // ── 2. Section nav highlight ────────────────────────────────────────
  var nav = document.querySelector('.nav ul');
  if (!nav || !('IntersectionObserver' in window)) return;
  var links = /** @type {HTMLAnchorElement[]} */ (Array.prototype.slice.call(nav.querySelectorAll('a')));
  var byId = {};
  links.forEach(function (a) {
    byId[a.getAttribute('href').slice(1)] = a;
  });
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var visible = {};
  var active = null;

  function setActive(id) {
    if (id === active) return;
    active = id;
    links.forEach(function (a) {
      if (a === byId[id]) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
    var link = byId[id];
    if (link && nav) {
      var left = link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
      nav.scrollTo({ left: left, behavior: reduce ? 'auto' : 'smooth' });
    }
  }

  var observer = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        visible[entry.target.id] = entry.isIntersecting;
      });
      for (var j = 0; j < links.length; j++) {
        var id = links[j].getAttribute('href').slice(1);
        if (visible[id]) return setActive(id);
      }
    },
    { rootMargin: '-25% 0px -70% 0px' },
  );
  Object.keys(byId).forEach(function (id) {
    var section = document.getElementById(id);
    if (section) observer.observe(section);
  });
})();
