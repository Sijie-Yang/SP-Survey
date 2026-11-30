import { SP_SITE_SCREEN_TOP_SOURCE } from './spSiteScreenTop';
import { prepareSiteDocument } from './spSite';

// jsdom lays nothing out: an element is "on screen" unless it or a parent is display:none.
const shownInTest = (el) => {
  for (let node = el; node && node.style; node = node.parentElement) if (node.style.display === 'none') return false;
  return true;
};

let toTop;
let pageScroll;

beforeAll(() => {
  Element.prototype.getClientRects = function getClientRects() { return this.isConnected && shownInTest(this) ? [{}] : []; };
  // jsdom has no innerText: the text of what is shown, one line per piece of text.
  Object.defineProperty(HTMLElement.prototype, 'innerText', {
    configurable: true,
    get() {
      const lines = [];
      const walk = (node) => node.childNodes.forEach((child) => {
        if (child.nodeType === 3 && child.textContent.trim()) lines.push(child.textContent.trim());
        else if (child.nodeType === 1 && child.style.display !== 'none' && !/^(SCRIPT|STYLE)$/.test(child.tagName)) walk(child);
      });
      walk(this);
      return lines.join('\n');
    },
  });
  pageScroll = jest.fn();
  window.scrollTo = pageScroll;
  // eslint-disable-next-line no-eval
  (0, eval)(SP_SITE_SCREEN_TOP_SOURCE);
});

beforeEach(() => {
  pageScroll.mockClear();
  // The script kept the browser's own scrollTo; calls with { top: 0 } are its own.
  toTop = () => pageScroll.mock.calls.filter(([first]) => first && typeof first === 'object' && first.top === 0).length;
});

const settle = () => new Promise((resolve) => { setTimeout(resolve, 20); });
const press = async (selector) => {
  document.querySelector(selector).click();
  await settle();
};

test('a Next button that swaps the screen brings the page to the top', async () => {
  document.body.innerHTML = `
    <section id="s1"><h2>Welcome</h2><button id="go">Next</button></section>
    <section id="s2" style="display:none"><h2>About you</h2><input name="age"></section>`;
  document.getElementById('go').onclick = () => {
    document.getElementById('s1').style.display = 'none';
    document.getElementById('s2').style.display = '';
  };
  await press('#go');
  expect(toTop()).toBe(1);
});

test('one Next button for every round: a new picture and round number is a new screen', async () => {
  document.body.innerHTML = '<h2>Rate this street</h2><p id="c">Image 1 of 3</p><img id="im" src="https://m/a.jpg"><button id="go">下一页</button>';
  document.getElementById('go').onclick = () => {
    document.getElementById('im').src = 'https://m/b.jpg';
    document.getElementById('c').textContent = 'Image 2 of 3';
  };
  await press('#go');
  expect(toTop()).toBe(1);
});

test('the new screen may come a moment after the press', async () => {
  document.body.innerHTML = '<div id="app"><h2>Question A</h2><button id="go">Continue</button></div>';
  document.getElementById('go').onclick = () => {
    setTimeout(() => { document.getElementById('app').innerHTML = '<h2>Question B</h2><button>Continue</button>'; }, 40);
  };
  await press('#go');
  expect(toTop()).toBe(0);
  await new Promise((resolve) => { setTimeout(resolve, 80); });
  expect(toTop()).toBe(1);
});

test('tapping a picture that brings the next pair is a new screen', async () => {
  const draw = (n) => {
    document.body.innerHTML = `<h2>Which looks safer?</h2><img id="a" src="https://m/${n}a.jpg"><img src="https://m/${n}b.jpg">`;
    document.getElementById('a').onclick = () => draw(n + 1);
  };
  draw(1);
  await press('#a');
  expect(toTop()).toBe(1);
});

test('choosing an option stays put, even when the page draws the whole screen again', async () => {
  let pick = 0;
  const draw = () => {
    document.body.innerHTML = `<h2>How safe?</h2><img src="https://m/a.jpg">${[1, 2, 3].map((v) => `<span id="o${v}" class="${pick === v ? 'on' : ''}">${v}</span>`).join('')}<button>Next</button>`;
    [1, 2, 3].forEach((v) => { document.getElementById(`o${v}`).onclick = () => { pick = v; draw(); }; });
  };
  draw();
  await press('#o2');
  expect(toTop()).toBe(0);
});

test('a follow-up question that opens stays put', async () => {
  let pick = '';
  const draw = () => {
    document.body.innerHTML = `<h2>Transport</h2><span id="car">Car</span><span id="other">Other</span>${pick === 'other' ? '<h4>Which one?</h4><input name="other_text">' : ''}<button>Next</button>`;
    ['car', 'other'].forEach((v) => { document.getElementById(v).onclick = () => { pick = v; draw(); }; });
  };
  draw();
  await press('#other');
  expect(toTop()).toBe(0);
});

test('Next with an answer missing: the message that comes up stays put', async () => {
  document.body.innerHTML = '<h2>About you</h2><p>Question 2 of 9</p><input name="age"><p id="msg"></p><button id="go">Next</button>';
  document.getElementById('go').onclick = () => { document.getElementById('msg').innerHTML = '<b>Please answer 1 of 1 questions first</b>'; };
  await press('#go');
  expect(toTop()).toBe(0);
});

test('tap-to-rank: the counter going up is not a new screen', async () => {
  const rank = [];
  const draw = () => {
    document.body.innerHTML = `<h2>Rank the streets</h2><p>${rank.length} / 3 ranked</p>${[0, 1, 2].map((i) => `<img id="r${i}" src="https://m/${i}.jpg">`).join('')}<button>Next</button>`;
    [0, 1, 2].forEach((i) => { document.getElementById(`r${i}`).onclick = () => { rank.push(i); draw(); }; });
  };
  draw();
  await press('#r1');
  expect(toTop()).toBe(0);
});

test('a picture enlarged and closed again stays put', async () => {
  document.body.innerHTML = '<h2>Look closely</h2><img id="th" src="https://m/a.jpg"><div id="lb"></div>';
  document.getElementById('th').onclick = () => {
    document.getElementById('lb').innerHTML = '<h3>Large view</h3><img src="https://m/a-large.jpg"><span id="x">Close</span>';
    document.getElementById('x').onclick = () => { document.getElementById('lb').innerHTML = ''; };
  };
  await press('#th');
  await press('#x');
  expect(toTop()).toBe(0);
});

test('a page that scrolls by itself is left alone', async () => {
  document.body.innerHTML = `
    <section id="s1"><h2>Welcome</h2><button id="go">Next</button></section>
    <section id="s2" style="display:none"><h2>About you</h2></section>`;
  document.getElementById('go').onclick = () => {
    document.getElementById('s1').style.display = 'none';
    document.getElementById('s2').style.display = '';
    window.scrollTo(0, 300);
  };
  await press('#go');
  expect(pageScroll).toHaveBeenCalledWith(0, 300);
  expect(toTop()).toBe(0);
});

test('every page gets the script once, on the survey link too', () => {
  const doc = prepareSiteDocument('<html><head></head><body></body></html>');
  expect(doc.split('__SP_SCREEN_TOP__ = true').length).toBe(2);
  expect(doc.indexOf('window.SPSite')).toBeLessThan(doc.indexOf('__SP_SCREEN_TOP__'));
});

test('numbered headings and screens of plain text count after a Next press', async () => {
  document.body.innerHTML = '<div id="app"><h2>Personal data 1</h2></div><button id="go">Continue</button>';
  document.getElementById('go').onclick = () => { document.getElementById('app').innerHTML = '<h2>Personal data 2</h2>'; };
  await press('#go');
  expect(toTop()).toBe(1);

  pageScroll.mockClear();
  document.body.innerHTML = '<div id="app"><p>First you will see ten streets.</p><p>Look at each one.</p></div><button id="go">Continue</button>';
  document.getElementById('go').onclick = () => { document.getElementById('app').innerHTML = '<p>Then you will rate them.</p><p>There are no right answers.</p>'; };
  await press('#go');
  expect(toTop()).toBe(1);
});

test('one message taking the place of another is not a new screen', async () => {
  document.body.innerHTML = '<h2>About you</h2><p>How old are you?</p><input name="age"><p>Where do you live?</p><input name="city"><p id="msg">Please give your age.</p><button id="go">Next</button>';
  document.getElementById('go').onclick = () => { document.getElementById('msg').textContent = 'Please name your city.'; };
  await press('#go');
  expect(toTop()).toBe(0);
});

test('"Agree" on a scale is an answer, not a button that leads on', async () => {
  let done = 0;
  const draw = () => {
    document.body.innerHTML = `<h2>Your street</h2><p>${done} of 6 answered</p><span id="agree">Strongly agree</span><span id="zh">同意</span><button>Next</button>`;
    ['agree', 'zh'].forEach((id) => { document.getElementById(id).onclick = () => { done += 1; draw(); }; });
  };
  draw();
  await press('#agree');
  await press('#zh');
  expect(toTop()).toBe(0);
});
