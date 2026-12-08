{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasIO = 'IntersectionObserver' in window;

  /* Header turns solid once we leave the top */
  const top = $('#top');
  const onScroll = () => top.classList.toggle('solid', scrollY > 40 || !document.querySelector('.hero'));
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* Mobile menu (UX-03): Escape, a tap outside or tabbing away closes it; Escape returns focus to the button */
  const menu = $('.menu'), nav = $('#nav');
  const setMenu = open => {
    nav.classList.toggle('open', open);
    document.documentElement.classList.toggle('menu-open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.textContent = open ? 'Close' : 'Menu';
  };
  const isOpen = () => nav.classList.contains('open');
  const closeMenu = (restoreFocus) => { if (!isOpen()) return; setMenu(false); if (restoreFocus === true) menu.focus(); };
  menu.addEventListener('click', () => setMenu(!isOpen()));
  // Choosing an in-page item closes the menu and moves focus to where the item leads, so it is not lost on a hidden link
  $$('#nav a, #nav button').forEach(a => a.addEventListener('click', () => {
    const wasOpen = isOpen(); closeMenu();
    const href = a.getAttribute('href') || '';
    if (!wasOpen || !href.startsWith('#') || href.length < 2) return;
    const target = document.getElementById(href.slice(1)); if (!target) return;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    setTimeout(() => target.focus({ preventScroll: true }), 0);
  }));
  // A dialog opened from the menu returns focus to a hidden control when it closes: hand it to the Menu button instead
  $$('dialog').forEach(d => d.addEventListener('close', () => setTimeout(() => {
    const el = document.activeElement;
    if ((!el || el === document.body || !el.getClientRects().length) && getComputedStyle(menu).display !== 'none') menu.focus({ preventScroll: true });
  }, 0)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) { e.preventDefault(); closeMenu(true); } });
  document.addEventListener('click', e => { if (isOpen() && !nav.contains(e.target) && !menu.contains(e.target)) closeMenu(); });
  top.addEventListener('focusout', e => { if (isOpen() && e.relatedTarget && !top.contains(e.relatedTarget)) closeMenu(); });
  const wide = matchMedia('(min-width: 901px)');
  const onWide = () => { if (wide.matches) closeMenu(); };
  wide.addEventListener ? wide.addEventListener('change', onWide) : wide.addListener(onWide);

  /* Hero reels: smaller file on phones or data saver; the caption follows the cut */
  const reel = $('#reel'), toggle = $('#reel-toggle'), nowText = $('#now-text');
  const setPlaying = playing => {
    if (!toggle) return;
    toggle.textContent = playing ? 'Pause reel' : 'Play reel';
    toggle.setAttribute('aria-pressed', String(!playing));
  };
  if (reel) {
    const base = reel.dataset.reel;
    const small = innerWidth < 760 || (navigator.connection && navigator.connection.saveData);
    reel.src = base + (small && base.endsWith('/reel') ? '-sm.mp4' : '.mp4');
    let cuts = [];
    try { cuts = JSON.parse(reel.dataset.cuts || '[]'); } catch (e) { cuts = []; }
    let lastCut = -1;
    reel.addEventListener('timeupdate', () => {
      let i = 0; for (let k = 0; k < cuts.length; k++) if (reel.currentTime >= cuts[k][0]) i = k;
      if (cuts.length && i !== lastCut && nowText) { lastCut = i; nowText.textContent = cuts[i][1]; }
    });
    const play = () => reel.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    if (reduce || (navigator.connection && navigator.connection.saveData)) setPlaying(false); else play();
    if (toggle) toggle.addEventListener('click', () => reel.paused ? play() : (reel.pause(), setPlaying(false)));
  }

  /* Homepage occasions: relight the stage */
  const occ = $$('#occasions li'), stageImgs = $$('.stage img'), stage = $('.stage');
  if (occ.length) {
    const arm = () => stage && stage.classList.add('armed');
    if (stage && hasIO) {
      const stageObserver = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { arm(); stageObserver.disconnect(); } }, { rootMargin: '300px 0px' });
      stageObserver.observe(stage);
    } else arm();
    const light = i => {
      arm();
      occ.forEach((li, k) => {
        li.classList.toggle('on', k === i);
        li.querySelector('button').setAttribute('aria-expanded', String(k === i));
      });
      stageImgs.forEach((im, k) => im.classList.toggle('on', k === i));
    };
    // P2: a click expands one item and collapses another, which slides the list under a still pointer; ignore
    // hover-relighting until the pointer actually moves again, so the clicked item stays selected.
    let pointerSettled = true;
    addEventListener('pointermove', () => { pointerSettled = true; }, { passive: true });
    occ.forEach((li, i) => {
      const b = li.querySelector('button');
      b.addEventListener('click', () => { light(i); pointerSettled = false; });
      b.addEventListener('mouseenter', () => { if (pointerSettled && matchMedia('(hover: hover) and (min-width: 1001px)').matches) light(i); });
      b.addEventListener('focus', () => light(i));
    });
  }

  /* Homepage cue sheet: the cue at the centre of the screen goes */
  const cues = $$('.cue');
  if (cues.length) {
    const frameImgs = $$('.frame-in img'), fq = $('#frame-q'), ft = $('#frame-t');
    const go = i => {
      cues.forEach((c, k) => {
        c.classList.toggle('go', k === i);
        c.querySelector('.state').textContent = k === i ? 'Go' : (k < i ? 'Done' : 'Standby');
      });
      frameImgs.forEach((im, k) => im.classList.toggle('on', k === i));
      if (fq) { fq.textContent = 'Q' + (i + 1); ft.textContent = cues[i].querySelector('h3').textContent; }
    };
    if (hasIO) {
      const cueObserver = new IntersectionObserver(es => {
        es.forEach(e => { if (e.isIntersecting) go(Number(e.target.dataset.i)); });
      }, { rootMargin: '-45% 0px -45% 0px' });
      cues.forEach(c => cueObserver.observe(c));
    } else go(0);
  }

  /* Departures board flips in once */
  const board = $('#board');
  if (board && hasIO && !reduce) {
    $$('.board-row', board).forEach((r, i) => r.style.setProperty('--i', i));
    board.classList.add('armed');
    const boardObserver = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting || e.boundingClientRect.top < 0)) { board.classList.add('go'); boardObserver.disconnect(); }
    }, { threshold: 0.2 });
    boardObserver.observe(board);
  }

  /* Craft: lighting states */
  const rig = $('#rig');
  if (rig) {
    const stateButtons = $$('.rig-controls button');
    stateButtons.forEach(b => b.addEventListener('click', () => {
      rig.dataset.state = b.dataset.state;
      stateButtons.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    }));
  }

  /* Horizontal picture strips */
  $$('.strip-nav').forEach(navEl => {
    const strip = navEl.previousElementSibling;
    navEl.addEventListener('click', e => {
      const b = e.target.closest('[data-strip]'); if (!b) return;
      strip.scrollBy({ left: (b.dataset.strip === 'next' ? 1 : -1) * strip.clientWidth * 0.8, behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  /* Lightbox: pictures grouped by their container */
  const lb = $('#lightbox');
  if (lb) {
    const img = $('#lb-img'), cap = $('#lb-cap'), count = $('#lb-count');
    let group = [], idx = 0;
    const show = () => {
      const s = group[idx];
      img.src = s.dataset.lb; img.alt = s.querySelector('img').alt; cap.textContent = s.dataset.cap || '';
      count.textContent = group.length > 1 ? `${idx + 1} of ${group.length}` : '';
      $('#lb-prev').hidden = $('#lb-next').hidden = group.length < 2;
    };
    $$('[data-lb]').forEach(s => s.addEventListener('click', () => {
      const box = s.closest('[data-lb-group]');
      group = box ? $$('[data-lb]', box) : [s]; idx = group.indexOf(s);
      show(); lb.showModal();
    }));
    $('#lb-prev').addEventListener('click', () => { idx = (idx - 1 + group.length) % group.length; show(); });
    $('#lb-next').addEventListener('click', () => { idx = (idx + 1) % group.length; show(); });
    lb.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') $('#lb-next').click();
      if (e.key === 'ArrowLeft') $('#lb-prev').click();
    });
  }

  /* Work (UX-04): one search and one category filter drive both the featured stories and the archive.
     Search matches every word typed against project, client, place, year, entry type and category name. */
  const filterButtons = $$('.filters button[data-filter]');
  if (filterButtons.length) {
    const storiesEls = $$('.wstory'), groups = $$('.reg-group'), countEl = $('#filter-count'), empty = $('#stories-empty');
    const search = $('#archive-search'), archiveCount = $('#archive-count'), archiveEmpty = $('#archive-empty');
    const clearButtons = $$('[data-clear-filters]');
    const totalStories = storiesEls.length, totalEntries = $$('[data-archive-id]').length;
    // Normalise punctuation so "&" finds "and", "Salim-Sulaiman" finds "Salim\u2013Sulaiman" and "Dubai, 2018" finds "Dubai \u00b7 2018"
    const norm = t => ' ' + t.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ')
      .replace(/[\u2019'`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
    const STOP = new Set(['and', 'the', 'of', 'in', 'at', 'a', 'an', 'for']);
    const categoryName = kind => { const b = filterButtons.find(x => x.dataset.filter === kind); return b ? b.textContent.trim() : ''; };
    const haystack = new Map();
    // A story is found by its text, its media titles and captions, its picture descriptions and its category
    const storyText = el => [
      ...$$('.ws-text > :not(.btn):not(.testimonial-watch)', el).map(n => n.textContent),
      ...$$('[data-title]', el).map(n => n.dataset.title), ...$$('[data-cap]', el).map(n => n.dataset.cap),
      ...$$('img[alt]', el).map(n => n.alt), ...$$('.film-cap strong', el).map(n => n.textContent),
      categoryName(el.dataset.kind)].join(' ');
    storiesEls.forEach(el => haystack.set(el, norm(storyText(el))));
    groups.forEach(g => $$('li', g).forEach(li => haystack.set(li, norm(li.textContent + ' ' + categoryName(g.dataset.kind)))));
    const hint = $('#prefill-hint');
    if (hint) $$('.mx-event-link').forEach(b => b.setAttribute('aria-describedby', 'prefill-hint'));
    const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
    const para = (text, cls) => { const p = document.createElement('p'); p.textContent = text; if (cls) p.className = cls; return p; };
    const clearLink = () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'link'; b.textContent = 'Clear filters'; b.addEventListener('click', clearAll); return b; };
    let active = 'all';
    const render = () => {
      const raw = (search?.value || '').trim(), words = norm(raw).split(' ').filter(Boolean);
      const terms = words.some(t => !STOP.has(t)) ? words.filter(t => !STOP.has(t)) : words;
      const matches = el => terms.every(t => haystack.get(el).includes(t));
      filterButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === active)));
      let s = 0, r = 0;
      storiesEls.forEach(el => { const on = (active === 'all' || el.dataset.kind === active) && matches(el); el.hidden = !on; if (on) s++; });
      groups.forEach(g => {
        const categoryMatches = active === 'all' || g.dataset.kind === active;
        let visible = 0;
        $$('li', g).forEach(li => { const on = categoryMatches && matches(li); li.hidden = !on; if (on) visible++; });
        g.hidden = visible === 0;
        const count = $('[data-group-count]', g); if (count) count.textContent = String(visible);
        r += visible;
      });
      const filtered = active !== 'all' || terms.length > 0;
      const scope = [active !== 'all' ? categoryName(active) : '', raw ? '“' + raw + '”' : ''].filter(Boolean).join(' and ');
      if (countEl) countEl.textContent = filtered
        ? `Showing ${s} of ${plural(totalStories, 'featured story', 'featured stories')} and ${r} of ${plural(totalEntries, 'archive entry', 'archive entries')} for ${scope}.`
        : `${plural(totalStories, 'featured story', 'featured stories')} and ${plural(totalEntries, 'archive entry', 'archive entries')}.`;
      if (archiveCount) archiveCount.textContent = filtered
        ? `${r} of ${totalEntries} archive entries and programme series match ${scope}`
        : `${totalEntries} archive entries and programme series`;
      clearButtons.forEach(b => { if (b.id === 'archive-clear') b.disabled = !filtered; else b.hidden = !filtered; });
      if (empty) {
        empty.hidden = s > 0;
        if (s === 0) {
          empty.replaceChildren(para(`No featured story matches ${scope}.`));
          const next = para('');
          if (r > 0) { const a = document.createElement('a'); a.href = '#register'; a.className = 'link'; a.textContent = `See the ${plural(r, 'matching archive entry', 'matching archive entries')}`; next.append(a); }
          else { next.append('Try a client, destination or year, or '); next.append(clearLink()); next.append('.'); }
          empty.append(next);
        }
      }
      if (archiveEmpty) {
        archiveEmpty.hidden = r > 0;
        if (r === 0) {
          const next = para('Try a client, destination or year, or ');
          next.append(clearLink(), '. You can also tell us what you need and we will discuss relevant experience.');
          archiveEmpty.replaceChildren(para(`No archive entries match ${scope}.`), next);
        }
      }
    };
    const clearAll = () => { if (search) search.value = ''; active = 'all'; render(); (search || filterButtons[0]).focus(); };
    let typing;
    filterButtons.forEach(b => b.addEventListener('click', () => { active = b.dataset.filter; render(); }));
    search?.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(render, 150); });
    clearButtons.forEach(b => b.addEventListener('click', clearAll));
    render();
  }

  /* Talent: build your evening */
  const evList = $('#ev-list');
  let evText = '';
  if (evList) {
    const ACTS = {
      opener: { label: 'As guests arrive', options: {
        inspiring: ['Instrumental ensemble', 'Strings or piano trio, kept under conversation'],
        celebratory: ['Live band on arrival', 'Up-tempo covers as the room fills'],
        cultural: ['Classical or folk welcome', 'Shehnai, dhol or a regional ensemble'],
        fun: ['Roaming performers', 'Magicians, caricaturists or stilt walkers'] } },
      host: { label: 'Opening and host', options: {
        inspiring: ['Bilingual host and moderator', 'Scripted around leadership protocol'],
        celebratory: ['High-energy anchor', 'Keeps a big room moving'],
        cultural: ['Host with a storyteller’s voice', 'Hindi, English or Bengali'],
        fun: ['Host with comic timing', 'Audience games between segments'] } },
      speaker: { label: 'The conversation', options: {
        inspiring: ['Leadership or motivational keynote', 'Speakers like Gaur Gopal Das or Shiv Khera have appeared at our events'],
        celebratory: ['Sport or film personality in conversation', 'Like Harsha Bhogle or Kabir Bedi'],
        cultural: ['Storyteller, writer or mythologist', 'Like Devdutt Pattanaik or Javed Akhtar'],
        fun: ['Celebrity conversation with audience questions', 'Like Boman Irani'] } },
      awards: { label: 'Recognition', options: {
        inspiring: ['Awards with winner films', 'Citations scripted, walk-ups lit and cued'],
        celebratory: ['Awards with a live band sting', 'Short, loud, celebratory'],
        cultural: ['Felicitation with a cultural interlude', 'Shawls, mementos and a classical piece'],
        fun: ['Awards with a playful twist', 'Audience-voted categories'] } },
      reveal: { label: 'The reveal', options: {
        inspiring: ['Film, then reveal', 'Curtain-raiser film into the unveiling'],
        celebratory: ['Choreographed reveal', 'Dance troupe and pyro-free effects'],
        cultural: ['Ceremonial reveal', 'Lamp lighting with a classical score'],
        fun: ['Audience countdown reveal', 'The whole room triggers the moment'] } },
      headline: { label: 'Headline act', options: {
        inspiring: ['Headline singer', 'Voices like Shreya Ghoshal or Shaan have played our stages'],
        celebratory: ['Headline singer with full band', 'Like Sonu Nigam or Sunidhi Chauhan'],
        cultural: ['Sufi, ghazal or fusion set', 'Like Javed Ali or Salim–Sulaiman'],
        fun: ['Stand-up comedian, then live band', 'A clean set agreed in advance'] } },
      culture: { label: 'Local flavour', options: {
        inspiring: ['A performance from the destination', 'Folk ensemble or local artists'],
        celebratory: ['Destination-themed gala', 'Costume, décor and music of the place'],
        cultural: ['Heritage performance', 'Classical dance from the host country'],
        fun: ['Guest participation act', 'Learn a dance, then join it'] } },
      closer: { label: 'Close the night', options: {
        inspiring: ['DJ and dance floor', 'Starts with the headline act’s encore'],
        celebratory: ['Bollywood dance troupe into DJ', 'Pulls everyone onto the floor'],
        cultural: ['Folk ensemble and dinner', 'A warmer, slower close'],
        fun: ['DJ with request wall', 'Guests choose the playlist'] } }
    };
    const SHEETS = {
      conference: { title: 'A conference evening', slots: [['18:30', 'opener'], ['19:00', 'host'], ['19:15', 'speaker'], ['20:00', 'awards'], ['20:45', 'headline'], ['21:45', 'closer']] },
      celebration: { title: 'An anniversary or annual day', slots: [['18:30', 'opener'], ['19:00', 'host'], ['19:20', 'awards'], ['20:15', 'speaker'], ['20:45', 'headline'], ['22:00', 'closer']] },
      launch: { title: 'A launch night', slots: [['18:30', 'opener'], ['19:00', 'host'], ['19:15', 'reveal'], ['19:45', 'speaker'], ['20:30', 'headline'], ['21:30', 'closer']] },
      partner: { title: 'A partner meet abroad', slots: [['19:00', 'opener'], ['19:30', 'host'], ['19:45', 'awards'], ['20:30', 'culture'], ['21:00', 'headline'], ['22:00', 'closer']] }
    };
    const NOTES = {
      small: 'For under 150 guests, consider intimate formats; venue, audience and budget determine the final production.',
      mid: 'For 150 to 500 guests, check sightlines, stage capacity and sound coverage against your venue.',
      large: 'For more than 500 guests, consider audience visibility, distributed sound and a host suited to a large gathering.'
    };
    const moods = ['inspiring', 'celebratory', 'cultural', 'fun'];
    const moodName = { inspiring: 'Inspiring', celebratory: 'Celebratory', cultural: 'Cultural', fun: 'Light-hearted' };
    const val = n => $(`#ev-controls [name=${n}]:checked`).value;
    const render = () => {
      const occ = val('ev-occ'), size = val('ev-size'), mood = val('ev-mood');
      const sheet = SHEETS[occ];
      $('#ev-title').textContent = sheet.title;
      $('#ev-note').textContent = NOTES[size];
      evList.innerHTML = '';
      sheet.slots.forEach(([time, role], n) => {
        const act = ACTS[role];
        const li = document.createElement('li');
        const t = document.createElement('span'); t.className = 'ev-time'; t.textContent = time;
        const slot = document.createElement('span'); slot.className = 'ev-slot'; slot.textContent = act.label;
        const name = document.createElement('span'); name.className = 'ev-act';
        const eg = document.createElement('span'); eg.className = 'ev-eg';
        const sel = document.createElement('select'); sel.className = 'ev-swap';
        sel.setAttribute('aria-label', `Swap the ${act.label.toLowerCase()} act`);
        moods.forEach(m => { const o = document.createElement('option'); o.value = m; o.textContent = `${moodName[m]}: ${act.options[m][0]}`; sel.append(o); });
        sel.value = mood;
        const fill = () => { const [a, b] = act.options[sel.value]; name.textContent = a; eg.textContent = b; summarise(); };
        sel.addEventListener('change', fill);
        const box = document.createElement('div'); box.style.display = 'grid'; box.style.gap = '2px';
        box.append(slot, name, eg, sel);
        li.append(t, box); li.dataset.time = time; li.dataset.label = act.label;
        evList.append(li); fill();
      });
      summarise();
    };
    const summarise = () => {
      const lines = $$('li', evList).map(li => `${li.dataset.time}  ${li.dataset.label}: ${$('.ev-act', li).textContent}`);
      const sizeLabel = $('#ev-controls [name=ev-size]:checked + span').textContent;
      evText = `Running order sketch for ${$('#ev-title').textContent.toLowerCase()}, ${sizeLabel.toLowerCase()}, ${moodName[val('ev-mood')].toLowerCase()} mood:\n${lines.join('\n')}`;
    };
    $('#ev-controls').addEventListener('change', e => { if (e.target.name && e.target.name.startsWith('ev-')) render(); });
    render();
    $('#ev-send').addEventListener('click', () => {
      const ta = $('#brief-text'); if (!ta) return;
      ta.value = evText + (ta.value.trim() ? '\n\n' + ta.value.trim() : '');
      const chip = $('#brief [name=event][value="Entertainment or talent"]'); if (chip) chip.checked = true;
      $('#plan').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
      setTimeout(() => ta.focus({ preventScroll: true }), reduce ? 0 : 600);
    });
  }

  /* Any "plan this" button preselects the occasion in the brief */
  $$('[data-occasion]').forEach(b => b.addEventListener('click', () => {
    const chip = $(`#brief [name=event][value="${b.dataset.occasion}"]`); if (chip) chip.checked = true;
    const reference = b.dataset.reference;
    const brief = $('#brief-text');
    if (reference && brief && !brief.value.trim()) brief.value = 'I would like to discuss an event inspired by ' + reference + '.\nOur objective: ';
    $('#plan').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }));

  /* Planning studio (P2): an option changes the preview beside it. On narrow screens the preview sits below the
     list, so bring it into view after a choice when it is not already visible. */
  const studioPreview = $('.studio-preview');
  if (studioPreview) $$('[data-studio]').forEach(b => b.addEventListener('click', () => {
    const r = studioPreview.getBoundingClientRect();
    if (r.top > innerHeight - 120 || r.bottom < 80) setTimeout(() => studioPreview.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' }), 0);
  }));

  /* Floating call to action: hidden over the opening screen and the brief */
  const float = $('#float'), plan = $('#plan');
  const opener = $('.hero') || $('.page-hero');
  if (float && plan && opener) {
    float.hidden = false; float.classList.add('away');
    let openerVisible = true, planVisible = false;
    const syncFloat = () => float.classList.toggle('away', openerVisible || planVisible);
    if (hasIO) {
      const floatObserver = new IntersectionObserver(es => {
        es.forEach(e => { if (e.target === opener) openerVisible = e.isIntersecting; else planVisible = e.isIntersecting; });
        syncFloat();
      }, { threshold: 0.05 });
      floatObserver.observe(opener); floatObserver.observe(plan);
    }
  }

  /* Dialogs */
  const filmDlg = $('#film-dialog'), filmVideo = $('#film-video'), filmTitle = $('#film-title');
  $$('.film, [data-film]').forEach(b => b.addEventListener('click', () => {
    filmTitle.textContent = b.dataset.title;
    filmVideo.src = b.dataset.src;
    filmVideo.poster = b.dataset.poster || b.querySelector('img')?.getAttribute('src') || '';
    filmVideo.querySelectorAll('track').forEach(t => t.remove());
    if (b.dataset.captions) {
      const captions = document.createElement('track');
      captions.kind = 'captions'; captions.srclang = 'en'; captions.label = 'English';
      captions.src = b.dataset.captions; captions.default = true;
      filmVideo.append(captions); captions.track.mode = 'showing';
    }
    // P2: fit the player to the film's own shape (one archive film is 3:2), once its size is known
    filmVideo.style.aspectRatio = '';
    filmVideo.addEventListener('loadedmetadata', () => { if (filmVideo.videoWidth) filmVideo.style.aspectRatio = filmVideo.videoWidth + ' / ' + filmVideo.videoHeight; }, { once: true });
    filmDlg.showModal();
    if (reel) { reel.pause(); setPlaying(false); }
    filmVideo.play().catch(() => {});
  }));
  filmDlg.addEventListener('close', () => { filmVideo.pause(); filmVideo.removeAttribute('src'); filmVideo.querySelectorAll('track').forEach(t => t.remove()); filmVideo.load(); });
  const privacyDlg = $('#privacy-dialog');
  $$('[data-privacy]').forEach(b => b.addEventListener('click', () => privacyDlg.showModal()));
  $$('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
  $$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

  /* Brief: saves to the Matrix inbox; WhatsApp is the fallback */
  const form = $('#brief');
  if (form) {
    const status = $('#brief-status'), send = $('#brief-send');
    const campaign = {};
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
      const v = new URLSearchParams(location.search).get(k); if (v) campaign[k] = v.slice(0, 200);
    }
    let leadId = null;
    const say = (msg, state) => { status.textContent = msg; status.dataset.state = state || ''; };
    /* Form controls: the calendar, "This date is tentative" and "Not decided yet" write one readable value into the
       existing hidden `date` field, so the API and stored records keep the same shape. The states are exclusive:
       a confirmed date, a tentative date, or not decided (which disables the calendar and clears "tentative"). */
    const dateIn = $('#brief-date', form), tentative = $('#brief-date-tentative', form), undecided = $('#brief-date-undecided', form), dateOut = form.elements.date;
    const whenSet = dateIn && dateIn.closest('.when'), back = whenSet && $('.when-back', whenSet);
    if (dateIn && tentative && undecided && dateOut && whenSet) {
      const now = new Date(), pad = n => String(n).padStart(2, '0');
      dateIn.min = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const syncDate = () => {
        const off = undecided.checked, has = Boolean(dateIn.value);
        if (off || !has) tentative.checked = false;  // "tentative" only qualifies a chosen date
        dateIn.disabled = off; tentative.disabled = off || !has;
        if (back) back.hidden = !off;
        let state = 'empty', value = '';
        if (off) { state = 'undecided'; value = 'Not decided yet'; }
        else if (has) {
          const [y, m, d] = dateIn.value.split('-').map(Number);
          value = new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
          if (tentative.checked) { state = 'tentative'; value += ' (tentative)'; } else state = 'date';
        }
        dateOut.value = value; whenSet.dataset.state = state;
      };
      [dateIn, tentative, undecided].forEach(el => el.addEventListener('change', syncDate));
      dateIn.addEventListener('input', syncDate);
      if (back) back.addEventListener('click', () => { undecided.checked = false; syncDate(); dateIn.focus(); });
      syncDate();
    }
    const waText = v => encodeURIComponent(
      `Hello Matrix Events, I'd like to discuss an event.\n${Object.entries(v).filter(([k,val]) => val && !['consent','category'].includes(k)).map(([k,val]) => `${k}: ${val}`).join('\n')}`);
    form.addEventListener('input', () => { form.querySelectorAll('.invalid').forEach(x => x.classList.remove('invalid')); });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const missing = [];
      if (!form.querySelector('[name=event]:checked')) { missing.push('the occasion'); form.querySelector('.chips').classList.add('invalid'); }
      for (const [n, label] of [['brief', 'what the event must achieve'], ['name', 'your name'], ['company', 'your organisation'], ['email', 'your email']]) {
        const f = form.elements[n]; if (!f.value.trim() || (n === 'email' && !f.checkValidity())) { missing.push(label); f.parentElement.classList.add('invalid'); }
      }
      if (!form.elements.consent.checked) missing.push('your agreement to be contacted');
      if (missing.length) { say('To send your brief, add ' + missing.join(', ') + '.', 'error'); return; }
      const values = Object.fromEntries(new FormData(form));
      leadId = leadId || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
      send.disabled = true; say('Sending your brief…');
      try {
        const r = await fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: leadId, kind: 'event', values, consent: true, campaign, page: location.pathname }) });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || 'unreachable');
        say('Brief received. Your reference is ' + data.reference + '. For anything time-sensitive, call +91 62908 69179.', 'ok');
        send.textContent = 'Brief sent';
      } catch (err) {
        send.disabled = false;
        status.dataset.state = 'error';
        status.textContent = 'Your brief could not reach the Matrix inbox from here. Your details are still in the form. ';
        const a = document.createElement('a');
        a.href = 'https://wa.me/916290869179?text=' + waText(values); a.target = '_blank'; a.rel = 'noopener';
        a.textContent = 'Send the same brief on WhatsApp';
        status.append(a);
      }
    });
  }

  $$('[data-copy-site]').forEach(b => b.addEventListener('click', async () => {
    const status = $('.mx-share-status', b.closest('.mx-share'));
    try { await navigator.clipboard.writeText('https://matrix360events.com/'); status.textContent = 'Website link copied.'; }
    catch { status.textContent = 'Share this address: https://matrix360events.com/'; }
  }));
  const year = $('#year'); if (year) year.textContent = new Date().getFullYear();
}
