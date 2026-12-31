// Canlı Destek semt denetimi: okul, hastane, site gibi bir yerin semti yalnız MÜŞTERİNİN yazısından alınır.
// Müşteri semt yazmadıysa, yazı anlaşılmadıysa ya da haritadaki aynı adlı yer başka semtteyse fiyat ve kayıttan önce sorulur; semt tahmin edilmez.
import { yazimDene, disYer, ilDisiBul, bilinenYer, adliYerler, adresBul, varsayilanSemt, kusUcusu } from "./fiyat.js";
import { sade, mesafe } from "./yazim.js";

const duz = (x) => sade(String(x || "").replace(/['’`´]/g, ""));
const YER_SOZ = /^(lise|lisesi|okul|okulu|ilkokul|ilkokulu|ortaokul|ortaokulu|anaokulu|kolej|koleji|universite|universitesi|fakulte|fakultesi|kampus|kampusu|yurdu|hastane|hastanesi|klinik|klinigi|poliklinik|poliklinigi|site|sitesi|konutlari|evleri|residence|rezidans|rezidansi|plaza|avm|otel|oteli|hotel|fabrika|fabrikasi|cami|camii|adliye|adliyesi)$/;
const YER_KOK = /^(lise|okul|ilkokul|ortaokul|anaokul|kolej|universite|fakulte|kampus|yurdu|hastane|klini|poliklini|site[sy]?|konutlar|evleri|rezidans|plaza|avm|otel|hotel|fabrika|cami[iy]?|adliye)/;
const YER_IKILI = /\b(is merkezi|tip merkezi|saglik ocagi|dugun salonu|saglik merkezi)\b/;
// Semt adının yanında kalabilen, anlamı olmayan kelimeler
const BOS = new Set(["semti", "semtinde", "semt", "semtte", "tarafi", "tarafinda", "civari", "civarinda", "ilcesi", "ilcesinde", "ilce", "istanbul", "mah", "mh", "mahallesi", "mahallesinde", "mahalle", "de", "da", "deki", "daki", "te", "ta", "orada", "burada", "olan", "oradaki", "evet", "tamam", "abi", "okul", "okulu"]);
const AYRIK_CIKIS = new Set(["nden", "ndan", "den", "dan", "ten", "tan", "neden", "nedan"]); // "lisesi'nden" yazılırken ayrılan ek ("lisesi neden")
const AYRIK_VARIS = new Set(["ne", "na", "ye", "ya"]);
const EK_KES = /(ndaki|ndeki|daki|deki|taki|teki|ndan|nden|dan|den|tan|ten|nda|nde|da|de|ta|te)$/;
// Yazım benzerliğiyle semt sanılmaması gereken sık kelimeler
const SIK = new Set("merhaba selam selamlar gidecek gidilecek gidecegim gidecegiz gidelim donecek donecegiz donus hemen simdi yarin bugun sabah aksam oglen ogleden sonra saat saatte kisi kisiyiz araba arac taksi korsan fiyat fiyati ucret kadar nereye nereden hangi lutfen tesekkur tesekkurler bilmiyorum bilmem degil alinacak alacak birakacak bagaj valiz telefon numara numaram acele musteri yolcu orasi burasi haritada gorunuyor yaklasik adres konum kapisi kapisinda kapi onunde onunden onu yaninda karsisinda blok kat daire sahil nizamiye".split(" "));

// Yazı bir semt / mahalle / ilçe adı mı? → { ad, ilce, tur, n, tam } | { coklu: [ilçeler] } | { dis: true } | null
const BELLEK = new Map(); // aynı kelime bir istekte çok kez sorulur
export function semtBul(metin) {
  const k = duz(metin);
  if (BELLEK.has(k)) return BELLEK.get(k);
  if (BELLEK.size > 4000) BELLEK.clear();
  const s = semtBulHam(k);
  BELLEK.set(k, s);
  return s;
}
function semtBulHam(metin) {
  let kel = duz(metin).split(" ").filter((w) => w && !BOS.has(w));
  if (!kel.length || kel.length > 4 || kel.every((w) => /^\d+$/.test(w)) || kel.some((w) => w.length > 25)) return null;
  const dene = (t) => {
    const v = varsayilanSemt(t);
    if (v) return { ad: v[0], ilce: v[1], tur: "mahalle", n: null, tam: true };
    let r = null;
    try { r = yazimDene(t, "", { ayniAdSor: true }); } catch (e) {}
    if (!r) { const d = !/\d/.test(t) && (disYer(t) || (ilDisiBul(t) || {}).il); return d ? { ad: t, ilce: "", dis: true, tam: true } : null; }
    if (r.tur === "oneri" && r.ayniAd) return { ad: r.aday[0].ad, ilce: "", tur: "mahalle", n: null, coklu: [...new Set(r.ayniTum.map((x) => x.ilce).filter(Boolean))], tam: true };
    if (r.tur !== "tam" && r.tur !== "duzeltme") return null;
    if (r.sadeceIlce) return { ad: r.ilce, ilce: r.ilce, tur: "ilce", n: null, tam: false };
    if (!r.yer) return null;
    if (r.yer.tur === "il") return { ad: r.yer.ad, ilce: "", dis: true, tam: r.tur === "tam" };
    const ad = / Merkez$/.test(r.yer.ad) && !/merkez/.test(t) ? r.yer.ad.replace(/ Merkez$/, "") : r.yer.ad;
    return { ad, ilce: r.yer.ilce || "", tur: r.yer.tur, n: r.yer.n || null, tam: r.tur === "tam" };
  };
  const t = kel.join(" "), a = dene(t);
  if (a && a.tam) return a;
  // Yön eki atılmış hâli: "hadımköydeki", "hadımköyden", "hadımköye"
  const son = kel[kel.length - 1], bas = kel.slice(0, -1);
  for (const re of [EK_KES, /(ya|ye|na|ne)$/, /[ae]$/]) {
    const k = son.replace(re, "");
    if (k !== son && k.length >= 4) { const b = dene([...bas, k].join(" ")); if (b && b.tam) return b; }
  }
  // Ayrı yazılmış "köy": "adım köy" → "adimkoy" → Hadımköy
  const i = kel.findIndex((w, j) => j > 0 && /^koy(u|de|deki|den|e)?$/.test(w));
  if (i > 0) { const c = dene([...kel.slice(0, i - 1), kel[i - 1] + "koy", ...kel.slice(i + 1)].join(" ")); if (c) return c; }
  return a && (t.replace(/ /g, "").length >= 6 && !kel.some((w) => SIK.has(w))) ? a : null;
}
// Kelimeler içindeki semtler, sırayla: [{ s, a, b }] (yalnızTam: yazım düzeltmesi yapılmaz)
function semtler(kel, yalnizTam) {
  const out = [];
  for (let i = 0; i < kel.length; i++) {
    for (let n = Math.min(3, kel.length - i); n >= 1; n--) {
      const p = kel.slice(i, i + n);
      if (BOS.has(p[0]) || SIK.has(p[0]) || SIK.has(p[n - 1]) || p.some((w) => /^\d{3,}$/.test(w)) || (p[n - 1] === "bebek" && /^(koltu|araba)/.test(kel[i + n] || ""))) continue;
      const s = semtBul(p.join(" "));
      if (!s || (yalnizTam && !s.tam)) continue;
      // Yan yana iki ayrı semt ("hadımköyde halkalı") tek ad sayılmaz
      if (n > 1) { const x = semtBul(p[0]); if (x && x.tam && ((x.ilce && s.ilce && x.ilce !== s.ilce) || x.dis !== s.dis)) continue; }
      out.push({ s, a: i, b: i + n - 1 });
      i += n - 1;
      break;
    }
  }
  return out;
}

const yerSozVar = (t) => YER_IKILI.test(t) || t.split(" ").some((w) => YER_SOZ.test(w));
// "İbrahim Özaydın Meslek Lisesi, Hadımköy" → { ad: "İbrahim Özaydın Meslek Lisesi", alan: ["Hadımköy"], ek: [] }; okul/hastane/site gibi bir yer değilse null
export function ozelYer(metin) {
  const m = String(metin || "").trim();
  if (!m || !yerSozVar(duz(m)) || bilinenYer(m)) return null;
  const tek = semtBul(m);
  if (tek && tek.tam && !tek.dis) return null; // adın kendisi semt ("Bahçelievler")
  const o = { ad: "", alan: [], ek: [] };
  for (const p of m.split(/[,;/()\n]+/).map((x) => x.trim()).filter(Boolean)) {
    if (!o.ad && yerSozVar(duz(p))) {
      const w = p.split(/\s+/);
      let son = w.length - 1;
      while (son >= 0 && !YER_SOZ.test(duz(w[son])) && !(son > 0 && YER_IKILI.test(duz(w[son - 1] + " " + w[son])))) son--;
      const kuyruk = w.slice(son + 1).join(" ");
      if (kuyruk) (semtBul(kuyruk) ? o.alan : o.ek).push(kuyruk);
      // Başta "Atakent Mahallesi …" yazılmışsa ayrılır
      const mh = w.slice(0, son).findIndex((x) => /^(mahallesi|mah|mh)$/.test(duz(x)));
      const bas = mh > 0 && semtBul(w.slice(0, mh).join(" ")) ? mh + 1 : 0;
      if (bas) o.alan.push(w.slice(0, mh).join(" "));
      o.ad = w.slice(bas, son + 1).join(" ");
    } else if (semtBul(p)) o.alan.push(p);
    else o.ek.push(p);
  }
  return o.ad ? o : null;
}

// Yer adının kelimeler içindeki yeri: { a, b } (yazım farkı ve ek kabul edilir); yoksa null
function yerAraligi(kel, ad) {
  const y = duz(ad).split(" ").filter(Boolean);
  const es = (p, m) => p === m || (p.length >= 4 && m.startsWith(p.slice(0, Math.max(4, p.length - 2))) && m.length - p.length <= 6) || (p.length >= 5 && mesafe(p, m, 2) <= (p.length >= 8 ? 2 : 1));
  let en = null;
  for (let i = 0; i < kel.length; i++) {
    const bul = new Set();
    let son = -1;
    for (let j = i; j < kel.length && j - Math.max(son, i) <= 1; j++) { const k = y.findIndex((p, q) => !bul.has(q) && es(p, kel[j])); if (k >= 0) { bul.add(k); son = j; } else if (j === i) break; }
    if (son >= 0 && bul.size >= Math.ceil(y.length * 0.6) && (!en || bul.size > en.say)) en = { a: i, b: son, say: bul.size };
  }
  return en;
}
// Kelimenin yön eki: "cikis" (…den), "varis" (…e) ya da ""
function yonEki(w) {
  if (AYRIK_CIKIS.has(w)) return "cikis";
  if (AYRIK_VARIS.has(w)) return "varis";
  if (w.length < 6) return "";
  const s = semtBul(w);
  if (/(dan|den|tan|ten)$/.test(w) && !(s && s.tam && duz(s.ad).endsWith(w))) return "cikis";
  if (/(da|de|ta|te)$/.test(w) && s && s.tam && !duz(s.ad).endsWith(w)) { const x = semtBul(w.slice(0, -2)); if (x && x.tam && x.ad === s.ad) return ""; } // "hadımköyde"
  if (/[ae]$/.test(w) && ((YER_KOK.test(w) && /(sine|sina|eye|aya|ine|ina|ye|ya)$/.test(w)) || (s && s.tam && !duz(s.ad).split(" ").includes(w)))) return "varis";
  return "";
}
// Müşterinin mesajında bu yerin hemen yanına yazdığı semt: semt nesnesi | "belirsiz" | null
function yanindakiSemt(mesaj, ad, yon) {
  for (const parca of String(mesaj || "").split(/\n|→|>|\s[-–—]+\s/)) {
    const kel = duz(parca).split(" ").filter(Boolean), ar = yerAraligi(kel, ad);
    if (!ar) continue;
    // Sağ taraf: yer adı yön eki almadıysa ("lisesi Hadımköy", "lisesi Hadımköy'den")
    let sag = null, belirsiz = false;
    if (!yonEki(kel[ar.b]) && !(kel[ar.b + 1] && (AYRIK_CIKIS.has(kel[ar.b + 1]) || AYRIK_VARIS.has(kel[ar.b + 1])))) {
      const l = [];
      let ek = "", komsu = false;
      for (let i = ar.b + 1; i < kel.length; i++) {
        if (AYRIK_CIKIS.has(kel[i]) || AYRIK_VARIS.has(kel[i])) { ek = yonEki(kel[i]); break; }
        if (YER_KOK.test(kel[i]) && !BOS.has(kel[i])) { komsu = true; break; }
        l.push(kel[i]);
        ek = yonEki(kel[i]);
        if (ek) break;
      }
      let s = semtler(l).filter((x) => x.a <= 1 || !l.slice(0, x.a).some((w) => !BOS.has(w)));
      // Karşı ucun ekiyle biten semt öbür uca aittir ("X Lisesi Halkalı'ya": Halkalı varış)
      if (ek && ek !== (yon === "nereden" ? "cikis" : "varis")) s = s.filter((x) => x.b < l.length - 1);
      if (s.length) { if (komsu && !ek) belirsiz = true; else sag = s[0].s; }
    }
    // Sol taraf: "Hadımköy X Lisesi"; önceki yön ekine ya da başka bir yere kadar
    const l = [];
    for (let i = ar.a - 1; i >= 0; i--) { if (yonEki(kel[i]) || (YER_KOK.test(kel[i]) && !BOS.has(kel[i]))) break; l.unshift(kel[i]); }
    const sol = semtler(l, true).filter((x) => l.slice(x.b + 1).every((w) => BOS.has(w))).pop();
    if (sag) return sag;
    if (sol) return sol.s;
    if (belirsiz) return "belirsiz";
  }
  return null;
}

const EVET = /^(evet|evt|aynen|dogru|he|hee|tabi|tabii|tamam|tmm|ok|olur|oyle)\b/;
const SEMT_SORUSU = /hangi semtte|hangi ilcede|(deki|daki|teki|taki) mi/;
const ayniSemt = (a, b) => !!a && !!b && ((a.ilce && b.ilce ? a.ilce === b.ilce : true) && (duz(a.ad) === duz(b.ad) || a.tur === "ilce" || b.tur === "ilce"));

// Konuşmadan yerin semti. Yeni mesajdan eskiye bakılır; asistanın semt sorusuna verilen cevap da sayılır.
function konusmadanSemt(ad, yon, gecmis, modelAlan) {
  const r = { s: null, onay: false, bilmiyor: false, sorulan: 0, aday: null };
  let ilk = -1, ilce = null;
  gecmis.forEach((m, i) => { if (m.role === "user" && ilk < 0 && yerAraligi(duz(m.content).split(" "), ad)) ilk = i; });
  r.gecti = ilk >= 0;
  const al = (s, onay) => {
    if (!s) return false;
    if (s.tur === "ilce" && !ilce) { ilce = s; r.onay = r.onay || onay; return false; } // eski mesajda bu ilçedeki semt de yazılmış olabilir
    if (ilce) { if (s.coklu && s.coklu.includes(ilce.ilce)) s = { ...s, ilce: ilce.ilce, coklu: undefined }; else if (s.ilce !== ilce.ilce || s.tur === "ilce") return false; }
    r.s = s; r.onay = r.onay || onay;
    return true;
  };
  for (let i = gecmis.length - 1; i >= 0; i--) {
    const m = gecmis[i];
    if (m.role !== "user") continue;
    const once = gecmis[i - 1], soru = once && once.role === "assistant" ? duz(once.content) : "";
    const soruldu = SEMT_SORUSU.test(soru) && !!yerAraligi(soru.split(" "), ad);
    if (soruldu) {
      r.sorulan++;
      const c = duz(m.content), kel = c.split(" ").filter(Boolean);
      const l = semtler(kel).map((x) => x.s);
      if (l.length) {
        const iki = / ve .*hangi semtte/.test(soru), mod = l.find((s) => modelAlan.some((x) => ayniSemt(x, s)));
        const s = l.length > 1 && iki ? mod || l[yon === "nereden" ? 0 : 1] : l.length > 1 ? mod || l[0] : iki && modelAlan.length && !mod ? null : l[0];
        if (al(s, true)) break;
        if (s) continue;
      } else if (EVET.test(c)) {
        const q = String(once.content).match(/([^.?!:,]+?)['’]?(?:deki|daki|teki|taki) mi\?/), s = q ? semtBul(q[1]) : null;
        if (al(s, true)) break;
        if (s) continue;
      } else if (/\b(bilmiyorum|bilmiyoruz|bilmem|emin degilim)\b/.test(c)) r.bilmiyor = true;
      else if (!r.aday && kel.length <= 4) { let z = null; try { z = yazimDene(c, "", { ayniAdSor: true }); } catch (e) {} if (z && z.tur === "oneri" && z.aday && z.aday[0] && c.replace(/ /g, "").length >= 5 && !kel.some((w) => SIK.has(w))) r.aday = z.aday[0]; }
    }
    const y = yanindakiSemt(m.content, ad, yon);
    if (y && y !== "belirsiz" && al(y, false)) break;
    // Yerden sonraki mesajda yazılan semt ("okul Hadımköy'de"): asistanın bu uca yazdığı semtle aynıysa
    if (!y && ilk >= 0 && i > ilk && !soruldu) {
      const kel = duz(m.content).split(" ").filter(Boolean), ters = yon === "nereden" ? "varis" : "cikis";
      const x = semtler(kel, true).find((q) => modelAlan.some((a) => ayniSemt(a, q.s)) && yonEki(kel[q.b]) !== ters);
      if (x && al(x.s, false)) break;
    }
  }
  if (!r.s && ilce) r.s = ilce;
  return r;
}

const ekle = (ad, ek) => { const k = String(ad).toLocaleLowerCase("tr"), v = (k.match(/[aeıioöuü](?=[^aeıioöuü]*$)/) || ["a"])[0]; return ad + "'" + (/[fstkçşhp]$/.test(k) ? "t" : "d") + ("eiöü".includes(v) ? "e" : "a") + ek; };
const YAKIN_KM = 8;
const icinde = (d, s) => (s.n && d.n ? kusUcusu(d.n, s.n) <= YAKIN_KM : !!s.ilce && d.ilce === s.ilce);

// Bir ucun semt denetimi. y: asistanın araca yazdığı yer. → null (okul/hastane/site değil, dokunulmaz) | { soru, tur } | { yer, etiket, ad, s }
export async function semtDenetle(yon, y, gecmis) {
  if (!y || (y.il && !/istanbul/.test(sade(y.il)))) return null;
  const o = ozelYer(y.adres) || ozelYer(y.mahalle);
  if (!o) return null;
  const digerAlan = [ozelYer(y.adres) ? y.mahalle : "", y.ilce, ...o.alan].map((x) => semtBul(x)).filter(Boolean);
  const k = konusmadanSemt(o.ad, yon, gecmis || [], digerAlan);
  let s = k.s, adinda = false;
  // Yer adı konuşmada bulunamadıysa (asistan çok farklı yazdıysa): asistanın yazdığı semt müşterinin yazısında geçiyorsa alınır
  if (!s && !k.gecti) for (const m of gecmis || []) if (m.role === "user" && !s) { const x = semtler(duz(m.content).split(" ").filter(Boolean), true).find((q) => digerAlan.some((a) => ayniSemt(a, q.s))); if (x) s = x.s; }
  // Semt adın içindeyse ("Esenyurt Devlet Hastanesi") ve harita da orada buluyorsa sorulmaz
  let harita = null;
  if (!s) {
    const ic = semtler(duz(o.ad).split(" "), true);
    if (ic.some((x) => x.s.dis)) return null; // "Çorlu Devlet Hastanesi": İstanbul dışı, eski yol
    // Kişi adı da olabilen semtler (Fatih Sultan Mehmet, Kazım Karabekir…) sayılmaz; haritadaki aynı adlı yerlerin hepsi o ilçede olmalı
    const x = ic.find((q) => !q.s.coklu && q.s.ilce && duz(q.s.ad) !== "fatih");
    if (x) { harita = await adliYerler(o.ad); if (harita.length && harita.every((d) => d.ilce === x.s.ilce)) { s = x.s; adinda = true; } }
  }
  // Müşteri semti bilmiyorsa: haritada bu adla tek yer varsa onun ilçesi
  if (!s && k.bilmiyor) { harita = harita || await adliYerler(o.ad); const i = [...new Set(harita.map((d) => d.ilce).filter(Boolean))]; if (i.length === 1) { s = { ad: i[0], ilce: i[0], tur: "ilce", n: null, tam: true }; k.onay = true; } }
  if (!s) {
    if (k.aday && k.sorulan === 1) return { soru: o.ad + ", " + ekle(k.aday.ad, "ki") + " mi?", tur: "onay", ad: o.ad };
    if (k.sorulan) return { soru: o.ad + " hangi ilçede? Semtini de yazar mısınız?", tur: "ilce", ad: o.ad };
    return { soru: o.ad + " hangi semtte?", tur: "semt", ad: o.ad };
  }
  if (s.dis) return null; // İstanbul dışı: eski yol
  // Aynı adlı semt birden çok ilçede: harita bu yeri birinde buluyorsa o, yoksa sorulur
  if (s.coklu) {
    const l = await adliYerler(o.ad, s.ad), i = [...new Set(l.map((d) => d.ilce).filter((x) => s.coklu.includes(x)))];
    const mi = i.length === 1 ? i[0] : null;
    if (!mi) return { soru: o.ad + " için " + s.ad + " hangi ilçede" + (s.coklu.length <= 3 ? ": " + s.coklu.join(" / ") : "") + "?", tur: "ilce", ad: o.ad };
    s = { ...s, ilce: mi, coklu: undefined };
  }
  const yer = s.tur === "yer" ? { adres: o.ad + ", " + s.ad } : { adres: o.ad, mahalle: s.tur === "ilce" ? "" : s.ad, ilce: s.ilce };
  if (!k.onay && !adinda) {
    // Haritada aynı adlı yer yalnız başka semtteyse ya da arama başka semte düştüyse müşteriye bir kez sorulur
    const l = await adliYerler(o.ad), tasra = l.length && !l.some((d) => icinde(d, s)) && !(await adliYerler(o.ad, s.ad)).some((d) => icinde(d, s));
    let baska = tasra ? l[0].ilce : "";
    if (!tasra && s.tur !== "yer") { const r = await adresBul(yer, { ayniAdSor: true }); if (r && r.tur === "nokta" && r.ilce && !icinde({ n: r.n, ilce: r.ilce }, s) && r.ilce !== s.ilce) baska = r.ilce; }
    if (baska && baska !== s.ad) return { soru: o.ad + " haritada " + ekle(baska, "") + " görünüyor. " + ekle(s.ad, "ki") + " mi?", tur: "onay", ad: o.ad };
  }
  // Birden çok ilçede olan semt adı kayda ilçesiyle yazılır ("Atakent, Küçükçekmece")
  const cok = s.tur === "mahalle" && (semtBul(s.ad) || {}).coklu;
  const semtAdi = adinda ? "" : s.ad + (cok && s.ilce ? ", " + s.ilce : "");
  return { yer, ad: o.ad, s, ek: o.ek, semtAdi, etiket: [o.ad, ...(semtAdi ? [semtAdi] : [])].join(", ") };
}
// Kayda yazılacak metin: yer adı + müşterinin ek ayrıntısı (blok, kapı) + doğrulanan semt
export const kayitYeri = (d) => [d.ad, ...(d.ek || []), ...(d.semtAdi ? [d.semtAdi] : [])].join(", ");
// Ayrı yazılmış köy adı müşteri yazısında birleştirilir: "adım köy" → "Hadımköy" (yalnız tek ve güçlü karşılığı olan ad; "bizim köy" gibi sözlere dokunulmaz)
const KOY_ONCE = /^(bu|su|o|bir|bizim|sizin|hangi|ayni|bizde|her|yan|karsi|eski|yeni|buyuk|kucuk|asagi|yukari)$/;
export function koyBirlestir(metin) {
  return String(metin || "").replace(/([a-zçğıöşüâîû]{3,})\s+(köy|koy)(?=($|[^a-zçğıöşü]|ü|u|e|de|den|deki|ün|un))/gi, (tam, w) => {
    if (KOY_ONCE.test(duz(w))) return tam;
    const s = semtBul(w + " köy");
    return s && s.tur === "mahalle" && /koy$/.test(duz(s.ad)) && !s.coklu ? s.ad : tam;
  });
}
