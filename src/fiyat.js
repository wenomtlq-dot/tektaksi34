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
  const p = new URLSearchParams({ q, format: "jsonv2", limit: "1", addressdetails: "1", countrycodes: "tr", "accept-language": "tr" });
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch("https://nominatim.openstreetmap.org/search?" + p, { headers: { "User-Agent": "tektaksi34.com.tr fiyat hesaplama", "Referer": "https://tektaksi34.com.tr/" } });
      if (r.ok) { const d = await r.json(); return d && d[0] ? d[0] : null; }
      sonHata.adres = r.status + " " + (await r.text()).slice(0, 120);
    } catch (e) { sonHata.adres = String(e).slice(0, 120); }
    await new Promise((r) => setTimeout(r, 1200));
  }
  return null;
}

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
  const il = istanbul ? (ilce && ILCE[ilce] && DIS_IL.has(ilce) ? "" : "İstanbul") : g.il;
  const ilceYazi = ilce || g.ilce;
  const denemeler = [];
  const ekle = (...p) => { const q = p.filter(Boolean).join(", "); if (q && denemeler.indexOf(q) < 0) denemeler.push(q); };
  ekle(g.adres, g.mahalle, ilceYazi, il);
  ekle(g.mahalle, ilceYazi, il);
  if (g.adres && !g.mahalle) ekle(g.adres.split(/\s+/).slice(0, 1).join(" "), ilceYazi, il);
  ekle(ilceYazi, il);
  const anahtar = "adres2:" + sade(denemeler.join("|"));
  return onbellekli(anahtar, 7 * 86400, async () => {
    for (let i = 0; i < denemeler.length; i++) {
      const q = denemeler[i];
      if (ilce && q === [ilceYazi, il].filter(Boolean).join(", ")) return { tur: "ilce", ilce, ad: ilce };
      const d = await nominatim(q);
      if (!d) continue;
      const ad = d.address || {};
      const bul = sadeceIlce(ad.town || ad.county || ad.city_district || "") || ilce || "";
      return { tur: "nokta", il: ad.province || ad.state || "", n: [+d.lat, +d.lon], ad: i === 0 ? (g.adres || g.mahalle || d.name) : (g.mahalle || d.name), ilce: bul, yaklasik: i > 0 };
    }
    return null;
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

// Ana fonksiyon: nereden, nereye (metin), zaman (Date) → fiyat
export async function fiyatHesapla(nereden, nereye, zaman, env) {
  const [A, B] = await Promise.all([adresBul(nereden), adresBul(nereye)]);
  if (!A) return { hata: "nereden_bulunamadi", nereden };
  if (!B) return { hata: "nereye_bulunamadi", nereye };
  const ortalama = A.tur === "ilce" || B.tur === "ilce";
  let sonuc;
  const ta = tabloAdi(A), tb = tabloAdi(B);
  if (ta && tb && ta !== tb && !(env && env.TRAFIK_ANAHTAR)) sonuc = tablodan(ta, tb, zaman);
  if (sonuc) {} else if (!ortalama) {
    const y = await yol(A.n, B.n, zaman, env);
    if (!y) return { hata: "yol_bulunamadi", ayrinti: sonHata };
    sonuc = { ...hesapla(y.km, y.dk), kaynak: y.kaynak };
    if (y.hizli) { sonuc.hizliYol = { km: Math.round(y.hizli.km * 10) / 10, dakika: Math.round(y.hizli.dk) }; sonuc.yolSecenek = y.secenek; }
  } else {
    const [yak, uz] = ciftler(A, B);
    const [y1, y2] = await Promise.all([yol(yak.a, yak.b, zaman, env), yol(uz.a, uz.b, zaman, env)]);
    if (!y1 || !y2) return { hata: "yol_bulunamadi", ayrinti: sonHata };
    const h1 = hesapla(y1.km, y1.dk), h2 = hesapla(y2.km, y2.dk);
    sonuc = { km: Math.round((h1.km + h2.km) * 5) / 10, dk: Math.round((h1.dk + h2.dk) / 2), toplam: (h1.toplam + h2.toplam) / 2,
      enYakin: yuz(h1.toplam), enUc: yuz(h2.toplam), kaynak: y1.kaynak };
    if (y1.hizli && y2.hizli) { sonuc.hizliYol = { km: Math.round((y1.hizli.km + y2.hizli.km) * 5) / 10, dakika: Math.round((y1.hizli.dk + y2.hizli.dk) / 2) }; sonuc.yolSecenek = [y1.secenek, y2.secenek]; }
  }
  const ucBolge = ucBolgeOrani(A, B);
  if (ucBolge) sonuc.toplam *= 1 + ucBolge / 100;
  const disIl = [A, B].some((x) => DIS_IL.has(x.ilce) || x.yer === "Tekirdağ" || x.yer === "Sakarya" || (x.tur === "nokta" && x.il && !/stanbul/i.test(x.il)));
  return {
    nereden: A.ad, nereye: B.ad, yaklasik: !!(A.yaklasik || B.yaklasik), mod: ortalama ? "ortalama (mahalle belirtilmedi)" : "net adres",
    km: sonuc.km, dakika: sonuc.dk, fiyatlar: araclar(sonuc.toplam), ticari: "taksimetreden %10 indirimli",
    enYakin: sonuc.enYakin, enUc: sonuc.enUc, sehirDisi: disIl, trafik: sonuc.kaynak === "trafik" ? "canlı" : "saat tahmini", ucBolge,
    hizliYol: sonuc.hizliYol, yolSecenek: sonuc.yolSecenek, // iç alanlar (kontrol için), asistana gösterilmez
  };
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
