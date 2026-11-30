/**
 * A new screen starts at the top.
 *
 * An SP-Scheme page swaps its screens itself and seldom scrolls back up, so a
 * participant who pressed Next at the bottom of a long screen landed at the
 * bottom of the next one. This script, put into every page by
 * prepareSiteDocument, does it for the page.
 *
 * The rule: after a press, the page goes to the top when
 *   - the press was on a button that leads on (Next, Back, Submit …) and what
 *     is on screen is replaced: other pictures, headings, fields or round
 *     number, or most of the text; or
 *   - the thing pressed went away together with the screen's pictures or
 *     headings (a picture tapped to choose, and the next pair comes).
 * "Replaced" means something left and something else came. A choice that
 * lights up, a message that comes up, a follow-up question that opens or a
 * picture that is enlarged only adds or only removes, so the page stays where
 * it is. A page that scrolls by itself after the press is left alone.
 */
export const SP_SITE_SCREEN_TOP_SOURCE = String.raw`
(function () {
  if (window.__SP_SCREEN_TOP__) return;
  window.__SP_SCREEN_TOP__ = true;

  // How long after a press a new screen may still come (answers are saved, a short fade runs).
  var WATCH_MS = 2500;
  var LATER_MS = [80, 300, 800, 1600];
  // Words of a button that leads to another screen. The weaker ones count only
  // at the start of the label ("OK", "Save and continue"). "Agree" alone is an
  // answer on a scale, not a way on.
  var NAV_RE = /\b(next|continue|start|begin|submit|finish|finished|proceed|back|previous|prev|i agree)\b|下一|继续|开始|提交|完成|进入|上一|返回|我同意/i;
  var NAV_START_RE = /^(go|ok|okay|done|enter|confirm|save|send|complete|ready|show)\b|^(确定|确认|保存|好的)/i;
  function leadsOn(text) {
    if (!text || text.length > 40) return false;
    return NAV_RE.test(text) || NAV_START_RE.test(text.replace(/^[^A-Za-z\u4e00-\u9fff]+/, ''));
  }
  // The real clock: the preview's "next screen" helper moves the page's own clock forward.
  var clock = Date.now.bind(Date);
  var COUNTER_RE = /(^|[^0-9:.])([0-9]{1,4})\s*(?:of|out of|\/|／)\s*([0-9]{1,4})(?![0-9:])/gi;

  function visible(el) {
    if (!el || !el.isConnected || !el.getClientRects || !el.getClientRects().length) return false;
    var s = window.getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && parseFloat(s.opacity) !== 0;
  }
  function all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)).filter(visible); }
  function label(el) {
    return String(el.innerText || el.textContent || el.value || el.getAttribute('aria-label') || el.title || '').replace(/\s+/g, ' ').trim();
  }

  // What is on screen now. "look" is what the eye meets first: pictures and
  // headings, the headings without their digits so that "2 chosen" is the same
  // heading as "1 chosen". "all" adds the fields, the round number and the
  // headings as written ("Part 1", "Part 2"); "lines" are the lines of text.
  function shown() {
    var look = [], more = [], lines = [], m;
    all('img,video,audio,canvas').forEach(function (el) { look.push('pic:' + (el.currentSrc || el.src || el.width)); });
    all('[style*="url("]').forEach(function (el) {
      var bg = /url\(\s*["']?([^"')]+)/.exec(el.getAttribute('style') || '');
      if (bg) look.push('pic:' + bg[1]);
    });
    all('h1,h2,h3,h4,legend').forEach(function (el) {
      look.push('head:' + label(el).replace(/[0-9]+/g, ''));
      more.push('heading:' + label(el));
    });
    all('input,select,textarea').forEach(function (el) { more.push('field:' + (el.name || el.id || el.type)); });
    var text = document.body ? String(document.body.innerText || '') : '';
    COUNTER_RE.lastIndex = 0;
    for (var n = 0; n < 10 && (m = COUNTER_RE.exec(text)); n += 1) more.push('round:' + m[2] + '/' + m[3]);
    text.split(/\n/).forEach(function (line) {
      line = line.replace(/[0-9]+/g, '').replace(/\s+/g, ' ').trim();
      if (line && lines.length < 400) lines.push(line);
    });
    return { look: look, all: look.concat(more), lines: lines };
  }
  // Something left and something else came.
  function swapped(before, after) {
    var b = {}, a = {};
    before.forEach(function (k) { b[k] = true; });
    after.forEach(function (k) { a[k] = true; });
    return before.some(function (k) { return !a[k]; }) && after.some(function (k) { return !b[k]; });
  }
  // Most of the text left and other text came (screens of plain paragraphs).
  // One message taking the place of another changes a line, not the screen.
  function rewritten(before, after) {
    var b = {}, a = {};
    before.forEach(function (k) { b[k] = true; });
    after.forEach(function (k) { a[k] = true; });
    var left = before.filter(function (k) { return !a[k]; }).length;
    return left > 0 && left * 2 > before.length && after.some(function (k) { return !b[k]; });
  }

  var watch = null, observer = null, timers = [], looked = 0, due = 0;
  function stop() {
    watch = null;
    if (observer) observer.disconnect();
    timers.splice(0).forEach(function (id) { clearTimeout(id); });
    clearTimeout(due);
    due = 0;
  }

  // The page's own scrolling wins: it knows where it wants the participant.
  function pageScrolls(owner, name) {
    var original = owner && owner[name];
    if (typeof original !== 'function') return;
    owner[name] = function () { if (watch) stop(); return original.apply(this, arguments); };
  }
  var toWindowTop = window.scrollTo;
  ['scrollTo', 'scroll', 'scrollBy'].forEach(function (name) { pageScrolls(window, name); pageScrolls(Element.prototype, name); });
  pageScrolls(Element.prototype, 'scrollIntoView');
  pageScrolls(Element.prototype, 'scrollIntoViewIfNeeded');

  function toTop() {
    try { toWindowTop.call(window, { top: 0, left: 0, behavior: 'instant' }); } catch (e) { toWindowTop.call(window, 0, 0); }
    // A page that scrolls inside a box of its own (a panel as large as the window).
    var root = document.scrollingElement || document.documentElement;
    var minH = window.innerHeight * 0.5, minW = window.innerWidth * 0.5;
    Array.prototype.forEach.call(document.querySelectorAll('*'), function (el) {
      if (el === root || !(el.scrollTop > 0) || el.clientHeight < minH || el.clientWidth < minW) return;
      if (/auto|scroll/.test(window.getComputedStyle(el).overflowY)) el.scrollTop = 0;
    });
  }

  function check() {
    var w = watch;
    if (!w) return;
    if (clock() > w.until) { stop(); return; }
    looked = clock();
    var now = shown();
    var newScreen = w.nav
      ? swapped(w.before.all, now.all) || rewritten(w.before.lines, now.lines)
      : !visible(w.pressed) && swapped(w.before.look, now.look);
    if (!newScreen) return;
    stop();
    toTop();
  }

  // The page changed something. The first change is looked at right away, so
  // the new screen is never seen at the old place; a page that keeps changing
  // (a running clock, an animation) is looked at a few times a second.
  function changed() {
    if (!watch || due) return;
    var wait = 60 - (clock() - looked);
    if (wait <= 0) check();
    else due = setTimeout(function () { due = 0; check(); }, wait);
  }

  function pressed(e) {
    var target = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
    if (!target || !target.closest) return;
    // A click that ends a press already being watched keeps the picture taken
    // when the press began (the page may have moved on at mouse-up).
    if (e.type === 'click' && watch && watch.down && clock() - watch.at < 1500) {
      watch.down = false;
      watch.until = clock() + WATCH_MS;
      check();
      return;
    }
    stop();
    var button = target.closest('button,a,[role=button],input[type=submit],input[type=button],label,summary') || target;
    watch = {
      pressed: button,
      nav: leadsOn(label(button)),
      before: shown(),
      at: clock(),
      until: clock() + WATCH_MS,
      down: e.type !== 'click',
    };
    looked = 0;
    if (window.MutationObserver) {
      observer = observer || new MutationObserver(changed);
      observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'src', 'srcset'] });
    }
    // Screens that fade in change no element; look again a little later.
    LATER_MS.forEach(function (ms) { timers.push(setTimeout(check, ms)); });
  }
  window.addEventListener('pointerdown', pressed, true);
  window.addEventListener('click', pressed, true);
  window.addEventListener('pointercancel', stop, true);
})();
`;
