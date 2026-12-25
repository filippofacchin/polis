#!/usr/bin/env node
// Aggiunge una tornata di notizie a data/notizie.json, dopo averle controllate una per una.
//
//   node strumenti/aggiorna-notizie.mjs nuove.json            controlla e inserisce
//   node strumenti/aggiorna-notizie.mjs nuove.json --prova    controlla soltanto
//
// Il file nuove.json è un elenco di notizie come descritto in strumenti/GUIDA-NOTIZIE.md.
// L'ora di inserimento la mette questo programma. L'app mostra nel feed le notizie di oggi e di ieri, in
// ordine di giorno e ora; le più importanti degli altri giorni della settimana vanno in "Ultimi giorni".
// Nella mappa una notizia resta una settimana, poi va in "Notizie passate" per tre giorni, poi sparisce.
// Qui si tolgono dal file le notizie finite e, dopo una settimana, i testi che servivano solo al feed.
// Se anche una sola notizia ha un errore non viene scritto nulla.
import {readFileSync, writeFileSync} from 'node:fs';

const RADICE = new URL('../', import.meta.url);
const ARCHIVIO = new URL('data/notizie.json', RADICE);
const GIORNI_FEED = 7; // oggi, ieri e i cinque giorni di "Ultimi giorni"
const ORE_TOTALI = (7 + 3) * 24;
const GIORNI_MASSIMI = 4;

export const TEMI = ['Politica', 'Economia', 'Ambiente', 'Diritti', 'Sport', 'Cultura', 'Spazio'];
export const ARGOMENTI = ['Istituzioni', 'Economia', 'Europa', 'Mondo', 'Voto', 'Scuola', 'Ambiente', 'Spazio', 'Musica', 'Moda', 'Sport', 'Trend', 'Personaggi famosi', 'Cinema'];
export const DISEGNI = ['pal', 'eco', 'eu', 'vote', 'fashion', 'music', 'sport', 'trend', 'star', 'cinema', 'space', 'world'];

const pagina = readFileSync(new URL('index.html', RADICE), 'utf8');
const tratto = (inizio, fine) => {
  const da = pagina.indexOf(inizio), a = pagina.indexOf(fine, da);
  if (da < 0 || a < 0) throw new Error(`In index.html manca il blocco "${inizio}"`);
  return pagina.slice(da, a);
};
const chiavi = (blocco, modello) => new Set([...blocco.matchAll(modello)].map(m => m[1]));
const FOTO = chiavi(tratto('const PHOTOS={', '\n};'), /^ (\w+):\[/gm);
const CITTA = chiavi(tratto('const CITTA={', '};'), /'?([A-ZÀ-Ý][^:',{]*)'?:\[/g);
const GLOSSARIO = chiavi(tratto('const glos=[', '\n].sort'), /^ \['([^']+)'/gm);
const mondo = {};
new Function('window', readFileSync(new URL('lib/world-110m.js', RADICE), 'utf8'))(mondo);
const PAESI = new Set(mondo.WORLD.objects.countries.geometries.map(g => g.id));

// data e ora italiane, come testo: "2026-12-25T14:30"
const aRoma = t => new Date(t).toLocaleString('sv-SE', {timeZone: 'Europe/Rome'}).replace(' ', 'T').slice(0, 16);
const giornoPrima = (giorno, k) => new Date(Date.parse(`${giorno}T12:00:00Z`) - k * 864e5).toISOString().slice(0, 10);

const chiaro = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const titoloDi = n => chiaro([n.titolo, n.evid].filter(Boolean).join(' '));

function errori(n, ora) {
  const e = [];
  const testo = (nome, v, min, max) => {
    if (typeof v !== 'string' || !v.trim()) return e.push(`manca "${nome}"`);
    if (v.length < min || v.length > max) e.push(`"${nome}" ha ${v.length} caratteri, ne servono tra ${min} e ${max}`);
    if (/[<>]|https?:/.test(v)) e.push(`"${nome}" deve essere solo testo, senza link né codice`);
  };
  const uno = (nome, v, insieme) => { if (![...insieme].includes(v)) e.push(`"${nome}" non valido: ${v}`); };

  testo('titolo', n.titolo, 3, 70);
  if (n.evid != null) testo('evid', n.evid, 3, 70);
  testo('sottotitolo', n.sottotitolo, 30, 230);
  if (!Array.isArray(n.riassunto) || n.riassunto.length < 2 || n.riassunto.length > 5) e.push('"riassunto" deve avere da 2 a 5 paragrafi');
  else {
    n.riassunto.forEach((p, i) => testo(`riassunto ${i + 1}`, p, 40, 700));
    const tot = n.riassunto.join(' ').length;
    if (tot < 350 || tot > 1900) e.push(`"riassunto" ha ${tot} caratteri, ne servono tra 350 e 1900`);
  }
  uno('tema', n.tema, TEMI);
  if (n.luogo !== 'spazio') uno('luogo', n.luogo, PAESI);
  if ((n.luogo === 'spazio') !== (n.tema === 'Spazio')) e.push('tema "Spazio" e luogo "spazio" vanno sempre insieme');
  if (n.citta != null) {
    uno('citta', n.citta, CITTA);
    if (n.luogo !== 'IT') e.push('"citta" si usa solo per l’Italia');
  }
  testo('fonte', n.fonte, 2, 40);
  let link; try { link = new URL(n.url); } catch { /* segnalato qui sotto */ }
  if (link?.protocol !== 'https:') e.push('"url" deve essere un indirizzo https');
  const giorno = Date.parse(`${n.giorno}T00:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(n.giorno ?? '') || Number.isNaN(giorno)) e.push('"giorno" deve essere una data AAAA-MM-GG');
  else if (giorno > ora + 14 * 36e5) e.push('"giorno" è nel futuro');
  else if (ora - giorno > GIORNI_MASSIMI * 864e5) e.push(`"giorno" è più vecchio di ${GIORNI_MASSIMI} giorni`);

  if (n.ora != null) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(n.ora)) e.push('"ora" deve essere un orario italiano OO:MM');
    else if (`${n.giorno}T${n.ora}` > aRoma(ora)) e.push('"ora" è nel futuro: serve l’ora della notizia o dell’articolo, non quella di un evento che deve ancora succedere');
  }

  if (n.feed) {
    const f = n.feed;
    if (n.giorno < giornoPrima(aRoma(ora).slice(0, 10), 1)) e.push('nel feed vanno solo notizie di oggi o di ieri: togli "feed" e lasciala nella mappa');
    uno('feed.argomento', f.argomento, ARGOMENTI);
    uno('feed.disegno', f.disegno, DISEGNI);
    if (f.foto != null) uno('feed.foto', f.foto, FOTO);
    testo('feed.tema', f.tema, 3, 40);
    testo('feed.domanda', f.domanda, 3, 30);
    testo('feed.breve', f.breve, 20, 160);
    testo('feed.facile', f.facile, 60, 420);
    testo('feed.come', f.come, 60, 520);
    testo('feed.perche', f.perche, 40, 420);
    testo('feed.curiosita', f.curiosita, 20, 220);
    if (!Array.isArray(f.parole) || f.parole.length < 2 || f.parole.length > 4) e.push('"feed.parole" deve avere da 2 a 4 parole');
    else f.parole.forEach(p => {
      if (Array.isArray(p)) { testo('parola', p[0], 2, 40); testo(`spiegazione di ${p[0]}`, p[1], 20, 260); }
      else if (!GLOSSARIO.has(p)) e.push(`la parola "${p}" non è nel glossario: scrivila come ["${p}", "spiegazione"]`);
    });
  }
  return e;
}

const [file, opzione] = process.argv.slice(2);
if (!file) { console.error('Uso: node strumenti/aggiorna-notizie.mjs nuove.json [--prova]'); process.exit(2); }
const nuove = JSON.parse(readFileSync(file, 'utf8'));
if (!Array.isArray(nuove) || !nuove.length) { console.error('Il file deve contenere almeno una notizia.'); process.exit(1); }

const adesso = new Date(), ora = +adesso;
const archivio = JSON.parse(readFileSync(ARCHIVIO, 'utf8'));
const tenute = archivio.notizie.filter(n => ora - Date.parse(n.inserita) < ORE_TOTALI * 36e5);
const titoli = new Set(tenute.map(titoloDi)), link = new Set(tenute.map(n => n.url)), ids = new Set(tenute.map(n => n.id));

let sbagliate = 0;
const pronte = nuove.map((n, i) => {
  const e = errori(n, ora);
  if (n.titolo && titoli.has(titoloDi(n))) e.push('c’è già una notizia con lo stesso titolo');
  if (link.has(n.url)) e.push('c’è già una notizia con lo stesso link');
  if (e.length) { sbagliate++; console.error(`✗ ${i + 1}. ${n.titolo ?? '(senza titolo)'} ${n.evid ?? ''}\n   - ${e.join('\n   - ')}`); return null; }
  titoli.add(titoloDi(n)); link.add(n.url);
  const base = `${n.giorno}-${titoloDi(n).slice(0, 48).replace(/-$/, '')}`;
  let id = base; for (let k = 2; ids.has(id); k++) id = `${base}-${k}`;
  ids.add(id);
  return {...n, id, inserita: adesso.toISOString()};
});
if (sbagliate) { console.error(`\n${sbagliate} notizie da correggere. Non ho scritto nulla.`); process.exit(1); }

const riepilogo = `${pronte.length} nuove (${pronte.filter(n => n.feed).length} nel feed, ${new Set(pronte.map(n => n.luogo)).size} luoghi), ${tenute.length} ancora in archivio, ${archivio.notizie.length - tenute.length} scadute e tolte.`;
if (opzione === '--prova') { console.log(`Tutto in ordine: ${riepilogo}`); process.exit(0); }
const alleggerite = tenute.map(n => {
  if (!n.feed || (n.giorno ?? aRoma(n.inserita).slice(0, 10)) > giornoPrima(aRoma(ora).slice(0, 10), GIORNI_FEED)) return n;
  const {feed, ...resto} = n;
  return resto;
});
const righe = [...pronte, ...alleggerite].map(n => JSON.stringify(n)).join(',\n');
writeFileSync(ARCHIVIO, `{"aggiornato":${JSON.stringify(adesso.toISOString())},"notizie":[\n${righe}\n]}\n`);
console.log(`Fatto: ${riepilogo}`);
