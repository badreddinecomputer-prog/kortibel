/** Lecteur de ThepromoMine : une seule page par jour, qui regroupe les folders belges. Sans IA, donc sans coût. */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', euro: '€' };
export const clair = s => String(s ?? '').replace(/<[^>]*>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, c) => String.fromCodePoint(parseInt(c, 16))).replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(+c)).replace(/&(\w+);/g, (m, e) => ENT[e] ?? m).replace(/\s+/g, ' ').trim();

/** Découpe la page en fiches brutes, telles qu'elles sont écrites. */
export function fiches(html) {
  const out = []; let type = '';
  for (const bloc of html.split(/(?=<section )/)) {
    const t = /data-store-type="([^"]+)"/.exec(bloc.slice(0, 400)); if (t) type = clair(t[1]);
    const ch = /^<section[^>]*data-chain="([^"]+)"/.exec(bloc); if (!ch) continue;
    for (const f of bloc.split(/<h5/).slice(1)) {
      const x = r => clair(r.exec(f)?.[1]);
      out.push({ magasin: clair(ch[1]), type, titre: clair('<h5' + f.slice(0, f.indexOf('</h5>'))), promo: x(/text-primary(?:-ink)?">([\s\S]*?)<\/span>/), tag: x(/bg-tag[^>]*>([\s\S]*?)<\/span>/), avant: x(/<s>([\s\S]*?)<\/s>/), periode: x(/data-testid="promo-period"[^>]*>([\s\S]*?)<\/p>/), texte: x(/<p class="break-words text-foreground">([\s\S]*?)<\/p>/), source: x(/title="Bron: ([^"]*)"/) });
    }
  }
  return out;
}

const MOIS = { jan: 1, feb: 2, mrt: 3, maa: 3, apr: 4, mei: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dec: 12 };
/** « 26 dec 2026 – 1 jan 2027 » ou « 16 dec – 31 dec 2026 ». */
export function periode(s) {
  const m = /(\d{1,2}) ([a-z]{3})[a-z.]*(?: (\d{4}))?\s*[–-]\s*(\d{1,2}) ([a-z]{3})[a-z.]* (\d{4})/i.exec(s); if (!m) return null;
  const [, j1, m1, a1, j2, m2, a2] = m, M = x => MOIS[x.toLowerCase()], f = (a, mo, j) => `${a}-${String(mo).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
  if (!M(m1) || !M(m2)) return null;
  return { debut: f(a1 || (M(m1) > M(m2) ? a2 - 1 : a2), M(m1), j1), fin: f(a2, M(m2), j2) };
}
const E = String.raw`€\s*(\d[\d.]*(?:,\d{1,2})?)`, nb = s => +String(s).replace(/\.(?=\d{3})/g, '').replace(',', '.');
const r2 = x => Math.round(x * 100) / 100;

/** Prix payé et prix normal du même lot. Renvoie null si la source ne permet pas d'être sûr. */
export function prix({ promo, tag, avant, texte }, gratuit) {
  const n = avant ? nb(new RegExp(E).exec(avant)?.[1] ?? '') : 0, tout = `${promo} | ${texte}`;
  if (gratuit) {
    const r = gratuit[1] / (gratuit[0] + gratuit[1]), colle = (x, y) => x > 0 && y > x && Math.abs(1 - x / y - r) < .03;
    for (const re of [`${E}(?: voor \\d+)?(?: \\w+)? i\\.p\\.v\\. ${E}`, `${E}[^€]{0,40}i\\.p\\.v\\. ${E}`]) { const m = new RegExp(re).exec(tout); if (m && colle(nb(m[1]), nb(m[2]))) return { prix: nb(m[1]), normal: nb(m[2]) }; }
    let m = new RegExp(`van ${E} voor ${E}`).exec(tout); if (m && colle(nb(m[2]), nb(m[1]))) return { prix: nb(m[2]), normal: nb(m[1]) };
    m = new RegExp(`${E}/kg.*?(\\d+,\\d\\d)/kg bij`).exec(tout); if (m && colle(nb(m[2]), nb(m[1]))) return { prix: nb(m[2]), normal: nb(m[1]), kilo: true };
    const total = gratuit[0] + gratuit[1];
    const st = new RegExp(`^${E}\\s?/\\s?st`).exec(promo); if (st && colle(nb(st[1]), n)) return { prix: r2(nb(st[1]) * total), normal: r2(n * total) };
    m = new RegExp(`\\((vanaf )?${E}(?: p(?:er|\\/) ?st(?:uk)?)?\\)`).exec(promo);
    if (m && (m[1] || /per stuk|p\/st/.test(promo))) { const u = nb(m[2]); return { prix: r2(u * gratuit[0]), normal: r2(u * total), ...(m[1] ? { vanaf: true } : {}) }; }
    for (const re of [`^${E}`, `\\((?:bv\\. \\d+ voor )?${E}\\)`, `(?:^|\\D)${total} (?:stuks |flessen )?voor ${E}`, `Vb\\. ${total} x [^€]*${E}`, `(?:^|\\D)${total}\\s?x [^€]*voor ${E}`]) {
      m = new RegExp(re).exec(re[0] === '^' || re[0] === '\\' ? promo : tout);
      if (m && nb(m[1]) > 0) { const x = nb(m[1]); return { prix: x, normal: colle(x, n) ? n : r2(x / (1 - r)) }; }
    }
    return null;
  }
  const m = new RegExp('^(vanaf )?' + E, 'i').exec(promo); if (!m) return null;
  const x = nb(m[2]); if (!(n > x)) return null;
  return { prix: x, normal: n, ...(/\/\s?kg/.test(promo) ? { kilo: true } : {}), ...(m[1] ? { vanaf: true } : {}) };
}

const HORS = /^(pizza hut|burger king|quick|domino|panos|lunch garden|carglass|midas|qteam|bol|amazon|ixina|dovy|[eè]ggo|kvik|vanden borre kitchen|zelfbouwmarkt|bouwcenter|budget meubelen|seats and sofas)/i;
const CARTE = [[/lidl plus/i, 'avec Lidl Plus'], [/mijn kaart/i, 'avec la carte Intermarché'], [/brico-kaart/i, 'avec la carte Brico'], [/gammaplus/i, 'avec la carte GammaPlus'], [/action plus/i, 'avec Action Plus'], [/club malin/i, 'avec la carte Club Malin'], [/\bXtra(?:-app|-kaart|\b)/, 'avec Xtra'], [/superplus/i, 'avec SuperPlus'], [/(\d+) (?:hubo[- ]?)?zegels/i, m => `avec ${m[1]} timbres`], [/met (?:je |de )?(?:kruidvat[- ]?)?kaart|clubdeal/i, 'avec la carte du magasin']];
const RAYON = [
  ['Fruits et légumes', /kruidenpot/], ['Maison', /geurkaars|geurartikel|bolsius|theelicht/], ['Boissons', /alcoholvrij|0[.,]0 ?%|\b0\.0\b|flu[èe]re|kidibul/],
  ['Surgelés', /diepvries(?!er)|ben & jerry|magnum\b|roomijs|\bijs\b|friet|kroket|\bmora\b|r[öo]sti|pizza(?!deeg)|mini-?snack|loempia|mozzarellasnack|partymix|bibigo|häagen/],
  ['Épicerie', /koffie(?!zet)|\bthee\b|chips|lay's|croky|chocola|praline|koek|crac-a-nut|\bnoten|saus|mayo|remia|knijpflessen(?! wc)|d&l|honing|olijfolie|cup-a-soup|bouillon|aromat|nesquik|confituur|\brijst\b|pasta ?(?:droog|barilla)|casa milo|cornflakes|muesli|snoep|crumbel|mello cakes|speculoos|tyrrells|kruiden(?!pot)/],
  ['Frais', /bladerdeeg|pizzadeeg|margarine|solo culinaire|cordon bleu(?!s? diep)|borrelbakje|tapas|boursin|ap[ée]ricube|heks'?nkaas/],
  ['Animaux', /hond|\bkat(ten)?\b|kitten|puppy|dieren|vogel|konijn|felix|whiskas|sheba|purina|pedigree|cesar|frolic/],
  ['Bébé et enfants', /luier|baby|pampers|peuter|knijpfruit|kinderkledij/],
  ['Jouets', /speelgoed|\blego\b|playmobil|puzzel|barbie|bordspel|gezelschapsspel|knuffel/],
  ['Linge et ménage', /wasmiddel|wasverzachter|vaatwas|afwas|\bdash\b|\bariel\b|\bdreft\b|\blenor\b|\bpersil\b|\bomo\b|soupline|robijn|finish|toiletpapier|keukenrol|keukenpapier|nalys|lotus|zakdoek|reiniger|allesreiniger|schoonmaak|wc-|ajax|mr\.? proper|cillit|geurparels|geurbooster|remy|mousse de lin|vuilniszak|\bsun\b|coral/],
  ['Hygiène et beauté', /shampoo|douche|deo\b|deodorant|tandpasta|tandenborstel|mondwater|scheer|zeep|haar(?!ing)|gezicht|crème.*(huid|gezicht)|parfum|eau de|maandverband|tampon|urineverlies|hygiëne voor|vitamine|gillette|nivea|axe\b|dove\b|sanex|palmolive|listerine|oral-b|colgate|kerststukje(?!)/],
  ['Alcool', /\bwijn|champagne|cava\b|prosecco|cr[eé]mant|\bbier|\bgin\b|rum\b|whisky|wodka|vodka|jenever|lik(eu|ö)r|aperitief (?!hap)|jupiler|stella|leffe|duvel|chablis|montalcino|bacardi|aperol|martini(?! 0)|porto\b|bubbels|blikjes absolut|crodino|st[eë]lz|feestwijn|wijnen|montaignan|undurraga|blanc de blancs|cornet|desperados|hoegaarden|pinot|merlot|chardonnay|sauvignon|bordeaux|rioja/],
  ['Boissons', /water\b|spa\b|frisdrank|\bcola|coca|fanta|sprite|\bsap\b|sinaasappelsap|limonade|ice[- ]?tea|lipton|pepsi|red bull|energy|siroop|siropen|volvic|bru\b|evian|vittel|0[.,]0|alcoholvrij|smoothie|kidibul|tonic|schweppes|oasis|capri/],
  ['Surgelés', /wagner|dr\. oetker|belviva|duca\b/],
  ['Viande et poisson', /vlees|gehakt|kip|varken|rund|biefstuk|steak|entrec|chateaubriand|worst|spek|ham\b|kalkoen|lam\b|lams|kalf|gourmet|fondue|gevogelte|burger|spare|zalm|\bvis\b|zwan\b|cordon|scampi|garnaal|garnalen|oester|creuse|mossel|kabeljauw|tonijn|jakobs|foie|carpaccio|charcuterie|filet|eend|pat[eé]\b|paté|beenhouwerij|calamares|gerookte|haring/],
  ['Frais', /kaas|kazen|melk|yoghurt|boter\b|room\b|dessert|pudding|mousse|danette|eieren|emment|gouda|mozzarella|camembert|brie\b|pasta vers|verse pasta|gevulde pasta|tapas|borrelbakje|hapjes|salade|wrap|heks|maaltijd|deeg|soep vers|flan|alpro|hummus|dip\b|quiche/],
  ['Fruits et légumes', /appel|peer|peren|banaan|sinaas|mandarijn|citroen|druif|druiven|bes(?!t)|bessen|framboos|aardbei|mango|avocado|ananas|kaki|kiwi|passie|meloen|tomaat|tomaten|paprika|wortel|broccoli|bloemkool|salade|sla\b|witloof|\bprei|\bui\b|uien|lychee|bessen|champignon|courgette|aardappel|krieltjes|groente|spinazie|bonen|sperziebonen|venkel|fruit/],
  ['Électronique', /stofzuiger|\btv\b|televisie|laptop|iphone|samsung|galaxy|wasmachine|droogkast|koelkast|diepvriezer|\b(?:inbouw|combi)?oven$|airfryer|friteuse|koffiezet|espresso|waterkoker|broodrooster|blender|mixer|strijkijzer|speaker|koptelefoon|oortjes|batterijen|verwarming|kachel|elektr(?!onische kluis)|smartwatch|dyson|philips.*(lamp|tand)|domo|gril|raclette-?toestel|camera|playstation|nintendo|multistyler|tondeuse/],
];
/** Rayon deviné avec le nom néerlandais ; les magasins de déco et de bricolage vont dans Maison. */
export function rayon(titre, type) {
  const t = titre.toLowerCase(), maison = /doe-het|bouw|wonen|meubel|tuin|discount|slapen/i.test(type);
  if (maison) return RAYON.find(([k, r]) => ['Animaux', 'Électronique', 'Jouets', 'Linge et ménage', 'Bébé et enfants'].includes(k) && r.test(t))?.[0] || 'Maison';
  if (/elektron/i.test(type)) return 'Électronique';
  if (/droger|beauty|schoonheid/i.test(type)) return RAYON.find(([k, r]) => !/Fruits|Viande|Frais/.test(k) && r.test(t))?.[0] || 'Hygiène et beauté';
  return RAYON.find(([, r]) => r.test(t))?.[0] || (/trui|t-shirt|rek\b|jas\b|broek|hemd|sokken|pyjama|dekbed|kussen|pan\b|pannen|glazen|kaars|plant|orchidee|handdoek|servies|boxershort|kerstversiering|lamp|tex\b/.test(t) ? 'Maison' : 'Épicerie');
}

const TAILLE = /(?:\d+\s?x\s?){0,2}\d+(?:[.,]\d+)?(?:\s?(?:–|-|tot|of|à)\s?\d+(?:[.,]\d+)?)?\s?(?:kg|gram|gr|g|ml|cl|liter|l|cm|m²)\b/i;
/** Nom court en néerlandais : sans parenthèses, formats ni « alle soorten ». C'est lui qu'on traduit. */
export function nomCourt(t) {
  return t.replace(/\([^)]*\)/g, ' ').replace(/,?\s*alle (?:soorten|varianten).*$/i, '').replace(/^(?:Op )?alle /i, '').replace(/^Producten /, '')
    .replace(/,?\s*(?:fles|blik)?\s*\d+\s+(?:zakken|flessen|sets|schalen|doosjes|dozen|pakken|tubes|netjes|bakjes|stuks|potten|blikjes|flesjes|rollen|kruiken)(?:\s+van\b.*)?$/i, '')
    .replace(/,\s*(?:verpakking|doos|zak|pot|fles|blik|pak|beker|schaal|bakje|tube|doosje|set|kist)\s+(?:ca\.? ?|van )?\d.*$/i, '')
    .replace(new RegExp(String.raw`,?\s*(?:ca\.? |±\s?)?` + TAILLE.source + '(?! ?x)', 'gi'), ' ').replace(/,?\s*(?:±\s?)?\b\d+(?:[-–]\d+)?[- ]?(?:stuks?|doseringen|dosissen|wasbeurten|stk|delig|jaar batterij)\b/gi, ' ')
    .replace(/\s+(?:vb|bv|bijv)\..*$/i, '').replace(/[*±]/g, ' ').replace(/\s+/g, ' ').replace(/\bof (?:of|in poederzakjes)\b/g, 'of').replace(/\s+,/g, ',').replace(/,(?:\s*,)+/g, ',').replace(/(?:\s+(?:of|en|van|per|vanaf)|[\s,:–-])+$/i, '').replace(/^[\s,]+/, '').trim();
}

/** Règle de Kortibel : un produit offert (au moins 1 sur 4), ou au moins la moitié du prix. */
export const vraie = (mecanique, prix, normal) => { const m = /(\d+)\s*\+\s*(\d+) grat/.exec(mecanique || ''); return m ? +m[2] / (+m[1] + +m[2]) >= .25 : 1 - prix / normal >= .495; };

/** Transforme une fiche en promo, ou donne la raison du refus. */
export function lire(f) {
  if (HORS.test(f.magasin)) return { rejet: 'pas un magasin suivi' };
  const d = periode(f.periode); if (!d) return { rejet: 'dates' };
  const tout = [f.titre, f.promo, f.tag, f.texte].join(' | ');
  if (/enkel bij aankoop van een|cashback/i.test(tout)) return { rejet: 'sous condition' };
  const g = /(\d+)\s*\+\s*(\d+)\s*(?:gratis|gratuit)/i.exec(tout) || (/2e gratis/i.test(tout) ? [0, 1, 1] : null), gr = g && [+g[1], +g[2]];
  const x = prix(f, gr); if (!x) return { rejet: gr ? 'gratuit sans prix sûr' : 'pas de prix barré' };
  const mecanique = gr ? `${gr[0]}+${gr[1]} gratuit${gr[1] > 1 ? 's' : ''}` : `-${Math.round((1 - x.prix / x.normal) * 100)} %`;
  if (!vraie(mecanique, x.prix, x.normal)) return { rejet: 'remise trop petite' };
  const ex = /\b(vb|bv|bijv)\.|prijsvoorbeeld/i.test(tout) ? 'Ex. : ' : '', brut = f.titre + ' ' + f.texte, utile = f.titre.replace(/\((?:uitgezonderd|m\.u\.v\.|behalve)[^)]*\)/gi, '');
  const ta = (/\d+ x \d+ x \d+(?:,\d+)? ?(?:L|cl|ml)\b/i.exec(utile) || TAILLE.exec(utile))?.[0]?.replace(/\bgram\b|\bgr\b/i, 'g').replace(/\bliter\b/i, 'L').replace(/(\d)\s?l\b/i, '$1 L').replace(/\s?(?:tot|of|–|-)\s?(?=\d)/, ' à ').replace(/(\d)(?=(?:kg|g|ml|cl|cm)\b)/i, '$1 ');
  const nbp = gr ? gr[0] + gr[1] : 0, st = /(\d+)[- ]?(?:stuks|delig)/i.exec(utile)?.[1];
  const lot = !ta ? (nbp || st) ? `${nbp || st} pièces` : '1 pièce' : !nbp ? ta : /cm$/.test(ta) ? `${nbp} pièces, ${ta}` : new RegExp(`^${nbp} x `).test(ta) ? ta : / à /.test(ta) ? `${nbp} pièces de ${ta}` : `${nbp} x ${ta}`;
  const detail = x.kilo ? 'Le kilo' : `${ex}${lot}${/enkel in de hypermarkten/i.test(brut) ? ', en hypermarché' : /alleen in de winkel/i.test(brut) ? ', en magasin seulement' : /online only|enkel online|alleen online/i.test(brut) ? ', en ligne seulement' : ''}${x.vanaf ? ', dès ce prix' : ''}`;
  const u = /(\d+,\d\d)\s?\/\s?(kg|l)\b/i.exec(f.texte), c = CARTE.map(([r, v]) => { const m = r.exec(tout); return m && (typeof v === 'string' ? v : v(m)); }).find(Boolean) || (f.magasin === 'Albert Heijn' ? 'avec la carte Bonus' : undefined);
  return { promo: { magasin: f.magasin, nl: nomCourt(f.titre) || f.titre, rayon: rayon(f.titre, f.type), mecanique, prix: x.prix, normal: x.normal, detail, ...(u && !x.kilo ? { unite: `${u[1]} €/${u[2].toLowerCase() === 'l' ? 'L' : 'kg'}` } : {}), ...d, ...(c ? { carte: c } : {}), ...(/adviesprijs/i.test(tout) ? { conseille: true } : {}) } };
}
