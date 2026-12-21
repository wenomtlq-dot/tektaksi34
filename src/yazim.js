// Yazım hatası toleransı: müşterinin yazdığı yer adını İstanbul ilçe, mahalle/semt ve bilinen yer adlarıyla karşılaştırır.
// Karar: tam eşleşme → dokunulmaz; tek ve güçlü aday → sormadan düzeltilir; birden çok yakın aday ya da zayıf eşleşme → öneri (fiyat verilmez).
// Mahalle/semt listesi: src/yerler.json (kaynağı dosyanın içinde yazılı).
import YERLER from "./yerler.json";

const kucuk = (s) => String(s || "").toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").trim();
export const sade = (s) => kucuk(s).replace(/[ıi̇îí]/g, "i").replace(/ğ/g, "g").replace(/[üûú]/g, "u").replace(/ş/g, "s").replace(/[öó]/g, "o").replace(/ç/g, "c").replace(/[âáà]/g, "a").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const bitisik = (s) => s.replace(/ /g, "");

// Adın yanında kalabilen, yer anlamı taşımayan kelimeler (kısaltmalar dahil)
const DOLGU = new Set(["mh", "mah", "mahallesi", "mahalle", "mahalesi", "mahhalesi", "mahallesı", "mahleesi", "istanbul", "ist", "ilcesi", "ilce", "ilcede", "semti", "semt",
  "tarafi", "taraflari", "civari", "bolgesi", "bolge", "ici", "icinde", "ve", "de", "da"]);
// Yerin tam noktası değil, yakınını gösteren kelimeler ("Sazlıbosna Merkez", "Sazlıbosna TOKİ"): mahalle noktası alınır
const YAKIN = new Set(["merkez", "merkezi", "meydan", "meydani", "toki", "tokisi", "konutlari", "konutlar", "evleri", "sitesi", "sit", "koyu", "koy"]);
// Sokak / işletme gibi kelimeler: bunlar varsa yazı bir adres/işletmedir, bulanık eşleme yapılmaz (ilçe düzeltmesi hariç)
const ADRES = /^(cad|cd|cadde|caddesi|sok|sk|sokak|sokagi|bulvar|bulvari|blv|no|apt|apartmani|avm|hastane|hastanesi|hst|otel|hotel|residence|rezidans|plaza|metro|metrosu|metrobus|istasyon|istasyonu|durak|duragi|havalimani|otogar|otogari|cami|camii|okul|okulu|universite|universitesi|kampus|mall|center|carsi|carsisi|terminal|iskele|iskelesi|marina|stadyum|stadi|park|parki|sanayi|sanayisi|osb|is|merkezi|kat|daire|blok)$/;
// Yön ekleri ("esenyurdan", "15 temmuza"): kelimenin tam karşılığı yoksa ek atılmış hâli de denenir
const EKLER = ["ndan", "nden", "dan", "den", "tan", "ten", "nda", "nde", "ya", "ye", "na", "ne", "da", "de", "ta", "te", "a", "e"];

// Kısıtlı Damerau-Levenshtein (yer değiştirme dahil); sinir aşılınca erken çıkar
export function mesafe(a, b, sinir) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > sinir) return sinir + 1;
  const n = a.length, m = b.length;
  let p2 = null, p = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const c = [i];
    let enAz = i;
    for (let j = 1; j <= m; j++) {
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      c.push(v);
      if (v < enAz) enAz = v;
    }
    if (enAz > sinir) return sinir + 1;
    p2 = p; p = c;
  }
  return p[m];
}
// Yazı ile ad arasındaki fark: düzenleme mesafesi; sondaki eksik harfler ("esenyur", "osmani") de düzenleme sayılır
function fark(yazi, ad) {
  const L = ad.length, s = L >= 8 ? 2 : 1;
  return mesafe(yazi, ad, s + 1);
}
// Güçlü eşleşme: kısa adlarda 1, uzun adlarda 2 harf fark (4 harfli adlarda yalnız ilçe adı). L: yazı ve adın uzun olanı
function gucluMu(f, L, tur) {
  if (f === 0) return true;
  if (f === 1) return L >= 5 || (L === 4 && tur === "ilce");
  if (f === 2) return L >= 9;
  return false;
}
// Öneri listesine girebilecek en çok fark
const oneriSiniri = (L) => (L < 4 ? 0 : L < 6 ? 1 : L < 10 ? 2 : 3);

/* ---------- dizin (ilk çağrıda kurulur) ---------- */
// Harf sayımı: iki yazının harf sayıları farkının yarısı düzenleme mesafesinin alt sınırıdır (hızlı eleme)
const harfSay = (k) => { const h = new Uint8Array(37); for (let i = 0; i < k.length; i++) { const c = k.charCodeAt(i); h[c >= 97 && c <= 122 ? c - 97 : c >= 48 && c <= 57 ? c - 22 : 36]++; } return h; };
const harfFark = (a, b, sinir) => { let t = 0; for (let i = 0; i < 37; i++) { t += Math.abs(a[i] - b[i]); if (t > sinir * 2) return t; } return t; };
let D = null;
const mesafeKm = (a, b) => {
  const r = Math.PI / 180, dl = (b[0] - a[0]) * r, dn = (b[1] - a[1]) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dn / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};
// bag: { ilceler: {sade: ad}, ilceNokta: {ad: [lat, lon]}, yerler: {sade: ad}, yerGenel: Set, iller: {sade: ad} }
function dizin(bag) {
  if (D) return D;
  const kayit = []; // {k: sade bitişik, s: sade, ad, ilce, tur, n}
  const ekle = (s, o) => { if (s && s.length >= 3) { const k = bitisik(s); kayit.push({ s, k, h: harfSay(k), ...o }); } };
  for (const [s, ad] of Object.entries(bag.ilceler || {})) ekle(s, { ad, ilce: ad, tur: "ilce", n: (bag.ilceNokta || {})[ad] || null });
  for (const [ilce, l] of Object.entries(YERLER.ilce || {})) {
    for (const x of l) {
      const ad = x[0], s = sade(ad).replace(/\b(mahallesi|mahalle|mah|mh)\b/g, " ").replace(/\s+/g, " ").trim();
      const o = { ad, ilce, tur: "mahalle", n: x[1] != null ? [x[1], x[2]] : null, resmi: x[3] === 1 };
      ekle(s, o);
      // "Yenibosna Merkez" → "Yenibosna" adıyla da bulunur (ilçe adıyla aynıysa eklenmez: "Arnavutköy Merkez")
      const kisa = s.replace(/ merkez$/, "");
      if (kisa !== s && kisa.length >= 4 && !(bag.ilceler || {})[kisa]) ekle(kisa, o);
    }
  }
  for (const [s, ad] of Object.entries(bag.yerler || {})) if (!(bag.yerGenel && bag.yerGenel.has(s))) ekle(s, { ad, ilce: "", tur: "yer", n: null });
  for (const [s, ad] of Object.entries(bag.iller || {})) ekle(s, { ad, ilce: "", tur: "il", n: null });
  // tam eşleşme haritası (sade ve bitişik)
  const tam = new Map();
  for (const r of kayit) { for (const k of [r.s, r.k]) { if (!tam.has(k)) tam.set(k, []); tam.get(k).push(r); } }
  // tek kelime sözlüğü: yazıdaki kelimenin bilinen bir ad parçası olup olmadığı
  const kelime = new Set();
  for (const r of kayit) for (const w of r.s.split(" ")) kelime.add(w);
  // uzunluğa göre gruplar (bulanık aramada yalnız yakın uzunluktakiler taranır); ilçe adları ayrıca
  const boy = [];
  for (const r of kayit) (boy[r.k.length] = boy[r.k.length] || []).push(r);
  D = { kayit, tam, kelime, boy, ilceler: kayit.filter((r) => r.tur === "ilce") };
  return D;
}

// Aynı adlı yerler birbirine bu kadar yakınsa tek yer sayılır (fiyat farkı küçük; ör. Bağcılar ve Esenler'deki 15 Temmuz)
const AYNI_KM = 6;
// Aynı ad + ilçe (ya da birbirine AYNI_KM'den yakın aynı adlı yerler) tek yer sayılır
const kok = (ad) => bitisik(sade(ad).replace(/ merkez$/, "")); // "Halkalı Merkez" = "Halkalı", "Hacı Kasım" = "Hacıkasım"
function yerAnahtar(r) { return r.tur + "|" + kok(r.ad) + "|" + r.ilce; }
function tekle(liste) {
  const out = [];
  for (const r of liste) {
    const v = out.find((o) => o.tur === r.tur && kok(o.ad) === kok(r.ad) && (o.ilce === r.ilce || (o.n && r.n && mesafeKm(o.n, r.n) < AYNI_KM)));
    if (v) { if (!v.n && r.n) v.n = r.n; if (r.f < v.f) v.f = r.f; continue; }
    out.push({ ...r });
  }
  return out;
}

// Bir kelime dizisine (span) uyan adlar: [{...kayit, f}] (en çok sinir farkla)
function adAra(D, s, tamZorunlu, sadeceIlce) {
  const k = bitisik(s), out = [];
  for (const r of D.tam.get(s) || []) out.push({ ...r, f: 0 });
  for (const r of D.tam.get(k) || []) if (!out.some((o) => o.ad === r.ad && o.ilce === r.ilce && o.tur === r.tur)) out.push({ ...r, f: 0 });
  if (out.length || tamZorunlu) return out;
  const L = k.length, sinir = oneriSiniri(L);
  if (!sinir) return out;
  const h = harfSay(k), liste = sadeceIlce ? D.ilceler : [];
  if (!sadeceIlce) for (let b = Math.max(0, L - sinir); b <= L + sinir; b++) if (D.boy[b]) for (const r of D.boy[b]) liste.push(r);
  for (const r of liste) {
    if (Math.abs(r.k.length - L) > sinir) continue;
    if (harfFark(h, r.h, sinir) > sinir * 2) continue;
    if (r.tur === "il" && r.k.length < 5) continue;
    const f = fark(k, r.k);
    if (f <= (r.tur === "il" ? Math.min(1, sinir) : sinir)) out.push({ ...r, f }); // il dışı adlarda yalnız 1 harf fark
  }
  return out;
}

/* Ana çözümleyici.
   metin: yer yazısı (ilçe adı içinde olabilir), ilceYazi: ayrı ilçe alanı (asistan).
   Dönen: null (dokunulmaz) ya da
   { tur: "tam" | "duzeltme" | "oneri", yer: {ad, ilce, tur, n} (tam/duzeltme), aday: [{ad, ilce, tur}], ilce, yakin: true (merkez/toki gibi ek vardı), metin }
   sec.ayniAdSor (asistan): "Fatih Mahallesi" gibi "mahallesi" ile yazılmış ilçe adı, o adlı mahallelerin sorusuna döner (ilçeye düşmez). */
const MAH_KELIME = new Set(["mh", "mah", "mahallesi", "mahalle", "mahalesi", "mahhalesi", "mahallesı", "mahleesi"]);
export function yazimCoz(metin, ilceYazi, bag, sec) {
  const D0 = dizin(bag);
  const ham = sade(metin);
  if (!ham) return null;
  let kel = ham.split(" ").filter((w) => !DOLGU.has(w));
  if (!kel.length) return null;
  // Adres/işletme kelimesi varsa (cadde, sokak, AVM…) bulanık eşleme yapılmaz
  const adresVar = kel.some((w) => ADRES.test(w)) || /\b\d+\s*(no|nolu|numara)\b/.test(ham);
  // 1) İlçe: ayrı alan ya da yazıdaki ilçe adı (tam ya da güçlü bulanık)
  let ilce = null, ilceDuzeltme = false;
  const ilceBul = (s, sadeceTam) => {
    const l = adAra(D0, s, sadeceTam, true).filter((r) => r.tur === "ilce");
    if (!l.length) return null;
    const en = Math.min(...l.map((r) => r.f)), b = tekle(l.filter((r) => r.f === en));
    if (b.length !== 1 || !gucluMu(en, b[0].k.length, "ilce")) return null;
    // Bulanık ilçe adı başka bir tam adla (mahalle/semt) çakışıyorsa ilçe sayılmaz
    if (en > 0 && (D0.tam.get(s) || []).length) return null;
    return { ad: b[0].ad, f: en };
  };
  if (ilceYazi) { const s = sade(ilceYazi).replace(/\b(ilcesi|ilce|istanbul)\b/g, " ").trim(); const r = s ? ilceBul(s) : null; if (r) { ilce = r.ad; ilceDuzeltme = r.f > 0; } }
  // Yazıdaki ilçe kelimeleri (1-2 kelime). Tek kelimelik yazı ilçeye düşerse ilçe sonucu verilir.
  const kalan = [];
  for (let i = 0; i < kel.length;) {
    let bulundu = null;
    for (const n of [2, 1]) {
      if (i + n > kel.length) continue;
      const s = kel.slice(i, i + n).join(" ");
      // tam ilçe adı; bulanık yalnız 5+ harfli kelimede ve kelime başka bilinen bir ad değilse
      let r = ilceBul(s, true);
      if (!r && bitisik(s).length >= 5 && !D0.kelime.has(s)) r = ilceBul(s, false);
      if (!r) { for (const ek of EKLER) { if (s.length - ek.length >= 5 && s.endsWith(ek) && !D0.kelime.has(s)) { r = ilceBul(s.slice(0, -ek.length), false); if (r) { r.f = Math.max(r.f, 1); break; } } } }
      if (r && (!ilce || ilce === r.ad)) { bulundu = { n, r }; break; }
    }
    if (bulundu) { if (!ilce) { ilce = bulundu.r.ad; ilceDuzeltme = bulundu.r.f > 0; } i += bulundu.n; }
    else kalan.push(kel[i++]);
  }
  // Yalnız ilçe yazılmış (düzeltilmiş olabilir): "esenyur", "zeytnburnu"
  const yakinVar = kalan.some((w) => YAKIN.has(w));
  const ad = kalan.filter((w) => !YAKIN.has(w));
  if (!ad.length) {
    if (!ilce) return null;
    // Asistan: "Fatih Mahallesi" (ilçe yazılmadan, "mahallesi" kelimesiyle) → başka ilçelerdeki aynı adlı mahalleler
    if (sec && sec.ayniAdSor && !ilceYazi && !ilceDuzeltme && ham.split(" ").some((w) => MAH_KELIME.has(w))) {
      const ozetM = (r) => ({ ad: r.ad, ilce: r.ilce, tur: r.tur });
      const ml = tekle((D0.tam.get(sade(ilce)) || D0.tam.get(bitisik(sade(ilce))) || []).filter((r) => r.tur === "mahalle" && r.ilce !== ilce).map((r) => ({ ...r, f: 0 })));
      const yazilan = String(metin || "").slice(0, 80);
      if (ml.length === 1) return { tur: "tam", yer: { ad: ml[0].ad, ilce: ml[0].ilce, tur: "mahalle", n: ml[0].n }, ilce: ml[0].ilce, aday: [ozetM(ml[0])], yazilan };
      if (ml.length > 1) return { tur: "oneri", ilce, aday: ml.slice(0, 3).map(ozetM), ayniTum: ml.map((r) => ({ ...ozetM(r), n: r.n })), zayif: ml.length < 3, ayniAd: true, yazilan };
    }
    return { tur: ilceDuzeltme ? "duzeltme" : "tam", yer: { ad: ilce, ilce, tur: "ilce" }, ilce, aday: [], yazilan: String(metin || "").slice(0, 80) };
  }
  if (adresVar) return ilceDuzeltme ? { tur: "duzeltme", sadeceIlce: true, ilce, aday: [], yazilan: String(metin || "").slice(0, 80) } : null;
  if (ad.length > 5) return null;
  // 2) Ad parçası: kelime dizilerinden biri ad, geri kalanlar aynı ilçedeki başka bir ad (ipucu: "15 tammuz güneşli") olabilir
  const adaylar = [];
  for (let n = Math.min(ad.length, 4); n >= 1; n--) {
    for (let i = 0; i + n <= ad.length; i++) {
      const s = ad.slice(i, i + n).join(" ");
      let l = adAra(D0, s, false);
      // Son kelimedeki yön eki ("15 tammuza", "osmaniden"): tam karşılık yoksa ek atılmış hâli de denenir (en az 1 fark sayılır)
      if (i + n === ad.length && !l.some((r) => r.f === 0)) {
        for (const ek of EKLER) {
          if (s.length - ek.length < 5 || !s.endsWith(ek)) continue;
          const e = adAra(D0, s.slice(0, -ek.length), false).map((r) => ({ ...r, f: Math.max(r.f, 1), yu: bitisik(s.slice(0, -ek.length)).length }));
          if (!e.length) continue;
          const enAz = Math.min(...e.map((r) => r.f));
          if (!l.length || enAz < Math.min(...l.map((r) => r.f))) { l = e; break; }
        }
      }
      if (!l.length) continue;
      const geri = ad.slice(0, i).concat(ad.slice(i + n));
      // geri kalan kelimeler: ipucu adı (tam) olmalı
      let ipucuIlceler = null;
      if (geri.length) {
        const g = geri.join(" ");
        const ip = (D0.tam.get(g) || D0.tam.get(bitisik(g)) || []).filter((r) => r.tur === "mahalle" || r.tur === "ilce");
        if (!ip.length) continue;
        ipucuIlceler = new Set(ip.map((r) => r.ilce));
      }
      for (const r of l) {
        if (r.tur === "il" && (ilce || geri.length)) continue;
        if (r.tur === "ilce" && (geri.length || (ilce && r.ad !== ilce))) continue;
        const ilceUyar = !ilce || !r.ilce || r.ilce === ilce;
        const ipucuUyar = !ipucuIlceler || ipucuIlceler.has(r.ilce);
        let bas = 0; const kk = bitisik(s); while (bas < kk.length && bas < r.k.length && kk[bas] === r.k[bas]) bas++;
        adaylar.push({ ...r, ilceUyar, ipucuUyar, uz: n, bas, ipucu: !!ipucuIlceler, pos: i, yu: r.yu || kk.length });
      }
    }
    if (adaylar.some((r) => r.f === 0 && r.ilceUyar && r.ipucuUyar)) break; // tam eşleşme bulunduysa daha kısa diziler denenmez
  }
  // Yalnız il dışı adlara zayıf benzerlik: öneri yapılmaz (aramaya bırakılır)
  if (adaylar.length && adaylar.every((r) => r.tur === "il") && !adaylar.some((r) => r.f === 0 || gucluMu(r.f, r.k.length, r.tur))) adaylar.length = 0;
  if (!adaylar.length) return ilceDuzeltme ? { tur: "duzeltme", sadeceIlce: true, ilce, aday: [], yazilan: String(metin || "").slice(0, 80) } : null;
  // Sıralama: ilçe ve ipucu uyumu, fark, uzun dizi, tür (ilçe > bilinen yer > mahalle)
  const turSira = { ilce: 0, yer: 1, il: 1, mahalle: 2 };
  adaylar.sort((a, b) => (b.ilceUyar - a.ilceUyar) || (b.ipucuUyar - a.ipucuUyar) || (a.f - b.f) || (b.uz - a.uz) || (b.bas - a.bas) || (turSira[a.tur] - turSira[b.tur]) || ((b.resmi ? 1 : 0) - (a.resmi ? 1 : 0)));
  const en = adaylar[0];
  const ayni = tekle(adaylar.filter((r) => r.ilceUyar === en.ilceUyar && r.ipucuUyar === en.ipucuUyar && r.f === en.f && r.uz === en.uz));
  const ozet = (r) => ({ ad: r.ad, ilce: r.ilce, tur: r.tur });
  // Öneri: ilçe uyanlar; İstanbul içi aday varsa il dışı adlar önerilmez
  const oneriListe = () => {
    let l = adaylar.filter((r) => r.ilceUyar || !adaylar.some((x) => x.ilceUyar));
    if (l.some((r) => r.tur !== "il")) l = l.filter((r) => r.tur !== "il");
    return tekle(l).slice(0, 3).map(ozet);
  };
  const sonuc = (tur, r) => ({ tur, yer: r ? { ad: r.ad, ilce: r.ilce, tur: r.tur, n: r.n } : undefined, ilce: (r && r.ilce) || ilce, yakin: yakinVar || undefined,
    aday: tur === "oneri" ? oneriListe() : ayni.slice(0, 3).map(ozet), yazilan: String(metin || "").slice(0, 80), ilceDuzeltme: ilceDuzeltme || undefined });
  const uyumlu = en.ilceUyar && en.ipucuUyar;
  if (en.f === 0 && uyumlu) {
    // Tam ad bilinen bir yerse (Taksim) o alınır; aynı adlı birbirinden uzak birden çok yer (ilçe yazılmadan) → sorulur
    const by = ayni.find((r) => r.tur === "yer" || r.tur === "ilce");
    if (by) return sonuc(ilceDuzeltme ? "duzeltme" : "tam", by);
    let ist = ayni.filter((r) => r.tur !== "il");
    // "Florya Şenlikköy", "Bağcılar Güneşli" gibi aynı ilçede iki tam ad: sondaki (daha ayrıntılı) ad alınır
    if (ist.length > 1 && ist.every((r) => r.ipucu) && new Set(ist.map((r) => r.ilce)).size === 1) ist = [ist.reduce((m, r) => (r.pos > m.pos ? r : m))];
    // 3 ve daha çok ayrı yer (Cumhuriyet, Göztepe…): hemen sorulur. 2 yer: önce harita araması (en bilinen olanı bulur), bulamazsa sorulur.
    // ayniTum: tüm ayrı yerler, noktalarıyla (asistan en bilineni öne alıp sorar; karşı uca uzaklıkları karşılaştırır)
    if (ist.length > 1) return { ...sonuc("oneri"), aday: ist.slice(0, 3).map(ozet), ayniTum: ist.map((r) => ({ ...ozet(r), n: r.n })), zayif: ist.length < 3, ayniAd: true };
    if (ist.length === 1) return sonuc(ilceDuzeltme ? "duzeltme" : "tam", ist[0]);
    return sonuc(ilceDuzeltme ? "duzeltme" : "tam", ayni[0]);
  }
  if (uyumlu && ayni.length === 1 && gucluMu(en.f, Math.max(en.k.length, en.yu), en.tur)) {
    // Güçlü adayın yanında aynı yakınlıkta başka güçlü aday varsa sorulur (ör. iki ayrı mahalle)
    const ikinci = tekle(adaylar.filter((r) => r.ilceUyar && r.ipucuUyar)).filter((r) => yerAnahtar(r) !== yerAnahtar(en) && !(r.n && en.n && kok(r.ad) === kok(en.ad) && mesafeKm(r.n, en.n) < AYNI_KM));
    if (!ikinci.some((r) => r.f <= en.f)) return sonuc("duzeltme", ayni[0]);
  }
  // Zayıf/belirsiz bulanık eşleşme: önce harita araması denenir; o da bulamazsa öneri sorulur
  return { ...sonuc("oneri"), zayif: true };
}
