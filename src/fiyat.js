// Tolga'nın fiyatlandırması 1 — km tablosu + trafikte fazla dakika.
// Mahalle/adres yoksa (sadece ilçe): iki ilçenin en yakın ve en uç noktası ayrı hesaplanır, ortası verilir.
// Yol süresi: TRAFIK_ANAHTAR (TomTom) varsa canlı/planlı trafik; yoksa harita süresi × saat katsayısı.
import ILCE from "./ilce_nokta.json";
import MESAFE from "./mesafe.json"; // "A|B": [km_yakın, dk_yakın, km_uç, dk_uç] (trafiksiz)

// Tek noktalı bilinen yerler (tabloda var)
export const YER = { "İstanbul Havalimanı": [41.2620, 28.7420], "Sabiha Gökçen": [40.9050, 29.3170], "Taksim": [41.0369, 28.9850], "Sultanahmet": [41.0054, 28.9768],
  "Esenler Otogarı": [41.0410, 28.8950], "Bostancı": [40.9640, 29.0930], "Tekirdağ": [40.9780, 27.5110], "Sakarya": [40.7731, 30.3948] };

/* ---------- km tablosu ---------- */
const TABLO = [[0, 400], [10, 400], [12, 500], [15, 600], [17, 700], [20, 800], [25, 900], [30, 1000], [35, 1100], [40, 1200], [45, 1300], [50, 1400],
  [60, 1600], [70, 1800], [80, 2000], [90, 2200], [100, 2400], [110, 2600], [120, 2800], [130, 3000], [140, 3200], [150, 3400]];

export function kmFiyat(km) {
  if (km <= 150) {
    for (let i = 1; i < TABLO.length; i++) {
      const [k1, f1] = TABLO[i - 1], [k2, f2] = TABLO[i];
      if (km <= k2) return f1 + (f2 - f1) * (km - k1) / (k2 - k1);
    }
  }
  if (km <= 300) return km * 21 * 1.10;
  if (km <= 600) return km * 20 * 1.05;
  if (km <= 1000) return km * 20 * 1.03;
  if (km <= 1500) return km * 20 * 1.02;
  if (km <= 2000) return km * 20 * 1.01;
  if (km <= 3000) return km * 20;
  if (km < 6000) return km * 19;
  return km * 18;
}

// Km başına 1 dakika dahil. Km başına 1. fazla dakika 10 TL, sonrakiler 5 TL.
export function dakikaEk(km, dk) {
  const fazla = Math.max(0, Math.round(dk) - Math.round(km));
  const ilk = Math.min(fazla, Math.round(km));
  return ilk * 10 + (fazla - ilk) * 5;
}

export function hesapla(km, dk) {
  const a = kmFiyat(km), b = dakikaEk(km, dk);
  return { km: Math.round(km * 10) / 10, dk: Math.round(dk), kmTl: Math.round(a), ekTl: b, toplam: a + b };
}

export const yuz = (x) => Math.round(x / 100) * 100;

// Vito: binek fiyatına göre kademeli fark; en az 800 TL; fiyat arttıkça Vito fiyatı düşmez
// [binek üst sınırı, fark %] — binek 1200'e kadar +%90, ... 2400'e kadar +%40, 3000'e kadar +%30, 3500'e kadar +%20, 3500 üstü +%17
export const VITO_KADEME = [[1200, 90], [1400, 80], [1600, 70], [1800, 60], [2000, 60], [2200, 50], [2400, 40], [3000, 30], [3500, 20], [Infinity, 17]];
const vitoHam = (b) => {
  const pct = VITO_KADEME.find(([ust]) => b <= ust)[1];
  return Math.max(800, Math.round((b * (100 + pct)) / 10000) * 100);
};
export function vitoFiyat(b) {
  let v = vitoHam(b);
  for (const [ust] of VITO_KADEME) if (ust <= b) v = Math.max(v, vitoHam(ust));
  return v;
}

// Gidiş-dönüş: iki yolun toplamından %10 indirim
export const GIDIS_DONUS_INDIRIM = 10;
// gidis / donus: araclar() çıktısı (her yol kendi saatiyle fiyatHesapla'dan) → araç başına { gidis, donus, toplam }
export function gidisDonus(gidis, donus) {
  const out = {};
  for (const k of Object.keys(gidis || {})) {
    if (!(donus && k in donus)) continue;
    out[k] = { gidis: gidis[k], donus: donus[k], toplam: yuz((gidis[k] + donus[k]) * (1 - GIDIS_DONUS_INDIRIM / 100)) };
  }
  return out;
}

// Araç fiyatları sitedekiyle aynı: üst segment/Doblo +%20, Vito binek fiyatına göre kademeli; kısa yolda en az ücret
export function araclar(taban) {
  const binek = Math.max(400, yuz(taban));
  return {
    binek,
    ust: Math.max(500, yuz(taban * 1.2)),
    doblo: Math.max(500, yuz(taban * 1.2)),
    vito: vitoFiyat(binek),
  };
}

/* ---------- yardımcılar ---------- */
const kucuk = (s) => String(s || "").toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").trim();
const sade = (s) => kucuk(s).replace(/[ıi̇]/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const ILCE_ADI = {};
for (const k of Object.keys(ILCE)) ILCE_ADI[sade(k)] = k;
const YER_ADI = {};
for (const k of Object.keys(YER)) YER_ADI[sade(k)] = k;
Object.assign(YER_ADI, { "ist": "İstanbul Havalimanı", "istanbul havalimani": "İstanbul Havalimanı", "yeni havalimani": "İstanbul Havalimanı", "istanbul airport": "İstanbul Havalimanı", "havalimani": "İstanbul Havalimanı",
  "saw": "Sabiha Gökçen", "sabiha": "Sabiha Gökçen", "sabiha gokcen havalimani": "Sabiha Gökçen", "sabiha gokcen havalimani saw": "Sabiha Gökçen", "esenler otogari": "Esenler Otogarı", "otogar": "Esenler Otogarı", "taksim meydani": "Taksim" });
export function bilinenYer(metin) { return YER_ADI[sade(metin).replace(/\b(istanbul)\b$/, "").trim()] || YER_ADI[sade(metin)] || null; }
ILCE_ADI["eyup"] = "Eyüpsultan"; ILCE_ADI["eyup sultan"] = "Eyüpsultan"; ILCE_ADI["izmit"] = "İzmit"; ILCE_ADI["kocaeli"] = "İzmit";

// Metin sadece bir ilçe adıysa (ör. "Esenyurt", "esenyurt ilçesi", "Şişli istanbul") ilçeyi döndürür
export function sadeceIlce(metin) {
  let s = sade(metin).replace(/\b(ilcesi|ilce|istanbul|merkez|tarafi|taraflari|civari|bolgesi)\b/g, " ").replace(/\s+/g, " ").trim();
  return ILCE_ADI[s] || null;
}

function mesafe(a, b) { // kuş uçuşu km
  const r = Math.PI / 180, dlat = (b[0] - a[0]) * r, dlon = (b[1] - a[1]) * r;
  const x = Math.sin(dlat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dlon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

// İstanbul saatine göre trafik katsayısı (trafik anahtarı yokken)
export function saatKatsayi(tarih) {
  const d = new Date(tarih.getTime() + 3 * 3600e3), h = d.getUTCHours(), g = d.getUTCDay();
  const hi = [1, 1, 1, 1, 1, 1, 1.25, 1.75, 1.85, 1.6, 1.4, 1.4, 1.4, 1.4, 1.4, 1.45, 1.6, 1.75, 1.75, 1.6, 1.4, 1.25, 1.12, 1.05];
  const hs = [1, 1, 1, 1, 1, 1, 1, 1, 1.05, 1.15, 1.3, 1.3, 1.3, 1.45, 1.45, 1.45, 1.45, 1.45, 1.45, 1.45, 1.35, 1.2, 1.1, 1.1];
  return (g === 0 || g === 6 ? hs : hi)[h];
}

const DIS_IL = new Set(["Gebze", "Darıca", "Çayırova", "Dilovası", "İzmit", "Kartepe", "Çorlu", "Çerkezköy", "Kapaklı", "Saray", "Süleymanpaşa", "Sapanca"]);
// İstanbul dışındaki tabloda olan ilçelerin ili (adres yazılınca bu ilde aranır)
const DIS_IL_IL = { "Gebze": "Kocaeli", "Darıca": "Kocaeli", "Çayırova": "Kocaeli", "Dilovası": "Kocaeli", "İzmit": "Kocaeli", "Kartepe": "Kocaeli",
  "Çorlu": "Tekirdağ", "Çerkezköy": "Tekirdağ", "Kapaklı": "Tekirdağ", "Saray": "Tekirdağ", "Süleymanpaşa": "Tekirdağ", "Sapanca": "Sakarya" };

/* ---------- İstanbul dışı yer adları ----------
   Yazıda başka bir il (ya da yakın illerin bir ilçesi) geçiyorsa aramaya "İstanbul" eklenmez, o ilde aranır;
   bulunan nokta o ilin dışındaysa fiyat verilmez. İl kodu = plaka (arama sonucundaki ISO3166-2 "TR-16" ile denetlenir). */
const IL_PLAKA = { "Adana": 1, "Adıyaman": 2, "Afyonkarahisar": 3, "Ağrı": 4, "Amasya": 5, "Ankara": 6, "Antalya": 7, "Artvin": 8, "Aydın": 9, "Balıkesir": 10,
  "Bilecik": 11, "Bingöl": 12, "Bitlis": 13, "Bolu": 14, "Burdur": 15, "Bursa": 16, "Çanakkale": 17, "Çankırı": 18, "Çorum": 19, "Denizli": 20,
  "Diyarbakır": 21, "Edirne": 22, "Elazığ": 23, "Erzincan": 24, "Erzurum": 25, "Eskişehir": 26, "Gaziantep": 27, "Giresun": 28, "Gümüşhane": 29, "Hakkari": 30,
  "Hatay": 31, "Isparta": 32, "Mersin": 33, "İstanbul": 34, "İzmir": 35, "Kars": 36, "Kastamonu": 37, "Kayseri": 38, "Kırklareli": 39, "Kırşehir": 40,
  "Kocaeli": 41, "Konya": 42, "Kütahya": 43, "Malatya": 44, "Manisa": 45, "Kahramanmaraş": 46, "Mardin": 47, "Muğla": 48, "Muş": 49, "Nevşehir": 50,
  "Niğde": 51, "Ordu": 52, "Rize": 53, "Sakarya": 54, "Samsun": 55, "Siirt": 56, "Sinop": 57, "Sivas": 58, "Tekirdağ": 59, "Tokat": 60,
  "Trabzon": 61, "Tunceli": 62, "Şanlıurfa": 63, "Uşak": 64, "Van": 65, "Yozgat": 66, "Zonguldak": 67, "Aksaray": 68, "Bayburt": 69, "Karaman": 70,
  "Kırıkkale": 71, "Batman": 72, "Şırnak": 73, "Bartın": 74, "Ardahan": 75, "Iğdır": 76, "Yalova": 77, "Karabük": 78, "Kilis": 79, "Osmaniye": 80, "Düzce": 81 };
const IL_ADI = {};
for (const k of Object.keys(IL_PLAKA)) IL_ADI[sade(k)] = k;
Object.assign(IL_ADI, { "izmit": "Kocaeli", "adapazari": "Sakarya", "afyon": "Afyonkarahisar", "antep": "Gaziantep", "urfa": "Şanlıurfa", "maras": "Kahramanmaraş", "icel": "Mersin", "antakya": "Hatay" });
// Yazıda tek başına geçince il sayılmayanlar (İstanbul'da da aynı adlı semt var): Aksaray (Fatih)
const IL_TEK_DEGIL = new Set(["aksaray"]);
// İstanbul'a yakın illerin ilçeleri (yalnız ilçe yazılınca o il + ilçe olarak aranır). İstanbul'da aynı adlı yaygın semt/mahalle olanlar yok.
const YAKIN_ILCE = {
  "Kocaeli": ["Başiskele", "Derince", "Gölcük", "Kandıra", "Karamürsel", "İzmit Merkez"],
  "Tekirdağ": ["Ergene", "Hayrabolu", "Malkara", "Marmaraereğlisi", "Muratlı", "Şarköy"],
  "Yalova": ["Altınova", "Armutlu", "Çınarcık", "Çiftlikköy", "Termal"],
  "Sakarya": ["Adapazarı", "Akyazı", "Arifiye", "Erenler", "Ferizli", "Geyve", "Hendek", "Karapürçek", "Karasu", "Kocaali", "Pamukova", "Serdivan", "Söğütlü", "Taraklı"],
  "Bursa": ["Nilüfer", "Büyükorhan", "Gemlik", "Gürsu", "Harmancık", "İnegöl", "İznik", "Karacabey", "Keles", "Kestel", "Mudanya", "Mustafakemalpaşa", "Orhaneli"],
  "Kırklareli": ["Babaeski", "Demirköy", "Kofçaz", "Lüleburgaz", "Pehlivanköy", "Pınarhisar"],
  "Edirne": ["Enez", "Havsa", "İpsala", "Keşan", "Lalapaşa", "Süloğlu", "Uzunköprü"],
  "Düzce": ["Akçakoca", "Cumayeri", "Çilimli", "Gümüşova", "Kaynaşlı", "Yığılca"],
  "Bolu": ["Gerede", "Göynük", "Kıbrıscık", "Mengen", "Mudurnu", "Seben", "Dörtdivan", "Yeniçağa"],
  "Balıkesir": ["Ayvalık", "Balya", "Bandırma", "Bigadiç", "Burhaniye", "Dursunbey", "Edremit", "Erdek", "Gömeç", "Gönen", "Havran", "İvrindi", "Kepsut", "Manyas", "Savaştepe", "Sındırgı", "Susurluk"],
  "Çanakkale": ["Ayvacık", "Bayramiç", "Biga", "Bozcaada", "Eceabat", "Ezine", "Gelibolu", "Gökçeada", "Lapseki"],
  "Bilecik": ["Bozüyük", "Gölpazarı", "İnhisar", "Osmaneli", "Pazaryeri", "Söğüt"],
};
const YAKIN_ILCE_ADI = {};
for (const [il, l] of Object.entries(YAKIN_ILCE)) for (const x of l) YAKIN_ILCE_ADI[sade(x)] = [il, x];
// Adın sokak/cadde/mahalle adı olarak geçtiğini gösteren sonraki kelime ("Ankara Asfaltı", "Bursa Caddesi", "Gemlik Sokağı")
const SOKAK_SONRA = /^(cad|cd|cadde|caddesi|sok|sk|sokak|sokagi|bulvar|bulvari|blv|asfalti|yolu|kapi|kapisi|mahallesi|mahalle|mah|mh|apt|apartmani|sitesi|evleri|konaklari|park|parki|plaza|is|han|hani|pasaji|carsisi|meydani)$/;
// İstanbul'da olduğunu açıkça gösteren kelime var mı (İstanbul'un ilçesi, "istanbul", bilinen İstanbul yeri)
function istanbulIpucu(kel) {
  for (let i = 0; i < kel.length; i++) {
    if (kel[i] === "istanbul") return true;
    const t = sadeceIlce(kel[i]) || (kel[i + 1] ? sadeceIlce(kel[i] + " " + kel[i + 1]) : null);
    if (t && !DIS_IL.has(t)) return true;
    const y = bilinenYer(kel[i]) || (kel[i + 1] ? bilinenYer(kel[i] + " " + kel[i + 1]) : null);
    if (y && y !== "Tekirdağ" && y !== "Sakarya" && kel[i] !== "otogar" && kel[i] !== "havalimani") return true;
  }
  return false;
}
// Yazıdan İstanbul dışı il bulur: { il, plaka, ilce, kalan } ya da null. ilAcik: ayrı il alanı (asistan)
export function ilDisiBul(metin, ilAcik) {
  const ia = IL_ADI[sade(ilAcik)] || null;
  const ham = String(metin || "").split(/[\s,/]+/).filter((w) => sade(w)), kel = ham.map((w) => sade(w));
  let il = ia && ia !== "İstanbul" ? ia : null, ilce = null;
  const sil = new Set(), silIlce = new Set();
  for (let i = 0; i < kel.length; i++) {
    for (const n of [2, 1]) {
      if (i + n > kel.length) continue;
      const w = kel.slice(i, i + n).join(" ");
      if (SOKAK_SONRA.test(kel[i + n] || "")) continue; // "Bursa Caddesi", "Gemlik Sokağı", "Ankara Asfaltı"
      const bIl = IL_ADI[w], bIlce = YAKIN_ILCE_ADI[w];
      if (bIl && bIl !== "İstanbul" && !(n === 1 && IL_TEK_DEGIL.has(w))) {
        if (!il) il = bIl;
        if (bIl === il) for (let j = i; j < i + n; j++) sil.add(j);
        break;
      }
      if (bIlce && !ilce) { ilce = bIlce; for (let j = i; j < i + n; j++) silIlce.add(j); break; }
    }
  }
  if (ilce && il && ilce[0] !== il) ilce = null; // il ile uyuşmayan ilçe sayılmaz (yazıda kalır)
  if (ilce) for (const j of silIlce) sil.add(j);
  if (!il && ilce) il = ilce[0];
  if (!il) return null;
  // Açık İstanbul ipucu varsa (ör. "Üsküdar Gemlik Sokağı") İstanbul'da aranır; il alanı açıkça başka il ise o ilde
  if (!(ia && ia !== "İstanbul") && istanbulIpucu(kel)) return null;
  return { il, plaka: IL_PLAKA[il], ilce: ilce ? ilce[1] : "", kalan: ham.filter((w, i) => !sil.has(i)).join(" ") };
}
// Arama sonucu verilen ilde mi (ISO "TR-16"; yoksa il adı)
function ildeMi(d, il) {
  const ad = (d && d.address) || {};
  const iso = ad["ISO3166-2-lvl4"];
  if (iso) return iso === "TR-" + String(IL_PLAKA[il]).padStart(2, "0");
  const p = ad.province || ad.state || ad.city || "";
  return !!p && sade(p).replace(/\b(ili|province)\b/g, "").trim() === sade(il);
}

/* ---------- dış servisler (önbellekli) ---------- */
async function onbellekli(anahtar, sure, uret) {
  const c = caches.default, u = new Request("https://onbellek.tektaksi34.local/" + encodeURIComponent(anahtar));
  try { const r = await c.match(u); if (r) return await r.json(); } catch (e) {}
  const v = await uret();
  if (v != null) { try { await c.put(u, new Response(JSON.stringify(v), { headers: { "Cache-Control": "max-age=" + sure } })); } catch (e) {} }
  return v;
}

// Adres → nokta. Parçalar: {il, ilce, mahalle, adres}. Sadece ilçe varsa {tur:"ilce"} (orta fiyat kuralı)
let sonIstek = 0;
export const sonHata = {};
async function nominatim(q) {
  const bekle = sonIstek + 1100 - Date.now();
  if (bekle > 0) await new Promise((r) => setTimeout(r, bekle));
  sonIstek = Date.now();
  const p = new URLSearchParams({ q, format: "jsonv2", limit: "8", addressdetails: "1", countrycodes: "tr", "accept-language": "tr" });
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch("https://nominatim.openstreetmap.org/search?" + p, { headers: { "User-Agent": "tektaksi34.com.tr fiyat hesaplama", "Referer": "https://tektaksi34.com.tr/" } });
      if (r.ok) { const d = await r.json(); return Array.isArray(d) ? d : []; }
      sonHata.adres = r.status + " " + (await r.text()).slice(0, 120);
    } catch (e) { sonHata.adres = String(e).slice(0, 120); }
    await new Promise((r) => setTimeout(r, 1200));
  }
  return null;
}

/* Semt / mahalle seçimi: arama sonuçları içinde adı yazılan semtle aynı olan mahalle/semt sonucu tercih edilir.
   (Sorgudaki "İstanbul" kelimesi "Gölyaka İstanbul", "Fortis İstanbul" gibi işletme/site adlarına düşüyordu.) */
const ALAN_TUR = new Set(["quarter", "suburb", "neighbourhood", "village", "town", "hamlet", "city_district", "borough", "isolated_dwelling"]);
const alanMi = (d) => !!d && ((d.category === "place" && ALAN_TUR.has(d.type)) || (d.category === "boundary" && d.type === "administrative" && ALAN_TUR.has(d.addresstype)));
const adSade = (s) => sade(s).replace(/\b(mahallesi|mahalle|mah|mh|koyu|beldesi|semti)\b/g, " ").replace(/\s+/g, " ").trim();
const sonucIlce = (d) => { const ad = (d && d.address) || {}; return sadeceIlce(ad.town || ad.county || ad.city_district || "") || ""; };
export function alanSec(liste, hedef, ilce) {
  const h = adSade(hedef);
  if (!h) return null;
  return (liste || []).find((d) => alanMi(d) && adSade(d.name) === h && (!ilce || !sonucIlce(d) || sonucIlce(d) === ilce)) || null;
}
// Cadde/sokak/işletme gibi yer bildiren kelimeler: bunlar varsa yazılan şey semt sayılmaz
const YER_KELIME = /\b(cad|cd|cadde|caddesi|sok|sk|sokak|sokagi|bulvar|bulvari|blv|bulv|no|apt|apartmani|sitesi|avm|hastane|hastanesi|otel|hotel|residence|rezidans|plaza|metro|metrobus|istasyon|istasyonu|durak|duragi|havalimani|otogar|cami|camii|okul|okulu|universite|universitesi|kampus|mall|center|carsi|carsisi|terminal|iskele|iskelesi|marina|stadyum|stadi|park|parki)\b/;
// "Avcılar Firuzköy", "Firuzköy Avcılar", "Firuzköy, Avcılar" → "Firuzköy" (ilçe adı ve "mahallesi/istanbul" çıkarılır; en çok 3 kelime, rakam yok)
export function semtAdi(metin, ilce) {
  if (!metin || /\d/.test(metin)) return "";
  const kel = String(metin).replace(/[,/]+/g, " ").split(/\s+/).filter(Boolean), kalan = [];
  for (let i = 0; i < kel.length; i++) {
    if (ilce && kel[i + 1] && sadeceIlce(kel[i] + " " + kel[i + 1]) === ilce) { i++; continue; }
    if (ilce && sadeceIlce(kel[i]) === ilce) continue;
    if (/^(istanbul|ilcesi|ilce|mahallesi|mahalle|mah|mh|semti)$/.test(sade(kel[i]))) continue;
    kalan.push(kel[i]);
  }
  if (!kalan.length || kalan.length > 3) return "";
  const s = kalan.join(" ");
  return YER_KELIME.test(sade(s)) ? "" : s;
}
const kisaAd = (d) => String((d && (d.name || String(d.display_name || "").split(",")[0])) || "").slice(0, 60) + (d && d.type ? " [" + (d.addresstype || d.type) + "]" : "");

export function parcaMetin(x) {
  if (typeof x === "string") return { il: "", ilce: "", mahalle: "", adres: x };
  return { il: String(x.il || "").trim(), ilce: String(x.ilce || "").trim(), mahalle: String(x.mahalle || "").trim(), adres: String(x.adres || "").trim(), lat: x.lat, lon: x.lon };
}

export async function adresBul(girdi) {
  const g = parcaMetin(girdi);
  const istanbul = !g.il || /istanbul/.test(sade(g.il));
  let ilce = sadeceIlce(g.ilce) || (!g.mahalle && !g.adres ? sadeceIlce(g.il) : null);
  if (!g.ilce && !g.mahalle && g.adres) { const t = sadeceIlce(g.adres); if (t) { ilce = t; g.adres = ""; } }
  if (!g.ilce && !g.mahalle && g.adres) { const y = bilinenYer(g.adres); if (y) return { tur: "yer", yer: y, n: YER[y], ad: y, ilce: "", il: "İstanbul" }; }
  if (!g.adres && !g.ilce && g.mahalle) { const y = bilinenYer(g.mahalle); if (y) return { tur: "yer", yer: y, n: YER[y], ad: y, ilce: "", il: "İstanbul" }; }
  if (ilce && !g.mahalle && !g.adres) return { tur: "ilce", ilce, ad: ilce };
  if (g.lat && g.lon && isFinite(+g.lat) && isFinite(+g.lon)) return { tur: "nokta", n: [+g.lat, +g.lon], ad: (g.adres || g.mahalle || "Konum").replace(/^📍\s*/, ""), ilce: ilce || "", il: istanbul ? "İstanbul" : g.il };
  // serbest yazıda ilçe adı geçiyorsa ayır: "Kadıköy, Moda Cd. No:5" → ilçe Kadıköy, adres "Moda Cd. No:5"
  if (!ilce && g.adres) {
    const parca = g.adres.split(/[,/]+/).map((x) => x.trim()).filter(Boolean);
    for (let i = 0; i < parca.length && !ilce; i++) { const t = sadeceIlce(parca[i]); if (t) { ilce = t; parca.splice(i, 1); } }
    if (!ilce) { const kel = g.adres.split(/\s+/); for (let i = 0; i < kel.length && !ilce; i++) { const t = sadeceIlce(kel[i]) || (kel[i + 1] ? sadeceIlce(kel[i] + " " + kel[i + 1]) : null); if (t) ilce = t; } }
    else g.adres = parca.join(", ");
  }
  if (ilce && !g.mahalle && !g.adres) return { tur: "ilce", ilce, ad: ilce };
  // İstanbul tablosunda ilçe yoksa ve yazıda başka il / yakın il ilçesi geçiyorsa o ilde ara (aramaya "İstanbul" eklenmez)
  if (!ilce) { const d = ilDisiBul([g.adres, g.mahalle, g.ilce].filter(Boolean).join(" "), g.il); if (d) return ilDisiAra(g, d); }
  const il = istanbul ? (ilce && ILCE[ilce] && DIS_IL.has(ilce) ? "" : "İstanbul") : g.il;
  const ilceYazi = ilce || g.ilce;
  // Yazılan semt adı (ilçe + semt biçimi ya da tek semt adı): sonuçlardan bu adlı mahalle/semt tercih edilir
  const semt = g.adres ? semtAdi(g.adres, ilce) : "";
  const denemeler = [];
  // hedef: tercih edilecek semt adı; sadeceAlan: bu sorguda semt bulunmazsa sonuç alınmaz (sonraki sorguya geçilir); ana: eski ilk sorgu
  const ekle = (o, ...p) => {
    const q = p.filter(Boolean).join(", ");
    if (!q) return;
    const v = denemeler.find((x) => x.q === q);
    if (v) { v.sadeceAlan = v.sadeceAlan && !!o.sadeceAlan; v.ana = v.ana || !!o.ana; v.hedef = v.hedef || o.hedef; return; }
    denemeler.push({ q, hedef: o.hedef || "", sadeceAlan: !!o.sadeceAlan, ana: !!o.ana });
  };
  if (semt && ilce) ekle({ hedef: semt, sadeceAlan: true }, semt, ilceYazi, il); // "Avcılar Firuzköy" → önce "Firuzköy, Avcılar, İstanbul"
  ekle({ hedef: g.adres ? semt : g.mahalle, ana: true }, g.adres, g.mahalle, ilceYazi, il);
  ekle({ hedef: g.mahalle }, g.mahalle, ilceYazi, il);
  if (g.adres && !g.mahalle) ekle({}, g.adres.split(/\s+/).slice(0, 1).join(" "), ilceYazi, il);
  ekle({}, ilceYazi, il);
  const anahtar = "adres4:" + sade(denemeler.map((x) => x.q).join("|"));
  return onbellekli(anahtar, 7 * 86400, async () => {
    for (const x of denemeler) {
      if (ilce && x.q === [ilceYazi, il].filter(Boolean).join(", ")) return { tur: "ilce", ilce, ad: ilce };
      const liste = await nominatim(x.q);
      if (!liste || !liste.length) continue;
      const alan = alanSec(liste, x.hedef, ilce);
      if (x.sadeceAlan && !alan) continue;
      const d = alan || liste[0];
      const ad = d.address || {};
      const bul = sadeceIlce(ad.town || ad.county || ad.city_district || "") || ilce || "";
      const tam = x.ana || !!alan;
      return { tur: "nokta", il: ad.province || ad.state || "", n: [+d.lat, +d.lon], ad: tam ? (g.adres || g.mahalle || d.name) : (g.mahalle || d.name), ilce: bul, yaklasik: !tam, bulunan: kisaAd(d) };
    }
    return null;
  });
}

// İstanbul dışı ilde arama: sonuçlardan yalnız o ildekiler alınır; hiçbiri o ilde değilse fiyat verilmez (tur "hata")
const MERKEZ_TUR = new Set(["city", "town", "province"]);
async function ilDisiAra(g, d) {
  const T = [g.adres, g.mahalle, g.ilce].filter(Boolean).join(" ").trim();
  const denemeler = [];
  const ekle = (o, ...p) => { const q = p.filter(Boolean).join(", "); if (q) denemeler.push({ q, ...o }); }; // aynı sorgu ikinci kez ağa gitmez (bellek)
  if (d.kalan) {
    const semt = semtAdi(d.kalan, null);                   // "Ankara Kızılay" → önce "Kızılay, Ankara" (yalnız aynı adlı semt/mahalle kabul)
    if (semt) ekle({ ana: true, hedef: semt, sadeceAlan: true }, semt, d.ilce, d.il);
    ekle({ ana: true }, T, d.il);                     // "Bursa Otogar, Bursa", "Ankara Kızılay, Ankara"
    ekle({ hedef: d.kalan }, d.kalan, d.ilce, d.il);           // "Kızılay, Ankara" (yaklaşık sayılır)
  }
  if (d.ilce) ekle({ ana: !d.kalan, merkez: true }, d.ilce, d.il); // "Gemlik, Bursa"
  ekle({ ana: !d.kalan && !d.ilce, merkez: true }, d.il);           // il merkezi
  const anahtar = "adresil1:" + sade(denemeler.map((x) => x.q).join("|"));
  return onbellekli(anahtar, 7 * 86400, async () => {
    let disari = "";
    const bellek = {};
    for (const x of denemeler) {
      const liste = x.q in bellek ? bellek[x.q] : (bellek[x.q] = await nominatim(x.q));
      if (!liste || !liste.length) continue;
      const ilde = liste.filter((r) => ildeMi(r, d.il));
      if (!ilde.length) { disari = disari || kisaAd(liste[0]); continue; }
      if (x.sadeceAlan && !alanSec(ilde, x.hedef, null)) continue;
      const r = (x.merkez && ilde.find((r) => MERKEZ_TUR.has(r.addresstype) && (r.category === "place" || r.addresstype !== "province")))
        || (x.hedef && alanSec(ilde, x.hedef, null)) || ilde[0];
      return { tur: "nokta", il: d.il, n: [+r.lat, +r.lon], ad: x.merkez && !x.ana ? (d.ilce || d.il) : (T || d.il), ilce: "", yaklasik: !x.ana, bulunan: kisaAd(r) };
    }
    return disari ? { tur: "hata", sebep: "il_disinda", il: d.il, ad: T, bulunan: disari } : null;
  });
}

function tomtomSaat(zaman) {
  if (!zaman || zaman.getTime() < Date.now() + 10 * 60e3) return "now";
  const d = new Date(zaman.getTime() + 3 * 3600e3);
  return d.toISOString().slice(0, 19) + "+03:00";
}

// Fiyat km'si en hızlı yoldan değil kısa yoldan alınır; kısa yol en hızlıdan bu kadar dakikadan fazla uzun sürerse en hızlı yol kullanılır (kapalı/kilitli yol emniyeti)
export const KISA_YOL_EK_DK = 15;
const YOL_SECENEK = 3; // trafik servisinden istenen alternatif yol sayısı (aynı istekte gelir)

// Yollar [{km, dk}] → seçilen yol: en hızlıdan en çok KISA_YOL_EK_DK dk uzun sürenler içinden en az km'li (km ve dk aynı yoldan)
export function yolSec(yollar) {
  const y = (yollar || []).filter((x) => x && isFinite(x.km) && isFinite(x.dk));
  if (!y.length) return null;
  const hizli = y.reduce((m, x) => (x.dk < m.dk ? x : m));
  const uygun = y.filter((x) => x.dk <= hizli.dk + KISA_YOL_EK_DK);
  const sec = uygun.reduce((m, x) => (x.km < m.km || (x.km === m.km && x.dk < m.dk) ? x : m));
  return { sec, hizli, sayi: y.length };
}

// İki nokta arası yol: {km, dk, kaynak} (+ trafikte: hizli {km, dk}, secenek = gelen yol sayısı)
export async function yol(a, b, zaman, env) {
  const anahtar = env && env.TRAFIK_ANAHTAR;
  const z = zaman || new Date();
  if (anahtar) {
    const ds = tomtomSaat(z);
    const k = "tt2:" + a.map((x) => x.toFixed(3)).join(",") + ":" + b.map((x) => x.toFixed(3)).join(",") + ":" + (ds === "now" ? Math.floor(Date.now() / 600e3) : ds.slice(0, 13));
    const r = await onbellekli(k, 600, async () => {
      const u = "https://api.tomtom.com/routing/1/calculateRoute/" + a.join(",") + ":" + b.join(",") + "/json?traffic=true&routeType=fastest&travelMode=car&maxAlternatives=" + YOL_SECENEK + "&departAt=" + encodeURIComponent(ds) + "&key=" + encodeURIComponent(anahtar);
      const x = await fetch(u);
      if (!x.ok) return null;
      const d = await x.json();
      const yollar = ((d && d.routes) || []).map((r) => r && r.summary).filter(Boolean).map((s) => ({ km: s.lengthInMeters / 1000, dk: s.travelTimeInSeconds / 60 }));
      const s = yolSec(yollar);
      return s ? { km: s.sec.km, dk: s.sec.dk, kaynak: "trafik", hizli: { km: s.hizli.km, dk: s.hizli.dk }, secenek: s.sayi } : null;
    }).catch(() => null);
    if (r) return r;
  }
  const k = "osrm:" + a.map((x) => x.toFixed(3)).join(",") + ":" + b.map((x) => x.toFixed(3)).join(",");
  const r = await onbellekli(k, 30 * 86400, async () => {
    const x = await fetch("https://router.project-osrm.org/route/v1/driving/" + a[1] + "," + a[0] + ";" + b[1] + "," + b[0] + "?overview=false", { headers: { "User-Agent": "tektaksi34.com.tr fiyat hesaplama" } });
    if (!x.ok) { sonHata.osrm = x.status + " " + (await x.text()).slice(0, 120); return null; }
    const d = await x.json(), s = d && d.routes && d.routes[0];
    if (!s) sonHata.osrm = "rota yok " + JSON.stringify(d).slice(0, 120);
    return s ? { km: s.distance / 1000, dk: s.duration / 60 } : null;
  }).catch((e) => { sonHata.osrm = String(e).slice(0, 160); return null; });
  if (!r) return null;
  return { km: r.km, dk: r.dk * saatKatsayi(z), kaynak: "tahmin" };
}

// Uç noktalar: ilçe için sınıra yakın noktalar, tek nokta için kendisi
const noktalar = (y) => (y.tur === "ilce" ? ILCE[y.ilce].u : [y.n]);
const tabloAdi = (y) => (y.tur === "ilce" ? y.ilce : y.tur === "yer" ? y.yer : null);

// Bilinen iki yer arası (ilçe/havalimanı/Taksim…) trafiksiz tablo + saat katsayısı
export function tablodan(a, b, zaman) {
  const t = MESAFE[a + "|" + b];
  if (!t) return null;
  const k = saatKatsayi(zaman || new Date());
  const h1 = hesapla(t[0], t[1] * k), h2 = hesapla(t[2], t[3] * k);
  const tek = t[0] === t[2] && t[1] === t[3];
  return { km: Math.round((h1.km + h2.km) * 5) / 10, dk: Math.round((h1.dk + h2.dk) / 2), toplam: (h1.toplam + h2.toplam) / 2, enYakin: tek ? undefined : yuz(h1.toplam), enUc: tek ? undefined : yuz(h2.toplam), kaynak: "tahmin" };
}

function ciftler(A, B) {
  const pa = noktalar(A), pb = noktalar(B);
  let yak = null, uz = null;
  for (const a of pa) for (const b of pb) {
    const m = mesafe(a, b);
    if (!yak || m < yak.m) yak = { a, b, m };
    if (!uz || m > uz.m) uz = { a, b, m };
  }
  return [yak, uz];
}


/* ---------- Uç bölge (Karadeniz kıyısı), iki kuşak; İstanbul Havalimanı hariç ----------
   1. kuşak: kıyıya 0–5 km  → buradan alınan yolcu +%20, buraya bırakılan +%10
   2. kuşak: kıyıya 5–10 km → buradan alınan yolcu +%10, buraya bırakılan +%5
   Toplanmaz: alış ve bırakış oranlarından büyük olan uygulanır. */
// Şoför bulunmayan uzak kıyı şeridi. Kıyı çizgisi (batı → doğu), [enlem, boylam]
const UC_BOLGE_KIYI = [[41.480, 28.290] /* Yalıköy */, [41.430, 28.420] /* Ormanlı kıyısı */, [41.345, 28.685] /* Karaburun */, [41.280, 28.900] /* Ağaçlı kıyısı */,
  [41.253, 29.020] /* Kilyos/Kumköy */, [41.235, 29.110] /* Rumelifeneri */, [41.217, 29.155] /* Anadolufeneri */, [41.225, 29.215] /* Riva */,
  [41.170, 29.500] /* Sofular/Alacalı kıyısı */, [41.180, 29.610] /* Şile */, [41.140, 29.870] /* Ağva */];
const UC_BOLGE_KM = 5;                     // 1. kuşak: kıyı çizgisine bu kadar km yakın noktalar
const UC_BOLGE2_KM = 10;                   // 2. kuşak: 1. kuşağın dışında, kıyıya bu kadar km yakın noktalar
const UC_HAVALIMANI = [41.2620, 28.7420];  // İstanbul Havalimanı — bölge dışı
const UC_HAVALIMANI_KM = 5;                // havalimanına bu kadar yakın noktalar bölge dışı
const UC_ALIS_ORAN = 20;                   // 1. kuşak: yolcu buradan alınıyorsa %
const UC_BIRAKIS_ORAN = 10;                // 1. kuşak: yolcu buraya bırakılıyorsa %
const UC2_ALIS_ORAN = 10;                  // 2. kuşak: yolcu buradan alınıyorsa %
const UC2_BIRAKIS_ORAN = 5;                // 2. kuşak: yolcu buraya bırakılıyorsa %

function kiyiyaUzaklik(p) { // km, düz izdüşüm (eşdikdörtgen yaklaşım)
  const kx = 111.32 * Math.cos(p[0] * Math.PI / 180), ky = 110.574;
  const xy = (q) => [(q[1] - p[1]) * kx, (q[0] - p[0]) * ky];
  let en = Infinity;
  for (let i = 1; i < UC_BOLGE_KIYI.length; i++) {
    const [ax, ay] = xy(UC_BOLGE_KIYI[i - 1]), [bx, by] = xy(UC_BOLGE_KIYI[i]);
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    en = Math.min(en, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return en;
}
export function ucKusak(y) { // 1, 2 ya da 0 (bölge dışı)
  if (!y || y.tur === "ilce" || !Array.isArray(y.n)) return 0;
  if (y.yer === "İstanbul Havalimanı") return 0;
  if (mesafe(y.n, UC_HAVALIMANI) <= UC_HAVALIMANI_KM) return 0;
  const d = kiyiyaUzaklik(y.n);
  return d <= UC_BOLGE_KM ? 1 : d <= UC_BOLGE2_KM ? 2 : 0;
}
export const ucBolgede = (y) => ucKusak(y) > 0;
const ucAlis = (k) => (k === 1 ? UC_ALIS_ORAN : k === 2 ? UC2_ALIS_ORAN : 0);
const ucBirakis = (k) => (k === 1 ? UC_BIRAKIS_ORAN : k === 2 ? UC2_BIRAKIS_ORAN : 0);
const ucBolgeOrani = (A, B) => Math.max(ucAlis(ucKusak(A)), ucBirakis(ucKusak(B)));

/* ---------- Karşıya geçiş (Boğaz / Haliç) ----------
   İki noktayı birleştiren düz çizgi Boğaz ya da Haliç orta hattını (tek sayıda) kesiyorsa yol "karşıya geçiyor" sayılır.
   Boğaz hattı güneyde Marmara'ya, kuzeyde Karadeniz'e biraz uzatılır (Kadıköy–Eminönü gibi ağızdan geçen çizgiler de yakalanır).
   Haliç hattı Boğaz'dan başlar, Haliç'in bittiği yerde (Alibeyköy/Kağıthane dereleri ağzı) biter; bunun ötesindeki iç bölgeler aynı yaka sayılır. */
const BOGAZ_HAT = [[40.800, 28.990], [40.960, 28.995], [41.000, 29.000] /* güney ağız */, [41.010, 28.998], [41.022, 29.000] /* Kız Kulesi batısı */,
  [41.031, 29.004], [41.040, 29.018], [41.046, 29.036] /* Ortaköy–Beylerbeyi */, [41.058, 29.048], [41.072, 29.053] /* Bebek–Kandilli */,
  [41.084, 29.061] /* Hisarlar */, [41.100, 29.060], [41.112, 29.075] /* İstinye–Paşabahçe */, [41.130, 29.085], [41.160, 29.075],
  [41.177, 29.080] /* Kavaklar */, [41.207, 29.120] /* Garipçe–Poyrazköy */, [41.228, 29.133] /* kuzey ağız */, [41.280, 29.140]];
const HALIC_HAT = [[41.022, 29.000] /* Boğaz'a bağlanır */, [41.020, 28.982] /* ağız */, [41.020, 28.974] /* Galata Köprüsü */, [41.025, 28.963] /* Unkapanı */,
  [41.030, 28.957], [41.035, 28.951] /* Fener–Hasköy */, [41.041, 28.945] /* Ayvansaray–Halıcıoğlu */, [41.046, 28.940] /* Haliç Köprüsü */,
  [41.051, 28.938] /* Eyüp–Sütlüce */, [41.058, 28.941] /* Haliç'in sonu */];
function kesisir(p1, p2, p3, p4) { // iki doğru parçası kesişiyor mu ([enlem, boylam])
  const yon = (a, b, c) => Math.sign((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]));
  const d1 = yon(p3, p4, p1), d2 = yon(p3, p4, p2), d3 = yon(p1, p2, p3), d4 = yon(p1, p2, p4);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
// Kesişme sayısı tekse çizgi suyun öbür yakasına geçmiştir (Boğaz kıvrımında çizgi suya girip aynı yakaya dönerse çift sayılır)
const hatKeser = (hat, a, b) => hat.reduce((n, p, i) => n + (i > 0 && kesisir(a, b, hat[i - 1], p) ? 1 : 0), 0) % 2 === 1;
export function karsiGecer(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  return hatKeser(BOGAZ_HAT, a, b) || hatKeser(HALIC_HAT, a, b);
}

/* ---------- Kuş uçuşu emniyeti ----------
   Seçilen yolun km'si iki nokta arasındaki kuş uçuşu mesafenin 1,8 katını geçerse yol sonucu hatalı sayılır:
   km = kuş uçuşu × 1,4; dakika aynı oranda küçültülür (yolun dk/km oranı korunur). Kuş uçuşu 1,5 km'den kısaysa uygulanmaz.
   Karşıya geçen yolda (Boğaz / Haliç) uygulanmaz: gerçek yol km'si kullanılır. */
export const KUS_SINIR = 1.8, KUS_KAT = 1.4, KUS_EN_AZ_KM = 1.5;
const bir = (x) => Math.round(x * 10) / 10;
export function kmDuzelt(y, a, b) {
  const kus = mesafe(a, b);
  if (karsiGecer(a, b)) return { y, kus, duzeltme: null, karsi: true };
  if (!y || kus < KUS_EN_AZ_KM || !(y.km > kus * KUS_SINIR)) return { y, kus, duzeltme: null };
  const km = kus * KUS_KAT;
  return { y: { ...y, km, dk: y.dk * (km / y.km) }, kus, duzeltme: { yolKm: bir(y.km), yolDk: Math.round(y.dk), kusUcusu: bir(kus), yeniKm: bir(km) } };
}

// Hesap (önbelleksiz): A, B bulunmuş yerler
async function hesaplaHam(A, B, zaman, env) {
  const ortalama = A.tur === "ilce" || B.tur === "ilce";
  let sonuc, kayit = {};
  const ta = tabloAdi(A), tb = tabloAdi(B);
  if (ta && tb && ta !== tb && !(env && env.TRAFIK_ANAHTAR)) sonuc = tablodan(ta, tb, zaman);
  if (sonuc) {} else if (!ortalama) {
    const y0 = await yol(A.n, B.n, zaman, env);
    if (!y0) return { hata: "yol_bulunamadi", ayrinti: sonHata };
    const { y, kus, duzeltme, karsi } = kmDuzelt(y0, A.n, B.n);
    sonuc = { ...hesapla(y.km, y.dk), kaynak: y.kaynak, kus: bir(kus), duzeltme, karsi: karsi || undefined };
    if (y0.hizli) { sonuc.hizliYol = { km: bir(y0.hizli.km), dakika: Math.round(y0.hizli.dk) }; sonuc.yolSecenek = y0.secenek; }
  } else {
    const [yak, uz] = ciftler(A, B);
    const [r1, r2] = await Promise.all([yol(yak.a, yak.b, zaman, env), yol(uz.a, uz.b, zaman, env)]);
    if (!r1 || !r2) return { hata: "yol_bulunamadi", ayrinti: sonHata };
    const d1 = kmDuzelt(r1, yak.a, yak.b), d2 = kmDuzelt(r2, uz.a, uz.b), y1 = d1.y, y2 = d2.y;
    const h1 = hesapla(y1.km, y1.dk), h2 = hesapla(y2.km, y2.dk);
    sonuc = { km: Math.round((h1.km + h2.km) * 5) / 10, dk: Math.round((h1.dk + h2.dk) / 2), toplam: (h1.toplam + h2.toplam) / 2,
      enYakin: yuz(h1.toplam), enUc: yuz(h2.toplam), kaynak: y1.kaynak, kus: bir((d1.kus + d2.kus) / 2),
      duzeltme: d1.duzeltme || d2.duzeltme ? { enYakin: d1.duzeltme || undefined, enUc: d2.duzeltme || undefined } : null,
      karsi: d1.karsi || d2.karsi ? (d1.karsi && d2.karsi ? true : { enYakin: d1.karsi || undefined, enUc: d2.karsi || undefined }) : undefined };
    if (r1.hizli && r2.hizli) { sonuc.hizliYol = { km: Math.round((r1.hizli.km + r2.hizli.km) * 5) / 10, dakika: Math.round((r1.hizli.dk + r2.hizli.dk) / 2) }; sonuc.yolSecenek = [r1.secenek, r2.secenek]; }
  }
  const ucBolge = ucBolgeOrani(A, B);
  if (ucBolge) sonuc.toplam *= 1 + ucBolge / 100;
  const disIl = [A, B].some((x) => DIS_IL.has(x.ilce) || x.yer === "Tekirdağ" || x.yer === "Sakarya" || (x.tur === "nokta" && x.il && !/stanbul/i.test(x.il)));
  return {
    nereden: A.ad, nereye: B.ad, yaklasik: !!(A.yaklasik || B.yaklasik), mod: ortalama ? "ortalama (mahalle belirtilmedi)" : "net adres",
    km: sonuc.km, dakika: sonuc.dk, fiyatlar: araclar(sonuc.toplam), ticari: "taksimetreden %10 indirimli",
    enYakin: sonuc.enYakin, enUc: sonuc.enUc, sehirDisi: disIl, trafik: sonuc.kaynak === "trafik" ? "canlı" : "saat tahmini", ucBolge,
    // iç alanlar (kontrol için), asistana gösterilmez
    hizliYol: sonuc.hizliYol, yolSecenek: sonuc.yolSecenek, kusUcusu: sonuc.kus, kmDuzeltme: sonuc.duzeltme || undefined, karsiYaka: sonuc.karsi, noktalar: [yerOzet(A), yerOzet(B)],
  };
}
// Asistana gösterilmeyen iç alanlar
export const IC_ALANLAR = ["ucBolge", "hizliYol", "yolSecenek", "kusUcusu", "kmDuzeltme", "karsiYaka", "noktalar", "sebep", "bulunan"];

// Bulunan yerin kısa özeti (kayıt ve kontrol için)
function yerOzet(y) {
  if (!y) return null;
  if (y.tur === "ilce") return { tur: "ilce", ad: y.ilce };
  if (y.tur === "hata") return { tur: "hata", ad: y.bulunan, il: y.il };
  return { tur: y.tur, ad: y.bulunan || y.yer || y.ad, n: Array.isArray(y.n) ? [+(+y.n[0]).toFixed(5), +(+y.n[1]).toFixed(5)] : undefined };
}
// Aynı yer anahtarı: ilçe adı / bilinen yer / koordinat (~100 m)
const yerAnahtar = (y) => (y.tur === "ilce" ? "i:" + y.ilce : y.tur === "yer" ? "y:" + y.yer : "n:" + y.n.map((x) => (+x).toFixed(3)).join(","));
// Kayda yazılan metin: telefon gibi uzun rakam dizileri gizlenir
function kayitMetin(x) {
  const g = parcaMetin(x || {});
  const m = [g.adres, g.mahalle, g.ilce, g.il].filter(Boolean).join(" / ") + (g.lat && g.lon ? " @konum" : "");
  return m.replace(/\+?\d[\d\s().-]{8,}\d/g, "***").slice(0, 160);
}
function istDakika(z) { return new Date(z.getTime() + 3 * 3600e3).toISOString().slice(0, 16); }

// Fiyat sabitleme süresi: aynı yol bu süre içinde yeniden sorulursa ilk fiyat aynen döner
export const SABIT_DK = 30;
const masaNesne = (env) => { try { return env && env.MASA ? env.MASA.get(env.MASA.idFromName("tt")) : null; } catch (e) { return null; } };

// Ana fonksiyon: nereden, nereye (metin), zaman (Date), kaynak ("site formu" / "fiyat-site" / "asistan" …) → fiyat
// Site formu, /api/fiyat-site ve asistan aynı hesaptan ve aynı 30 dk'lık sabitlemeden geçer; her hesap kayda yazılır.
export async function fiyatHesapla(nereden, nereye, zaman, env, kaynak) {
  const z = zaman || new Date();
  const [A, B] = await Promise.all([adresBul(nereden), adresBul(nereye)]);
  const m = masaNesne(env);
  const kayit = { kaynak: kaynak || "", a: kayitMetin(nereden), b: kayitMetin(nereye), saat: z.getTime() < Date.now() + 10 * 60e3 ? "simdi" : istDakika(z), na: yerOzet(A), nb: yerOzet(B) };
  const kaydet = async (s, anahtar) => {
    if (!m) return null;
    const ozet = { ...kayit };
    if (s.hata) { ozet.hata = s.hata + (s.sebep ? ":" + s.sebep : ""); if (s.bulunan) ozet.hataBulunan = s.bulunan; }
    else Object.assign(ozet, { km: s.km, dk: s.dakika, hizliKm: s.hizliYol && s.hizliYol.km, hizliDk: s.hizliYol && s.hizliYol.dakika, kus: s.kusUcusu, duzeltme: s.kmDuzeltme ? 1 : 0, duzeltmeAyrinti: s.kmDuzeltme, karsi: s.karsiYaka ? (s.karsiYaka === true ? 1 : s.karsiYaka) : 0, binek: s.fiyatlar && s.fiyatlar.binek, mod: s.mod });
    try { return await m.fiyatSabitle(anahtar || "", s.hata ? null : s, ozet); } catch (e) { return null; }
  };
  const hataA = !A || A.tur === "hata", hataB = !B || B.tur === "hata";
  if (hataA || hataB) {
    const Y = hataA ? A : B;
    const s = hataA ? { hata: "nereden_bulunamadi", nereden } : { hata: "nereye_bulunamadi", nereye };
    if (Y && Y.sebep) Object.assign(s, { sebep: Y.sebep, bulunan: Y.bulunan, mesaj: "Yer bulunamadı, lütfen ilçe ve mahalle yazın." });
    await kaydet(s, "");
    return s;
  }
  const anahtar = "g2|" + yerAnahtar(A) + "|" + yerAnahtar(B) + "|" + kayit.saat;
  if (m) {
    try {
      const eski = await m.fiyatAl(anahtar);
      if (eski && eski.fiyatlar) return { ...eski, nereden: A.ad, nereye: B.ad };
    } catch (e) {}
  }
  const s = await hesaplaHam(A, B, z, env);
  const saklanan = await kaydet(s, s.hata ? "" : anahtar);
  if (saklanan && saklanan.fiyatlar) return { ...saklanan, nereden: A.ad, nereye: B.ad };
  return s;
}

// Site sayfaları için toplu fiyat (sadece bilinen yer çiftleri, ağ isteği yok)
export function tabloFiyatlari(ciftler, zaman) {
  const z = zaman || new Date(), out = {};
  for (const [a0, b0] of ciftler.slice(0, 400)) {
    const a = sadeceIlce(a0) || bilinenYer(a0), b = sadeceIlce(b0) || bilinenYer(b0);
    if (!a || !b || a === b) continue;
    const r = tablodan(a, b, z);
    if (r) out[a0 + "|" + b0] = { ...araclar(r.toplam), km: r.km, dk: r.dk };
  }
  return out;
}
