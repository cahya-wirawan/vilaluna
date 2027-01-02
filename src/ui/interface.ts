import { version } from '../../package.json';
import { CONFIG } from '../config.ts';
import type { StatsSample } from '../core/stats.ts';
import { byHand, hands } from '../core/hands.ts';
import { keyName, settings, type Action } from '../core/settings.ts';
import { el } from './dom.ts';
import { GiftCard } from './giftCard.ts';
import { GuidePanel } from './guidePanel.ts';
import { PictureFrame, PostcardSheet } from './postcard.ts';
import { SettingsPanel } from './settingsPanel.ts';

const LOADING = 'Finding a way down to the terraces.';

interface Clock { hour: number; held: boolean; name: string }

const clockText = (hour: number): string => {
  const minutes = Math.floor(hour * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

/** Things whose answer is worth a hint. */
const PROMISES: Record<string, string> = {
  ride: 'climb on', seed: 'catch the seed', soil: 'plant it here', moss: 'plant it in its moss', find: 'wake it', year: 'wake it', bud: 'lay a hand on it', 'year-turn': 'turn the year', own: 'hold to take it back',
  lantern: 'wake the lanterns', sail: 'call the wind', globe: 'let its seeds rise', stone: 'wake the stone', crystal: 'let it sing', root: 'let the roots sing', spring: 'pour light into the spring',
  'lamp-dark': 'wake it with your light', 'lamp-lit': 'trade your colour for its colour', handlamp: 'take the lamp flower',
  boat: 'step onto the leaf', ashore: 'step ashore', overboard: 'slip into the water', lily: 'wake it',
  parasol: 'take the leaf along', aboard: 'sail away', step: 'let it ring',
  spark: 'hold out your hand', leafseed: 'take it along', graft: 'set it on its stalk', bare: 'feel the stalk', shoot: 'feel the young leaf', rolled: 'feel the leaf',
  'sky-harp': 'pluck the string', 'sky-nest': 'hold out your hand', 'sky-pool': 'stir the stars', 'sky-sleepers': 'wake them softly', 'sky-seat': 'sit down here', 'sky-cups': 'tip the cup', 'sky-vent': 'ask for a deep breath',
  pipe: 'let the wind sing in it', 'pipe-awake': 'give it another note',
  planet: 'lay a hand on the planet', keepsake: 'pick it up',
  waterbell: 'let it ring', drifter: 'light it up', whale: 'lay a hand on it',
};

/** What fingers can do. The buttons on the screen say the rest themselves. */
const TOUCH: readonly (readonly [string, string])[] = [
  ['Left thumb', 'walk. Push further to walk faster'], ['Right thumb', 'look around'], ['Tap', 'touch what is there, catch a seed, plant it, throw it'], ['Keep a finger on it', 'some things take a hand that stays: a plant of your own folds back into its seed'],
  ['Hum', 'hold the button. Look up or down for higher and lower notes'], ['Sit', 'be still. In deep water the same button takes you under, and up again'], ['Leaf', 'once you have found one: it carries you through the air, and sets you down'], ['Sky', 'rain, and the time of day'], ['Photo', 'stops the time. Two fingers zoom, a tap hides the buttons'],
  ['Gamepad', 'works as well: sticks to walk and look, A hum, X touch, B sit'],
];

/** The welcome screen with its settings, the statistics, short notes and the fade. */
export class Interface {
  onEnter: () => void = () => {};
  /** The player would like to be shown around. */
  onGuide: () => void = () => {};
  /** The player would like to read in the journal. */
  onJournal: () => void = () => {};
  onHold: (on: boolean) => void = () => {};
  onTime: (hour: number) => void = () => {};
  readonly settings = new SettingsPanel();
  /** What the guide says, and how to steer the walk. */
  readonly guide = new GuidePanel();
  /** A seed for a friend: the tune, and the link. */
  readonly gift = new GiftCard();
  /** A view for a friend: the card with its link, and the picture that somebody else has sent. */
  readonly postcard = new PostcardSheet();
  readonly visit = new PictureFrame();
  /** What has become of the link that someone has followed. */
  private news = '';
  private readonly welcome = el('section', 'welcome open loading');
  private readonly stats = el('div', 'stats');
  private readonly veil = el('div', 'veil');
  private readonly notice = el('div', 'note');
  private noticeTimer = 0;
  /** What somebody is asked to do, and the key for it. It stays there until it is done, and makes room for other notes. */
  private wished = { text: '', key: '' };
  /** A soft light at the edge of the screen: what they look for is on that side. */
  private readonly edge = el('div', 'edge');
  /** A faint ring in the middle of the view: something is close enough to touch. */
  private readonly ring = el('div', 'reach', '<i></i><span></span>');
  private reaching = '';
  /** The first few times, the ring says which key to press. */
  private lessons = 5;
  /** What has been touched already, and needs no more words. */
  private readonly known = new Set<string>();
  private readonly root: HTMLElement;
  /** How long the guided walk takes. */
  minutes = 0;
  /** They have never been here. Then a few keys are enough to begin with. */
  newcomer = false;
  private clock: Clock = { hour: 0, held: false, name: '' };

  constructor(root: HTMLElement) {
    this.root = root;
    this.welcome.innerHTML = '<h1>Vilaluna</h1><p>' + LOADING + '</p><div class="progress"><i></i></div>';
    this.stats.hidden = true;
    this.notice.setAttribute('role', 'status');
    root.append(this.visit.element, this.veil, this.edge, this.ring, this.stats, this.notice, this.guide.element, this.gift.element, this.postcard.element, this.welcome, this.settings.element);
    this.settings.onClose = () => this.openSettings(false);
    hands.watch((touch) => { root.classList.toggle('fingers', touch); this.reaching = ''; if (this.welcome.querySelector('dl')) this.drawKeys(); });
    settings.watch((s) => { root.classList.toggle('mirrored', s.mirrored); root.classList.toggle('calm', s.reducedMotion); if (this.welcome.querySelector('dl')) this.drawKeys(); });
  }

  progress(share: number): void {
    const bar = this.welcome.querySelector<HTMLElement>('.progress i');
    if (bar) bar.style.width = `${Math.round(share * 100)}%`;
  }

  /** Says what has become of a link that a friend has sent, on the loading screen and on the welcome screen. Empty: nothing any more. */
  arrival(text: string): void {
    this.news = text;
    this.welcome.querySelector('.gift')?.remove();
    if (!text) return;
    const line = el('p', 'gift');
    line.textContent = text;
    this.welcome.querySelector('h1')?.after(line);
  }

  /** On a phone or a tablet nothing is loaded before somebody says so: it is a lot, and may cost them money. `sent`: what a friend has sent them. */
  async small(sent: string | null): Promise<void> {
    const { welcome } = this, before = welcome.innerHTML, go = el('button'), copy = el('button', 'quiet'), row = el('div', 'actions'), say = el('p');
    welcome.innerHTML = '<h1>Vilaluna</h1>';
    say.textContent = `${sent ? `A friend has sent you ${sent}. ` : 'A quiet canyon on a moon far from here. '}It takes about 65 MB to load, so a wireless network is best.${innerHeight > innerWidth ? ' Held sideways, your screen shows the most of it.' : ''}`;
    for (const b of [go, copy]) b.type = 'button';
    go.textContent = 'Load the canyon';
    copy.textContent = 'Copy the link for later';
    copy.addEventListener('click', () => void navigator.clipboard?.writeText(location.href).then(() => { copy.textContent = 'Copied'; }, () => {}));
    row.append(go, copy);
    welcome.append(say, row);
    await new Promise<void>((done) => go.addEventListener('click', () => done(), { once: true }));
    welcome.innerHTML = before;
    this.arrival(this.news);
  }

  /** The graphics have gone, and only a fresh start brings them back. */
  lost(): void {
    this.settings.close();
    this.welcome.innerHTML = '<h1>Vilaluna</h1><p>This device has taken the graphics away, perhaps for another app. Everything that you have planted and found is kept.</p><div class="actions"><button type="button" class="enter">Load the canyon again</button></div>';
    this.welcome.querySelector('.enter')!.addEventListener('click', () => location.reload());
    this.welcome.classList.remove('loading', 'aside');
    this.welcome.classList.add('open');
  }

  /** A phone could not build the canyon, mostly because its memory was full. `why`: what the browser said about it. `lighter`: the next try has a lighter picture. */
  tooMuch(why: string, lighter: boolean): void {
    this.problem(`The canyon needed more memory than this device could spare just now. Close other tabs, above all any other one with Vilaluna, and a few apps. Then load it again.${lighter ? ' It will come with a lighter picture that needs less.' : ''}`);
    const small = el('p', 'about'), row = el('div', 'actions'), again = el('button', 'enter');
    small.textContent = why;
    again.type = 'button';
    again.textContent = 'Load the canyon again';
    again.addEventListener('click', () => location.reload());
    row.append(again);
    this.welcome.append(row, small);
    this.welcome.classList.remove('loading');
  }

  /** The same forest is open in another tab now. This one can only look on. */
  elsewhere(): void {
    this.settings.close();
    this.welcome.innerHTML = '<h1>Vilaluna</h1><p>Your forest is open in another tab now. Whatever you plant and find is kept there.</p><div class="actions"><button type="button" class="enter">Go on here instead</button></div>';
    this.welcome.querySelector('.enter')!.addEventListener('click', () => location.reload());
    this.welcome.classList.remove('loading', 'aside');
    this.welcome.classList.add('open');
  }

  /** Shown before the first entry, and again whenever the player frees the mouse. */
  showWelcome(returning: boolean): void {
    this.welcome.innerHTML = `
      <h1>Vilaluna</h1>
      <p>${returning ? 'The canyon will wait for you.' : 'A quiet canyon on a moon far from here. There is nothing to win and nowhere you need to be.'}</p>
      <div class="actions"><button type="button" class="enter">${returning ? 'Return' : 'Enter'}</button><button type="button" class="quiet tour">Show me around</button><button type="button" class="quiet book">Journal</button><button type="button" class="quiet options">Settings</button></div>
      <p class="about">${!returning && this.newcomer ? `Enter, and a small light will meet you. It shows you the first steps, and you can leave it at any time.<br>` : ''}Show me around: a guided walk of about ${this.minutes} minutes to every place, with everything one can do there. Your own forest stays as it is.</p>
      <div class="time">
        <label>Time of day <input type="range" min="0" max="23.95" step="0.05"><output></output></label>
        <label><input type="checkbox"> Hold this time</label>
      </div>
      <dl></dl>
      <p class="source">Vilaluna is open source. <a href="${CONFIG.repository}" target="_blank" rel="noopener">See the code on GitHub</a> <span>Version ${version}</span></p>`;
    this.arrival(this.news);
    this.few = !returning && this.newcomer;
    this.drawKeys();
    this.welcome.classList.remove('loading');
    this.welcome.classList.add('open');
    const [time, box] = this.welcome.querySelectorAll<HTMLInputElement>('.time input');
    time.addEventListener('input', () => { this.onTime(Number(time.value)); this.showTime(this.clock); });
    box.addEventListener('change', () => this.onHold(box.checked));
    this.showTime(this.clock);
    const enter = this.welcome.querySelector<HTMLButtonElement>('.enter')!;
    enter.addEventListener('click', () => this.onEnter());
    this.welcome.querySelector('.tour')!.addEventListener('click', () => this.onGuide());
    this.welcome.querySelector('.options')!.addEventListener('click', () => this.openSettings(true));
    this.welcome.querySelector('.book')!.addEventListener('click', () => this.onJournal());
    enter.focus({ preventScroll: true });
  }

  /** Only those keys that one needs to begin with. */
  private few = false;

  /** What each key does, with the keys the player has chosen. */
  private drawKeys(): void {
    const keys = (a: Action) => settings.values.keys[a].map(keyName).join(' or ') || 'no key', first = (a: Action) => (settings.values.keys[a][0] ? keyName(settings.values.keys[a][0]) : '?');
    if (hands.touch) return this.list(this.few ? TOUCH.filter(([key]) => ['Left thumb', 'Right thumb', 'Tap', 'Hum', 'Sit'].includes(key)).map(([key, what]) => [key, what.split(/[.,]/)[0]]) : TOUCH);
    if (this.few) return this.list([[`${first('forward')} ${first('left')} ${first('back')} ${first('right')}`, 'walk'], ['Mouse', 'look'], [first('sit'), 'sit and be still'], [first('hum'), 'hold to hum'], [first('touch'), 'touch'], ['Esc', 'shows all the other keys']]);
    const rows: [string, string][] = [
      [`${first('forward')} ${first('left')} ${first('back')} ${first('right')}`, 'walk'], ['Mouse', 'look'], [keys('brisk'), 'walk faster'], [keys('sit'), 'sit and be still. In deep water: slip under, and rise again'], ['Under water', 'swim where you look'], [settings.values.keys.hum.length ? `${keys('hum')} or right click` : 'Right click', 'hold to hum. Look up or down for higher and lower notes'], [settings.values.keys.touch.length ? `${keys('touch')} or left click` : 'Left click', 'touch what is close, catch, plant or throw a seed, climb on, get off'], [keys('photo'), 'photo mode'], [keys('journal'), 'field journal, and in photo mode: keep the picture there'],
      [keys('glide'), 'a leaf that carries you, once you have found one: open it, or set down'], [keys('lamp'), 'a lamp flower of your own, once you have found one'], [keys('give'), 'beside a plant of your own: give a seed of it to a friend'], [keys('hold'), 'hold this time'], [`${first('timeBack')} ${first('timeAhead')}`, 'turn time back, ahead'], [keys('rain'), 'start or stop rain'], [keys('stats'), 'statistics'], ['Esc', 'free the mouse'],
      ['Gamepad', 'sticks to walk and look, A hum, X touch, B sit, Y photo, View for the journal, right shoulder for the lamp flower, a press on the right stick for the leaf, direction pad for time, and down for a gift'],
    ];
    this.list(rows);
  }

  private list(rows: readonly (readonly [string, string])[]): void {
    this.welcome.querySelector('dl')!.replaceChildren(...rows.map(([key, what]) => { const row = el('div'), dt = el('dt'), dd = el('dd'); dt.textContent = key; dd.textContent = what; row.append(dt, dd); return row; }));
  }

  private openSettings(on: boolean): void {
    this.welcome.classList.toggle('aside', on);
    if (on) return this.settings.open();
    this.settings.close();
    this.welcome.querySelector<HTMLElement>('.options')?.focus({ preventScroll: true });
  }

  /** Something lies over the welcome screen, and takes the keys. */
  covered(on: boolean): void {
    this.welcome.inert = this.settings.element.inert = on;
    if (!on) this.welcome.querySelector<HTMLElement>('.book')?.focus({ preventScroll: true });
  }

  /** A picture has found its page. It shows for a moment, like a print that is put on the table. */
  kept(title: string, url: string): void {
    const card = el('figure', 'kept-card'), picture = el('img'), words = el('figcaption');
    picture.src = url;
    picture.alt = '';
    words.textContent = title;
    const small = el('small');
    small.textContent = 'In the journal';
    words.append(small);
    card.setAttribute('role', 'status');
    card.append(picture, words);
    this.root.querySelector('.kept-card')?.remove();
    this.root.append(card);
    setTimeout(() => card.classList.add('gone'), 3600);
    setTimeout(() => card.remove(), 4600);
  }

  /** The print is in the way. */
  clearKept(): void {
    this.root.querySelector('.kept-card')?.remove();
  }

  hideWelcome(): void {
    this.settings.close();
    this.welcome.classList.remove('open', 'aside');
    (document.activeElement as HTMLElement | null)?.blur();
  }

  /** Keeps the time controls of the welcome screen up to date. */
  showTime(clock: Clock): void {
    this.clock = clock;
    const [time, box] = this.welcome.querySelectorAll<HTMLInputElement>('.time input');
    if (!time || !this.welcome.classList.contains('open')) return;
    time.value = String(clock.hour);
    time.setAttribute('aria-valuetext', `${clockText(clock.hour)}, ${clock.name}`);
    box.checked = clock.held;
    this.welcome.querySelector('output')!.textContent = clockText(clock.hour);
  }

  /** Nobody speaks in a dream. */
  private hushed = false;
  hush(on: boolean): void {
    this.hushed = on;
    if (on) this.quiet();
  }

  /** A short line at the bottom of the screen that fades by itself. `anyway`: also in a dream. */
  note(text: string, seconds = 2.6, anyway = false): void {
    if (this.hushed && !anyway) return;
    this.notice.textContent = text;
    this.notice.classList.remove('wish');
    this.notice.classList.add('on');
    clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => this.quiet(), seconds * 1000);
  }

  /** The note is over. What is still wished for comes back once it has faded. */
  private quiet(): void {
    this.notice.classList.remove('on');
    clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => { this.noticeTimer = 0; this.showWish(); }, 700);
  }

  /** Asks for something, until told otherwise. Runs in every frame. `side`: where to look for it. */
  wish(text = '', key = '', side: 'left' | 'right' | null = null): void {
    const { wished } = this;
    this.edge.classList.toggle('on', side !== null);
    if (side) this.edge.dataset.side = side;
    if (text === wished.text && key === wished.key) return;
    this.wished = { text, key };
    if (!this.noticeTimer) this.showWish();
  }

  private showWish(): void {
    const { text, key } = this.wished, { notice } = this;
    notice.classList.toggle('on', text !== '' && !this.hushed);
    if (!text) return; // the old words fade away
    notice.classList.add('wish');
    notice.replaceChildren(text);
    if (!key) return;
    const cap = el('kbd');
    cap.textContent = key;
    notice.append(' ', cap);
  }

  /** `kind`: what a hand could touch now, or null. `why`: the reason if nothing would come of it. */
  reach(kind: string | null, why = ''): void {
    const now = kind ? `${kind} ${why}` : '';
    if (now === this.reaching) return;
    this.reaching = now;
    this.ring.classList.toggle('on', kind !== null);
    this.ring.classList.toggle('poor', why !== '');
    this.ring.classList.toggle('offer', kind === 'ride');
    if (kind) this.ring.lastElementChild!.textContent = why || this.lesson(kind);
  }

  /** The key, and for special things also what they do, until they have been touched once. */
  private lesson(kind: string): string {
    const what = this.known.has(kind) && kind !== 'ride' ? undefined : PROMISES[kind], [key] = settings.values.keys.touch, [give] = settings.values.keys.give;
    const line = [what || this.lessons > 0 ? byHand(kind === 'own' ? 'Keep your finger on it' : what ? 'Tap to' : 'Tap', key ? `${keyName(key)} or click` : 'Click') : '', kind === 'own' && what ? byHand('to take it back', what) : what ?? ''].filter(Boolean).join(byHand(' ', '  '));
    return kind === 'own' && (give || hands.touch) && !this.known.has('give') ? `${line && `${line}\n`}${byHand('Give sends a seed of it to a friend', `${give ? keyName(give) : ''}  give a seed of it to a friend`)}` : line;
  }

  /** Something was touched. */
  touched(kind: string): void {
    this.lessons--;
    this.known.add(kind);
    if (kind === 'back') this.known.add('own');
    this.ring.lastElementChild!.textContent = kind === this.reaching.split(' ')[0] ? this.lesson(kind) : '';
    this.ring.classList.remove('pulse');
    void this.ring.offsetWidth; // start the animation again
    this.ring.classList.add('pulse');
  }

  /** While someone sits still, everything but the canyon fades away. */
  still(on: boolean, words: string | null = 'Be still. Walk to stand up again'): void {
    this.root.classList.toggle('still', on);
    if (on && words) this.note(words);
    else this.quiet();
  }

  /** Statistics would spoil a picture. */
  photo(on: boolean): void {
    this.root.classList.toggle('photographing', on);
  }

  /** The browser's graphics are slow to answer. If they are stuck, Safari cannot draw any text either, so the tab's title says it too. */
  waiting(on = true): void {
    document.title = on ? 'Graphics not answering: restart the browser?' : 'Vilaluna';
    const line = this.welcome.querySelector('p:not(.gift)');
    if (on && line) line.textContent = 'The graphics of this browser are slow to answer. If nothing happens for a minute, quit the browser completely and open it again.';
    else if (line) line.textContent = LOADING;
  }

  problem(message: string): void {
    document.title = 'Vilaluna could not start';
    this.welcome.innerHTML = '<h1>Vilaluna</h1><p class="problem"></p>';
    this.welcome.querySelector('p')!.textContent = message;
    this.welcome.classList.add('open', 'loading');
  }

  /** Cuts to dark, then clears slowly. */
  blink(): void {
    this.veil.classList.add('on');
    requestAnimationFrame(() => requestAnimationFrame(() => this.veil.classList.remove('on')));
  }

  /** Fades to dark, and stays dark until told otherwise. */
  dim(on: boolean): void {
    this.veil.classList.toggle('slow', on);
    this.veil.classList.toggle('on', on);
  }

  /** The guide is walking: notes make room for what it says. */
  guided(on: boolean): void {
    this.root.classList.toggle('guided', on);
    this.guide.show(on);
  }

  /** Remembers which hints the player has had already. Returns how to go back to that. */
  keepLessons(): () => void {
    const { lessons } = this, known = [...this.known];
    this.lessons = 5;
    this.known.clear();
    return () => { this.lessons = lessons; this.known.clear(); for (const k of known) this.known.add(k); this.quiet(); };
  }

  /** A slider on the screen, by its label. */
  slider(label: string): HTMLInputElement | null {
    this.root.querySelector<HTMLElement>('.photo:not([hidden], .open) .more')?.click(); // folded away on a small screen
    for (const row of this.root.querySelectorAll('.slider')) if (row.querySelector('span')?.textContent === label && row.getClientRects().length) return row.querySelector('input');
    return null;
  }

  get showsStats(): boolean {
    return !this.stats.hidden;
  }

  toggleStats(show = this.stats.hidden): void {
    this.stats.hidden = !show;
  }

  updateStats(s: StatsSample, info: { backend: string; quality: string; width: number; height: number; scale: number; time: Clock }): void {
    if (this.stats.hidden) return;
    this.stats.innerHTML = [
      `<b>${s.fps.toFixed(0)}</b> FPS   slowest 1%: ${s.low.toFixed(0)}`,
      `GPU ${s.gpuMs === null ? 'not available' : `${s.gpuMs.toFixed(1)} ms`}   CPU ${s.cpuMs.toFixed(1)} ms`,
      `${s.drawCalls} draw calls   ${(s.triangles / 1e6).toFixed(2)} M triangles`,
      `${info.width} x ${info.height} (${Math.round(info.scale * 100)}%)   ${info.quality}   ${info.backend}`,
      `${clockText(info.time.hour)} ${info.time.name}${info.time.held ? ', held' : ''}`,
    ].join('\n');
  }
}
