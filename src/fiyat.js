// Tolga'nın fiyatlandırması 1 — km tablosu + trafikte fazla dakika.
// Mahalle/adres yoksa (sadece ilçe): iki ilçenin en yakın ve en uç noktası ayrı hesaplanır, ortası verilir.
// Yol süresi: TRAFIK_ANAHTAR (TomTom) varsa canlı/planlı trafik; yoksa harita süresi × saat katsayısı.
import ILCE from "./ilce_nokta.json";
import MESAFE from "./mesafe.json"; // "A|B": [km_yakın, dk_yakın, km_uç, dk_uç] (trafiksiz)
import YERLER from "./yerler.json"; // İstanbul mahalle/köy noktaları: ilce: {ilçe: [[ad, enlem, boylam, …]]}
import KENAR_SINIR from "./kenar_sinir.json"; // sınırıyla tanınan kenar mahalle/köyler: ilce: {ilçe: {ad: [[enlem, boylam]…]}}
import AYRI_SINIR from "./ayri_sinir.json"; // tabloda ayrı yer sayılan mahallelerin sınırı (aynı biçim)
import TURKIYE from "./turkiye.json"; // İstanbul dışı ilçe merkezleri ve tatil yerleri: yer: [[ad, il, enlem, boylam, ilçe]]
import { yazimCoz } from "./yazim.js";

// Tek noktalı bilinen yerler (tabloda var)
export const YER = { "İstanbul Havalimanı": [41.2620, 28.7420], "Sabiha Gökçen": [40.9050, 29.3170], "Taksim": [41.0369, 28.9850], "Sultanahmet": [41.0054, 28.9768],
  "Esenler Otogarı": [41.0410, 28.8950], "Bostancı": [40.9640, 29.0930], "Tekirdağ": [40.9780, 27.5110], "Sakarya": [40.7731, 30.3948] };

/* Çok sorulan tek noktalı yerler (tabloda yok; yol servisiyle hesaplanır). Koordinatlar harita servisinden (OSM) alındı.
   [ad, [enlem, boylam], yazım çeşitleri]. Yazım çeşitleri Türkçe karaktersiz ve bitişik yazılışlarıyla da tanınır. */
const YER_EK = [
  ["Başakşehir Çam ve Sakura Şehir Hastanesi", [41.10502, 28.77642], ["çam sakura", "çam ve sakura", "çam ve sakura şehir hastanesi", "çam sakura şehir hastanesi", "çam sakura hastanesi", "çam ve sakura hastanesi", "başakşehir şehir hastanesi", "başakşehir çam sakura", "başakşehir çam ve sakura şehir hastanesi", "sakura şehir hastanesi", "sakura hastanesi", "çam sakura hastane"]],
  ["Kartal Dr. Lütfi Kırdar Şehir Hastanesi", [40.91547, 29.17521], ["lütfi kırdar", "lütfü kırdar", "kartal lütfi kırdar", "lütfi kırdar hastanesi", "lütfi kırdar şehir hastanesi", "kartal şehir hastanesi", "kartal lütfi kırdar hastanesi", "dr lütfi kırdar"]],
  ["Sancaktepe Prof. Dr. İlhan Varank Eğitim ve Araştırma Hastanesi", [41.00530, 29.19699], ["ilhan varank", "ilhan varank hastanesi", "sancaktepe ilhan varank", "ilhan varank eğitim araştırma", "ilhan varank eğitim ve araştırma hastanesi", "sancaktepe eğitim araştırma hastanesi", "sancaktepe eğitim ve araştırma hastanesi"]],
  ["Göztepe Prof. Dr. Süleyman Yalçın Şehir Hastanesi", [40.98715, 29.05652], ["süleyman yalçın", "süleyman yalçın hastanesi", "süleyman yalçın şehir hastanesi", "göztepe şehir hastanesi", "göztepe hastanesi", "göztepe eğitim araştırma", "göztepe eğitim ve araştırma hastanesi", "göztepe süleyman yalçın"]],
  ["Bağcılar Eğitim ve Araştırma Hastanesi", [41.03013, 28.87130], ["bağcılar eğitim araştırma", "bağcılar eğitim ve araştırma hastanesi", "bağcılar eğitim araştırma hastanesi", "bağcılar devlet hastanesi", "bağcılar hastanesi"]],
  ["Bakırköy Dr. Sadi Konuk Eğitim ve Araştırma Hastanesi", [40.99375, 28.86535], ["sadi konuk", "bakırköy sadi konuk", "sadi konuk hastanesi", "bakırköy sadi konuk hastanesi", "bakırköy devlet hastanesi"]],
  ["Okmeydanı Prof. Dr. Cemil Taşcıoğlu Şehir Hastanesi", [41.06449, 28.97502], ["cemil taşcıoğlu", "cemil taşçıoğlu", "cemil taşcıoğlu hastanesi", "okmeydanı hastanesi", "okmeydanı şehir hastanesi", "okmeydanı eğitim araştırma", "okmeydanı eğitim ve araştırma hastanesi", "okmeydanı cemil taşcıoğlu"]],
  ["Kanuni Sultan Süleyman Eğitim ve Araştırma Hastanesi", [41.05465, 28.75948], ["kanuni sultan süleyman", "kanuni sultan süleyman hastanesi", "kanuni sultan süleyman eğitim araştırma", "kanuni hastanesi", "halkalı kanuni", "kanuni sultan süleyman eğitim ve araştırma hastanesi"]],
  ["Seyrantepe Hamidiye Etfal Eğitim ve Araştırma Hastanesi", [41.10359, 28.99615], ["şişli etfal", "şişli etfal hastanesi", "hamidiye etfal", "etfal hastanesi", "seyrantepe etfal", "seyrantepe hastanesi", "şişli hamidiye etfal", "etfal eğitim araştırma"]],
  ["Ümraniye Eğitim ve Araştırma Hastanesi", [41.03228, 29.10166], ["ümraniye eğitim araştırma", "ümraniye eğitim ve araştırma hastanesi", "ümraniye eğitim araştırma hastanesi", "ümraniye devlet hastanesi"]],
  ["Cerrahpaşa Tıp Fakültesi Hastanesi", [41.00402, 28.94155], ["cerrahpaşa", "cerrahpaşa hastanesi", "cerrahpaşa tıp", "cerrahpaşa tıp fakültesi"]],
  ["Çapa Tıp Fakültesi Hastanesi", [41.01686, 28.93396], ["çapa", "çapa tıp", "çapa hastanesi", "çapa tıp fakültesi", "istanbul tıp fakültesi", "istanbul tıp fakültesi hastanesi"]],
  ["Alibeyköy Cep Otogarı", [41.08764, 28.94507], ["alibeyköy otogar", "alibeyköy otogarı", "alibeyköy cep otogarı", "alibeyköy cep otogar", "cep otogarı", "cep otogar"]],
  ["Harem Otogarı", [41.01136, 29.01138], ["harem", "harem otogar", "harem otogarı", "harem garajı", "üsküdar harem"]],
  ["Dudullu Otogarı", [40.99834, 29.15505], ["dudullu otogar", "dudullu otogarı", "dudullu terminal"]],
  ["Halkalı Garı", [41.01841, 28.76664], ["halkalı garı", "halkalı gar", "halkalı istasyonu", "halkalı tren istasyonu", "halkalı marmaray"]],
  ["Söğütlüçeşme", [40.99065, 29.03791], ["söğütlüçeşme", "söğütlüçeşme garı", "söğütlüçeşme istasyonu", "söğütlüçeşme metrobüs", "söğütlüçeşme yht"]],
  ["Pendik YHT Garı", [40.87994, 29.23124], ["pendik yht", "pendik garı", "pendik gar", "pendik hızlı tren", "pendik yht garı", "pendik tren garı", "pendik istasyonu"]],
  ["Yenikapı İDO", [41.00217, 28.95712], ["yenikapı ido", "ido yenikapı", "yenikapı feribot", "yenikapı deniz otobüsü", "yenikapı ido terminali", "yenikapı iskelesi"]],
  ["Mall of İstanbul", [41.06323, 28.80756], ["mall of istanbul", "mall of istanbul avm", "moi avm", "mallofistanbul"]],
  ["Marmara Forum", [40.99678, 28.88591], ["marmara forum", "marmara forum avm", "marmaraforum"]],
  ["Forum İstanbul", [41.04684, 28.89766], ["forum istanbul", "forum istanbul avm", "forumistanbul", "bayrampaşa forum"]],
  ["Cevahir AVM", [41.06260, 28.99299], ["cevahir", "cevahir avm", "istanbul cevahir", "şişli cevahir"]],
  ["İstinyePark", [41.11033, 29.03264], ["istinye park", "istinyepark", "istinye park avm", "istinyepark avm"]],
  ["Zorlu Center", [41.06649, 29.01804], ["zorlu center", "zorlu avm", "zorlu center avm", "zorlu psm"]],
  ["Akasya AVM", [41.00160, 29.05487], ["akasya avm", "akasya acıbadem", "akasya alışveriş merkezi"]],
  ["Emaar Square", [41.00310, 29.07086], ["emaar", "emaar square", "emaar avm", "emaar square avm"]],
  ["Vialand (İsfanbul)", [41.07426, 28.92301], ["vialand", "vialand avm", "isfanbul", "isfanbul avm", "isfanbul tema park", "vialand tema park"]],
  ["Tüyap Fuar Merkezi", [41.02420, 28.62349], ["tüyap", "tüyap fuar", "tüyap fuar merkezi", "tüyap kongre merkezi", "tüyap beylikdüzü", "tüyap büyükçekmece"]],
  ["İstanbul Fuar Merkezi (CNR Expo)", [40.98860, 28.82396], ["cnr expo", "cnr", "cnr fuar", "istanbul fuar merkezi", "yeşilköy fuar merkezi", "ifm", "istanbul expo center"]],
  ["Maltepe Cezaevi", [40.96686, 29.20124], ["maltepe cezaevi", "maltepe açık cezaevi", "maltepe ceza infaz kurumu", "maltepe açık ceza infaz kurumu", "açık ceza infaz kurumu maltepe"]], // Büyükbakkalköy, ziyaretçi girişi
];
for (const [ad, n] of YER_EK) YER[ad] = n;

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
// adim: yuvarlama (müşteri fiyatında 100; piyasa tablosu yolunda şoför payında 50)
const vitoHam = (b, adim = 100) => {
  const pct = VITO_KADEME.find(([ust]) => b <= ust)[1];
  return Math.max(800, Math.round((b * (100 + pct)) / 100 / adim) * adim);
};
export function vitoFiyat(b, adim = 100) {
  let v = vitoHam(b, adim);
  for (const [ust] of VITO_KADEME) if (ust <= b) v = Math.max(v, vitoHam(ust, adim));
  return v;
}

// Gidiş-dönüş: toplam = gidiş + dönüş, indirim yok.
// gidis / donus: araclar() çıktısı (her yol kendi saatiyle fiyatHesapla'dan) → araç başına { gidis, donus, toplam }
export function gidisDonus(gidis, donus) {
  const out = {};
  for (const k of Object.keys(gidis || {})) {
    if (!(donus && k in donus)) continue;
    out[k] = { gidis: gidis[k], donus: donus[k], toplam: gidis[k] + donus[k] };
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
for (const x of ["esenler otogar", "esenler otogari", "esenler terminali", "15 temmuz demokrasi otogari", "15 temmuz otogari", "15 temmuz demokrasi otogar", "demokrasi otogari", "buyuk istanbul otogari", "istanbul otogari", "bayrampasa otogar", "bayrampasa otogari", "esenler garaji"]) YER_ADI[x] = "Esenler Otogarı";
for (const x of ["sabiha gokcen", "sabiha gokcen havalimani", "sabiha havalimani", "sabiha gokcen airport", "kurtkoy havalimani", "pendik havalimani"]) YER_ADI[x] = "Sabiha Gökçen";
for (const x of ["istanbul havalimani", "istanbul havaalani", "yeni havalimani", "yeni havaalani", "arnavutkoy havalimani", "3 havalimani", "ucuncu havalimani"]) YER_ADI[x] = "İstanbul Havalimanı";
// Kodlu yazım: "Sabiha Gökçen (SAW)", "İstanbul Havalimanı (IST)" (site formundaki hazır düğmeler böyle yazar)
for (const [y, kod] of [["Sabiha Gökçen", "saw"], ["İstanbul Havalimanı", "ist"]]) for (const x of Object.keys(YER_ADI).filter((k) => YER_ADI[k] === y && k !== kod && !k.endsWith(" " + kod))) { YER_ADI[x + " " + kod] = y; YER_ADI[kod + " " + x] = y; }
for (const [ad, , l] of YER_EK) { YER_ADI[sade(ad)] = ad; for (const x of l) YER_ADI[sade(x)] = ad; }
// Yalnız tam yazılınca tanınan genel adlar (önüne/arkasına ilçe gelirse o ilçedeki yer kastedilebilir: "Kadıköy otogar")
const YER_GENEL = new Set(["ist", "saw", "otogar", "havalimani", "cnr", "ifm", "harem", "capa", "emaar", "cevahir"]);
// Bitişik yazım: "camsakura", "mallofistanbul" (genel adlar hariç)
const bitisik = (s) => s.replace(/ /g, "");
const YER_BITISIK = {};
for (const [k, v] of Object.entries(YER_ADI)) if (!YER_GENEL.has(k) && v !== "Tekirdağ" && v !== "Sakarya" && bitisik(k).length >= 6) YER_BITISIK[bitisik(k)] = v;
// Yer adının yanında kalabilen kelimeler: ilçe adı, "istanbul", ek parçaları ("Çam Sakura'ya" → "cam sakura ya")
const DOLGU = /^(istanbul|ilcesi|ilce|tarafi|civari|ya|ye|a|e|na|ne|dan|den|tan|ten|ndan|nden|da|de|ta|te|nda|nde|yi|yu|i|u|in|un|nin|nun)$/;
function dolguMu(kel, i) { // kel[i]'den başlayan dolgu/ilçe kelime sayısı (0: değil)
  if (DOLGU.test(kel[i])) return 1;
  if (kel[i + 1] && ILCE_ADI[kel[i] + " " + kel[i + 1]]) return 2;
  return ILCE_ADI[kel[i]] ? 1 : 0;
}
// Yazı bilinen bir yer mi? "Çam ve Sakura Şehir Hastanesi, Başakşehir", "Bağcılar Esenler Otogar", "Camsakura" → yer adı; değilse null
export function bilinenYer(metin, ekAtildi) {
  const s = sade(metin);
  if (!s) return null;
  const tam = YER_ADI[s.replace(/\b(istanbul)\b$/, "").trim()] || YER_ADI[s];
  if (tam) return tam;
  const kel = s.split(" ");
  // Yazının içindeki yer adı: geri kalan kelimelerin hepsi ilçe/dolgu olmalı
  for (let n = Math.min(kel.length, 8); n >= 1; n--) {
    for (let i = 0; i + n <= kel.length; i++) {
      const w = kel.slice(i, i + n).join(" "), y = YER_ADI[w];
      if (!y || YER_GENEL.has(w) || y === "Tekirdağ" || y === "Sakarya") continue; // il adları ("Sapanca Sakarya") ilçe olarak kalır
      let ok = true;
      for (let j = 0; j < kel.length && ok;) { if (j >= i && j < i + n) { j = i + n; continue; } const d = dolguMu(kel, j); if (!d || (j < i && j + d > i)) ok = false; else j += d; }
      if (ok) return y;
    }
  }
  // Bitişik / ayrık yazım farkı: ilçe ve dolgu kelimeleri atılıp boşluksuz karşılaştırılır
  const kalan = [];
  for (let j = 0; j < kel.length;) { const d = dolguMu(kel, j); if (d) j += d; else kalan.push(kel[j++]); }
  const b = bitisik(kalan.join(" "));
  const y = (b.length >= 6 && YER_BITISIK[b]) || (bitisik(s).length >= 6 && YER_BITISIK[bitisik(s)]) || null;
  if (y || ekAtildi) return y;
  // Son kelimeye bitişik yön eki: "çam sakuraya", "lütfi kırdardan"
  for (const ek of ["ndan", "nden", "dan", "den", "tan", "ten", "ya", "ye", "na", "ne", "da", "de", "ta", "te", "a", "e"]) {
    if (s.length - ek.length < 4 || !s.endsWith(ek)) continue;
    const z = bilinenYer(s.slice(0, -ek.length), true);
    if (z) return z;
  }
  return null;
}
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
// Yazıda tek başına geçince il sayılmayanlar (İstanbul'da da aynı adlı semt/mahalle var): Aksaray (Fatih), Osmaniye (Bakırköy)
const IL_TEK_DEGIL = new Set(["aksaray", "osmaniye"]);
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
      if (bIl && bIl !== "İstanbul" && !(n === 1 && IL_TEK_DEGIL.has(w) && !/^(il|ili|iline|ilinden|sehri)$/.test(kel[i + 1] || ""))) {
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
/* ---------- İstanbul dışı ilçe / tatil yeri tek başına yazılınca ----------
   "Bodrum", "Çeşme'ye", "Alaçatı", "Bodrum Yalıkavak", "Ereğli Konya": haritada aynı adlı dükkân/sokak aranmaz, listedeki merkez alınır. */
// İstanbul'da bilinen semt/mahalleyle aynı adlı ilçeler: ili yazılmadıkça İstanbul'daki yer kalır
const IST_BILINEN = new Set(["19 mayis", "akincilar", "akoren", "akpinar", "ahmetli", "atabey", "aydintepe", "bozkurt", "celebi", "celtik", "ciftlik", "cinar", "derbent", "dumlupinar", "findikli", "gurpinar", "guzelyurt", "haskoy",
  "ihsaniye", "inonu", "kabatas", "karaburun", "kaynarca", "kazimkarabekir", "kocasinan", "macka", "maden", "marmara", "merkezefendi", "muradiye", "omerli", "orta", "ortakoy", "ovacik", "resadiye", "sarigol", "sinanpasa", "tepebasi", "ulus", "uzundere",
  "yenisehir", "yesilova", "yesilyurt"]);
// Aynı ad birden çok ilde ve hiçbiri belirgin değil: il yazılmadıysa sorulur
const IL_SOR = new Set(["altinyayla", "bayat", "eregli", "kale", "koprubasi", "pazar", "ulubey", "yenice", "yenipazar"]);
const DIS_YER = {};
for (const x of TURKIYE.yer) for (const k of new Set([sade(x[0]), sade(x[0]).replace(/ /g, "")])) (DIS_YER[k] = DIS_YER[k] || []).push({ ad: x[0], il: x[1], n: [x[2], x[3]], ilce: x[4] || "" });
DIS_YER["karadeniz eregli"] = DIS_YER["eregli"].filter((x) => x.il === "Zonguldak");
const DIS_DOLGU = /^(ilcesi|ilce|merkez|merkezi|beldesi|belde|turkiye|otogar|otogari|ya|ye|a|e|na|ne|dan|den|tan|ten|ndan|nden|da|de|ta|te)$/;
const YON_EK = ["ndan", "nden", "dan", "den", "tan", "ten", "ya", "ye", "na", "ne", "da", "de", "ta", "te", "a", "e"];
let IST_AD = null; // İstanbul'daki mahalle/semt, ilçe ve bilinen yer adları
function istAdi(k) {
  if (!IST_AD) {
    IST_AD = new Set([...Object.keys(ILCE_ADI), ...Object.keys(YER_ADI)]);
    for (const l of Object.values(YERLER.ilce)) for (const x of l) IST_AD.add(sade(x[0]).replace(/\b(mahallesi|mahalle|mah|merkez)\b/g, " ").replace(/\s+/g, " ").trim());
  }
  return IST_AD.has(k);
}
// Dönen: null | { yer } | { sor: [yer…] }. ilAcik: ayrı il alanı (asistan)
export function disYer(metin, ilAcik) {
  let kel = sade(metin).split(" ").filter((w) => w && !DIS_DOLGU.test(w));
  if (!kel.length || kel.length > 5 || kel.includes("istanbul")) return null;
  const ia = IL_ADI[sade(ilAcik)] || "";
  let il = ia && ia !== "İstanbul" ? ia : "";
  // Yanında il adı ("Bodrum Muğla", "Ereğli Konya")
  if (kel.length > 1) for (const i of [kel.length - 1, 0]) {
    const x = IL_ADI[kel[i]];
    if (!x || x === "İstanbul" || IL_TEK_DEGIL.has(kel[i]) || (il && x !== il)) continue;
    il = x; kel = kel.filter((w, j) => j !== i); break;
  }
  const ara = (k) => (Object.prototype.hasOwnProperty.call(DIS_YER, k) ? DIS_YER[k] : []).filter((x) => !il || x.il === il);
  let k = kel.join(" "), l = ara(k);
  if (!l.length && kel.length > 1 && !istAdi(k)) l = ara(kel.join("")); // "Marmara Ereğlisi"
  if (!l.length && !istAdi(k)) for (const ek of YON_EK) if (k.length - ek.length >= 5 && k.endsWith(ek) && (l = ara(k.slice(0, -ek.length))).length) { k = k.slice(0, -ek.length); break; }
  // İlçe + belde ("Bodrum Yalıkavak", "Alaçatı Çeşme"): belde alınır
  if (!l.length) for (let i = 1; i < kel.length && !l.length; i++) for (const [a, b] of [[kel.slice(0, i), kel.slice(i)], [kel.slice(i), kel.slice(0, i)]]) {
    const u = ara(b.join(" ")).filter((x) => x.ilce && sade(x.ilce) === a.join(" "));
    if (u.length) return { yer: u[0] };
  }
  if (!l.length) return null;
  if (!il) {
    if (IST_BILINEN.has(k) || (ia === "İstanbul" && istAdi(k))) return null;
    if (IL_SOR.has(k) && l.length > 1) return { sor: l };
  }
  return { yer: l[0] };
}
// Tek başına yazılınca en bilinen yeri alınan semtler (yanında ilçe yazılırsa o ilçedeki): "Göztepe" → Kadıköy
const SEMT_VARSAYILAN = { "goztepe": ["Göztepe", "Kadıköy"] };
for (const k of ["", "na", "nda", "ndan", " na", " nda", " ndan"]) SEMT_VARSAYILAN["cayirbasi" + k] = ["Çayırbaşı", "Sarıyer"]; // Şile'deki köy yalnız ilçesiyle yazılınca
for (const k of ["", "ya", "da", "dan"]) SEMT_VARSAYILAN["ferhatpasa" + k] = ["Ferhatpaşa", "Ataşehir"]; // Çatalca'daki yalnız ilçesiyle yazılınca
// Sınır semti komşu ilçesiyle yazılmışsa doğru ilçesi alınır ("Ümraniye Ferhatpaşa" → Ataşehir); { semt: yanlış yazılan ilçe }
const SEMT_KOMSU = { "ferhatpasa": "Ümraniye" };
// Yalnız adı yazılan semtte öbür uç bu ilçelerdeyse oradaki aynı adlı yer alınır: { semt: { öbür ucun ilçesi: alınacak ilçe } }
const SEMT_KARSI = { "ferhatpasa": { "Çatalca": "Çatalca", "Silivri": "Çatalca" } };
// Yalnız "Arnavutköy Mahallesi": öbür uç bu ilçelerdeyse Arnavutköy ilçe merkezi, değilse Beşiktaş'taki Arnavutköy
const ARNAVUTKOY_YANI = new Set(["Arnavutköy", "Başakşehir", "Esenyurt", "Büyükçekmece", "Çatalca", "Silivri", "Beylikdüzü", "Avcılar"]);
const karsiIlcesi = (karsi, yazilan) => adIlcesi(yazilan) || (karsi && karsi.tur !== "hata" ? karsi.ilce || noktaIlcesi(karsiNokta(karsi)) : null);
function karsiyaGore(girdi, karsi, karsiYazi) {
  const g = girdiAl(girdi);
  if (!g.lat && ARNAVUTKOY_MAH.test(sade([g.adres, g.mahalle, g.ilce].join(" ")))) return ARNAVUTKOY_YANI.has(karsiIlcesi(karsi, karsiYazi)) ? { ilce: "Arnavutköy" } : { mahalle: "Arnavutköy", ilce: "Beşiktaş" };
  const v = !g.lat && varsayilanSemt([g.adres, g.mahalle, g.ilce].filter(Boolean).join(" ")), m = v && SEMT_KARSI[sade(v[0])];
  const i = m && karsi && karsi.tur !== "hata" ? karsi.ilce || noktaIlcesi(karsiNokta(karsi)) : null;
  return i && m[i] ? { mahalle: v[0], ilce: m[i] } : null;
}
function varsayilanSemt(metin) {
  const k = sade(metin).split(" ").filter((w) => w && !/^(mahallesi|mahalle|mah|mh|semti|semt|tarafi|istanbul|ya|ye|den|dan|de|da)$/.test(w)).join(" ");
  return SEMT_VARSAYILAN[k] || SEMT_VARSAYILAN[k.replace(/(ye|den|de)$/, "")] || null;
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
  if (v != null && !(v.tur === "hata" && v.sebep === "bulunamadi")) { try { await c.put(u, new Response(JSON.stringify(v), { headers: { "Cache-Control": "max-age=" + sure } })); } catch (e) {} }
  return v;
}

// Adres → nokta. Parçalar: {il, ilce, mahalle, adres}. Sadece ilçe varsa {tur:"ilce"} (orta fiyat kuralı)
let sonIstek = 0;
export const sonHata = {};
// Aynı sorgu 7 gün önbellekten (boş sonuç da): yeniden denemeler gecikme yaratmasın
async function nominatim(q) {
  return onbellekli("nom1:" + sade(q), 7 * 86400, () => nominatimAg(q));
}
async function nominatimAg(q) {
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

// Aynı yer iki kez yazılmışsa bir kez yazılmış sayılır: "Arnavutköy, Arnavutköy", "Arnavutköy Arnavutköy", { mahalle: "Arnavutköy", ilce: "Arnavutköy" }
function tekYaz(metin) {
  const gor = new Set(), l = String(metin || "").split(/\s*[,;/]+\s*/).filter((x) => { const k = sade(x); if (!k) return false; if (gor.has(k)) return false; gor.add(k); return true; });
  if (l.length !== 1) return l.length < String(metin || "").split(/[,;/]+/).filter((x) => sade(x)).length ? l.join(", ") : String(metin || "");
  const kel = l[0].trim().split(/\s+/), y = kel.length / 2;
  return kel.length % 2 === 0 && sade(kel.slice(0, y).join(" ")) === sade(kel.slice(y).join(" ")) ? kel.slice(0, y).join(" ") : l[0];
}
// "Arnavutköy merkez" ilçe merkezidir (harita bu yazıyla havalimanını buluyor)
const ARNAVUTKOY_MERKEZ = /^(?=.*\bmerkez)(arnavutkoy( merkez(e|i|de|den)?)?( |$))+(istanbul)?$/;
// "Arnavutköy Mahallesi": yanında Arnavutköy ilçesi yazılıysa ilçe merkezi; yalnız yazıldıysa öbür uca göre (bkz. karsiyaGore)
const ARNAVUTKOY_MAH = /^arnavutkoy (mahallesi|mahalle|mah|mh)( ?(ne|nden|nde|ye|den))?( istanbul)?$/;
const ARNAVUTKOY_ILCE_MAH = /^(arnavutkoy (mahallesi|mahalle|mah|mh) arnavutkoy|arnavutkoy arnavutkoy (mahallesi|mahalle|mah|mh))( istanbul)?$/;
function girdiAl(x) {
  const g = parcaMetin(x || {});
  for (const k of ["adres", "mahalle", "ilce"]) g[k] = tekYaz(g[k]).trim();
  if (g.adres && (sade(g.adres) === sade(g.mahalle) || sade(g.adres) === sade(g.ilce))) g.adres = "";
  if (g.mahalle && sade(g.mahalle) === sade(g.ilce)) g.mahalle = "";
  const yazi = sade([g.adres, g.mahalle, g.ilce].join(" "));
  if (ARNAVUTKOY_MERKEZ.test(yazi) || ARNAVUTKOY_ILCE_MAH.test(yazi)) { g.adres = ""; g.mahalle = ""; g.ilce = "Arnavutköy"; }
  return g;
}

/* ---------- bulunamayan yer: genel sonuç reddi + yazım denemeleri ----------
   "Camsakura" gibi bulunamayan bir yer, aramanın "İstanbul" şehir sonucuna (şehir merkezi) düşüp yanlış fiyat vermemeli. */
const GENEL_TUR = new Set(["country", "state", "province", "region"]);
// Arama sonucu yalnız il/şehir düzeyinde mi ("İstanbul [city]", "İstanbul [province]")
export function genelSonuc(d) {
  if (!d) return true;
  const t = d.addresstype || d.type;
  if (GENEL_TUR.has(t)) return true;
  if ((t === "city" || t === "municipality" || d.type === "administrative") && /^istanbul( buyuksehir belediyesi| ili)?$/.test(sade(d.name))) return true;
  return false;
}
const yerYok = (ad, sebep) => ({ tur: "hata", sebep: sebep || "bulunamadi", ad: String(ad || "").slice(0, 80) });
// Yazımı düzeltmek için bilinen kelimeler (Türkçe karaktersiz → doğru yazım). Bitişik yazılan kelimeler bunlarla ayrılır.
const SOZ = {};
const sozEkle = (t) => { for (const w of String(t).split(/[\s,()./-]+/)) { const k = sade(w); if (k.length >= 3 && !/\d/.test(k) && !SOZ[k]) SOZ[k] = w.replace(/^./, (c) => c.toLocaleUpperCase("tr-TR")); } };
for (const k of Object.keys(ILCE)) sozEkle(k);
for (const [ad, , l] of YER_EK) { sozEkle(ad); for (const x of l) sozEkle(x); }
sozEkle("Havalimanı Otogarı Otogar Hastanesi Şehir Eğitim Araştırma Devlet Üniversitesi Fakültesi Tıp Çarşı Çarşısı Meydanı Mahallesi Caddesi Sokağı İstasyonu Durağı Köprüsü Sitesi Konutları Evleri Alışveriş Merkezi Çam Sakura " +
  "Bahçeşehir Ispartakule Kıraç Haramidere Şirinevler Yenibosna Güneşli Halkalı Sefaköy Firuzköy Ataköy Florya Yeşilköy Kocasinan Mecidiyeköy Levent Maslak Etiler Bebek Ortaköy Kuruçeşme Çengelköy Kandilli Kozyatağı Göztepe Erenköy Suadiye " +
  "Bostancı Kurtköy Ağva Kavacık Karaköy Eminönü Sirkeci Aksaray Yenikapı Topkapı Cevizlibağ Merter Mahmutbey Hadımköy Selimpaşa Mimarsinan Gürpınar İstinye Tarabya Zekeriyaköy Kilyos Göktürk Kemerburgaz Taksim Sultanahmet Sabiha Gökçen " +
  "Okmeydanı Seyrantepe Söğütlüçeşme Harem Dudullu Alibeyköy Gaziosmanpaşa Bayrampaşa Güngören Küçükçekmece Büyükçekmece Çekmeköy Ümraniye Üsküdar Şişli Beşiktaş Beyoğlu Kağıthane Sarıyer Çatalca Arnavutköy Ataşehir");
const EK_AT = /^(ve|dr|prof|doc|doktor|profesor|sehir|egitim|arastirma|alisveris|merkezi|avm|devlet|universitesi|fakultesi|tip)$/;
const SON_EK = /^(hastanesi|hastane|otogari|otogar|metro|metrosu|istasyonu|istasyon|duragi|durak|terminali|gari|avm|carsisi|meydani)$/;
// Bulunamayan yazı için en çok 2 yeni arama: 1) bitişikleri ayır + Türkçe yazım, 2) "ve / şehir / eğitim…" ve sondaki "hastanesi / avm / otogar" eki atılmış hâli, 3) ilk iki kelime
export function yazimDenemeleri(metin) {
  const kel = String(metin || "").split(/[\s,/]+/).filter((w) => sade(w));
  if (!kel.length) return [];
  const duz = kel.map((w) => {
    const k = sade(w).replace(/ /g, "");
    if (SOZ[k]) return SOZ[k];
    if (k.length >= 6 && !/\d/.test(k)) for (let i = 3; i <= k.length - 3; i++) if (SOZ[k.slice(0, i)] && SOZ[k.slice(i)]) return SOZ[k.slice(0, i)] + " " + SOZ[k.slice(i)];
    return w;
  });
  const v1 = duz.join(" ");
  const parca = v1.split(" ");
  let v2 = parca.filter((w) => !EK_AT.test(sade(w)));
  if (v2.length > 1 && SON_EK.test(sade(v2[v2.length - 1]))) v2 = v2.slice(0, -1);
  // 3) uzun adın ilk iki kelimesi ("Çam Sakura Millet Bahçesi" → "Çam Sakura"); yaklaşık sayılır
  const v3 = v2.length >= 3 ? v2.slice(0, 2).join(" ") : "";
  const out = [];
  for (const [v, tam] of [[v1, true], [v2.join(" "), true], [v3, false]]) if (v && sade(v).replace(/ /g, "").length >= 4 && kucuk(v) !== kucuk(kel.join(" ")) && !out.some((o) => kucuk(o.q) === kucuk(v))) out.push({ q: v, tam });
  return out.slice(0, 2);
}
// Yazı tek başına "İstanbul" mu (şehir sonucu kabul edilir)
const sadeceIstanbul = (g) => { const k = sade([g.adres, g.mahalle, g.ilce, g.il].join(" ")).split(" ").filter(Boolean); return k.includes("istanbul") && k.every((w) => /^(istanbul|il|ili|sehir|merkez|merkezi)$/.test(w)); };

// Yazım çözümleyicisine verilen ad listeleri (ilçeler, bilinen yerler, İstanbul dışı il/ilçe adları)
let YAZIM_BAG = null;
function yazimBag() {
  if (YAZIM_BAG) return YAZIM_BAG;
  const iller = {}, ilceNokta = {};
  for (const [k, v] of Object.entries(IL_ADI)) if (v !== "İstanbul" && !IL_TEK_DEGIL.has(k)) iller[k] = v;
  for (const [k, v] of Object.entries(YAKIN_ILCE_ADI)) iller[k] = v[1];
  for (const [k, v] of Object.entries(ILCE)) ilceNokta[k] = v.m;
  YAZIM_BAG = { ilceler: ILCE_ADI, ilceNokta, yerler: YER_ADI, yerGenel: YER_GENEL, iller };
  return YAZIM_BAG;
}
// Deneme/kontrol için: yazının yazım çözümü
export const yazimDene = (metin, ilce, sec) => (!ilce && (varsayilanSemt(metin) || disYer(metin)) ? null : yazimCoz(metin, ilce || "", yazimBag(), sec));
const adIlce = (x) => (x ? x.ad + (x.ilce && x.ilce !== x.ad ? ", " + x.ilce : "") : undefined);
// Kayıt için yazım bilgisi: yazılan, eşleşen ad, eşleşme türü (tam / duzeltme / oneri; zayıf aday varken arama bulduysa "arama"), adaylar
function yazimBilgi(yz) {
  if (!yz) return undefined;
  return { yazilan: yz.yazilan, tur: yz.tur, eslesen: yz.yer ? adIlce(yz.yer) : yz.sadeceIlce ? yz.ilce : undefined, yakin: yz.yakin, aday: yz.tur === "oneri" ? yz.aday.map(adIlce) : undefined, zayif: yz.zayif, ayniAd: yz.ayniAd };
}

// Yazının virgülle (ya da "Mah." kelimesiyle) ayrılmış parçaları, sondan başa; ilçe, il ve "istanbul" parçaları atılır (en çok 3)
export function yaziParcalari(metin, ilce) {
  return String(metin || "").replace(/(^|[\s,])(mahallesi|mahalle|mah\.?|mh\.?)\s+(?=\S)/gi, "$1$2, ").split(/[,;/]+/).map((x) => x.trim())
    .filter((x) => { const k = sade(x); return k.length >= 3 && k !== "istanbul" && !IL_ADI[k] && !(ilce && sadeceIlce(x) === ilce) && !/^\d+$/.test(k.replace(/ /g, "")); }).reverse().slice(0, 3);
}

// Parça o ilçenin listedeki bir mahallesi / semti mi ("Zafer Mah.", "15 Temmuz", "Yenibosna")
function listeYeri(parca, ilce) {
  const k = bitisik(adSade(parca));
  const x = k.length >= 3 && (YERLER.ilce[ilce] || []).find((y) => y[1] != null && [adSade(y[0]), adSade(y[0]).replace(/ merkez$/, "")].some((a) => bitisik(a) === k));
  return x ? { ad: x[0], n: [x[1], x[2]] } : null;
}
// Sonucun adı parçanın bütün anlamlı kelimelerini taşıyor mu ("700. Sokak" → "1801. Sokak" uymaz)
function adUyar(parca, ad) {
  const a = bitisik(sade(ad)), k = sade(parca).split(" ").filter((w) => w && !/^(cad|cd|cadde|caddesi|sok|sk|sokak|sokagi|bulvar|bulvari|blv|mah|mh|mahalle|mahallesi|no|kat|daire)$/.test(w));
  return k.length > 0 && k.every((w) => a.includes(w)) || (k.length > 0 && a.includes(k.join("")));
}

// Asistanın semt denetimi (src/semt.js): haritada adı birebir uyan yerler [{ad, ilce, n}]; fiyat hesabında kullanılmaz
export async function adliYerler(ad, semt) {
  const l = await nominatim([ad, semt, "İstanbul"].filter(Boolean).join(", "));
  return (l || []).filter((d) => d.name && !genelSonuc(d) && adUyar(ad, d.name)).map((d) => ({ ad: d.name, ilce: sonucIlce(d), n: [+d.lat, +d.lon] }));
}
export { varsayilanSemt, mesafe as kusUcusu };

// sec.ayniAdSor (asistan yolu): ilçesiz yazılmış, birden çok ilçede bulunan ad (Göztepe, Ortaköy…) için sayı ne olursa olsun fiyat verilmez, adaylar sorulur.
// Harita araması yine yapılır; bulduğu ilçedeki aday (en bilinen) listenin başına alınır.
export async function adresBul(girdi, sec) {
  const g = girdiAl(girdi);
  const konum = g.lat && g.lon && isFinite(+g.lat) && isFinite(+g.lon);
  // Boş ya da anlamsız (1-2 harf) yazı: bulunamadı
  if (!konum && sade([g.adres, g.mahalle, g.ilce, g.il].join(" ")).replace(/ /g, "").length < 3) return yerYok([g.adres, g.mahalle, g.ilce, g.il].join(" ").trim(), "bos");
  const istanbul = !g.il || /istanbul/.test(sade(g.il));
  // Tabloda kendi satırı olan mahalle yanlış ilçeyle yazılmışsa ("Kumburgaz, Silivri", "Ayazağa, Şişli") doğru ilçesiyle aranır
  if (istanbul && !konum) {
    const yazi = sade([g.adres, g.mahalle].filter(Boolean).join(" ")).split(" ").filter((k) => !ILCE_ADI[k] && !/^(mahallesi|mah|mh|istanbul|merkez)$/.test(k)).join(" ");
    for (const [m, i] of Object.entries(MAHALLE_NOKTA)) if (yazi === sade(m)) { g.adres = ""; g.mahalle = m; g.ilce = i; }
    const v = varsayilanSemt(yazi), ko = v && SEMT_KOMSU[sade(v[0])];
    if (ko) {
      const yz = [...new Set(sade([g.adres, g.mahalle, g.ilce].filter(Boolean).join(" ")).split(" ").map((k) => ILCE_ADI[k]).filter(Boolean))];
      if (yz.length === 1 && yz[0] === ko) { g.adres = ""; g.mahalle = v[0]; g.ilce = v[1]; }
    }
  }
  let ilce = sadeceIlce(g.ilce) || (!g.mahalle && !g.adres ? sadeceIlce(g.il) : null);
  if (!g.ilce && !g.mahalle && g.adres) { const t = sadeceIlce(g.adres); if (t) { ilce = t; g.adres = ""; } }
  // Bilinen yer (havalimanı, otogar, büyük hastane, AVM…): yanında ilçe yazılı olsa da ("Çam ve Sakura Şehir Hastanesi, Başakşehir")
  {
    const y = (g.adres && !g.mahalle && bilinenYer([g.adres, g.ilce].join(" "))) || (g.mahalle && !g.adres && bilinenYer([g.mahalle, g.ilce].join(" ")));
    if (y && (istanbul || y === "Tekirdağ" || y === "Sakarya")) return { tur: "yer", yer: y, n: YER[y], ad: y, ilce: "", il: "İstanbul" };
  }
  if (ilce && !g.mahalle && !g.adres) return { tur: "ilce", ilce, ad: ilce };
  if (konum) return { tur: "nokta", n: [+g.lat, +g.lon], ad: (g.adres || g.mahalle || "Konum").replace(/^📍\s*/, ""), ilce: ilce || "", il: istanbul ? "İstanbul" : g.il };
  if (istanbul && !ilce && !sadeceIlce(g.ilce)) {
    const v = varsayilanSemt([g.adres, g.mahalle, g.ilce].filter(Boolean).join(" "));
    if (v) { g.adres = ""; g.mahalle = v[0]; g.ilce = ilce = v[1]; }
  }
  // İstanbul dışı ilçe / tatil yeri tek başına (yakın illerin ilçeleri ve il adları aşağıdaki il aramasıyla bulunur)
  if (!ilce) {
    const yazi = [g.adres, g.mahalle, g.ilce].filter(Boolean).join(" "), d = YAKIN_ILCE_ADI[sade(yazi)] || IL_ADI[sade(yazi)] ? null : disYer(yazi, g.il);
    if (d && d.sor) return { ...yerYok(yazi, "oneri"), oneri: d.sor.slice(0, 3).map((x) => ({ ad: x.ad, ilce: x.il, metin: x.ad + ", " + x.il })), yazim: { yazilan: yazi.slice(0, 80), tur: "oneri", aday: d.sor.map((x) => x.ad + ", " + x.il), ayniAd: true } };
    if (d) return { tur: "nokta", il: d.yer.il, n: d.yer.n.slice(), ad: d.yer.ad + ", " + d.yer.il, ilce: "", yaklasik: false, bulunan: "liste: " + d.yer.ad + ", " + d.yer.il };
  }
  // Yazım hatası toleransı (İstanbul): tam ad → dokunulmaz; tek güçlü aday → sormadan düzeltilir; belirsiz → öneri, fiyat verilmez
  let yz = null, yerel = null, oneriHata = null;
  if (istanbul && !ilDisiBul([g.adres, g.mahalle, g.ilce].filter(Boolean).join(" "), g.il)) {
    try { yz = yazimCoz([g.adres, g.mahalle].filter(Boolean).join(" ") || g.ilce, g.adres || g.mahalle ? g.ilce : "", yazimBag(), sec); } catch (e) { yz = null; }
  }
  const yb = yazimBilgi(yz);
  const ayniSor = !!(sec && sec.ayniAdSor && yz && yz.tur === "oneri" && yz.ayniAd);
  if (yz) {
    const y = yz.yer;
    if (yz.tur === "oneri") {
      const aranan0 = [g.adres, g.mahalle, g.ilce].filter(Boolean).join(", ");
      oneriHata = { ...yerYok(aranan0, "oneri"), oneri: yz.aday.map((x) => ({ ad: x.ad, ilce: x.ilce && x.ilce !== x.ad ? x.ilce : "", metin: adIlce(x) })), yazim: yb };
      if (!yz.zayif && !ayniSor) return oneriHata; // aynı adlı birbirinden uzak birden çok yer: hemen sorulur
    }
    if (yz.sadeceIlce) { ilce = yz.ilce; g.ilce = yz.ilce; }
    else if (y && yz.tur === "duzeltme") {
      if (y.tur === "ilce") return { tur: "ilce", ilce: y.ad, ad: y.ad, yazim: yb };
      if (y.tur === "yer" && YER[y.ad]) return { tur: "yer", yer: y.ad, n: YER[y.ad], ad: y.ad, ilce: "", il: "İstanbul", yazim: yb };
      if (y.tur === "il") { g.adres = y.ad; g.mahalle = ""; g.ilce = ""; const d = ilDisiBul(y.ad, g.il); if (d) { const r = await ilDisiAra(g, d); return r ? { ...r, yazim: yb } : r; } }
      else if (y.tur === "mahalle") { ilce = y.ilce; g.ilce = y.ilce; g.mahalle = y.ad; g.adres = ""; yerel = y; }
    } else if (y && y.tur === "mahalle" && y.n) yerel = y; // tam ad (ya da "Sazlıbosna Merkez/TOKİ"): arama aynen; bulunamazsa listedeki nokta
  }
  // Sonuç: yazım bilgisi eklenir; arama yeri bulamaz ya da yalnız ilçeye düşerse listedeki mahalle/semt noktası kullanılır
  const bitir = (r) => {
    // Zayıf bulanık eşleşme: harita araması yeri bulamadıysa (ya da yalnız ilçeye düştüyse) öneri sorulur; bulduysa sonuç kullanılır
    if (oneriHata && ayniSor) {
      // Asistan: fiyat verilmez; aramanın bulduğu ilçedeki aday öne alınır (en çok 3 aday)
      const tum = (yz.ayniTum || yz.aday).slice(), bi = r && r.tur === "nokta" ? tum.findIndex((x) => x.ilce && x.ilce === r.ilce) : -1;
      if (bi > 0) tum.unshift(tum.splice(bi, 1)[0]);
      return { ...oneriHata, oneri: tum.slice(0, 3).map((x) => ({ ad: x.ad, ilce: x.ilce && x.ilce !== x.ad ? x.ilce : "", metin: adIlce(x) })), ayniIlceler: tum.map((x) => x.ilce).filter(Boolean), ayniBilinen: bi >= 0 || undefined, ayniAday: tum.map((x) => ({ ilce: x.ilce, n: x.n })) };
    }
    if (oneriHata) return !r || r.tur === "hata" || r.tur === "ilce" ? oneriHata : { ...r, yazim: { ...yb, tur: "arama" } };
    if (yerel && yerel.n && (!r || r.tur === "hata" || r.tur === "ilce")) r = { tur: "nokta", il: "İstanbul", n: yerel.n, ad: adIlce(yerel), ilce: yerel.ilce, bulunan: "liste: " + adIlce(yerel) };
    if (r && yz && yz.tur === "duzeltme" && yerel && r.tur === "nokta") r = { ...r, ad: adIlce(yerel) };
    return r && yb ? { ...r, yazim: yb } : r;
  };
  // serbest yazıda ilçe adı geçiyorsa ayır: "Kadıköy, Moda Cd. No:5" → ilçe Kadıköy, adres "Moda Cd. No:5"
  if (!ilce && g.adres) {
    const parca = g.adres.split(/[,/]+/).map((x) => x.trim()).filter(Boolean);
    for (let i = 0; i < parca.length && !ilce; i++) { const t = sadeceIlce(parca[i]); if (t) { ilce = t; parca.splice(i, 1); } }
    if (!ilce) { const kel = g.adres.split(/\s+/); for (let i = 0; i < kel.length && !ilce; i++) { const t = sadeceIlce(kel[i]) || (kel[i + 1] ? sadeceIlce(kel[i] + " " + kel[i + 1]) : null); if (t) ilce = t; } }
    else g.adres = parca.join(", ");
  }
  if (ilce && !g.mahalle && !g.adres) return bitir({ tur: "ilce", ilce, ad: ilce });
  // İstanbul tablosunda ilçe yoksa ve yazıda başka il / yakın il ilçesi geçiyorsa o ilde ara (aramaya "İstanbul" eklenmez)
  if (!ilce) { const d = ilDisiBul([g.adres, g.mahalle, g.ilce].filter(Boolean).join(" "), g.il); if (d) return bitir(await ilDisiAra(g, d)); }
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
    if (v) { v.sadeceAlan = v.sadeceAlan && !!o.sadeceAlan; v.ana = v.ana || !!o.ana; v.hedef = v.hedef || o.hedef; if (!o.ilceIci || !o.parca) return; }
    denemeler.push({ q, hedef: o.hedef || "", sadeceAlan: !!o.sadeceAlan, ana: !!o.ana, ilceIci: o.ilceIci || "", parca: !!o.parca });
  };
  if (semt && ilce) ekle({ hedef: semt, sadeceAlan: true }, semt, ilceYazi, il); // "Avcılar Firuzköy" → önce "Firuzköy, Avcılar, İstanbul"
  ekle({ hedef: g.adres ? semt : g.mahalle, ana: true }, g.adres, g.mahalle, ilceYazi, il);
  // Çok parçalı yazı ("Cumhuriyet Mah., Beylikbağı, Gebze"): tamamı bulunamazsa parçalar sondan başa denenir; önce aynı adlı mahalle/semt, sonra o ilçedeki herhangi bir sonuç (adı uyan)
  const parcalar = yaziParcalari(g.adres, ilce);
  if (parcalar.length > 1) {
    for (const p of parcalar) {
      const h = semtAdi(p, ilce), l = ilce ? listeYeri(p, ilce) : null;
      if (l) denemeler.push({ q: "liste:" + l.ad + ", " + ilce, liste: l }); // İstanbul mahallesi: listedeki nokta (ağ isteği yok)
      else if (h) ekle({ hedef: h, sadeceAlan: true, parca: true }, h, ilceYazi, il);
    }
    if (ilce) for (const p of parcalar) { const h = semtAdi(p, ilce) || p; ekle({ ilceIci: h, parca: true }, h, ilceYazi, il); }
  }
  ekle({ hedef: g.mahalle }, g.mahalle, ilceYazi, il);
  // Bulunamazsa yazım denemeleri (en çok 2): "Camsakura" → "Çam Sakura", "Çam ve Sakura Şehir Hastanesi" → "Çam Sakura"
  // İlçe yazıdaysa çıkarılır (sorguya ayrıca eklenir)
  const yazi = (g.adres || g.mahalle) ? String(g.adres || g.mahalle).split(/[\s,/]+/).filter((w) => w && !(ilce && sadeceIlce(w) === ilce)).join(" ") : "";
  for (const v of yazimDenemeleri(yazi)) ekle({ ana: v.tam, deneme: true }, v.q, ilceYazi, il);
  // İlk kelime ("Firuzköy Mahallesi 12. Sokak" → "Firuzköy"): yalnız aynı adlı semt/mahalle bulunursa kabul (aynı adlı rastgele işletmeye düşmesin)
  if (g.adres && !g.mahalle) { const ilk = g.adres.split(/[\s,/]+/)[0]; if (!(ilce && sadeceIlce(ilk) === ilce)) ekle({ hedef: ilk, sadeceAlan: true }, ilk, ilceYazi, il); }
  const acikIstanbul = sadeceIstanbul(g);
  if (ilceYazi || acikIstanbul || !istanbul) ekle({}, ilceYazi, il); // ilçe yoksa tek başına "İstanbul" aranmaz (şehir merkezine düşmesin)
  const aranan = [g.adres, g.mahalle, g.ilce].filter(Boolean).join(", ") || g.il;
  const anahtar = "adres6:" + sade(denemeler.map((x) => x.q + (x.ilceIci ? " ici" : "")).join("|"));
  const r = await onbellekli(anahtar, 7 * 86400, async () => {
    let ag = false; // harita servisine hiç ulaşılamadıysa sonuç önbelleğe yazılmaz
    for (const x of denemeler) {
      if (ilce && x.q === [ilceYazi, il].filter(Boolean).join(", ")) return { tur: "ilce", ilce, ad: ilce };
      if (x.liste) return { tur: "nokta", il: "İstanbul", n: x.liste.n, ad: g.adres, ilce, yaklasik: false, bulunan: x.q };
      const ham = await nominatim(x.q);
      if (ham) ag = true;
      // Yalnız il/şehir düzeyindeki sonuç ("İstanbul [city]" = şehir merkezi) yer bulundu sayılmaz; kullanıcı yalnız "İstanbul" yazdıysa sayılır
      const liste = (ham || []).filter((d) => acikIstanbul || !genelSonuc(d));
      if (!liste.length) continue;
      const alan = alanSec(liste, x.hedef, ilce);
      if (x.sadeceAlan && !alan) continue;
      const d = alan || (x.ilceIci ? liste.find((y) => sonucIlce(y) === ilce && adUyar(x.ilceIci, y.name)) : liste[0]);
      if (!d) continue;
      const ad = d.address || {};
      const bul = sadeceIlce(ad.town || ad.county || ad.city_district || "") || ilce || "";
      const tam = x.ana || !!alan;
      return { tur: "nokta", il: ad.province || ad.state || "", n: [+d.lat, +d.lon], ad: tam ? (g.adres || g.mahalle || d.name) : (g.mahalle || d.name), ilce: bul, yaklasik: !tam, bulunan: kisaAd(d) + (x.deneme ? " ~" + x.q.split(",")[0] : "") };
    }
    return ag ? yerYok(aranan) : null;
  });
  return bitir(r || yerYok(aranan, "servis"));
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
    const pl = yaziParcalari(T, null).filter((x) => sade(x) !== sade(d.ilce));
    if (pl.length > 1) for (const x of pl) { const h = semtAdi(x, null); if (h) ekle({ hedef: h, sadeceAlan: true }, h, d.ilce, d.il); } // çok parçalı yazı: parçalar sondan başa
    ekle({ hedef: d.kalan }, d.kalan, d.ilce, d.il);           // "Kızılay, Ankara" (yaklaşık sayılır)
  }
  if (d.ilce) ekle({ ana: !d.kalan, merkez: true }, d.ilce, d.il); // "Gemlik, Bursa"
  ekle({ ana: !d.kalan && !d.ilce, merkez: true }, d.il);           // il merkezi
  const anahtar = "adresil2:" + sade(denemeler.map((x) => x.q).join("|"));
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

/* Yol seçimi (fiyat km'si ve dakikası):
   - km: harita servisinin verdiği NORMAL seçenek yollar (en hızlı + alternatifler) içinde km'si en az olan.
     Seçenekler iki kümeden gelir: o saatin trafiğiyle istenen yollar + aynı yolun trafiksiz (gece) hâli.
     Yoğun saatte servis yalnız dolambaçlı (ör. kuzeydeki otoyol) yolları döndürse de "genelde gidilen" kısa yol bulunur.
     Egzotik "en kısa yol" (routeType=shortest) istenmez: yalnız normal seçenek yollar kullanılır.
   - dakika: o anki EN HIZLI yolun trafikli süresi (müşteri/şoför gerçekte en hızlı yoldan gider); trafik farkı dakika ekiyle girer. */
const YOL_SECENEK = 3; // her istekte en hızlıya ek istenen alternatif yol sayısı (en hızlı dahil en çok 4 yol)
const NORMAL_SURE = 7 * 86400; // trafiksiz seçenekler saatten bağımsızdır: 7 gün önbellekte

// trafik: o saatin yolları [{km, dk}]; normal: trafiksiz seçenekler [{km, dk}] (yoksa boş) → {km, dk, hizli, kisa, secenek}
export function yolSec(trafik, normal) {
  const temiz = (l, t) => (l || []).filter((x) => x && isFinite(x.km) && x.km > 0 && isFinite(x.dk)).map((x) => ({ km: x.km, dk: x.dk, t }));
  const ty = temiz(trafik, "trafik"), ny = temiz(normal, "normal");
  if (!ty.length) return null;
  const hizli = ty.reduce((m, x) => (x.dk < m.dk ? x : m));
  const tum = ty.concat(ny);
  const kisa = tum.reduce((m, x) => (x.km < m.km || (x.km === m.km && x.t === "trafik" && m.t !== "trafik") ? x : m));
  return { km: kisa.km, dk: hizli.dk, hizli, kisa, secenek: tum, sayi: ty.length, normalSayi: ny.length };
}

// Gelecek ilk gece 03:00 (İstanbul): trafiksiz/normal koşul seçenekleri bu saatle istenir
function geceSaati() {
  const d = new Date(Date.now() + 3 * 3600e3);
  d.setUTCHours(3, 0, 0, 0);
  if (d.getTime() - 3 * 3600e3 < Date.now() + 30 * 60e3) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 19) + "+03:00";
}
async function tomtomYollar(a, b, trafik, ds, anahtar) {
  const u = "https://api.tomtom.com/routing/1/calculateRoute/" + a.join(",") + ":" + b.join(",") + "/json?traffic=" + (trafik ? "true" : "false") + "&routeType=fastest&travelMode=car&maxAlternatives=" + YOL_SECENEK + "&departAt=" + encodeURIComponent(ds) + "&key=" + encodeURIComponent(anahtar);
  let x = await fetch(u);
  // Saniyelik istek sınırı (429) ya da geçici hata: kısa bekleyip bir kez daha denenir
  if (x.status === 429 || x.status >= 500) { await new Promise((r) => setTimeout(r, 400 + Math.random() * 400)); x = await fetch(u); }
  if (!x.ok) { sonHata.trafik = x.status + (trafik ? "" : " (normal)"); return null; }
  const d = await x.json();
  const l = ((d && d.routes) || []).map((r) => r && r.summary).filter(Boolean).map((s) => ({ km: s.lengthInMeters / 1000, dk: s.travelTimeInSeconds / 60 }));
  return l.length ? l : null;
}
// Kayıt/kontrol için kısa seçenek yazısı: "73.7/63/T" (T: o saatin trafiğiyle, N: trafiksiz)
const secenekYazi = (l) => (l || []).map((x) => Math.round(x.km * 10) / 10 + "/" + Math.round(x.dk) + "/" + (x.t === "normal" ? "N" : "T"));

// İki nokta arası yol: {km, dk, kaynak} (+ trafikte: hizli {km, dk}, kisa {km, dk, t}, secenek)
export async function yol(a, b, zaman, env) {
  const anahtar = env && env.TRAFIK_ANAHTAR;
  const z = zaman || new Date();
  if (anahtar) {
    const ds = tomtomSaat(z), nk = a.map((x) => x.toFixed(3)).join(",") + ":" + b.map((x) => x.toFixed(3)).join(",");
    const [ty, ny] = await Promise.all([
      onbellekli("tt3:" + nk + ":" + (ds === "now" ? Math.floor(Date.now() / 600e3) : ds.slice(0, 13)), 600, () => tomtomYollar(a, b, true, ds, anahtar)).catch(() => null),
      onbellekli("ttn1:" + nk, NORMAL_SURE, () => tomtomYollar(a, b, false, geceSaati(), anahtar)).catch(() => null),
    ]);
    const s = yolSec(ty, ny);
    if (s) return { km: s.km, dk: s.dk, kaynak: "trafik", hizli: { km: s.hizli.km, dk: s.hizli.dk }, kisa: { km: s.kisa.km, dk: s.kisa.dk, t: s.kisa.t }, secenek: secenekYazi(s.secenek) };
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
// Yalnız ilçe yazılınca merkezi alınan ilçe (merkez: true iken): Gebze'nin uzak köyleri ortalamaya girmesin
const MERKEZDEN = new Set(["Gebze"]);
// Gebze'nin km'si ve Vito'su eski hesapla (ilçe ortalaması) kalan tablo yolları; tabloya sonradan eklenen Gebze yolları merkezden hesaplanır
const GEBZE_ORTALAMA = {
  dan: new Set(["Beyoğlu", "Kadıköy", "Kartal", "Maltepe", "Pendik", "Sabiha Gökçen", "Sancaktepe", "Tuzla", "İzmit", "Şişli"]),
  a: new Set(["Kartal", "Maltepe", "Pendik", "Sabiha Gökçen", "Sancaktepe", "Sultanbeyli", "Tuzla", "İzmit"]),
};
const ortalamadan = (t) => !!t.tv && !(t.a.ad === "Gebze" && !GEBZE_ORTALAMA.dan.has(t.b.ad)) && !(t.b.ad === "Gebze" && !GEBZE_ORTALAMA.a.has(t.a.ad));
// Yalnız ilçe adı (ya da "ilçe + merkez") yazılınca her zaman ilçe merkezi alınan geniş ilçeler (en yakın / en uç ortalaması yok)
const ILCE_MERKEZ = { "Çatalca": [41.14452, 28.45822] /* Kaleiçi */ };
for (const i of ["Silivri", "Şile", "Arnavutköy", "Eyüpsultan", "Beykoz", "Sarıyer", "Büyükçekmece", "Çekmeköy"]) ILCE_MERKEZ[i] = ILCE[i].m;
// karsi: öbür uç; iki uçta da aynı ilçe yazılıysa (ilçe içi) eski ortalama kalır
const merkezli = (y, karsi) => y.tur === "ilce" && !!ILCE_MERKEZ[y.ilce] && !(karsi.tur === "ilce" && karsi.ilce === y.ilce);
const noktalar = (y, merkez, karsi) => (merkezli(y, karsi) ? [ILCE_MERKEZ[y.ilce]] : y.tur === "ilce" ? (merkez && MERKEZDEN.has(y.ilce) ? [ILCE[y.ilce].m] : ILCE[y.ilce].u) : [y.n]);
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

function ciftler(A, B, merkez) {
  const pa = noktalar(A, merkez, B), pb = noktalar(B, merkez, A);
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

/* ---------- Kenar alış: araç bulması zor yerlerden ALIŞTA şoför payına %20 / %10 ----------
   Yalnız alış noktasına bakılır (varış kenar olsa da ek yok). Tamamı kapsamda olan ilçelerde yalnız ilçe yazılması da yeter;
   kısmen kapsamda olanlarda nokta, o ilçenin mahalle/köy listesinde kendisine en yakın yer aşağıdaki köylerden biriyse sayılır.
   Sonradan eklenen yerler (kenar_sinir.json) mahalle sınırıyla tanınır; böylece komşu şehir içi mahalleler kapsama girmez.
   Oran ilçeye göredir: Şile ve Beykoz köyleri %20, diğerleri %10.
   Hesap: şoför payı × (1 + oran) (50'ye yuvarlı) → komisyon → müşteri. Tarife yolunda uç bölge ekiyle toplanmaz: büyük olan geçerlidir. Vito'ya uygulanmaz. */
const KENAR_ORAN = 10;
const KENAR_ILCE_ORAN = { "Şile": 20, "Beykoz": 20 };
const KENAR_ILCE = new Set(["Şile", "Çatalca", "Silivri"]);
const KENAR_KOY = {
  "Sarıyer": ["Kumköy", "Uskumruköy", "Zekeriyaköy", "Demirciköy", "Gümüşdere", "Rumelifeneri", "Garipçe", "Kısırkaya"],
  "Arnavutköy": ["Karaburun", "Durusu", "Terkos", "Yeniköy", "Balaban", "Tayakadın", "Baklalı", "Boyalık", "Germe", "Yassıören", "Dursunköy", "Çilingir", "Sazlıbosna", "Hacımaşlı"],
  "Çekmeköy": ["Ömerli", "Reşadiye", "Hüseyinli", "Koçullu", "Sırapınar"],
  "Beykoz": ["Riva", "Anadolufeneri", "Poyrazköy", "Polonezköy", "Kaynarca", "Alibahadır", "Değirmendere", "Paşamandıra", "Göllü", "Öğümce", "Bozhane", "Kılıçlı", "İshaklı", "Cumhuriyetköy", "Mahmutşevketpaşa"],
  "Eyüpsultan": ["Ağaçlı", "Akpınar", "Çiftalan", "Işıklar", "İhsaniye", "Odayeri"],
};
// Zor giden şehir içi semtler: aynı %10 alış eki; kenar köylerden farkı, ilçesinin tablo satırını kullanmaya devam eder (Kayaşehir = Kayabaşı mahallesi)
const ZOR_SEMT = new Set(["Levent, Beşiktaş", "Kayabaşı, Başakşehir", "Bahçeşehir 1. Kısım, Başakşehir", "Bahçeşehir 2. Kısım, Başakşehir", "Yakuplu, Beylikdüzü", "Kavaklı, Beylikdüzü", "Kıraç, Esenyurt"]);
const ZOR_DISI = new Set(["Sahil", "Hoşdere", "Boğazköy"]); // sınırın içinde kalan ama ayrı semt sayılan yerler
const KIRAC_KM = 1;              // Kıraç resmi mahalle değil: adı yazıldıysa ya da en yakın semt merkezi Kıraç'sa (en çok bu kadar uzakta)
const KENAR_SINIR_PAY_KM = 0.2;  // sınırla tanınan yerde (iskele, sahil gibi) sınırın en çok bu kadar dışı, en yakın yer yine orasıysa
const KENAR_KOY_KM = 6;          // kısmen kapsamdaki ilçede en yakın köye en çok bu kadar uzaklık
const KENAR_ILCESIZ_KM = 3;      // ilçesi bilinmeyen noktada (haritadan seçim) en yakın mahalleye en çok bu kadar uzaklık
const KENAR_HAVALIMANI_KOY_KM = 1.5; // havalimanı çevresinde (5 km) yalnız köyün kendisi sayılır
function enYakinYer(n, ilce) { // {ad, ilce, km}
  let en = null;
  for (const [i, l] of Object.entries(YERLER.ilce)) {
    if (ilce && i !== ilce) continue;
    for (const x of l) {
      if (typeof x[1] !== "number" || typeof x[2] !== "number") continue;
      const km = mesafe(n, [x[1], x[2]]);
      if (!en || km < en.km) en = { ad: x[0], ilce: i, km };
    }
  }
  return en;
}
// Nokta sınırla tanınan yerlerden birinde mi → {ad, ilce} ya da null. Yazım çözümü o adı bulduysa nokta aranmadan sayılır.
function sinirYeri(y) {
  if (!y || y.tur !== "nokta" || !Array.isArray(y.n) || (y.il && !/stanbul/i.test(y.il))) return null;
  const n = [+y.n[0], +y.n[1]], yazi = y.yazim && y.yazim.eslesen;
  const liste = Object.entries(KENAR_SINIR.ilce).filter(([i]) => !y.ilce || y.ilce === i);
  for (const [ilce, l] of liste) for (const ad of Object.keys(l)) if (yazi === ad + ", " + ilce || (yazi === "Bahçeköy, Sarıyer" && ad === "Bahçeköy Merkez")) return { ad, ilce };
  for (const [ilce, l] of liste) for (const [ad, u] of Object.entries(l)) if (icinde(n, u) && !(ZOR_SEMT.has(ad + ", " + ilce) && ZOR_DISI.has((enYakinYer(n, ilce) || {}).ad))) return { ad, ilce };
  for (const [ilce, l] of liste) for (const [ad, u] of Object.entries(l)) {
    if (ad === "Ayazağa" || ZOR_SEMT.has(ad + ", " + ilce) || kenaraUzaklik(n, u) > KENAR_SINIR_PAY_KM) continue;
    const e = enYakinYer(n, ilce);
    if (e && e.ad === ad) return { ad, ilce };
  }
  if (!y.ilce || y.ilce === "Esenyurt") {
    const e = yazi === "Kıraç, Esenyurt" ? { ad: "Kıraç", km: 0 } : enYakinYer(n, y.ilce);
    if (e && e.ad === "Kıraç" && e.km <= KIRAC_KM) return { ad: "Kıraç", ilce: "Esenyurt" };
  }
  return null;
}
// Alış yeri kapsamdaysa {yer: kısa ad ("Şile", "Ömerli, Çekmeköy"), oran: %}, değilse null
export function kenarYer(y) {
  const s = sinirYeri(y), yer = s ? s.ad + ", " + s.ilce : kenarAdi(y);
  return yer ? { yer, oran: KENAR_ILCE_ORAN[yer.split(", ").pop()] || KENAR_ORAN } : null;
}
function kenarAdi(y) {
  if (!y) return null;
  if (y.tur === "ilce") return KENAR_ILCE.has(y.ilce) ? y.ilce : null;
  if (y.tur !== "nokta" || !Array.isArray(y.n) || (y.il && !/stanbul/i.test(y.il))) return null; // bilinen tek noktalı yerler (havalimanı, otogar…) kapsam dışı
  const n = [+y.n[0], +y.n[1]];
  let ilce = y.ilce && ILCE[y.ilce] ? y.ilce : null;
  if (!ilce) {
    ilce = noktaIlcesi(n);
    if (ilce && DIS_IL.has(ilce)) return null;
    const e = enYakinYer(n);
    if (e && e.km <= KENAR_ILCESIZ_KM) ilce = e.ilce;
  }
  if (!ilce) return null;
  if (KENAR_ILCE.has(ilce)) return ilce;
  if (!KENAR_KOY[ilce]) return null;
  const e = enYakinYer(n, ilce);
  if (!e || !KENAR_KOY[ilce].includes(e.ad)) return null;
  if (e.km > (mesafe(n, UC_HAVALIMANI) <= UC_HAVALIMANI_KM ? KENAR_HAVALIMANI_KOY_KM : KENAR_KOY_KM)) return null;
  return e.ad + ", " + ilce;
}
const kenarPay = (pay, oran, kom) => yuvarla((pay * (100 + oran)) / 100, kom.yuvarla);
// Tarife yolunda kenar alış: ham = uç bölge eki olmadan binek müşteri fiyatı, f = bugünkü (uç bölge ekli) araç fiyatları.
// Ekli fiyat bugünkünden büyükse {t: tabloFiyati çıktısı}, değilse t yok (uç bölge ekli fiyat kalır)
function kenarTarife(ham, f, oran, kom) {
  const once = tarifePaylari({ binek: ham }, kom).soforPayi.binek, t = tabloFiyati(kenarPay(once, oran, kom), kom, f.vito);
  return { once, t: t.fiyatlar.binek > f.binek ? t : null };
}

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

// Seçilen (km'si en az) yolun özeti: km, o yolun kendi dakikası, hangi kümeden (trafik / normal)
const yolOzet = (k) => (k ? { km: bir(k.km), dakika: Math.round(k.dk), kume: k.t } : undefined);
// Hesap (önbelleksiz): A, B bulunmuş yerler
// merkez: tabloda satırı olmayan ya da sonradan eklenen yol, bkz. GEBZE_ORTALAMA (MERKEZDEN ilçeleri merkezinden hesaplanır; tablodaki yolun km'si ve Vito'su aynı kalır)
async function hesaplaHam(A, B, zaman, env, merkez) {
  const ortalama = A.tur === "ilce" || B.tur === "ilce";
  let sonuc, kayit = {};
  const ta = tabloAdi(A), tb = tabloAdi(B);
  if (ta && tb && ta !== tb && !(env && env.TRAFIK_ANAHTAR)) sonuc = tablodan(ta, tb, zaman);
  if (sonuc) {} else if (!ortalama) {
    const y0 = await yol(A.n, B.n, zaman, env);
    if (!y0) return { hata: "yol_bulunamadi", ayrinti: sonHata };
    const { y, kus, duzeltme, karsi } = kmDuzelt(y0, A.n, B.n);
    sonuc = { ...hesapla(y.km, y.dk), kaynak: y.kaynak, kus: bir(kus), duzeltme, karsi: karsi || undefined };
    if (y0.hizli) { sonuc.hizliYol = { km: bir(y0.hizli.km), dakika: Math.round(y0.hizli.dk) }; sonuc.secilenYol = yolOzet(y0.kisa); sonuc.yolSecenek = y0.secenek; }
  } else {
    const [yak, uz] = ciftler(A, B, merkez);
    const i1 = yol(yak.a, yak.b, zaman, env);
    const [r1, r2] = await Promise.all([i1, yak.a === uz.a && yak.b === uz.b ? i1 : yol(uz.a, uz.b, zaman, env)]);
    if (!r1 || !r2) return { hata: "yol_bulunamadi", ayrinti: sonHata };
    const d1 = kmDuzelt(r1, yak.a, yak.b), d2 = kmDuzelt(r2, uz.a, uz.b), y1 = d1.y, y2 = d2.y;
    const h1 = hesapla(y1.km, y1.dk), h2 = hesapla(y2.km, y2.dk);
    sonuc = { km: Math.round((h1.km + h2.km) * 5) / 10, dk: Math.round((h1.dk + h2.dk) / 2), toplam: (h1.toplam + h2.toplam) / 2,
      enYakin: yuz(h1.toplam), enUc: yuz(h2.toplam), kaynak: y1.kaynak, kus: bir((d1.kus + d2.kus) / 2),
      duzeltme: d1.duzeltme || d2.duzeltme ? { enYakin: d1.duzeltme || undefined, enUc: d2.duzeltme || undefined } : null,
      karsi: d1.karsi || d2.karsi ? (d1.karsi && d2.karsi ? true : { enYakin: d1.karsi || undefined, enUc: d2.karsi || undefined }) : undefined };
    if (r1.hizli && r2.hizli) { sonuc.hizliYol = { km: Math.round((r1.hizli.km + r2.hizli.km) * 5) / 10, dakika: Math.round((r1.hizli.dk + r2.hizli.dk) / 2) }; sonuc.secilenYol = [yolOzet(r1.kisa), yolOzet(r2.kisa)]; sonuc.yolSecenek = [r1.secenek, r2.secenek]; }
  }
  const ucBolge = ucBolgeOrani(A, B);
  const hamBinek = araclar(sonuc.toplam).binek; // uç bölge eki olmadan (kenar alış hesabı için; piyasaUygula siler)
  if (ucBolge) sonuc.toplam *= 1 + ucBolge / 100;
  const disIl = [A, B].some((x) => DIS_IL.has(x.ilce) || x.yer === "Tekirdağ" || x.yer === "Sakarya" || (x.tur === "nokta" && x.il && !/stanbul/i.test(x.il)));
  return {
    nereden: A.ad, nereye: B.ad, yaklasik: !!(A.yaklasik || B.yaklasik), mod: !ortalama ? "net adres" : (A.tur !== "ilce" || merkezli(A, B)) && (B.tur !== "ilce" || merkezli(B, A)) ? "ilçe merkezi (mahalle belirtilmedi)" : "ortalama (mahalle belirtilmedi)",
    km: sonuc.km, dakika: sonuc.dk, fiyatlar: araclar(sonuc.toplam), ticari: "taksimetreden %10 indirimli",
    enYakin: sonuc.enYakin, enUc: sonuc.enUc, sehirDisi: disIl, trafik: sonuc.kaynak === "trafik" ? "canlı" : "saat tahmini", ucBolge, hamBinek,
    // iç alanlar (kontrol için), asistana gösterilmez
    hizliYol: sonuc.hizliYol, secilenYol: sonuc.secilenYol, yolSecenek: sonuc.yolSecenek, kusUcusu: sonuc.kus, kmDuzeltme: sonuc.duzeltme || undefined, karsiYaka: sonuc.karsi, noktalar: [yerOzet(A), yerOzet(B)],
  };
}
// Asistana gösterilmeyen iç alanlar
export const IC_ALANLAR = ["yazim", "oneriYon", "ucBolge", "hizliYol", "secilenYol", "yolSecenek", "kusUcusu", "kmDuzeltme", "karsiYaka", "noktalar", "sebep", "bulunan", "kaynak", "soforPayi", "komisyon", "piyasa", "piyasaSurum", "tarifeFiyatlar", "kaynakArac", "kenarEk", "ticari", "ayniIlceler", "ayniBilinen", "ayniUzak", "artis"];

// Bulunan yerin kısa özeti (kayıt ve kontrol için)
function yerOzet(y) {
  if (!y) return null;
  if (y.tur === "ilce") return { tur: "ilce", ad: y.ilce };
  if (y.tur === "hata") return { tur: "hata", ad: y.bulunan || y.ad, il: y.il, sebep: y.sebep };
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
// Bekleme seçilince dönüş saati: gidiş saati + yol süresi + bekleme (10 dakikaya yukarı yuvarlı)
export function beklemeliDonus(z, yolDk, bekleDk) { return new Date(Math.ceil((z.getTime() + (yolDk + bekleDk) * 60e3) / 600e3) * 600e3); }
export function istDakika(z) { return new Date(z.getTime() + 3 * 3600e3).toISOString().slice(0, 16); }

/* ---------- Piyasa tablosu: şoförün işi aldığı rakam (şoför payı) ----------
   Tablo ve komisyon ayarları kodda DEĞİL, Masa deposunda tek "piyasa" kaydı olarak durur (PUT /api/piyasa ile yüklenir).
   Kayıt: {surum, tarih, komisyon:{oran, yuvarla, enAz}, sapmaSiniri, mesafe:{esik, tavan}, tablo:{alış:{varış: şoförPayı | {p: şoförPayı, zorla: true, kesin: true}}}}
   Tabloda olan yol her zaman tablodan hesaplanır; sapmaSiniri aşılırsa yalnız kayda yazılır ("zorla" işaretli yolda yazılmaz). "kesin" işaretli yolda rakam son rakamdır: mesafe düzeltmesi ve kenar alış eki uygulanmaz.
   Kayıt yoksa ya da bozuksa fiyat tamamen tarifeden gelir (soforPayi/komisyon verilmez).
   Alış/varış: önce özel nokta, değilse ilçe (Ayazağa: önce kendi satırı, yoksa Sarıyer satırı). Yol tabloda varsa: müşteri = şoför payı + komisyon; yoksa tarife aynen. */
export const OZEL_NOKTA = ["İstanbul Havalimanı", "Sabiha Gökçen", "Esenler Otogarı", "Başakşehir Çam ve Sakura Şehir Hastanesi", "Ayazağa"];
// Tabloda kendi satırı olabilen mahalleler (ad: ilçe): sınırıyla tanınır; satırı yoksa tarife çalışır, ilçesinin satırı KULLANILMAZ
const MAHALLE_NOKTA = { "Ayazağa": "Sarıyer", "Kumburgaz": "Büyükçekmece" };
// Tabloda ayrı yer (ad: ilçe): kendi satırı varsa o kullanılır. Kendi satırı olmayan yolda ilçesinin BUGÜNKÜ satırı değil,
// kayıttaki "ayriTablo" (ayrılmadan önceki ilçe satırları) geçer; ilçe satırları değişince bu yerlerin listede olmayan yolları değişmez.
const AYRI_YER = { "Hadımköy": "Arnavutköy", "Bahçeşehir": "Başakşehir", "Kurtköy": "Pendik", "Kumburgaz": "Büyükçekmece" };
// Yalnız adı yazılınca hangi ilçenin satırları kullanılır (harita bu adları komşu ilçede bulabiliyor)
const AD_ILCESI = { "yenibosna": "Bahçelievler", "ikitelli": "Başakşehir" };
const yalinAd = (ad) => sade(ad).replace(/\b(mahallesi|mahalle|mah|mh|semti|istanbul|den|dan|e|a|ye|ya)\b/g, " ").replace(/\s+/g, " ").trim();
export const adIlcesi = (girdi) => { const g = girdiAl(girdi); return AD_ILCESI[yalinAd([g.adres, g.mahalle, g.ilce].filter(Boolean).join(" "))] || null; };
const OZEL = new Set(OZEL_NOKTA);
const ARAC_ANAHTAR = ["binek", "ust", "doblo", "vito"];
const yuvarla = (x, adim) => Math.round(x / adim) * adim;

// Tablodaki adı koddaki adla eşler: özel nokta adı ya da ilçe adı (yazım çeşitleri dahil); bulunamazsa null
export function piyasaAdi(ad) {
  const y = bilinenYer(ad);
  if (y && OZEL.has(y)) return y;
  for (const [m, ilce] of Object.entries({ ...MAHALLE_NOKTA, ...AYRI_YER })) if (sade(ad).replace(/ (mahallesi|mah)$/, "").replace(sade(ilce) + " ", "") === sade(m)) return m;
  const i = sadeceIlce(ad);
  return i && ILCE[i] ? i : null;
}

// Nokta hangi ilçenin sınırı içinde (ilçe sınır noktaları ile); birden çok ilçeye düşerse merkezi en yakın olan
function icinde(p, poly) {
  let ic = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ya, xa] = poly[i], [yb, xb] = poly[j];
    if ((ya > p[0]) !== (yb > p[0]) && p[1] < ((xb - xa) * (p[0] - ya)) / (yb - ya) + xa) ic = !ic;
  }
  return ic;
}
function kenaraUzaklik(p, poly) { // km
  const kx = 111.32 * Math.cos(p[0] * Math.PI / 180), ky = 110.574, xy = (q) => [(q[1] - p[1]) * kx, (q[0] - p[0]) * ky];
  let en = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const [ax, ay] = xy(poly[i - 1]), [bx, by] = xy(poly[i]), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    en = Math.min(en, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return en;
}
// Sınır noktaları kaba olduğu için aralarda boşluk kalır: hiçbir ilçeye düşmeyen nokta, en yakın sınıra 1,5 km'den yakınsa
// ve ikinci en yakın ilçe açıkça uzaksa (2 kat + 200 m) o ilçeye sayılır; değilse ilçe bilinmez (tarife çalışır).
export function noktaIlcesi(n) {
  if (!Array.isArray(n)) return null;
  const p = [+n[0], +n[1]], l = [];
  const liste = Object.entries(ILCE).filter(([, v]) => v && Array.isArray(v.u) && v.u.length > 3);
  for (const [ad, v] of liste) if (icinde(p, v.u)) l.push(ad);
  if (l.length === 1) return l[0];
  if (l.length > 1) return l.reduce((m, x) => (mesafe(p, ILCE[x].m) < mesafe(p, ILCE[m].m) ? x : m));
  const u = liste.map(([ad, v]) => [ad, kenaraUzaklik(p, v.u)]).sort((a, b) => a[1] - b[1]);
  return u.length > 1 && u[0][1] <= 1.5 && u[1][1] >= u[0][1] * 2 + 0.2 ? u[0][0] : null;
}

// Kendi satırı olmayan ayrı nokta / kenar köy için ilçesi: ilçe satırı, ancak tarifeden büyükse kullanılır (bkz. piyasaUygula)
const yedekIlce = (ilce) => (ILCE[ilce] ? { ad: ilce, merkez: ILCE[ilce].m, sadeceIlce: false } : undefined);
const havalimani = (y) => ({ ad: y, merkez: YER[y], sadeceIlce: false, yedek: yedekIlce(noktaIlcesi(YER[y])) });
const HAVALIMANI = ["İstanbul Havalimanı", "Sabiha Gökçen"];
// Nokta ayrı yerlerden birinde mi → adı (sınırıyla ya da yalnız adı yazılınca); değilse null
export function ayriYer(Y) {
  if (!Y || Y.tur !== "nokta" || !Array.isArray(Y.n) || (Y.il && !/stanbul/i.test(Y.il))) return null;
  const s = sinirYeri(Y);
  if (s && /^Bahçeşehir /.test(s.ad)) return "Bahçeşehir";
  if (s && AYRI_YER[s.ad] === s.ilce) return s.ad;
  const ad = yalinAd(Y.ad), n = [+Y.n[0], +Y.n[1]];
  for (const [m, ilce] of Object.entries(AYRI_YER)) if (ad === sade(m) && (!Y.ilce || Y.ilce === ilce)) return m;
  for (const [ilce, l] of Object.entries(AYRI_SINIR.ilce)) if (!Y.ilce || Y.ilce === ilce) for (const [m, u] of Object.entries(l)) if (icinde(n, u)) return m;
  return null;
}
// Bulunan yer → tablodaki karşılığı: {ad, merkez, sadeceIlce, yedek}; ayrı yerde {ad, merkez, sadeceIlce, eski: ilçesiyle karşılığı}
export function piyasaYeri(Y) {
  const ad = ayriYer(Y);
  if (!ad) return ilceliYer(Y);
  return { ad, merkez: YERLER.ilce[AYRI_YER[ad]].find((x) => x[0] === ad).slice(1, 3), sadeceIlce: false, eski: ilceliYer(Y) };
}
function ilceliYer(Y) {
  if (!Y || Y.tur === "hata") return null;
  if (Y.tur === "nokta" && Y.adIlce) return { ad: Y.adIlce, merkez: ILCE[Y.adIlce].m, sadeceIlce: false };
  if (Y.tur === "yer" && HAVALIMANI.includes(Y.yer)) return havalimani(Y.yer);
  if (Y.tur === "yer" && OZEL.has(Y.yer)) return { ad: Y.yer, merkez: YER[Y.yer], sadeceIlce: false };
  if (Y.tur === "ilce") return ILCE[Y.ilce] ? { ad: Y.ilce, merkez: ILCE[Y.ilce].m, sadeceIlce: true } : null;
  const s = sinirYeri(Y);
  if (s && MAHALLE_NOKTA[s.ad] === s.ilce) return { ad: s.ad, merkez: YERLER.ilce[s.ilce].find((x) => x[0] === s.ad).slice(1, 3), sadeceIlce: false, yedek: yedekIlce(s.ilce) };
  // İlçesinin yalnız bir bölümü kenar sayılan köyler (Riva, Ömerli…): ilçe satırı ile tarifeden büyük olan (ikisi de kenar eki dahil).
  // Tamamı kenar olan ilçelerde (Şile, Çatalca, Silivri) ilçenin kendi satırı kullanılır.
  const k = kenarYer(Y);
  if (k && k.yer.includes(", ") && !ZOR_SEMT.has(k.yer)) return { ad: k.yer, merkez: Y.n, sadeceIlce: false, yedek: yedekIlce(k.yer.split(", ").pop()) };
  const n = Y.tur === "yer" ? YER[Y.yer] : Y.n;
  // Harita aramasıyla bulunan havalimanı da (adı havalimanı, noktası 3 km içinde) özel noktadır
  if (Y.tur === "nokta" && Array.isArray(n) && /havaliman|\[aeroway\]/i.test(String(Y.ad || ""))) {
    const h = HAVALIMANI.find((x) => mesafe(n, YER[x]) <= 3);
    if (h) return havalimani(h);
  }
  const i = Y.tur === "nokta" && Y.ilce && ILCE[Y.ilce] ? Y.ilce : noktaIlcesi(n);
  return i ? { ad: i, merkez: ILCE[i].m, sadeceIlce: false } : null;
}

// İki yer için tablo satırı: {a, b, tv}; satır yoksa tv yok. ilceden: yerin kendi satırı yok, satır ilçesinden bulundu
function tabloSatiri(P, A, B) {
  const a0 = piyasaYeri(A), b0 = piyasaYeri(B);
  if (a0 && b0 && (a0.eski !== undefined || b0.eski !== undefined)) {
    const tv = a0.ad !== b0.ad ? P.harita.get(a0.ad + "|" + b0.ad) : undefined;
    if (tv) return { a: a0, b: b0, tv };
    return satirBul(P.ayri || P.harita, a0.eski !== undefined ? a0.eski : a0, b0.eski !== undefined ? b0.eski : b0);
  }
  return satirBul(P.harita, a0, b0);
}
function satirBul(harita, a, b) {
  if (!a || !b) return { a, b };
  for (const x of a.yedek ? [a, a.yedek] : [a]) for (const y of b.yedek ? [b, b.yedek] : [b]) {
    const tv = x.ad !== y.ad ? harita.get(x.ad + "|" + y.ad) : undefined;
    if (tv) return x === a && y === b ? { a, b, tv } : { a: x, b: y, tv, ilceden: a.ad + " → " + b.ad };
  }
  return { a, b };
}

// Tablo değeri: sayı (şoför payı) ya da {p: şoför payı, zorla, kesin: true/false} → {p, zorla, kesin}; geçersizse null
export function tabloDegeri(v) {
  const gecerli = (x) => Number.isInteger(x) && x >= 100 && x <= 50000;
  if (gecerli(v)) return { p: v, zorla: false, kesin: false };
  if (v && typeof v === "object" && !Array.isArray(v) && gecerli(v.p) && ["zorla", "kesin"].every((k) => v[k] === undefined || typeof v[k] === "boolean")
    && Object.keys(v).every((k) => k === "p" || k === "zorla" || k === "kesin")) return { p: v.p, zorla: v.zorla === true || v.kesin === true, kesin: v.kesin === true };
  return null;
}

// Yüklenen kaydı denetler: {ok, hatalar, kayit, yol}
export function piyasaDenetle(k) {
  const h = [];
  const sayi = (x, a, b) => typeof x === "number" && isFinite(x) && x >= a && x <= b;
  if (!k || typeof k !== "object" || Array.isArray(k)) return { ok: false, hatalar: ["gövde JSON nesnesi olmalı"] };
  const surum = String(k.surum == null ? "" : k.surum).trim();
  if (!surum || surum.length > 40) h.push("surum boş ya da çok uzun");
  const c = k.komisyon || {};
  if (!sayi(c.oran, 0, 100)) h.push("komisyon.oran 0-100 arası sayı olmalı");
  if (!sayi(c.yuvarla, 1, 1000)) h.push("komisyon.yuvarla 1-1000 arası sayı olmalı");
  if (!sayi(c.enAz, 0, 5000)) h.push("komisyon.enAz 0-5000 arası sayı olmalı");
  if (!sayi(k.sapmaSiniri, 1, 500)) h.push("sapmaSiniri 1-500 arası sayı olmalı");
  const m = k.mesafe || {};
  if (!sayi(m.esik, 0, 500)) h.push("mesafe.esik 0-500 arası sayı olmalı");
  if (!sayi(m.tavan, 0, 100)) h.push("mesafe.tavan 0-100 arası sayı olmalı");
  // ayriTablo (isteğe bağlı): ayrı yerlerin (AYRI_YER) kendi satırı olmayan yollarında kullanılan ilçe satırları
  const tabloBak = (t, ad) => {
    let yol = 0;
    if (!t || typeof t !== "object" || Array.isArray(t)) { h.push(ad + " nesne olmalı: {alış: {varış: şoförPayı}}"); return 0; }
    const gor = {};
    for (const [a, l] of Object.entries(t)) {
      const ca = piyasaAdi(a);
      if (!ca) { h.push("tanınmayan alış: " + a); continue; }
      if (!l || typeof l !== "object" || Array.isArray(l)) { h.push("alış " + a + ": varış listesi nesne olmalı"); continue; }
      for (const [b, v] of Object.entries(l)) {
        const cb = piyasaAdi(b);
        if (!cb) { h.push("tanınmayan varış: " + a + " → " + b); continue; }
        if (ca === cb) { h.push("alış ve varış aynı yer: " + a + " → " + b); continue; }
        const tv = tabloDegeri(v);
        if (!tv) { h.push("geçersiz şoför payı: " + a + " → " + b + " = " + JSON.stringify(v)); continue; }
        const key = ca + "|" + cb;
        if (gor[key]) { h.push("aynı yol iki kez: " + gor[key] + " / " + a + " → " + b); continue; }
        gor[key] = a + " → " + b;
        yol++;
      }
    }
    if (!yol && !h.length) h.push(ad + ": yol yok");
    return yol;
  };
  const t = k.tablo, yol = tabloBak(t, "tablo");
  if (k.ayriTablo != null) tabloBak(k.ayriTablo, "ayriTablo");
  if (h.length) return { ok: false, hatalar: h.slice(0, 50) };
  const kayit = { surum, tarih: String(k.tarih || "").slice(0, 40), komisyon: { oran: c.oran, yuvarla: c.yuvarla, enAz: c.enAz }, sapmaSiniri: k.sapmaSiniri, mesafe: { esik: m.esik, tavan: m.tavan }, tablo: t };
  if (k.ayriTablo != null) kayit.ayriTablo = k.ayriTablo;
  return { ok: true, kayit, yol };
}

// Kayıttan hesapta kullanılan biçim (sürüm başına bir kez)
let derlenmis = null;
export function piyasaDerle(k) {
  if (!k) return null;
  if (derlenmis && derlenmis.k === k) return derlenmis.P;
  const d = piyasaDenetle(k);
  if (!d.ok) return null;
  const haritala = (t) => { const m = new Map(); for (const [a, l] of Object.entries(t)) for (const [b, v] of Object.entries(l)) m.set(piyasaAdi(a) + "|" + piyasaAdi(b), tabloDegeri(v)); return m; };
  const harita = haritala(d.kayit.tablo), ayri = d.kayit.ayriTablo ? haritala(d.kayit.ayriTablo) : null;
  const P = { surum: d.kayit.surum, kom: d.kayit.komisyon, sapma: d.kayit.sapmaSiniri, esik: d.kayit.mesafe.esik, tavan: d.kayit.mesafe.tavan, harita, ayri, yol: d.yol };
  derlenmis = { k, P };
  return P;
}

// Depodaki kayıt (60 sn bellekte). Yerel denemede env.PIYASA_KAYIT ile verilebilir.
// Emniyet: depo okunamazsa bellekteki, o da yoksa iç önbellekteki son kayıt kullanılır (fiyat değişmesin)
let piyasaBellek = { zaman: 0, kayit: null }, yedekZaman = 0, yedekSurum = null;
const PIYASA_YEDEK = "https://onbellek.tektaksi34.local/piyasa-yedek";
async function piyasaYedekYaz(k) {
  if (!k || (yedekSurum === k.surum && Date.now() - yedekZaman < 3600e3)) return;
  yedekSurum = k.surum; yedekZaman = Date.now();
  try { await caches.default.put(new Request(PIYASA_YEDEK), new Response(JSON.stringify(k), { headers: { "Cache-Control": "max-age=" + 7 * 86400 } })); } catch (e) {}
}
async function piyasaYedekOku() { try { const r = await caches.default.match(new Request(PIYASA_YEDEK)); return r ? await r.json() : null; } catch (e) { return null; } }
export function piyasaBellekSil() { piyasaBellek = { zaman: 0, kayit: null }; derlenmis = null; }
export async function piyasaAl(env) {
  if (env && env.PIYASA_KAYIT !== undefined) return piyasaDerle(env.PIYASA_KAYIT);
  if (Date.now() - piyasaBellek.zaman > 60e3) {
    const m = masaNesne(env);
    let k = null;
    try { k = m ? await m.piyasaOku("piyasa") : null; await piyasaYedekYaz(k); } catch (e) { k = piyasaBellek.kayit || (await piyasaYedekOku()); }
    piyasaBellek = { zaman: Date.now(), kayit: k };
  }
  try { return piyasaDerle(piyasaBellek.kayit); } catch (e) { return null; }
}

export const komisyonHesap = (sp, kom) => Math.max(kom.enAz, yuvarla((sp * kom.oran) / 100, kom.yuvarla));
// Tablo yolunda araç fiyatları. Sedan (binek): şoför payı → komisyon → müşteri.
// Üst segment / Doblo: önce müşteri fiyatı = sedan MÜŞTERİ fiyatı +%20 (tarifedeki gibi 100'e yuvarlı, en az 500);
// sonra şoför payı = müşteri / 1,2 (50'ye yuvarlı), komisyon = kalan (en az enAz).
// Vito: piyasa tablosu HİÇ uygulanmaz; müşteri fiyatı tarifedeki Vito (vitoTarife), şoför payı aynı / 1,2 kuralıyla.
// kesin: şoför payı alt sınıra çekilmeden aynen kullanılır
export function tabloFiyati(binekPay, kom, vitoTarife, kesin) {
  const sp = kesin ? binekPay : Math.max(400, binekPay), bk = komisyonHesap(sp, kom), b = sp + bk;
  const fiyatlar = { binek: b, ust: Math.max(500, yuz(b * 1.2)), doblo: Math.max(500, yuz(b * 1.2)), vito: vitoTarife };
  const t = tarifePaylari({ ust: fiyatlar.ust, doblo: fiyatlar.doblo, vito: fiyatlar.vito }, kom);
  return { fiyatlar, soforPayi: { binek: sp, ...t.soforPayi }, komisyon: { binek: bk, ...t.komisyon } };
}
// Araç başına fiyat kaynağı (tablo yolunda Vito her zaman tarifeden)
export const KAYNAK_ARAC_TABLO = { binek: "tablo", ust: "tablo", doblo: "tablo", vito: "tarife" };

// Mesafe düzeltmesi (yumuşak): sapma = (gerçek km − merkez km) / merkez km. |sapma| ≤ eşik → yok;
// fazlaysa oran = işaret × min(|sapma| − eşik, tavan). esik/tavan yüzde (30, 20). Dönen: çarpan (1 + oran)
export function mesafeCarpani(gercekKm, merkezKm, esik, tavan) {
  if (!(gercekKm > 0 && merkezKm > 0)) return 1;
  const sapma = (gercekKm - merkezKm) / merkezKm, fazla = Math.abs(sapma) * 100 - esik;
  if (!(fazla > 1e-9)) return 1;
  return 1 + (Math.sign(sapma) * Math.min(fazla, tavan)) / 100;
}
// Tarife yolunda: müşteri fiyatı aynen; şoför payı = müşteri / (1 + oran) (yuvarlı), komisyon = kalan (en az enAz)
export function tarifePaylari(fiyatlar, kom) {
  const soforPayi = {}, komisyon = {};
  for (const k of Object.keys(fiyatlar || {})) {
    const f = fiyatlar[k];
    if (typeof f !== "number") continue;
    let sp = yuvarla(f / (1 + kom.oran / 100), kom.yuvarla);
    if (f - sp < kom.enAz) sp = f - kom.enAz;
    soforPayi[k] = sp; komisyon[k] = f - sp;
  }
  return { soforPayi, komisyon };
}

// İki tablo noktası (ilçe merkezi / özel nokta) arası yol km'si: bir kez hesaplanır, kalıcı saklanır (mk2: normal yollar içinde en kısa)
const merkezBellek = new Map();
async function merkezKm(a, b, env) {
  const k = "mk2|" + a.ad + "|" + b.ad;
  if (merkezBellek.has(k)) return merkezBellek.get(k);
  const m = masaNesne(env);
  let km = null;
  try { km = m ? await m.merkezKmAl(k) : null; } catch (e) {}
  if (km == null) {
    const y = await yol(a.merkez, b.merkez, new Date(), env).catch(() => null);
    if (y && y.km > 0) {
      km = bir(kmDuzelt(y, a.merkez, b.merkez).y.km);
      if (m) { try { await m.merkezKmYaz(k, km); } catch (e) {} }
    }
  }
  if (km != null) merkezBellek.set(k, km);
  return km;
}

/* Uzak mahalle emniyeti: satır ilçe merkezleri arası yola göredir. Gerçek yol km'si merkezler arası km'den hem UZAK_ORAN hem UZAK_KM kadar
   fazla uzunsa şoför payı, tablodaki pay ile tarife payından büyük olandır. İki uçta da yalnız ilçe yazıldıysa, "zorla"/"kesin" satırda ve
   havalimanı satırında çalışmaz. Bir uçta yalnız ilçe yazıldıysa o uç için ilçe merkezi alınır (en yakın / en uç ortalaması değil). Kendi satırı olmayan ayrı nokta / kenar köyde zaten büyük olan alınır (ilceden). */
export const UZAK_ORAN = 25, UZAK_KM = 5;
export const uzakMi = (km, merkez) => km > 0 && merkez > 0 && km - merkez > UZAK_KM && km > merkez * (1 + UZAK_ORAN / 100);
const uzakBakilir = (a, b, tv, ilceden) => !tv.zorla && !ilceden && !(a.sadeceIlce && b.sadeceIlce) && !HAVALIMANI.includes(a.ad) && !HAVALIMANI.includes(b.ad);
async function gercekKm(s, A, B, a, b, zaman, env) {
  if (!a.sadeceIlce && !b.sadeceIlce) return s.km;
  const p = a.sadeceIlce ? a.merkez : A.n || YER[A.yer], q = b.sadeceIlce ? b.merkez : B.n || YER[B.yer];
  const y = await yol(p, q, zaman, env).catch(() => null);
  return y && y.km > 0 ? bir(kmDuzelt(y, p, q).y.km) : 0;
}
// Tarifeden şoför payı: kenar alışta ekli rakam ile uç bölge ekli rakamın büyüğü (ekler toplanmaz)
function tarifePayi(ham, ekli, kenar, kom) {
  const pay = (x) => tarifePaylari({ binek: x }, kom).soforPayi.binek;
  return Math.max(pay(ekli), kenar ? kenarPay(pay(ham), kenar.oran, kom) : 0);
}

// Tarife sonucuna piyasa tablosunu uygular (s yerinde değişir). P yoksa: kaynak "tarife", şoför payı verilmez.
export async function piyasaUygula(s, A, B, P, env, zaman) {
  s.kaynak = "tarife";
  const hamBinek = s.hamBinek;
  delete s.hamBinek;
  if (!P || !s || !s.fiyatlar) return s;
  s.piyasaSurum = P.surum;
  const kenar = kenarYer(A); // yalnız alış
  const tarifeyle = (not) => {
    let t = tarifePaylari(s.fiyatlar, P.kom);
    if (kenar && typeof hamBinek === "number") {
      const k = kenarTarife(hamBinek, s.fiyatlar, kenar.oran, P.kom), musteri = s.fiyatlar.binek;
      s.kenarEk = { uygulandi: !!k.t, yer: kenar.yer, oran: kenar.oran, oncePay: k.once, sonraPay: k.t ? k.t.soforPayi.binek : t.soforPayi.binek, onceMusteri: musteri, ucBolge: s.ucBolge || undefined };
      if (k.t) { t = k.t; s.fiyatlar = t.fiyatlar; delete s.enYakin; delete s.enUc; }
    }
    s.soforPayi = t.soforPayi; s.komisyon = t.komisyon; s.kaynakArac = { binek: "tarife", ust: "tarife", doblo: "tarife", vito: "tarife" };
    if (not) s.piyasa = not;
    return s;
  };
  const { a, b, tv, ilceden } = tabloSatiri(P, A, B);
  if (!tv) return tarifeyle(a && b ? { yol: a.ad + " → " + b.ad } : null);
  const deger = tv.p, not = { yol: a.ad + " → " + b.ad, tabloDegeri: deger };
  if (tv.zorla) not.zorla = true;
  if (tv.kesin) not.kesin = true;
  // Mesafe düzeltmesi: iki tarafta da nokta varsa (yalnız ilçe yazılmadıysa) gerçek yol km'si / merkezler arası km
  let carpan = 1;
  if (!tv.kesin && !a.sadeceIlce && !b.sadeceIlce && s.km > 0) {
    const mk = await merkezKm(a, b, env);
    if (mk > 0) {
      const oran = s.km / mk;
      carpan = mesafeCarpani(s.km, mk, P.esik, P.tavan);
      not.mesafe = { gercekKm: bir(s.km), merkezKm: mk, oran: Math.round(oran * 100) / 100, carpan: Math.round(carpan * 1000) / 1000 };
    }
  }
  const binek = carpan === 1 ? deger : yuvarla(deger * carpan, P.kom.yuvarla);
  let t = tabloFiyati(binek, P.kom, s.fiyatlar.vito, tv.kesin);
  // Tabloda olan yol her zaman tablodan hesaplanır; tarifeden sapmaSiniri'ndan fazla ayrılırsa yalnız kayda yazılır
  const tb = s.fiyatlar.binek, sapma = tb ? ((t.fiyatlar.binek - tb) / tb) * 100 : 0;
  not.tabloMusteri = t.fiyatlar.binek; not.tarifeMusteri = tb; not.sapma = Math.round(sapma);
  if (!tv.zorla && Math.abs(sapma) > P.sapma) not.ayrisma = "tablo-tarife ayrışması";
  // Kenar alış: karşılaştırma ekten önceki rakamla yapıldı, ek şimdi şoför payına (son rakam işaretli yolda ek yok)
  let ek = null, tarifeden = false;
  if (kenar && !tv.kesin) {
    const once = t.soforPayi.binek, onceMusteri = t.fiyatlar.binek;
    t = tabloFiyati(kenarPay(once, kenar.oran, P.kom), P.kom, s.fiyatlar.vito);
    ek = { uygulandi: true, yer: kenar.yer, oran: kenar.oran, oncePay: once, sonraPay: t.soforPayi.binek, onceMusteri };
  }
  // Ayrı nokta / kenar köyün kendi satırı yoksa: ilçe satırı ile tarifeden (ikisi de alış eki dahil) büyük olan
  if (ilceden) {
    const k = kenar && typeof hamBinek === "number" ? kenarTarife(hamBinek, s.fiyatlar, kenar.oran, P.kom).t : null, tf = k ? k.fiyatlar.binek : tb;
    if (tf > t.fiyatlar.binek) return tarifeyle({ yol: ilceden, ilceSatiri: not.yol, ilceMusteri: t.fiyatlar.binek, tarifeMusteri: tf });
    Object.assign(not, { ilceden, tarifeEkli: tf });
  }
  if (uzakBakilir(a, b, tv, ilceden) && s.km > 0) {
    const [mk, gk] = await Promise.all([merkezKm(a, b, env), gercekKm(s, A, B, a, b, zaman, env)]);
    if (uzakMi(gk, mk)) {
      const pay = tarifePayi(typeof hamBinek === "number" ? hamBinek : tb, tb, kenar, P.kom);
      not.uzak = { gercekKm: bir(gk), merkezKm: mk, tabloPay: t.soforPayi.binek, tarifePay: pay };
      if (pay > t.soforPayi.binek) {
        t = tabloFiyati(pay, P.kom, s.fiyatlar.vito);
        if (ek) ek.sonraPay = pay;
        tarifeden = true;
      }
    }
  }
  if (ek) s.kenarEk = ek;
  s.tarifeFiyatlar = s.fiyatlar;
  s.fiyatlar = t.fiyatlar; s.soforPayi = t.soforPayi; s.komisyon = t.komisyon; s.piyasa = not;
  if (tarifeden) s.kaynakArac = { binek: "tarife", ust: "tarife", doblo: "tarife", vito: "tarife" };
  else { s.kaynak = "tablo"; s.kaynakArac = { ...KAYNAK_ARAC_TABLO }; }
  delete s.enYakin; delete s.enUc; // tarife aralığı tablo fiyatıyla uyuşmaz
  return s;
}

// Gidiş-dönüş (Vito dahil; Vito her bacakta tarife fiyatıdır): her araçta müşteri toplamı = gidiş + dönüş;
// şoför payı toplamı = toplam / 1,2 (50'ye yuvarlı), komisyon = kalan (en az enAz). Kaynak: tablo / tablo+tarife / tarife.
export async function gidisDonusHesap(g, d, env) {
  const kaynak = g.kaynak === "tablo" && d.kaynak === "tablo" ? "tablo" : g.kaynak === "tablo" || d.kaynak === "tablo" ? "tablo+tarife" : "tarife";
  const out = { gidisDonus: gidisDonus(g.fiyatlar, d.fiyatlar), kaynak };
  const P = await piyasaAl(env);
  if (!P || !g.soforPayi || !d.soforPayi) return out;
  const toplamlar = {};
  for (const k of Object.keys(out.gidisDonus)) toplamlar[k] = out.gidisDonus[k].toplam;
  const t = tarifePaylari(toplamlar, P.kom);
  out.soforPayi = t.soforPayi; out.komisyon = t.komisyon;
  return out;
}

/* ---------- Artış: uygulamanın bildirdiği fiyat artışı (POST /api/artis) ----------
   Kayıt: {zaman, genel: %, bolgeler: [{y: %, m: [enlem, boylam], r: metre, p: [çokgen…]}]}. 24 saatten eski kayıt yok sayılır.
   Alış ya da varış bir bölgenin içindeyse o bölgenin yüzdesi (birden çoksa en büyüğü); genel yüzdeyle toplanmaz, büyük olan geçer.
   Site fiyatında köprü / tünel / otoyol ücreti yoktur (müşteriye "dahil değildir" denir): ayrılacak tutar olmadığından artış fiyatın tamamına uygulanır. */
export const ARTIS_SAAT = 24, ARTIS_BOLGE = 300;
export function artisDenetle(d) {
  const sayi = (x) => (typeof x === "number" || (typeof x === "string" && x.trim() !== "") ? +x : NaN);
  const nokta = (q) => (Array.isArray(q) && q.length >= 2 && Math.abs(sayi(q[0])) <= 90 && Math.abs(sayi(q[1])) <= 180 ? [sayi(q[0]), sayi(q[1])] : null);
  if (!d || typeof d !== "object" || Array.isArray(d)) return { ok: false, hata: "gövde JSON nesnesi olmalı" };
  const genel = d.genel == null ? 0 : sayi(d.genel);
  if (!(genel >= 0 && genel <= 200)) return { ok: false, hata: "genel 0-200 arası sayı olmalı" };
  const l = d.bolgeler == null ? [] : d.bolgeler;
  if (!Array.isArray(l) || l.length > ARTIS_BOLGE) return { ok: false, hata: "bolgeler en çok " + ARTIS_BOLGE + " elemanlı liste olmalı" };
  const bolgeler = [];
  for (let i = 0; i < l.length; i++) {
    const b = l[i] || {}, kim = "bölge " + (i + 1) + (b.ad ? " (" + String(b.ad).slice(0, 40) + ")" : "") + ": ", y = sayi(b.y);
    if (!(y >= 1 && y <= 200)) return { ok: false, hata: kim + "y 1-200 arası sayı olmalı" };
    const o = { id: String(b.id == null ? "" : b.id).slice(0, 80), ad: String(b.ad || "").slice(0, 80), tur: String(b.tur || "").slice(0, 10), y };
    if (Array.isArray(b.p) && b.p.length) {
      o.p = [];
      for (const c of b.p) {
        const u = Array.isArray(c) ? c.map(nokta) : [];
        if (u.length < 3 || u.some((q) => !q)) return { ok: false, hata: kim + "p içindeki her çokgen en az 3 [enlem, boylam] olmalı" };
        o.p.push(u);
      }
    } else {
      o.m = nokta(b.m); o.r = sayi(b.r);
      if (!o.m || !(o.r > 0)) return { ok: false, hata: kim + "m [enlem, boylam] ve r (metre) ya da p olmalı" };
    }
    bolgeler.push(o);
  }
  return { ok: true, kayit: { genel, bolgeler } };
}
// Depodaki son kayıt (10 sn bellekte). Yerel denemede env.ARTIS_KAYIT ile verilebilir. Depo okunamazsa bellekteki kullanılır.
let artisBellek = { zaman: 0, kayit: null };
export function artisBellekSil() { artisBellek = { zaman: 0, kayit: null }; }
export async function artisAl(env) {
  let k;
  if (env && env.ARTIS_KAYIT !== undefined) k = env.ARTIS_KAYIT;
  else {
    if (Date.now() - artisBellek.zaman > 10e3) {
      const m = masaNesne(env);
      let y = artisBellek.kayit;
      try { y = m ? await m.piyasaOku("artis") : null; } catch (e) {}
      artisBellek = { zaman: Date.now(), kayit: y };
    }
    k = artisBellek.kayit;
  }
  return k && Date.now() - k.zaman <= ARTIS_SAAT * 3600e3 ? k : null;
}
const bolgede = (b, n) => (b.p ? b.p.some((u) => icinde(n, u)) : mesafe(n, b.m) * 1000 <= b.r);
// Yerin artışta bakılan noktası: yalnız ilçe yazıldıysa ilçe merkezi
const artisNokta = (Y) => (Y && Y.tur === "ilce" && ILCE_MERKEZ[Y.ilce]) || karsiNokta(Y);
// Yerler (alış, varış) için geçerli yüzde; artış yoksa 0
export function artisYuzde(k, yerler) {
  if (!k) return 0;
  const l = (yerler || []).map(artisNokta).filter(Boolean);
  return (k.bolgeler || []).reduce((en, b) => (b.y > en && l.some((n) => bolgede(b, n)) ? b.y : en), k.genel || 0);
}
// Artmış tutar: basamak 50 TL (tablo yolu ya da tutar 100'ün katı değilse), yoksa 100 TL; en az bir basamak artar
export function artisli(tutar, yuzde, tabloYolu) {
  if (!(yuzde > 0) || typeof tutar !== "number") return tutar;
  const adim = tabloYolu || tutar % 100 ? 50 : 100;
  return Math.max(tutar + adim, Math.round((tutar * (100 + yuzde)) / (100 * adim)) * adim);
}
const artisliFiyatlar = (f, yuzde, tabloYolu) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, artisli(v, yuzde, tabloYolu)]));
// Hesaplanmış (artışsız) sonuca artışı ekler; şoför payı ve komisyon artmış müşteri fiyatından aynı komisyon kuralıyla bulunur
function artisUygula(s, yuzde, P) {
  if (!(yuzde > 0) || !s || !s.fiyatlar) return s;
  const r = { ...s, fiyatlar: artisliFiyatlar(s.fiyatlar, yuzde, s.kaynak === "tablo"), artis: yuzde };
  delete r.enYakin; delete r.enUc; // artışsız tarife aralığı
  if (s.soforPayi && P) { const t = tarifePaylari(r.fiyatlar, P.kom); r.soforPayi = t.soforPayi; r.komisyon = t.komisyon; }
  return r;
}

// Müşteriye (anahtarsız isteğe) gösterilmeyen alanlar: şoför payı, komisyon ve tablo ayrıntısı
export const GIZLI_ALANLAR = ["soforPayi", "komisyon", "piyasa", "piyasaSurum", "tarifeFiyatlar", "gidisDonusPay", "kenarEk"];
export function gizle(o) {
  if (!o || typeof o !== "object") return o;
  const r = { ...o };
  for (const k of GIZLI_ALANLAR) delete r[k];
  if (r.donus && typeof r.donus === "object") r.donus = gizle(r.donus);
  return r;
}

// Aynı adlı yerin adayları ile karşı uç arası kuş uçuşu km (asistan, artan sırada). Karşı uç belirsizse ya da bir adayın noktası yoksa null.
function karsiNokta(Y) {
  if (!Y || Y.tur === "hata") return null;
  if (Y.tur === "ilce") return ILCE[Y.ilce] && Array.isArray(ILCE[Y.ilce].m) ? ILCE[Y.ilce].m : null;
  if (Y.tur === "yer") return Array.isArray(Y.n) ? Y.n : YER[Y.yer] || null;
  return Array.isArray(Y.n) ? Y.n : null;
}
function ayniUzaklik(adaylar, karsi) {
  const p = karsiNokta(karsi);
  if (!p || !Array.isArray(adaylar) || adaylar.length < 2 || adaylar.some((x) => !x.ilce || !Array.isArray(x.n))) return null;
  return adaylar.map((x) => ({ ilce: x.ilce, km: +mesafe(x.n, p).toFixed(1) })).sort((a, b) => a.km - b.km);
}

// Fiyat sabitleme süresi: aynı yol bu süre içinde yeniden sorulursa ilk fiyat aynen döner
export const SABIT_DK = 30;
const masaNesne = (env) => { try { return env && env.MASA ? env.MASA.get(env.MASA.idFromName("tt")) : null; } catch (e) { return null; } };

// Yanıttaki iç alan: iki yerin yazım bilgisi (yoksa undefined)
const yazimCikti = (A, B) => (A && A.yazim) || (B && B.yazim) ? { nereden: A && A.yazim, nereye: B && B.yazim } : undefined;
// Ana fonksiyon: nereden, nereye (metin), zaman (Date), kaynak ("site formu" / "fiyat-site" / "asistan" …) → fiyat
// Site formu, /api/fiyat-site ve asistan aynı hesaptan ve aynı 30 dk'lık sabitlemeden geçer; her hesap kayda yazılır.
// iz (isteğe bağlı): kayda eklenecek kısa bilgi (asistanın aynı adlı yerde sormadan seçtiği ilçe ve uzaklıklar)
// taslak (isteğe bağlı): form yazılırken gelen ara istek; varsa sabit fiyat okunur ama sabitleme ve hesap kaydı yazılmaz
// ham (isteğe bağlı): uygulamanın bildirdiği artış (bkz. artisUygula) eklenmez
export async function fiyatHesapla(nereden, nereye, zaman, env, kaynak, iz, taslak, ham) {
  const sec = kaynak === "asistan" ? { ayniAdSor: true } : undefined;
  const ilk = await Promise.all([adresBul(nereden, sec), adresBul(nereye, sec)]), ka = karsiyaGore(nereden, ilk[1], nereye), kb = karsiyaGore(nereye, ilk[0], nereden);
  const [A, B] = await Promise.all([ka ? adresBul(ka, sec) : ilk[0], kb ? adresBul(kb, sec) : ilk[1]].map((p) => Promise.resolve(p)).map((p, i) => p.then((y) => {
    const ai = y && y.tur === "nokta" && !(y.il && !/stanbul/i.test(y.il)) ? adIlcesi(i ? nereye : nereden) : null;
    return ai ? { ...y, adIlce: ai } : y;
  })));
  const s = await artissizFiyat(nereden, nereye, A, B, zaman || new Date(), env, kaynak, iz, taslak);
  return ham || s.hata ? s : artisUygula(s, artisYuzde(await artisAl(env), [A, B]), await piyasaAl(env));
}
async function artissizFiyat(nereden, nereye, A, B, z, env, kaynak, iz, taslak) {
  const m = masaNesne(env);
  const kayit = { kaynak: kaynak || "", a: kayitMetin(nereden), b: kayitMetin(nereye), saat: z.getTime() < Date.now() + 10 * 60e3 ? "simdi" : istDakika(z), na: yerOzet(A), nb: yerOzet(B) };
  // Yazım: yazılan metin, eşleşen ad, eşleşme türü (tam / duzeltme / oneri), adaylar
  if (A && A.yazim) kayit.ya = A.yazim;
  if (B && B.yazim) kayit.yb = B.yazim;
  if (iz) kayit.iz = iz;
  const kaydet = async (s, anahtar) => {
    if (!m || taslak) return null;
    const ozet = { ...kayit };
    if (s.hata) { ozet.hata = s.hata + (s.sebep ? ":" + s.sebep : ""); if (s.bulunan) ozet.hataBulunan = s.bulunan; if (s.ayniUzak) ozet.ayniUzak = s.ayniUzak; }
    else {
      Object.assign(ozet, { km: s.km, dk: s.dakika, hizliKm: s.hizliYol && s.hizliYol.km, hizliDk: s.hizliYol && s.hizliYol.dakika, secilen: s.secilenYol, secenek: s.yolSecenek, kus: s.kusUcusu, duzeltme: s.kmDuzeltme ? 1 : 0, duzeltmeAyrinti: s.kmDuzeltme, karsi: s.karsiYaka ? (s.karsiYaka === true ? 1 : s.karsiYaka) : 0, binek: s.fiyatlar && s.fiyatlar.binek, mod: s.mod });
      // Piyasa tablosu: fiyat kaynağı (tablo/tarife), binek şoför payı ve komisyon, tablo değeri, mesafe düzeltmesi, ayrışma
      Object.assign(ozet, { fiyatKaynagi: s.kaynak, soforPayi: s.soforPayi && s.soforPayi.binek, komisyon: s.komisyon && s.komisyon.binek, piyasaSurum: s.piyasaSurum,
        tarifeBinek: s.tarifeFiyatlar ? s.tarifeFiyatlar.binek : undefined, piyasa: s.piyasa, kenarEk: s.kenarEk });
    }
    try { return await m.fiyatSabitle(anahtar || "", s.hata ? null : s, ozet); } catch (e) { return null; }
  };
  const hataA = !A || A.tur === "hata", hataB = !B || B.tur === "hata";
  if (hataA || hataB) {
    const Y = hataA ? A : B;
    const s = hataA ? { hata: "nereden_bulunamadi", nereden } : { hata: "nereye_bulunamadi", nereye };
    if (Y && Y.sebep) Object.assign(s, { sebep: Y.sebep, bulunan: Y.bulunan });
    // Fiyat verilmez: site formu bu mesajı gösterir, asistan bulunamayan yeri sorar
    s.mesaj = "Yer bulunamadı, lütfen ilçe ve mahalle yazın.";
    // Yazım belirsiz: en çok 3 aday ("Şunu mu demek istediniz?"); site formu dokunulabilir seçenek gösterir, asistan müşteriye sorar
    if (Y && Y.oneri && Y.oneri.length) {
      s.oneri = Y.oneri;
      s.oneriYon = hataA ? "nereden" : "nereye";
      if (Y.ayniIlceler) {
        s.ayniIlceler = Y.ayniIlceler; s.ayniBilinen = Y.ayniBilinen;
        // Karşı uç net bulunduysa her adayın ona uzaklığı (asistan belirgin yakın olanı sormadan seçebilir)
        const K = hataA ? B : A, uz = K && K.tur !== "hata" ? ayniUzaklik(Y.ayniAday, K) : null;
        if (uz) s.ayniUzak = uz;
      } // asistan: aynı adın bulunduğu tüm ilçeler (cevaptan ilçe tanımak için), ilki harita aramasının bulduğu mu
      s.mesaj = Y.yazim && Y.yazim.ayniAd ? "“" + String(Y.ad || "").slice(0, 40) + "” adında birden çok yer var. Hangisini kastettiniz?" : "“" + String(Y.ad || "").slice(0, 40) + "” tam anlaşılmadı. Şunu mu demek istediniz?";
    }
    await kaydet(s, "");
    return s;
  }
  const P = await piyasaAl(env);
  // g15: tabloda ayrı yerler (Hadımköy, Bahçeşehir, Kurtköy, Kumburgaz), yalnız "Yenibosna" / "İkitelli"; g14: Gebze merkezden, il dışı yerler; g13: uzak mahalle emniyeti; g12: ayrı nokta / kenar köyde ilçe satırı ile tarifeden büyük olan; g11: tablodaki yol her zaman tablodan, havalimanı kodlu yazım, Kumburgaz ve kenar köyler ilçe satırına düşmez, zor giden semtler; g8: kenar alış oranı yere göre, Ayazağa özel noktası (anahtarın sonunda); g7: kenar alış eki; g6: km normal yollar içinde en kısa, dakika en hızlı yoldan; yazım düzeltmesi. Piyasa kaydı sürümü değişince eski sabit fiyatlar kullanılmaz
  const ek = [A, B].map((y) => { const s = sinirYeri(y), ay = ayriYer(y); return (s ? s.ad : "") + (ay ? "~" + ay : y.adIlce ? "=" + y.adIlce : ""); }).join("/");
  const anahtar = "g15|" + (P ? P.surum : "-") + "|" + yerAnahtar(A) + "|" + yerAnahtar(B) + "|" + kayit.saat + (ek !== "/" ? "|" + ek : "") + (merkezli(A, B) || merkezli(B, A) ? "|merkez" : "");
  if (m) {
    try {
      const eski = await m.fiyatAl(anahtar);
      if (eski && eski.fiyatlar) return { ...eski, nereden: A.ad, nereye: B.ad, yazim: yazimCikti(A, B) };
    } catch (e) {}
  }
  const s = await hesaplaHam(A, B, z, env, !(P && ortalamadan(tabloSatiri(P, A, B))));
  if (!s.hata) await piyasaUygula(s, A, B, P, env, z);
  const sy = yazimCikti(A, B);
  const saklanan = await kaydet(s, s.hata ? "" : anahtar);
  if (sy) s.yazim = sy;
  if (saklanan && saklanan.fiyatlar) return { ...saklanan, nereden: A.ad, nereye: B.ad, yazim: yazimCikti(A, B) };
  return s;
}

// Site sayfaları için toplu fiyat (sadece bilinen yer çiftleri, ağ isteği yok). P: piyasa tablosu (varsa; mesafe düzeltmesi yok). artis: artisAl() kaydı (varsa)
export function tabloFiyatlari(ciftler, zaman, P, artis) {
  const z = zaman || new Date(), out = {};
  const yerAl = (ad) => { const i = sadeceIlce(ad); if (i) return { tur: "ilce", ilce: i }; const y = bilinenYer(ad); return y ? { tur: "yer", yer: y, n: YER[y] } : null; };
  for (const [a0, b0] of ciftler.slice(0, 400)) {
    const a = sadeceIlce(a0) || bilinenYer(a0), b = sadeceIlce(b0) || bilinenYer(b0);
    if (!a || !b || a === b) continue;
    const r = tablodan(a, b, z);
    if (!r) continue;
    let f = araclar(r.toplam), tablodanMi = false;
    if (P) {
      const { tv: v, ilceden } = tabloSatiri(P, yerAl(a0), yerAl(b0));
      const kenar = kenarYer(yerAl(a0)), t = v && tabloFiyati(v.p, P.kom, f.vito, v.kesin), k = kenar && kenarTarife(f.binek, f, kenar.oran, P.kom).t;
      const tablo = t && (kenar && !v.kesin ? tabloFiyati(kenarPay(t.soforPayi.binek, kenar.oran, P.kom), P.kom, f.vito) : t).fiyatlar, tarife = k ? k.fiyatlar : f;
      tablodanMi = !!tablo && !(ilceden && tarife.binek > tablo.binek);
      f = tablodanMi ? tablo : tarife;
    }
    const yuzde = artisYuzde(artis, [yerAl(a0), yerAl(b0)]);
    if (yuzde) f = artisliFiyatlar(f, yuzde, tablodanMi);
    out[a0 + "|" + b0] = { ...f, km: r.km, dk: r.dk };
  }
  return out;
}
