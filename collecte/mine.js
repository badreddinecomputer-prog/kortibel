/** Lecteur de ThepromoMine : une seule page par jour, qui regroupe les folders belges. Sans IA. */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', euro: '€' };
export const clair = s => String(s ?? '').replace(/<[^>]*>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, c) => String.fromCodePoint(parseInt(c, 16))).replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(+c)).replace(/&(\w+);/g, (m, e) => ENT[e] ?? m).replace(/\s+/g, ' ').trim();
/** Découpe la page en fiches brutes, telles qu'elles sont écrites. */
export function fiches(html) {
  const out = [];
  let type = '';
  for (const bloc of html.split(/(?=<section )/)) {
    const t = /data-store-type="([^"]+)"/.exec(bloc.slice(0, 400)); if (t) type = clair(t[1]);
    const ch = /^<section[^>]*data-chain="([^"]+)"/.exec(bloc); if (!ch) continue;
    for (const f of bloc.split(/<h5/).slice(1)) {
      const x = r => clair(r.exec(f)?.[1]);
      out.push({ magasin: clair(ch[1]), type, titre: clair('<h5' + f.slice(0, f.indexOf('</h5>'))), promo: x(/text-primary-ink">([\s\S]*?)<\/span>/), avant: x(/<s>([\s\S]*?)<\/s>/), periode: x(/data-testid="promo-period"[^>]*>([\s\S]*?)<\/p>/), texte: x(/<p class="break-words text-foreground">([\s\S]*?)<\/p>/), source: x(/title="Bron: ([^"]*)"/), ref: x(/data-track-promo="([^"]*)"/) });
    }
  }
  return out;
}
