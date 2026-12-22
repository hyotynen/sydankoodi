/**
 * Sydänkoodi - barcode scanner + nutrition/heart-health evaluation.
 * Data source: Open Food Facts (https://world.openfoodfacts.org).
 */

const $ = (id) => document.getElementById(id);

const els = {
  video: $('video'),
  overlay: $('overlay'),
  viewport: $('viewport'),
  viewportIdle: $('viewportIdle'),
  scanBtn: $('scanBtn'),
  scanBtnLabel: $('scanBtnLabel'),
  scanStatus: $('scanStatus'),
  manualInput: $('manualInput'),
  manualBtn: $('manualBtn'),
  sampleChips: $('sampleChips'),
  emptyState: $('emptyState'),
  loadingState: $('loadingState'),
  loadingText: $('loadingText'),
  productCard: $('productCard'),
  productImage: $('productImage'),
  productImageFallback: $('productImageFallback'),
  productBrand: $('productBrand'),
  productName: $('productName'),
  productCode: $('productCode'),
  productTags: $('productTags'),
  scoreRing: $('scoreRing'),
  scoreValue: $('scoreValue'),
  verdictBadge: $('verdictBadge'),
  verdictTitle: $('verdictTitle'),
  verdictText: $('verdictText'),
  saltVal: $('saltVal'),
  saltBar: $('saltBar'),
  saltHint: $('saltHint'),
  sugarVal: $('sugarVal'),
  sugarBar: $('sugarBar'),
  sugarHint: $('sugarHint'),
  satVal: $('satVal'),
  satBar: $('satBar'),
  satHint: $('satHint'),
  softVal: $('softVal'),
  softBar: $('softBar'),
  softHint: $('softHint'),
  fiberVal: $('fiberVal'),
  fiberBar: $('fiberBar'),
  fiberHint: $('fiberHint'),
  heartList: $('heartList'),
  nutrientList: $('nutrientList'),
  recommendationText: $('recommendationText'),
  alternativesList: $('alternativesList'),
  altStatus: $('altStatus'),
  installBtn: $('installBtn'),
  themeToggle: $('themeToggle'),
};

const APP_VERSION = '0.1.3';

const state = {
  stream: null,
  scanning: false,
  detector: null,
  zxingReader: null,
  zxingActive: false,
  rafId: null,
  lastCode: null,
  lastScanAt: 0,
  pendingCode: null,
  pendingCount: 0,
  pendingAt: 0,
  busy: false,
  deferredPrompt: null,
  installAvailable: false,
};

const RING_C = 2 * Math.PI * 52; // 326.725...

// ---------- Utilities ----------
function setStatus(msg, kind) {
  els.scanStatus.textContent = msg;
  els.scanStatus.className = 'status' + (kind ? ' ' + kind : '');
}

function normalizeBarcode(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 14) return null;
  return digits;
}

// Validate the GTIN check digit (EAN-8/12/13/14). This rejects most misreads.
function isValidGtin(digits) {
  if (!digits) return false;
  const len = digits.length;
  if (len !== 8 && len !== 12 && len !== 13 && len !== 14) return false;
  let sum = 0;
  for (let i = 0; i < len - 1; i++) {
    const d = digits.charCodeAt(len - 2 - i) - 48;
    if (d < 0 || d > 9) return false;
    sum += d * (i % 2 === 0 ? 3 : 1);
  }
  const check = (10 - (sum % 10)) % 10;
  return check === (digits.charCodeAt(len - 1) - 48);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmt(n, digits = 1) {
  if (n === null || n === undefined || Number.isNaN(n)) return '–';
  const v = Number(n);
  if (Number.isNaN(v)) return '–';
  return v.toLocaleString('fi-FI', { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }

function pickName(product) {
  const p = product || {};
  return p.product_name_fi || p.product_name || p.product_name_en || p.generic_name_fi || p.generic_name || 'Tuntematon tuote';
}

function pickBrand(product) {
  const b = (product && product.brands) || '';
  return b.split(',')[0].trim();
}

// ---------- Nutrient extraction (per 100g) ----------
function getNutrients(p) {
  const n = (p && p.nutriments) || {};
  // Open Food Facts: salt is in grams, sodium in grams; sugars/fat in grams.
  let salt = num(n.salt_100g);
  if (salt === null) {
    const sodium = num(n.sodium_100g);
    if (sodium !== null) salt = sodium * 2.5;
  }
  // sanity bounds
  if (salt !== null && (salt < 0 || salt > 25)) salt = null;

  let sugars = num(n.sugars_100g);
  if (sugars !== null && (sugars < 0 || sugars > 100)) sugars = null;

  let carbs = num(n.carbohydrates_100g);
  if (carbs !== null && (carbs < 0 || carbs > 100)) carbs = null;

  let sat = num(n['saturated-fat_100g']);
  if (sat === null) sat = num(n.saturated_fat_100g);
  if (sat !== null && (sat < 0 || sat > 100)) sat = null;

  let fiber = num(n.fiber_100g);
  if (fiber !== null && (fiber < 0 || fiber > 60)) fiber = null;

  let protein = num(n.proteins_100g);
  if (protein !== null && (protein < 0 || protein > 100)) protein = null;

  let fat = num(n.fat_100g);
  if (fat !== null && (fat < 0 || fat > 100)) fat = null;

  let mono = num(n['monounsaturated-fat_100g']);
  if (mono === null) mono = num(n.monounsaturated_fat_100g);
  if (mono !== null && (mono < 0 || mono > 100)) mono = null;

  let poly = num(n['polyunsaturated-fat_100g']);
  if (poly === null) poly = num(n.polyunsaturated_fat_100g);
  if (poly !== null && (poly < 0 || poly > 100)) poly = null;
  if (mono !== null && poly !== null && fat !== null && mono + poly > fat + 0.5) {
    mono = null;
    poly = null;
  }

  // energy: prefer kcal
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === null) {
    const kj = num(n.energy_100g);
    if (kj !== null && (n.energy_100g_unit === 'kJ' || kj > 200)) kcal = kj / 4.184;
  }
  if (kcal !== null && (kcal < 0 || kcal > 950)) kcal = null;

  return { salt, sugars, carbs, sat, fiber, protein, fat, mono, poly, kcal };
}

// Soft (unsaturated) vs hard (saturated) fat. Open Food Facts gives MUFA/PUFA
// for many products; otherwise estimate soft fat as total minus saturated.
function getFatProfile(n) {
  let soft = null;
  if (n.mono !== null || n.poly !== null) {
    soft = (n.mono || 0) + (n.poly || 0);
    if (n.fat !== null) soft = Math.min(soft, n.fat);
    // Some products carry 0 for MUFA/PUFA even though fat exceeds saturated fat;
    // fall back to the total-minus-saturated estimate in that case.
    if (soft === 0 && n.fat !== null && n.sat !== null && n.fat - n.sat > 0.5) {
      soft = n.fat - n.sat;
    }
  } else if (n.fat !== null && n.sat !== null) {
    soft = Math.max(0, n.fat - n.sat);
  }
  const total = (n.fat !== null && n.fat > 0)
    ? n.fat
    : ((soft !== null && n.sat !== null) ? soft + n.sat : null);
  const softShare = (soft !== null && total && total > 0) ? clamp(soft / total, 0, 1) : null;
  const ratio = (soft !== null && n.sat !== null && n.sat > 0) ? soft / n.sat : null;
  return { soft, softShare, ratio };
}

// ---------- Health evaluation (heart / cholesterol oriented) ----------
// Thresholds per 100g inspired by common Finnish/Nordic front-of-pack guidance.
const TH = {
  salt:  { low: 0.3, high: 1.5 },   // g
  sugar: { low: 5,   high: 22.5 },  // g (upper aligned to common "high" cut-off)
  sat:   { low: 1.5, high: 5 },     // g
  fiber: { good: 6,   ok: 3 },      // g
};

function levelFor(value, th, opts) {
  // opts.inverted: higher is better (fiber)
  if (value === null) return 'unknown';
  if (opts && opts.inverted) {
    if (value >= th.good) return 'good';
    if (value >= th.ok) return 'ok';
    return 'bad';
  }
  if (value <= th.low) return 'good';
  if (value <= th.high) return 'ok';
  return 'bad';
}

function scorePenalty(value, low, high, maxPenalty) {
  if (value === null) return 0; // missing -> handled separately
  if (value <= low) return 0;
  if (value >= high) return maxPenalty;
  const t = (value - low) / (high - low);
  return t * maxPenalty;
}

function computeAssessment(product) {
  const n = getNutrients(product);
  const levels = {
    salt: levelFor(n.salt, TH.salt),
    sugar: levelFor(n.sugars, TH.sugar),
    sat: levelFor(n.sat, TH.sat),
    fiber: levelFor(n.fiber, TH.fiber, { inverted: true }),
  };

  // Score: start at 100, subtract penalties for negatives, add small fiber bonus.
  let score = 100;
  score -= scorePenalty(n.salt, TH.salt.low, TH.salt.high, 30);
  score -= scorePenalty(n.sugars, TH.sugar.low, TH.sugar.high, 25);
  score -= scorePenalty(n.sat, TH.sat.low, TH.sat.high, 30);
  // fiber bonus
  if (n.fiber !== null) {
    if (n.fiber >= TH.fiber.good) score += 8;
    else if (n.fiber >= TH.fiber.ok) score += 4;
  }
  // mild extra penalty for very salty+saturated combo
  if (n.salt !== null && n.sat !== null && n.salt > 1.2 && n.sat > 4) score -= 5;

  // Fat quality: soft (unsaturated) fat is favourable, hard-dominated fat is not.
  const fatProfile = getFatProfile(n);
  if (fatProfile.softShare !== null && n.fat !== null && n.fat >= 2) {
    if (fatProfile.softShare >= 0.6) {
      score += Math.min(6, 2 + ((fatProfile.softShare - 0.6) / 0.4) * 4);
    } else if (fatProfile.softShare < 0.35) {
      score -= Math.min(8, ((0.35 - fatProfile.softShare) / 0.35) * 8);
    }
  }

  // missing data penalty (don't over-reward unknown products)
  const missing = ['salt','sugars','sat'].filter(k => n[k] === null).length;
  if (missing > 0) score -= missing * 4;

  score = clamp(Math.round(score), 0, 100);

  let grade, label, tone;
  if (score >= 75) { grade = 'good'; label = 'Hyvä valinta'; tone = 'good'; }
  else if (score >= 55) { grade = 'ok'; label = 'Kohtuullinen'; tone = 'ok'; }
  else if (score >= 35) { grade = 'warn'; label = 'Silloin tällöin'; tone = 'warn'; }
  else { grade = 'bad'; label = 'Suosi harvemmin'; tone = 'bad'; }

  const heart = buildHeartAdvice(n, levels);
  const nutrients = buildNutrientBullets(n, levels);
  const recommendation = buildRecommendation(n, levels, grade, pickName(product));

  return { n, levels, score, grade, label, tone, heart, nutrients, recommendation, missing, fatProfile };
}

function buildHeartAdvice(n, levels) {
  const items = [];
  // Salt
  if (n.salt === null) items.push({ t: 'Suolaa ei ilmoitettu – vaikea arvioida verenpainevaikutusta.', c: 'warn' });
  else if (levels.salt === 'good') items.push({ t: `Suolaa vähän (${fmt(n.salt)} g/100 g). Tukee normaalia verenpainetta.`, c: 'good' });
  else if (levels.salt === 'ok') items.push({ t: `Suolaa kohtalaisesti (${fmt(n.salt)} g/100 g). Tarkkaile päivän kokonaismäärää.`, c: 'warn' });
  else items.push({ t: `Paljon suolaa (${fmt(n.salt)} g/100 g). Voi kohottaa verenpainetta ja kuormittaa sydäntä.`, c: 'bad' });

  // Saturated fat
  if (n.sat === null) items.push({ t: 'Tyydyttynyttä rasvaa ei ilmoitettu – kolesterolivaikutus epäselvä.', c: 'warn' });
  else if (levels.sat === 'good') items.push({ t: `Tyydyttynyttä rasvaa vähän (${fmt(n.sat)} g/100 g). Suotuisa LDL-kolesterolin kannalta.`, c: 'good' });
  else if (levels.sat === 'ok') items.push({ t: `Tyydyttynyttä rasvaa kohtalaisesti (${fmt(n.sat)} g/100 g). Suosi useammin pehmeitä rasvoja.`, c: 'warn' });
  else items.push({ t: `Paljon tyydyttynyttä rasvaa (${fmt(n.sat)} g/100 g). Voi nostaa LDL-kolesterolia.`, c: 'bad' });

  // Fat quality: share of soft (unsaturated) fat
  const fp = getFatProfile(n);
  if (fp.softShare !== null && n.fat !== null && n.fat >= 3) {
    const pct = Math.round(fp.softShare * 100);
    if (pct >= 60) {
      items.push({ t: `Rasvasta ${pct} % on pehmeää (tyydyttymätöntä). Rasvan laatu on sydämen kannalta hyvä.`, c: 'good' });
    } else if (pct >= 35) {
      items.push({ t: `Rasvasta ${pct} % on pehmeää. Suosi nykyistä enemmän tyydyttymättömiä rasvoja.`, c: 'warn' });
    } else {
      items.push({ t: `Vain ${pct} % rasvasta on pehmeää – valtaosa on kovaa rasvaa. Vaihda pehmeämpiin rasvoihin.`, c: 'bad' });
    }
  }

  // Fiber
  if (n.fiber !== null) {
    if (levels.fiber === 'good') items.push({ t: `Kuitua runsaasti (${fmt(n.fiber)} g/100 g). Kuidulla on kolesterolia alentava vaikutus.`, c: 'good' });
    else if (levels.fiber === 'ok') items.push({ t: `Kuitua jonkin verran (${fmt(n.fiber)} g/100 g). Enemmän kuitua tukisi sydänterveyttä.`, c: 'warn' });
    else items.push({ t: `Kuitua vähän (${fmt(n.fiber)} g/100 g). Valitse kuituisempi vaihtoehto, kun mahdollista.`, c: 'warn' });
  }

  // Sugar (indirect heart/metabolic)
  if (n.sugars !== null && levels.sugar === 'bad') {
    items.push({ t: `Sokeria paljon (${fmt(n.sugars)} g/100 g). Runsas sokeri voi heikentää sydänterveyttä epäsuorasti.`, c: 'bad' });
  } else if (n.sugars !== null && levels.sugar === 'good') {
    items.push({ t: `Sokeria vähän (${fmt(n.sugars)} g/100 g).`, c: 'good' });
  }

  return items.slice(0, 5);
}

function buildNutrientBullets(n, levels) {
  const items = [];
  const fp = getFatProfile(n);
  items.push({ t: `Energia: ${n.kcal !== null ? fmt(n.kcal, 0) + ' kcal / 100 g' : 'ei tiedossa'}`, c: '' });
  const fatDetail = [
    `tyydyttynyt ${n.sat !== null ? fmt(n.sat) + ' g' : '–'}`,
    `pehmeä ${fp.soft !== null ? fmt(fp.soft) + ' g' : '–'}`,
  ].join(' · ');
  items.push({ t: `Rasva yhteensä: ${n.fat !== null ? fmt(n.fat) + ' g' : '–'} (${fatDetail})`, c: levels.sat === 'bad' ? 'bad' : (levels.sat === 'ok' ? 'warn' : 'good') });
  if (fp.ratio !== null) {
    const fpColor = fp.softShare >= 0.6 ? 'good' : (fp.softShare >= 0.35 ? 'warn' : 'bad');
    items.push({ t: `Pehmeän ja kovan rasvan suhde: ${fmt(fp.ratio)} : 1`, c: fpColor });
  }
  items.push({ t: `Hiilihydraatit: ${n.carbs !== null ? fmt(n.carbs) + ' g' : '–'}, joista sokereita ${n.sugars !== null ? fmt(n.sugars) + ' g' : '–'}`, c: levels.sugar === 'bad' ? 'bad' : (levels.sugar === 'ok' ? 'warn' : 'good') });
  items.push({ t: `Suola: ${n.salt !== null ? fmt(n.salt, 2) + ' g' : '–'}`, c: levels.salt === 'bad' ? 'bad' : (levels.salt === 'ok' ? 'warn' : 'good') });
  items.push({ t: `Kuitu: ${n.fiber !== null ? fmt(n.fiber) + ' g' : '–'}${n.protein !== null ? ' · Proteiini: ' + fmt(n.protein) + ' g' : ''}`, c: levels.fiber === 'good' ? 'good' : '' });
  return items;
}

function buildRecommendation(n, levels, grade, name) {
  const tips = [];
  if (levels.salt === 'bad') tips.push('valitse matalasuolaisempi vaihtoehto (alle 0,3 g suolaa / 100 g)');
  if (levels.sat === 'bad') tips.push('vaihda pehmeämpään rasvaan tai vähärasvaisempaan vaihtoehtoon');
  const fp = getFatProfile(n);
  if (fp.softShare !== null && n.fat !== null && n.fat >= 3 && fp.softShare < 0.5) tips.push('lisää pehmeän rasvan osuutta (kasviöljyt, pähkinät, siemenet, kala)');
  if (levels.sugar === 'bad') tips.push('suosi vähemmän sokeria sisältävää tuotetta');
  if (levels.fiber === 'bad') tips.push('nosta kuitua valitsemalla täysjyvä- tai kuitulisätyn version');

  if (grade === 'good') {
    return `“${name}” sopii osaksi sydänystävällistä ruokavaliota. Kiinnitä silti huomio annoskokoon ja päivän kokonaisuuteen.`;
  }
  if (grade === 'ok') {
    const tip = tips[0] ? ` Voit parantaa valintaa: ${tips[0]}.` : '';
    return `Kohtuullinen valinta. Sopii silloin tällöin, mutta päivittäiseen käyttöön on parempiakin vaihtoehtoja.${tip}`;
  }
  if (grade === 'warn') {
    const tipText = tips.slice(0, 2).join(' ja ');
    return `Käytä kohtuudella.${tipText ? ' Parempi valinta: ' + tipText + '.' : ''} Katso alempaa saman kategorian suositukset.`;
  }
  return `Suosi tätä tuotetta harvemmin sydän- ja kolesteroliterveyden kannalta. ${tips.length ? 'Pyri: ' + tips.slice(0, 2).join('; ') + '.' : ''} Vaihtoehdot alla.`;
}

// ---------- Rendering ----------
function showLoading(msg) {
  els.emptyState.hidden = true;
  els.productCard.hidden = true;
  els.loadingText.textContent = msg || 'Haetaan tuotetietoja…';
  els.loadingState.hidden = false;
}

function showEmpty() {
  els.loadingState.hidden = true;
  els.productCard.hidden = true;
  els.emptyState.hidden = false;
}

function showProduct() {
  els.emptyState.hidden = true;
  els.loadingState.hidden = true;
  els.productCard.hidden = false;
}

// Bring the result panel into view after a product is identified, but only
// when it is not already visible (avoids jumping on the two-column desktop layout).
function scrollToResults() {
  const panel = document.getElementById('resultPanel');
  if (!panel) return;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const rect = panel.getBoundingClientRect();
  const alreadyVisible = rect.top < vh * 0.55 && rect.bottom > vh * 0.35;
  if (alreadyVisible) return;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  try {
    panel.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  } catch (_) {
    panel.scrollIntoView();
  }
}

function setMeter(barEl, hintEl, value, low, high, opts) {
  const inverted = opts && opts.inverted;
  if (value === null) {
    barEl.style.width = '0%';
    barEl.className = 'meter-fill';
    hintEl.textContent = 'Ei tietoa';
    return 'unknown';
  }
  let pct, level, hint;
  if (inverted) {
    // fiber: more is better. show fill as "goodness" but color by level
    pct = clamp((value / (high * 1.2)) * 100, 0, 100);
    level = levelFor(value, { good: high, ok: low }, { inverted: true });
    hint = level === 'good' ? 'Hyvä määrä' : (level === 'ok' ? 'Kohtalainen' : 'Lisää kuitua');
  } else {
    pct = clamp((value / (high * 1.3)) * 100, 4, 100);
    level = levelFor(value, { low, high });
    hint = level === 'good' ? 'Matala' : (level === 'ok' ? 'Kohtalainen' : 'Korkea');
  }
  barEl.style.width = pct.toFixed(0) + '%';
  let cls = 'meter-fill';
  if (inverted) {
    cls += level === 'good' ? ' good' : (level === 'ok' ? ' warn' : ' bad');
  } else {
    cls += level === 'good' ? ' good' : (level === 'ok' ? ' warn' : ' bad');
  }
  barEl.className = cls;
  hintEl.textContent = hint;
  return level;
}

function setSoftMeter(soft, share, ratio) {
  if (share === null) {
    els.softVal.textContent = soft !== null ? fmt(soft) + ' g' : '–';
    els.softBar.style.width = '0%';
    els.softBar.className = 'meter-fill';
    els.softHint.textContent = 'Ei tietoa rasvan laadusta';
    return;
  }
  const pct = Math.round(share * 100);
  els.softVal.textContent = pct + ' %';
  els.softBar.style.width = clamp(pct, 4, 100) + '%';
  const lvl = share >= 0.6 ? 'good' : (share >= 0.35 ? 'warn' : 'bad');
  els.softBar.className = 'meter-fill ' + lvl;
  let hint = `Pehmeää ${soft !== null ? fmt(soft) + ' g' : '–'}`;
  if (ratio !== null) hint += ` · suhde ${fmt(ratio)} : 1`;
  els.softHint.textContent = hint;
}

function renderProduct(product) {
  const a = computeAssessment(product);
  const n = a.n;

  // image
  const img = product.image_front_small_url || product.image_front_url || product.image_small_url || product.image_url || '';
  if (img) {
    els.productImage.src = img;
    els.productImage.alt = pickName(product);
    els.productImage.classList.add('show');
    els.productImage.onerror = () => { els.productImage.classList.remove('show'); els.productImage.onerror = null; };
  } else {
    els.productImage.removeAttribute('src');
    els.productImage.classList.remove('show');
  }

  els.productBrand.textContent = pickBrand(product) || 'Tuntematon merkki';
  els.productName.textContent = pickName(product);
  els.productCode.textContent = 'Viivakoodi: ' + (product.code || '–');

  // tags
  const tags = [];
  const nova = product.nova_group;
  if (nova) {
    const novaLabel = {1:'Nova 1: Jalostamaton',2:'Nova 2: Jalostettu ainesosa',3:'Nova 3: Jalostettu',4:'Nova 4: Ultrajalostettu'}[nova] || ('Nova ' + nova);
    const novaClass = nova >= 4 ? 'bad' : (nova === 3 ? 'warn' : 'good');
    tags.push({ text: novaLabel, cls: novaClass });
  }
  const nutri = (product.nutriscore_grade || '').toUpperCase();
  if (nutri && 'ABCDE'.includes(nutri)) {
    const nutriClass = (nutri === 'A' || nutri === 'B') ? 'good' : (nutri === 'C' ? 'warn' : 'bad');
    tags.push({ text: 'Nutri-Score ' + nutri, cls: nutriClass });
  }
  // high-level flags
  if (a.levels.salt === 'bad') tags.push({ text: 'Paljon suolaa', cls: 'bad' });
  if (a.levels.sat === 'bad') tags.push({ text: 'Kova rasva', cls: 'bad' });
  if (a.levels.sugar === 'bad') tags.push({ text: 'Paljon sokeria', cls: 'bad' });
  if (a.levels.fiber === 'good') tags.push({ text: 'Kuitupitoinen', cls: 'good' });
  els.productTags.innerHTML = tags.slice(0, 4).map(t => `<span class="tag ${t.cls || ''}">${escapeHtml(t.text)}</span>`).join('');

  // score ring
  els.scoreValue.textContent = String(a.score);
  const offset = RING_C - (a.score / 100) * RING_C;
  els.scoreRing.style.strokeDashoffset = String(offset);
  const ringColor = a.grade === 'good' ? '#1f9d55' : a.grade === 'ok' ? '#7a9a2f' : a.grade === 'warn' ? '#d97706' : '#dc4a4a';
  els.scoreRing.style.stroke = ringColor;

  // verdict
  els.verdictBadge.textContent = a.label;
  els.verdictBadge.className = 'verdict-badge ' + a.tone;
  els.verdictTitle.textContent = a.grade === 'good' ? 'Sydänystävällisempi valinta' : a.grade === 'ok' ? 'Ihan ok, mutta ei paras mahdollinen' : a.grade === 'warn' ? 'Pidä tämä satunnaisena' : 'Kuormittaa helpommin sydäntä';
  els.verdictText.textContent = a.recommendation;

  // meters
  els.saltVal.textContent = n.salt !== null ? fmt(n.salt, 2) + ' g' : '–';
  setMeter(els.saltBar, els.saltHint, n.salt, TH.salt.low, TH.salt.high);

  els.sugarVal.textContent = n.sugars !== null ? fmt(n.sugars) + ' g' : '–';
  setMeter(els.sugarBar, els.sugarHint, n.sugars, TH.sugar.low, TH.sugar.high);

  els.satVal.textContent = n.sat !== null ? fmt(n.sat) + ' g' : '–';
  setMeter(els.satBar, els.satHint, n.sat, TH.sat.low, TH.sat.high);

  setSoftMeter(a.fatProfile.soft, a.fatProfile.softShare, a.fatProfile.ratio);

  els.fiberVal.textContent = n.fiber !== null ? fmt(n.fiber) + ' g' : '–';
  setMeter(els.fiberBar, els.fiberHint, n.fiber, TH.fiber.ok, TH.fiber.good, { inverted: true });

  // lists
  els.heartList.innerHTML = a.heart.map(i => `<li class="${i.c || ''}">${escapeHtml(i.t)}</li>`).join('');
  els.nutrientList.innerHTML = a.nutrients.map(i => `<li class="${i.c || ''}">${escapeHtml(i.t)}</li>`).join('');

  els.recommendationText.textContent = a.recommendation;

  showProduct();
  scrollToResults();
}

function renderAlternatives(items, currentCode) {
  if (!items || items.length === 0) {
    els.alternativesList.innerHTML = '<p class="muted">Ei löytynyt vertailukelpoisia vaihtoehtoja tästä kategoriasta.</p>';
    els.altStatus.textContent = '';
    return;
  }
  const filtered = items.filter(p => p && p.code && p.code !== currentCode).slice(0, 6);
  if (filtered.length === 0) {
    els.alternativesList.innerHTML = '<p class="muted">Ei muita vaihtoehtoja löytynyt.</p>';
    els.altStatus.textContent = '';
    return;
  }
  els.altStatus.textContent = filtered.length + ' ehdotusta';
  els.alternativesList.innerHTML = filtered.map(p => {
    const a = computeAssessment(p);
    const name = escapeHtml(pickName(p));
    const brand = escapeHtml(pickBrand(p) || '');
    const img = p.image_front_small_url || p.image_front_url || '';
    const scoreClass = a.grade === 'good' ? 'good' : a.grade === 'ok' ? 'ok' : a.grade === 'warn' ? 'warn' : 'bad';
    const code = escapeHtml(p.code);
    const imgHtml = img
      ? `<img class="alt-img" src="${escapeHtml(img)}" alt="" loading="lazy" onerror="this.style.display='none'">`
      : `<div class="alt-img placeholder" aria-hidden="true">▦</div>`;
    return `
      <article class="alt-card">
        ${imgHtml}
        <div class="alt-body">
          <p class="alt-name" title="${name}">${name}</p>
          <p class="alt-meta">${brand || 'Tuntematon merkki'}</p>
          <div class="alt-foot">
            <span class="alt-score ${scoreClass}">Pisteet ${a.score}/100</span>
            <button class="alt-pick" data-code="${code}" type="button">Näytä</button>
          </div>
        </div>
      </article>`;
  }).join('');
}

// ---------- Open Food Facts API ----------
const OFF_BASE = 'https://world.openfoodfacts.org';
const PRODUCT_FIELDS = [
  'code','product_name','product_name_fi','product_name_en','generic_name','generic_name_fi',
  'brands','image_front_small_url','image_front_url','image_small_url','image_url',
  'nutriments','nutriscore_grade','nova_group','categories_tags','categories_tags_fi',
  'lang','compared_to_category'
].join(',');

async function fetchProduct(barcode) {
  const url = `${OFF_BASE}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${encodeURIComponent(PRODUCT_FIELDS)}`;
  const res = await fetch(url, {
    headers: { 'Accept': 'application/json' },
  });
  if (!res.ok) throw new Error('Verkkovirhe (' + res.status + ')');
  const data = await res.json();
  if (!data || data.status !== 1 || !data.product) return null;
  return data.product;
}

function hasEnoughNutrition(product) {
  const n = getNutrients(product);
  let known = 0;
  if (n.salt !== null) known++;
  if (n.sugars !== null) known++;
  if (n.sat !== null) known++;
  if (n.fiber !== null) known++;
  if (n.kcal !== null) known++;
  return known >= 2;
}

async function fetchAlternatives(product) {
  const tags = (product.categories_tags || []).filter(t => typeof t === 'string');
  // prefer a specific category (longer tag usually = more specific), skip very generic ones
  const skip = new Set(['en:plant-based-foods-and-beverages','en:plant-based-foods','en:beverages','en:snacks','en:groceries','fi:elintarvikkeet']);
  const specific = tags.filter(t => !skip.has(t));
  const pick = (specific.length ? specific : tags).slice(-1)[0] || (specific[0] || tags[tags.length - 1]);
  if (!pick) return [];

  // Search within category, prefer Finnish market, sorted by nutriscore
  const params = new URLSearchParams({
    action: 'process',
    tagtype_0: 'categories',
    tag_contains_0: 'contains',
    tag_0: pick,
    tagtype_1: 'countries',
    tag_contains_1: 'contains',
    tag_1: 'finland',
    sort_by: 'nutriscore_score',
    page_size: '24',
    page: '1',
    json: '1',
    fields: PRODUCT_FIELDS,
  });
  const url = `${OFF_BASE}/cgi/search.pl?${params.toString()}`;
  const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!res.ok) return [];
  const data = await res.json();
  const products = (data && data.products) || [];

  // score and keep better or comparable ones with enough data
  const currentScore = computeAssessment(product).score;
  const candidates = products
    .filter(p => p && p.code && p.code !== product.code)
    .filter(p => pickName(p) !== 'Tuntematon tuote')
    .filter(hasEnoughNutrition)
    .map(p => ({ p, score: computeAssessment(p).score }))
    .filter(x => x.score >= currentScore - 5) // show better or near-equal
    .sort((a, b) => b.score - a.score);

  // Deduplicate by name+brand
  const seen = new Set();
  const out = [];
  for (const c of candidates) {
    const key = (pickBrand(c.p) + '|' + pickName(c.p)).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c.p);
    if (out.length >= 6) break;
  }
  // If nothing better found, still show top in category (excluding current)
  if (out.length === 0) {
    for (const c of candidates.sort((a,b)=>b.score-a.score)) {
      const key = (pickBrand(c.p) + '|' + pickName(c.p)).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(c.p);
      if (out.length >= 4) break;
    }
  }
  return out;
}

// ---------- Orchestration ----------
async function lookupBarcode(raw) {
  const code = normalizeBarcode(raw);
  if (!code) {
    setStatus('Tarkista viivakoodi: syötä 8–14 numeroa.', 'error');
    return;
  }
  if (state.busy && code === state.lastCode) return;
  state.busy = true;
  state.lastCode = code;
  els.manualInput.value = code;
  setStatus('Haetaan tuotetta ' + code + '…');
  showLoading('Haetaan tuotetietoja…');
  els.alternativesList.innerHTML = '<p class="muted">Haetaan vaihtoehtoja…</p>';
  els.altStatus.textContent = '';

  try {
    const product = await fetchProduct(code);
    if (!product) {
      showEmpty();
      els.alternativesList.innerHTML = '<p class="muted">Tuotetta ei löytynyt.</p>';
      setStatus('Tuotetta ei löytynyt.', 'error');
      return;
    }
    renderProduct(product);
    const missing = ['salt','sugars','sat'].filter(k => getNutrients(product)[k] === null).length;
    if (!hasEnoughNutrition(product)) {
      setStatus('Tuote löytyi, mutta ravintoarvot ovat puutteelliset. Arvio on epätarkka.', 'error');
    } else {
      setStatus('Tuote tunnistettu.', 'ok');
    }

    // Alternatives (async, non-blocking for main result)
    els.altStatus.textContent = 'haetaan…';
    try {
      const alts = await fetchAlternatives(product);
      renderAlternatives(alts, product.code);
    } catch (e) {
      console.warn('Alternatives fetch failed', e);
      els.alternativesList.innerHTML = '<p class="muted">Vaihtoehtojen haku ei onnistunut just nyt.</p>';
      els.altStatus.textContent = '';
    }
  } catch (err) {
    console.error(err);
    showEmpty();
    els.manualInput.value = code;
    els.alternativesList.innerHTML = '<p class="muted">Tuotetta ei löytynyt.</p>';
    setStatus('Tuotetta ei löytynyt.', 'error');
  } finally {
    state.busy = false;
  }
}

// ---------- Scanner ----------
function isSecureContextOk() {
  return window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
}

function cameraErrorMessage(err) {
  if (err && err.name === 'NotAllowedError') {
    return 'Kameralupa evättiin. Salli kamera selaimen asetuksista tai syötä koodi käsin.';
  }
  if (err && err.name === 'NotFoundError') {
    return 'Kameraa ei löytynyt. Syötä koodi käsin.';
  }
  return 'Kameraa ei voitu käynnistää. Syötä koodi käsin.';
}

function releaseCamera() {
  if (state.stream) {
    try { state.stream.getTracks().forEach((t) => t.stop()); } catch (_) {}
    state.stream = null;
  }
  try { els.video.srcObject = null; } catch (_) {}
}

function setScanButtonBusy() {
  const btn = els.scanBtn;
  if (!btn) return;
  btn.disabled = true;
  if (els.scanBtnLabel) els.scanBtnLabel.textContent = 'Käynnistetään…';
}

function setScanButtonState(scanning) {
  const btn = els.scanBtn;
  if (!btn) return;
  btn.disabled = false;
  btn.classList.toggle('scanning', scanning);
  btn.setAttribute('aria-pressed', scanning ? 'true' : 'false');
  if (els.scanBtnLabel) els.scanBtnLabel.textContent = scanning ? 'Pysäytä' : 'Käynnistä skannaus';
}

async function startScan() {
  if (state.scanning) return;
  if (!isSecureContextOk()) {
    setStatus('Kamera vaatii suojatun yhteyden (HTTPS). Avaa sivu HTTPS-osoitteesta.', 'error');
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setStatus('Selain ei tue kamerakäyttöä. Syötä koodi käsin.', 'error');
    return;
  }

  const hasNativeDetector = 'BarcodeDetector' in window;

  setScanButtonBusy();

  try {
    setStatus('Käynnistetään kameraa…');
    const constraints = {
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    };
    state.stream = await navigator.mediaDevices.getUserMedia(constraints);
    els.video.srcObject = state.stream;
    await els.video.play();

    // Ask for continuous autofocus where supported (helps a lot with barcodes).
    const track = state.stream.getVideoTracks()[0];
    if (track && track.getCapabilities) {
      try {
        const caps = track.getCapabilities();
        if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
          await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
        }
      } catch (_) {}
    }

    state.scanning = true;
    els.viewport.classList.add('live', 'scanning');
    setScanButtonState(true);
    setStatus('Pidä viivakoodi kehyksessä…');

    if (hasNativeDetector) {
      try {
        const formats = await getSupportedBarcodeFormats();
        state.detector = new window.BarcodeDetector({ formats });
        startNativeLoop();
      } catch (e) {
        console.warn('BarcodeDetector unavailable, using ZXing', e);
        state.detector = null;
        await startZxingLoop();
      }
    } else {
      await startZxingLoop();
    }
  } catch (err) {
    console.error(err);
    stopScan();
    setStatus(cameraErrorMessage(err), 'error');
  }
}

function stopScan() {
  state.scanning = false;
  if (state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  if (state.zxingActive && state.zxingReader) {
    try { state.zxingReader.reset(); } catch (_) {}
    state.zxingActive = false;
  }
  releaseCamera();
  els.viewport.classList.remove('live', 'scanning');
  setScanButtonState(false);
  clearOverlay();
  if (els.scanStatus.textContent.indexOf('Käynnistetään') === 0 || els.scanStatus.textContent.indexOf('Skannaa') === 0) {
    setStatus('Skannaus pysäytetty.');
  }
}

async function getSupportedBarcodeFormats() {
  const wanted = ['ean_13','ean_8','upc_a','upc_e'];
  if (window.BarcodeDetector && typeof window.BarcodeDetector.getSupportedFormats === 'function') {
    try {
      const supported = await window.BarcodeDetector.getSupportedFormats();
      const filtered = wanted.filter(f => supported.includes(f));
      return filtered.length ? filtered : supported;
    } catch (_) { /* fall through */ }
  }
  return wanted;
}

function handleDetected(rawValue) {
  const code = normalizeBarcode(rawValue);
  if (!code) return;
  if (!isValidGtin(code)) return;
  if (state.busy) return;
  const now = Date.now();
  if (code === state.lastCode && (now - state.lastScanAt) < 4000) return;

  // Require two consecutive reads of the same valid code before looking it up.
  // A single blurry frame can still produce a plausible number; a repeat confirms it.
  if (code === state.pendingCode && (now - state.pendingAt) < 2500) {
    state.pendingCount += 1;
  } else {
    state.pendingCode = code;
    state.pendingCount = 1;
  }
  state.pendingAt = now;

  if (state.pendingCount < 2) {
    setStatus('Varmistetaan viivakoodia…');
    return;
  }

  state.pendingCode = null;
  state.pendingCount = 0;
  state.lastScanAt = now;
  state.lastCode = code;
  if (navigator.vibrate) try { navigator.vibrate(60); } catch (_) {}
  setStatus('Koodi tunnistettu: ' + code, 'ok');
  lookupBarcode(code);
}

function clearOverlay() {
  const c = els.overlay;
  const ctx = c.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, c.width || 0, c.height || 0);
}

function drawBox(points) {
  const c = els.overlay;
  const v = els.video;
  if (!c || !v || !v.videoWidth) return;
  const w = v.clientWidth;
  const h = v.clientHeight;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  if (!points || points.length < 2) return;
  const sx = w / v.videoWidth;
  const sy = h / v.videoHeight;
  ctx.beginPath();
  ctx.moveTo(points[0].x * sx, points[0].y * sy);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x * sx, points[i].y * sy);
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#4ade80';
  ctx.stroke();
  ctx.fillStyle = 'rgba(74, 222, 128, 0.12)';
  ctx.fill();
}

let roiCanvas = null;
// Slightly larger than the on-screen guide frame so the code doesn't have to be perfectly aligned.
const ROI = { x0: 0.05, x1: 0.95, y0: 0.12, y1: 0.88 };
const ROI_MAX_WIDTH = 1080;

function getRoiCanvas() {
  if (!roiCanvas) roiCanvas = document.createElement('canvas');
  return roiCanvas;
}

// Crop the video to the guide area and downscale it for fast decoding.
function grabRoi(video) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const ox = Math.round(vw * ROI.x0);
  const oy = Math.round(vh * ROI.y0);
  const sw = Math.max(1, Math.round(vw * (ROI.x1 - ROI.x0)));
  const sh = Math.max(1, Math.round(vh * (ROI.y1 - ROI.y0)));

  const canvas = getRoiCanvas();
  const scale = Math.min(1, ROI_MAX_WIDTH / sw);
  const cw = Math.max(1, Math.round(sw * scale));
  const ch = Math.max(1, Math.round(sh * scale));
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, ox, oy, sw, sh, 0, 0, cw, ch);
  return { canvas, ox, oy, scale };
}

async function detectInRoi(video) {
  const roi = grabRoi(video);
  const barcodes = await state.detector.detect(roi.canvas);
  if (!barcodes || !barcodes.length) return null;
  return { barcode: barcodes[0], ox: roi.ox, oy: roi.oy, scale: roi.scale };
}

function startNativeLoop() {
  let lastDetect = 0;
  let detectErrors = 0;

  const tick = async (ts) => {
    if (!state.scanning) return;
    try {
      const v = els.video;
      if (v.readyState >= 2 && v.videoWidth && v.videoHeight && (ts - lastDetect) >= 180) {
        lastDetect = ts;

        // Try the guide area first (fast), then the full frame as a fallback.
        let hit = null;
        try { hit = await detectInRoi(v); } catch (_) { hit = null; }

        if (!hit) {
          const full = await state.detector.detect(v);
          if (full && full.length) {
            hit = { barcode: full[0], ox: 0, oy: 0, scale: 1 };
          }
        }

        detectErrors = 0;
        if (hit && hit.barcode) {
          const b = hit.barcode;
          if (b.cornerPoints && b.cornerPoints.length) {
            const mapped = b.cornerPoints.map((p) => ({
              x: hit.ox + p.x / hit.scale,
              y: hit.oy + p.y / hit.scale,
            }));
            drawBox(mapped);
          }
          if (b.rawValue) handleDetected(b.rawValue);
        } else {
          clearOverlay();
        }
      }
    } catch (err) {
      detectErrors++;
      // If the native detector keeps failing, fall back to ZXing.
      if (detectErrors >= 5) {
        console.warn('BarcodeDetector failed repeatedly, switching to ZXing', err);
        if (state.rafId) { cancelAnimationFrame(state.rafId); state.rafId = null; }
        state.detector = null;
        startZxingLoop();
        return;
      }
    }
    state.rafId = requestAnimationFrame(tick);
  };
  state.rafId = requestAnimationFrame(tick);
}

async function startZxingLoop() {
  // Lazy-load ZXing as a fallback for browsers without BarcodeDetector (e.g. Safari/iOS).
  setStatus('Ladataan skanneria…');
  try {
    await loadScriptOnce('https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js', () => window.ZXing);
  } catch (e) {
    console.error(e);
    setStatus('Skanneria ei voitu ladata. Syötä koodi käsin.', 'error');
    stopScan();
    return;
  }
  if (!state.scanning) return;
  const ZXing = window.ZXing;
  if (!ZXing) {
    setStatus('Skanneri ei ole käytettävissä. Syötä koodi käsin.', 'error');
    stopScan();
    return;
  }

  // Retail (EAN/UPC) only. Keeping the format list narrow avoids the false
  // positives that code-39/ITF/QR produce on noisy camera frames.
  const hints = new Map();
  const formats = [
    ZXing.BarcodeFormat.EAN_13,
    ZXing.BarcodeFormat.EAN_8,
    ZXing.BarcodeFormat.UPC_A,
    ZXing.BarcodeFormat.UPC_E,
  ];
  hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, formats);

  const reader = new ZXing.BrowserMultiFormatReader(hints, 0);
  state.zxingReader = reader;
  state.zxingActive = true;
  setStatus('Pidä viivakoodi kehyksessä…');

  let lastDetect = 0;
  const tick = (ts) => {
    if (!state.scanning) return;
    const now = ts || Date.now();
    if (now - lastDetect >= 160) {
      lastDetect = now;
      try {
        const v = els.video;
        if (v.readyState >= 2 && v.videoWidth && v.videoHeight) {
          const roi = grabRoi(v);
          try {
            const luminance = new ZXing.HTMLCanvasElementLuminanceSource(roi.canvas);
            const bitmap = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(luminance));
            const result = reader.decodeBitmap(bitmap);
            if (result && result.getText) {
              const pts = result.getResultPoints && result.getResultPoints();
              if (pts && pts.length) {
                drawBox(pts.map((p) => ({
                  x: roi.ox + p.getX() / roi.scale,
                  y: roi.oy + p.getY() / roi.scale,
                })));
              }
              handleDetected(result.getText());
            }
          } catch (_) {
            // NotFoundException is normal when no barcode is in view.
            clearOverlay();
          }
        }
      } catch (_) {}
    }
    state.rafId = requestAnimationFrame(tick);
  };
  state.rafId = requestAnimationFrame(tick);
}

function loadScriptOnce(src, check) {
  return new Promise((resolve, reject) => {
    if (check && check()) return resolve();
    const existing = Array.from(document.scripts).find(s => s.src === src);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Script load failed')));
      // if already loaded
      if (check && check()) return resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Script load failed: ' + src));
    document.head.appendChild(s);
  });
}

// ---------- UI wiring ----------
function wireUI() {
  els.scanBtn.addEventListener('click', () => {
    if (state.scanning) {
      stopScan();
      setStatus('Skannaus pysäytetty.');
    } else {
      startScan();
    }
  });

  els.manualBtn.addEventListener('click', () => {
    lookupBarcode(els.manualInput.value);
  });
  els.manualInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      lookupBarcode(els.manualInput.value);
    }
  });
  // clean non-digits gently (allow paste with spaces)
  els.manualInput.addEventListener('input', () => {
    const cleaned = els.manualInput.value.replace(/[^\d ]/g, '');
    if (cleaned !== els.manualInput.value) els.manualInput.value = cleaned;
  });

  els.sampleChips.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-code]');
    if (!btn) return;
    const code = btn.getAttribute('data-code');
    els.manualInput.value = code;
    lookupBarcode(code);
  });

  // Delegate alternative "Näytä" clicks
  els.alternativesList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-code]');
    if (!btn) return;
    const code = btn.getAttribute('data-code');
    if (!code) return;
    els.manualInput.value = code;
    lookupBarcode(code);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // PWA install (Android/Chrome install prompt; hidden on iOS)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredPrompt = e;
    state.installAvailable = true;
    els.installBtn.hidden = false;
    els.installBtn.textContent = 'Asenna sovellus';
  });
  els.installBtn.addEventListener('click', async () => {
    if (!state.deferredPrompt) return;
    state.deferredPrompt.prompt();
    try { await state.deferredPrompt.userChoice; } catch (_) {}
    state.deferredPrompt = null;
    state.installAvailable = false;
    els.installBtn.hidden = true;
  });
  window.addEventListener('appinstalled', () => {
    state.deferredPrompt = null;
    state.installAvailable = false;
    els.installBtn.hidden = true;
    setStatus('Sovellus asennettu.', 'ok');
  });

  // Stop camera when page hidden to save battery
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.scanning) {
      stopScan();
      setStatus('Skannaus pysäytetty.');
    }
  });
}

// ---------- Service worker ----------
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  // Only register when served over http(s) (not file://)
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;

  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      try { reg.update(); } catch (_) {}
    }).catch((err) => {
      console.warn('SW registration failed', err);
    });
  });

  // Check for a new deploy when the app comes back to the foreground.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (reg) reg.update().catch(() => {});
    }).catch(() => {});
  });
}

// ---------- Theme ----------
function initTheme() {
  const root = document.documentElement;
  const btn = els.themeToggle;
  const meta = document.querySelector('meta[name="theme-color"]');
  const sync = () => {
    const dark = root.dataset.theme === 'dark';
    if (btn) btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    if (meta) meta.setAttribute('content', dark ? '#0f1713' : '#1f9d55');
  };
  if (root.dataset.theme !== 'dark' && root.dataset.theme !== 'light') {
    root.dataset.theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  sync();

  if (btn) {
    btn.addEventListener('click', () => {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try { localStorage.setItem('sydankoodi-theme', next); } catch (_) {}
      sync();
    });
  }

  // Follow the OS setting only when the user has not chosen explicitly.
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => {
      let stored = null;
      try { stored = localStorage.getItem('sydankoodi-theme'); } catch (_) {}
      if (stored === 'light' || stored === 'dark') return;
      root.dataset.theme = e.matches ? 'dark' : 'light';
      sync();
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }
}

// ---------- Init ----------
function init() {
  initTheme();
  wireUI();
  registerSW();
  console.log('Sydänkoodi v' + APP_VERSION);
  // If launched with ?code=...
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  if (code) {
    els.manualInput.value = code;
    lookupBarcode(code);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
