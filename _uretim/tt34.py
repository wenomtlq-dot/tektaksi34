# -*- coding: utf-8 -*-
"""tektaksi34: 39 ilçe sayfası + /hizmet-bolgeleri/ üretir.
Kullanım: python3 tt34.py <site klasörü>   (fiyatlar.txt ve index.html o klasörden okunur)"""
import sys, os, re, json, html, datetime
from urllib.parse import quote
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from veri import D, L, YAKA_AD, IST, SAW, de, den, nin, e, slug, tl, gorunen, fiyat_oku, hedefler, yuvarla
from ekbolge import DIS as _DIS, tum_mahalle, dis_mahalle, dis_one, dis_baslik
import urllib.request
DIS = [d for d in _DIS if d["tt"]]  # tektaksi34 Bursa, Yalova, Düzce'ye gitmiyor

KOK = sys.argv[1] if len(sys.argv) > 1 else "."
SITE = "https://tektaksi34.com.tr"
TEL, TEL_GOR, TEL_WA = "+905542048253", "0554 204 82 53", "905542048253"
BUGUN = datetime.date.today().isoformat()
P, SAAT = fiyat_oku(open(os.path.join(KOK, "fiyatlar.txt"), encoding="utf-8").read())

def saat_detay(SAAT):
    """'06-09 arası %4 ve 16-21 arası %3 fazla, 21-06 arası %2 az' (hafta içi dilimlerinden)"""
    gun = sorted([s for s in SAAT if not s["hs"]] or SAAT, key=lambda s: s["a"])
    art = [f'{s["a"]:02d}-{s["b"]:02d} arası %{s["y"]}' for s in gun if s["y"] > 0]
    gr = []
    for s in [s for s in gun if s["y"] < 0]:
        if gr and gr[-1]["b"] == s["a"] and gr[-1]["y"] == s["y"]: gr[-1]["b"] = s["b"]
        else: gr.append(dict(s))
    if len(gr) > 1 and gr[-1]["b"] == 24 and gr[0]["a"] == 0 and gr[0]["y"] == gr[-1]["y"]:
        gr[0]["a"] = gr[-1]["a"]; gr.pop()
    az = [f'{g["a"]:02d}-{g["b"] % 24:02d} arası %{-g["y"]}' for g in gr]
    parca = ([" ve ".join(art) + " fazla"] if art else []) + ([" ve ".join(az) + " az"] if az else [])
    return ", ".join(parca) if parca else "her saatte aynı"
SAAT_DETAY = saat_detay(SAAT)
LEJ_DUS = -min([s['y'] for s in SAAT] or [0]); LEJ_CIK = max([s['y'] for s in SAAT] or [0])
ANA = open(os.path.join(KOK, "index.html"), encoding="utf-8").read()
SABIT = json.loads(re.search(r"var SABIT = (\{.*?\});", ANA).group(1))
SABIT.setdefault("Saray", [41.4436, 27.9213]); SABIT.setdefault("Taksim", [41.0369, 28.9850])

# ---- 90 km ve üstü: sitedeki kilometre kuralının aynısı (ana sayfa index.html ile birebir) ----
UZUN_SINIR, UZUN_NOKTA = 90, [(40, 27.5), (250, 22), (350, 22), (500, 20), (1000, 18)]
def uzun_birim(km):
    N = UZUN_NOKTA
    if km <= N[0][0]: return N[0][1]
    for i in range(1, len(N)):
        if km <= N[i][0]: return N[i - 1][1] + (N[i][1] - N[i - 1][1]) * (km - N[i - 1][0]) / (N[i][0] - N[i - 1][0])
    return N[-1][1]
def yuz(x): return int(round(x / 100 + 1e-9)) * 100
def uzun_fiyat(km): return yuz(km * uzun_birim(km))
def uzun_saatli(p, km, y):
    """p uygun saat fiyatı; normal +%10, yoğun +%20, fark 50 km'den sonra azalır, 150 km'de biter"""
    pay = max(0, min(1, (150 - km) / 100))
    return yuz(p * (1 + (0.2 if y > 0 else 0.1 if y == 0 else 0) * pay))

_MESAFE_DOSYA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mesafe.json")
try: _MESAFE = json.load(open(_MESAFE_DOSYA, encoding="utf-8"))
except Exception: _MESAFE = {}
def yol_km(a, b):
    """İki yer arası araba yolu (km), sitedeki ile aynı servisten; sonuç saklanır."""
    if a not in SABIT or b not in SABIT: return 0
    k = a + "|" + b if a < b else b + "|" + a
    if k not in _MESAFE:
        A, B = SABIT[a], SABIT[b]
        km = 0
        for kok in ("https://router.project-osrm.org/route/v1/driving/", "https://routing.openstreetmap.de/routed-car/route/v1/driving/"):
            try:
                j = json.load(urllib.request.urlopen(f"{kok}{A[1]},{A[0]};{B[1]},{B[0]}?overview=false", timeout=20))
                km = round(j["routes"][0]["distance"] / 1000, 1); break
            except Exception: pass
        _MESAFE[k] = km
        json.dump(_MESAFE, open(_MESAFE_DOSYA, "w", encoding="utf-8"), ensure_ascii=False, indent=0, sort_keys=True)
    return _MESAFE[k]

# Şehir dışı - İstanbul ilçesi fiyatları (90 km altı için liste fiyatı)
def _dis_liste(metin):
    P2, bolum = {}, ""
    for s in metin.splitlines():
        s = s.strip(); m = re.match(r"=+\s*(.*?)\s*=+$", s)
        if m: bolum = m.group(1); continue
        if not bolum.startswith("ŞEHİR DIŞI - İSTANBUL İLÇESİNDEN"): continue
        m = re.match(r"^(.+?) - (.+?) (\d+)$", s)
        if m: P2.setdefault((m.group(1), m.group(2)), int(m.group(3))); P2.setdefault((m.group(2), m.group(1)), int(m.group(3)))
    return P2
P_DIS = _dis_liste(open(os.path.join(KOK, "fiyatlar.txt"), encoding="utf-8").read())
DIS_HEDEF = [IST, SAW, "Taksim", "Kadıköy", "Beşiktaş", "Esenler Otogarı", "Ataşehir", "Pendik", "Beylikdüzü", "Esenyurt", "Şişli", "Bakırköy"]

def satir_uzun(kaynak, rows):
    """Listedeki uzun yolları (1.900 TL ve üstü) ölç; 90 km ve üstüyse kilometre kuralı geçerli (sitedeki gibi)."""
    out = []
    for y, p in rows:
        km = yol_km(kaynak, y) if p >= 1900 else 0
        out.append((y, uzun_fiyat(km), km) if km >= UZUN_SINIR else (y, p, 0))
    return out

def dis_satirlar(d, adet=8):
    ad, out = d["ad"], []
    for y in DIS_HEDEF:
        km = yol_km(ad, y)
        if km >= UZUN_SINIR: out.append((y, uzun_fiyat(km), km))
        else:
            p = next((P_DIS[(a, y)] for a in [ad] + d.get("ilceler", []) + ["Adapazarı"] if (a, y) in P_DIS), None)
            if p: out.append((y, p, 0))
        if len(out) >= adet: break
    return out

WA_SVG = re.search(r'<a class="fab wa"[^>]*>(<svg.*?</svg>)', ANA, re.S).group(1)
GTM = re.search(r"(<script async src=\"https://www.googletagmanager.com/gtm.js\?id=[^\"]+\"></script>\s*<script>.*?</script>)", ANA, re.S).group(1)
ANA_CSS = re.search(r"<style>(.*?)</style>", ANA, re.S).group(1)
H = html.escape
def wa(m): return f"https://wa.me/{TEL_WA}?text=" + quote(m)
def hizli(nereden, nereye="", fiyat=None):
    m = ["⚡ *tektaksi34 – HIZLI ÇAĞRI*", "", f"📍 *Nereden:* {nereden}", f"🏁 *Nereye:* {nereye}"]
    if fiyat: m.append(f"💰 *Fiyat:* {tl(fiyat)}")
    return "\n".join(m)

# Adalar'da araç yok: fiyatlar Bostancı İskelesi'nden
# Başka ilçeyle karışan ya da genel adlar giriş cümlesinde kullanılmaz
KARISIK = {"Merkez", "Fatih", "Sanayi", "Cumhuriyet", "Cihangir", "Arnavutköy", "Kartaltepe", "Atakent", "Bağlarbaşı", "Uğur Mumcu"}
KAYNAK = {"Adalar": ("Bostancı", "Bostancı İskelesi")}
IKON = {IST: "✈️", SAW: "✈️", "Taksim": "🏙️", "Esenler Otogarı": "🚌"}

def bant_ad(y):
    return "yoğun saat" if y > 0 else "en uygun saat" if y < 0 else "normal saat"

def serit_html():
    """Gün içi fiyat şeridi (hafta içi; sayfa açılınca JS bugüne göre yeniden çizer)"""
    gun = [s for s in SAAT if not s["hs"]]
    parca = "".join(f'<span class="{"y" if s["y"] > 0 else "g" if s["y"] < 0 else "n"}" style="width:{(s["b"] - s["a"]) / 24 * 100:.4f}%"></span>' for s in gun)
    saatler = sorted({s["a"] for s in gun} | {24})
    saatler = [h for k, h in enumerate(saatler) if k + 1 == len(saatler) or saatler[k + 1] - h >= 2]
    etiket = "".join(f'<i style="left:{h / 24 * 100:.4f}%">{h:02d}</i>' for h in saatler)
    return f'<div class="serit" id="serit">{parca}<b class="imlec" id="imlec" hidden><em id="imlecYazi"></em></b></div><div class="saatler" id="saatler">{etiket}</div>'

def ustluk(baslik, aciklama, yol, ek_ld, wa_mesaj, ilce=""):
    url = SITE + yol
    return f"""<!doctype html>
<html lang="tr">
<head>
{GTM}
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{H(baslik)}</title>
<meta name="description" content="{H(aciklama)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:title" content="{H(baslik)}">
<meta property="og:description" content="{H(aciklama)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/og.png">
<meta property="og:locale" content="tr_TR">
<meta name="theme-color" content="#121316">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png">
<link rel="apple-touch-icon" href="/icon-180.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;700;900&display=swap">
<link rel="stylesheet" href="/bolgeler.css?v={BUGUN}">
{ek_ld}
</head>
<body data-wa="{H(wa_mesaj)}" data-ilce="{H(ilce)}">

<header class="hdr">
  <div class="in">
    <a class="logo" href="/" aria-label="tektaksi34 ana sayfa">tek<span>taksi</span>34</a>
    <div class="btns">
      <a class="hbtn tel" href="tel:{TEL}" aria-label="Hemen ara">📞</a>
      <button class="hbtn menu" id="menuAc" aria-label="Menü">⋮</button>
    </div>
  </div>
  <div class="dama"></div>
</header>

<div class="perde" id="perde"></div>
<aside class="cekmece" id="menu" aria-label="Menü">
  <div class="ust"><a class="logo" href="/">tek<span>taksi</span>34</a><button class="kapat" id="menuKapat" aria-label="Kapat">✕</button></div>
  <nav>
    <a href="/#cagir"><i>🚕</i>Araç çağır</a>
    <a href="/#araclar"><i>🚘</i>Araçlarımız</a>
    <a href="/#fiyatlar"><i>💰</i>Güzergâh fiyatları</a>
    <a href="/hizmet-bolgeleri/" class="bu"{' aria-current="page"' if not ilce else ''}><i>🗺️</i>Hizmet bölgeleri</a>
    <a href="/#galeri"><i>📷</i>Galeri</a>
    <a href="/#sss"><i>❓</i>Sık sorulanlar</a>
    <a href="/#iletisim"><i>📍</i>İletişim</a>
  </nav>
  <div class="alt">
    <a class="t" href="tel:{TEL}">📞 {TEL_GOR}</a>
    <a class="w wa" href="{wa(wa_mesaj)}">{WA_SVG} WhatsApp'tan yaz</a>
  </div>
</aside>
"""

def altlik(veri):
    return f"""
<footer>© tektaksi34 · İstanbul taksi &amp; transfer · <a href="/hizmet-bolgeleri/">Hizmet bölgeleri</a></footer>

<a class="fab wa" href="#" aria-label="WhatsApp'tan yazın">{WA_SVG}</a>

<div class="bar">
  <div class="dama"></div>
  <div class="in">
    <a class="t" href="tel:{TEL}">📞 Ara</a>
    <a class="w wa" href="#">{WA_SVG} WhatsApp'tan çağır</a>
  </div>
</div>

<script type="application/json" id="veri">{json.dumps(veri, ensure_ascii=False)}</script>
<script src="/bolgeler.js?v={BUGUN}" defer></script>
</body>
</html>
"""

def ilet():
    return f"""<section id="iletisim">
  <h2>Hemen çağırın</h2>
  <div class="ilet">
    <div>Arayın veya WhatsApp'tan yazın</div>
    <a class="num" href="tel:{TEL}">{TEL_GOR}</a>
    <div class="acik">7 gün 24 saat açık · İstanbul geneli · IST &amp; SAW</div>
    <div class="ikili">
      <a class="t" href="tel:{TEL}">📞 Hemen ara</a>
      <a class="w wa" href="#">{WA_SVG} WhatsApp</a>
    </div>
  </div>
</section>"""

def diger_bolgeler(haric=None):
    out = []
    for y in ("E", "A"):
        lk = "".join(f'<a href="/{slug(x[0])}/">{x[0]}</a>' for x in D if x[1] == y and x[0] != haric)
        out.append(f'<div class="dg"><div class="dg-b">{YAKA_AD[y]}</div><div class="dgl">{lk}</div></div>')
    lk = "".join(f'<a href="/{slug(x["ad"])}/">{dis_baslik(x)}</a>' for x in DIS if x["ad"] != haric)
    out.append(f'<div class="dg"><div class="dg-b">Şehir dışı</div><div class="dgl">{lk}</div></div>')
    return "".join(out)

GIRIS = [
    "{ad}{de} korsan taksi fiyatına sabit fiyatlı araç. Fiyatı yolculuktan önce görün, sürpriz ücret yok; {m1}'dan {m2}'a kadar her yere 7/24 geliyoruz.",
    "{ad} için hızlı ve uygun taksi: fiyat baştan belli, en yakın araç hemen yola çıkar. {m1}, {m2} ve {ad}{nin} tüm mahallelerine 7/24.",
    "Taksimetre derdi yok: {ad}{den} gideceğiniz yerin fiyatını şimdi görün, tek dokunuşla WhatsApp'tan çağırın. {m1}'dan {m2}'a 7/24 hizmet.",
]

def ek_uyum(kelime, ek_a):
    """'dan/'a gibi ekleri kelimeye uydurur (Moda'dan, Bostancı'ya, Levent'ten)."""
    if ek_a == "dan": return kelime + den(kelime)
    if ek_a == "a": return kelime + e(kelime)
    return kelime

def ilce_sayfa(i, ad, yaka, mah, d=None):
    kaynak, kaynak_ad = KAYNAK.get(ad, (ad, ad))
    rows3 = dis_satirlar(d) if d else satir_uzun(kaynak, hedefler(kaynak, P))
    rows = [(y, p) for y, p, km in rows3]
    KM = {y: km for y, p, km in rows3}
    lm = d["lm"] if d else L[ad]
    il = d["il"] if d else "İstanbul"
    ust_ad = dis_baslik(d) if d else ad
    ist = dict(rows).get(IST); saw = dict(rows).get(SAW)
    tum = dis_mahalle(d) if d else tum_mahalle(ad)
    iyi = [x for x in mah if x not in KARISIK]
    m1, m2 = iyi[0], iyi[-1]
    g = GIRIS[i % 3].format(ad=ad, de=de(ad), den=den(ad), nin=nin(ad), m1="{M1}", m2="{M2}")
    g = g.replace("{M1}'dan", ek_uyum(m1, "dan")).replace("{M2}'a", ek_uyum(m2, "a")).replace("{M1}", m1).replace("{M2}", m2)
    if ad == "Adalar":
        g = "Adalar'da araç trafiği olmadığı için sizi vapurdan inince Bostancı ve Kabataş iskelelerinden alıyor, adaya giderken iskeleye yetiştiriyoruz. Fiyat baştan belli, 7/24."
    # açıklama (meta)
    fiyat_ozet = ", ".join(f"{gorunen(y).replace(' (IST)', '').replace(' (SAW)', '')} {tl(p)}" for y, p in rows[:2])
    if ad == "Adalar":
        aciklama = f"Adalar korsan taksi: Bostancı ve Kabataş iskelesinden sabit fiyatlı araç. {fiyat_ozet}. Vapur saatinize göre 7/24 WhatsApp'tan çağırın."
    elif d:
        aciklama = f"{ust_ad} korsan taksi: İstanbul'a, havalimanlarına ve şehirlerarası sabit fiyatlı araç. {fiyat_ozet}. {', '.join(mah[:3])} ve tüm {ad} mahalleleri, 7/24."
    else:
        aciklama = f"{ad} korsan taksi fiyatına sabit fiyatlı araç: {fiyat_ozet}. {', '.join(mah[:3])} ve tüm {ad}{nin(ad)} 7/24. WhatsApp'tan hemen çağırın."
    baslik = f"{ust_ad} Korsan Taksi – Sabit Fiyat, 7/24 | tektaksi34"
    yol = f"/{slug(ad)}/"
    nereden = kaynak_ad if ad == "Adalar" else ad
    wa_mesaj = hizli(nereden)

    # fiyat tablosu
    satir = []
    for y, p in rows:
        ik = IKON.get(y, "📍")
        alt = "Havalimanı" if y in (IST, SAW) else ("Otogar" if y == "Esenler Otogarı" else "İstanbul" if d else "Şehir içi")
        if KM.get(y): alt += f" · {round(KM[y])} km"
        uz = f' data-u="{KM[y]}"' if KM.get(y) else ""
        satir.append(f'<a class="satir" data-a="{H(kaynak)}" data-b="{H(y)}" data-p="{p}"{uz} data-ad="{H(nereden)}" href="{wa(hizli(nereden, gorunen(y), p))}">'
                     f'<span class="ik">{ik}</span><span class="ad">{H(gorunen(y))}<small>{alt}</small></span><b>{tl(p)}</b><span class="ok">›</span></a>')
    ornek = next(((y, p) for y, p, km in rows3 if not km), None)
    ornek_yazi = ""
    if ornek:
        dus = min(SAAT, key=lambda s: s["y"])["y"]; cik = max(SAAT, key=lambda s: s["y"])["y"]
        ornek_yazi = (f'Örnek: {nereden} → {gorunen(ornek[0])} en uygun saatte <b>{tl(yuvarla(ornek[1], 1 + dus / 100))}</b>, '
                      f'normal saatte <b>{tl(ornek[1])}</b>, yoğun saatte <b>{tl(yuvarla(ornek[1], 1 + cik / 100))}</b>.')

    yer_p = (f"{lm[0]}, {lm[1]} ve {lm[2]} çevresi dahil {ad}{nin(ad)} her mahallesinden alım yapıyoruz. "
             f"Konumunuzu WhatsApp'tan atmanız yeterli; adres tarif etmenize gerek yok.")
    if ad == "Adalar":
        yer_p = ("Büyükada, Heybeliada, Burgazada ve Kınalıada yolcularını vapur saatine göre Bostancı ve Kabataş iskelelerinden alıyoruz. "
                 "Vapur saatinizi ve kaç kişi olduğunuzu yazın, aracınız iskelede beklesin.")
    chips = "".join(f'<a href="{wa(hizli(f"{x}, {ad}"))}">{H(x)}</a>' for x in mah)
    ilce_html = ""
    if d and d.get("ilceler"):
        ilce_html = f'<p class="sub ilc">{H(ad)} ilçeleri: ' + ", ".join(H(x) for x in d["ilceler"]) + ".</p>"
    tum_html = (f'<details class="tum"{" open" if len(tum) <= 45 else ""}><summary>{H(ad)}{nin(ad)} bütün mahalleleri <small>{len(tum)}</small></summary>'
                f'<div class="tml">' + "".join(f"<span>{H(x)}</span>" for x in tum) + "</div></details>") if tum else ""
    if d:
        yer_p = (f"{lm[0]}, {lm[1]} ve {lm[2]} çevresi dahil {ad}{nin(ad)} her mahallesinden alım yapıyoruz; İstanbul'a, havalimanlarına ve şehirlerarası "
                 f"gidiyoruz. Konumunuzu WhatsApp'tan atmanız yeterli.")

    # SSS
    sss = []
    def uzun_cevap(p, km):
        n, yg = uzun_saatli(p, km, 0), uzun_saatli(p, km, 1)
        s = f"Yol yaklaşık {round(km)} km. Gece 21:00-06:00 arası {tl(p)}"
        s += f", gündüz {tl(n)}, yoğun saatte {tl(yg)}." if yg != p else "; yol uzun olduğu için her saatte aynı fiyat."
        return s + " Otoyol ve köprü ücretleri fiyata dahil değildir."
    if ist: sss.append((f"{nereden}{den(nereden)} İstanbul Havalimanı'na taksi ne kadar?",
                        uzun_cevap(ist, KM[IST]) if KM.get(IST) else f"Normal saatte {tl(ist)}. Saate göre {SAAT_DETAY} olur. Fiyat yolculuktan önce bellidir, yolda değişmez."))
    if saw: sss.append((f"{nereden}{den(nereden)} Sabiha Gökçen'e taksi ne kadar?",
                        (uzun_cevap(saw, KM[SAW]) + " ") if KM.get(SAW) else f"Normal saatte {tl(saw)}. Uçuş saatinizi yazarsanız aracı ona göre ayarlarız; rezervasyonda uçuş numaranızı yazın, inişe göre geliriz."))
    sss.append((f"{ad}{de(ad)} araç ne kadar sürede gelir?",
                f"En yakın aracı hemen yönlendiriyoruz. Konumunuzu WhatsApp'tan atarsanız tahmini geliş süresini hemen yazarız. İsterseniz ana sayfadaki Araç Seç bölümünden 15 dakika ile 2 saat arası geliş zamanını kendiniz seçebilirsiniz."))
    sss.append((f"{ad} korsan taksi diye arıyorum, doğru yerde miyim?",
                f"'{ad} korsan taksi' diye arayanların istediği genelde şu: taksimetreden uygun, sabit fiyatlı ve hemen gelen araç. tektaksi34'te fiyat baştan bellidir, her adım WhatsApp'tan yazılı ilerler."))
    sss_html = "".join(f"<details><summary>{H(q)}</summary><p>{H(a)}</p></details>" for q, a in sss)

    ld = [
        {"@context": "https://schema.org", "@type": "TaxiService", "name": f"tektaksi34 – {ust_ad} Korsan Taksi",
         "description": aciklama, "url": SITE + yol, "telephone": "+905542048253",
         "areaServed": {"@type": "Place", "name": f"{ad}, {il}"},
         "provider": {"@type": "LocalBusiness", "name": "tektaksi34", "telephone": "+905542048253", "url": SITE + "/",
                      "image": SITE + "/og.png", "address": {"@type": "PostalAddress", "addressLocality": "İstanbul", "addressCountry": "TR"}}},
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "tektaksi34", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Hizmet bölgeleri", "item": SITE + "/hizmet-bolgeleri/"},
            {"@type": "ListItem", "position": 3, "name": f"{ust_ad} Korsan Taksi", "item": SITE + yol}]},
        {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in sss]},
    ]
    ld_html = "\n".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in ld)

    ozet = []
    def ku(y): return f' data-u="{KM[y]}"' if KM.get(y) else ""
    if ist: ozet.append(f'<div><small>✈️ IST</small><b data-a="{H(kaynak)}" data-b="{IST}" data-p="{ist}"{ku(IST)}>{tl(ist)}</b></div>')
    if saw: ozet.append(f'<div><small>✈️ SAW</small><b data-a="{H(kaynak)}" data-b="{SAW}" data-p="{saw}"{ku(SAW)}>{tl(saw)}</b></div>')
    ozet.append('<div><small>🕒 Hizmet</small><b>7/24</b></div>')

    govde = f"""
<div class="hero ilce">
  <img src="/img/hero.jpg" width="1200" height="720" alt="tektaksi34 araçları, {H(ad)} korsan taksi" fetchpriority="high">
  <div class="yazi">
    <nav class="yol" aria-label="Konum"><a href="/">Ana sayfa</a><a href="/hizmet-bolgeleri/">Hizmet bölgeleri</a><span>{H(ust_ad)}</span></nav>
    <span class="canli"><i></i>7/24 açık · <span class="bantYazi">şu an normal saat</span></span>
    <h1>{H(ust_ad)} Korsan Taksi</h1>
    <p>{H(g)}</p>
    <div class="cta">
      <a class="cagir wa" href="{wa(wa_mesaj)}">{WA_SVG} Hemen çağır</a>
      <a class="num" href="tel:{TEL}">📞 {TEL_GOR}</a>
    </div>
    <div class="ozet">{''.join(ozet)}</div>
  </div>
</div>

<main>
<section id="fiyat">
  <h2>{H(nereden)}{den(nereden)} sabit fiyatlar</h2>
  <p class="sub">Dokunun, WhatsApp'tan fiyatıyla birlikte çağırın. Fiyat iki yönde de geçerli.</p>
  <div class="ft">
    <div class="ft-ust"><span>📍 {H(kaynak_ad)}</span><span class="bant bantYazi">şu an normal saat</span></div>
    {''.join(satir) if satir else '<div class="bos">Fiyatı WhatsApp\'tan hemen yazalım.</div>'}
  </div>
  {'<p class="tablo-not">Otoyol ve köprü ücretleri fiyata dahil değildir. 90 km üstü yollarda fiyat kilometreye göredir.</p>' if any(KM.values()) else ''}
  <p class="tablo-not">Başka bir yere mi gideceksiniz? <a href="/#cagir">Nereden-nereye yazın, fiyatı anında görün →</a></p>
</section>

<section id="saat">
  <h2>Ne zaman daha uygun?</h2>
  <p class="sub">Fiyat, çağırdığınız saate göre değişir. Beyaz çizgi şu anı gösterir.</p>
  <div class="saat">
    {serit_html()}
    <div class="lejant"><span><i class="g"></i>En uygun −%{LEJ_DUS}</span><span><i class="n"></i>Normal</span><span><i class="y"></i>Yoğun +%{LEJ_CIK}</span></div>
    <p class="ornek" id="ornek" data-a="{H(kaynak)}" data-b="{H(ornek[0]) if ornek else ''}" data-p="{ornek[1] if ornek else ''}" data-ad="{H(nereden)}">{ornek_yazi}</p>
  </div>
</section>

<section id="bolge">
  <h2>{H(ad)}{de(ad)} nereden alıyoruz?</h2>
  <p class="sub">{H(yer_p)}</p>
  <div class="mah">{chips}</div>
  {ilce_html}
  {tum_html}
</section>

<section id="neden">
  <h2>Neden tektaksi34?</h2>
  <div class="neden">
    <div><i>💰</i><div><b>Sabit fiyat</b><p>Fiyatı yolculuktan önce görürsünüz.</p></div></div>
    <div><i>⚡</i><div><b>Hemen gelir</b><p>{H(ad)}{de(ad)} en yakın araç yola çıkar.</p></div></div>
    <div><i>✈️</i><div><b>Havalimanı</b><p>IST ve SAW karşılama, uçuş takibi.</p></div></div>
    <div><i>💬</i><div><b>WhatsApp'tan takip</b><p>Her adım yazılı, kayıtlı ilerler.</p></div></div>
  </div>
</section>

<section id="sss">
  <h2>{H(ad)} korsan taksi soruları</h2>
  <div class="sss">{sss_html}</div>
</section>

<section id="diger">
  <h2>Diğer bölgeler</h2>
  <p class="sub">İstanbul'un 39 ilçesinin tamamında ve çevre şehirlerde hizmet veriyoruz. <a href="/hizmet-bolgeleri/">Tüm bölgeler →</a></p>
  {diger_bolgeler(ad)}
</section>

{ilet()}
</main>
"""
    veri = {"saat": SAAT, "ilce": ad}
    return ustluk(baslik, aciklama, yol, ld_html, wa_mesaj, ilce=ad) + govde + altlik(veri)

def hub():
    yol = "/hizmet-bolgeleri/"
    baslik = "İstanbul Korsan Taksi Hizmet Bölgeleri – 39 İlçe | tektaksi34"
    aciklama = "İstanbul'un 39 ilçesinde korsan taksi fiyatına sabit fiyatlı araç ve havalimanı transferi. İlçenizi seçin, İstanbul Havalimanı ve Sabiha Gökçen fiyatını görün, 7/24 çağırın."
    wa_mesaj = "Merhaba, tektaksi34 sitesinden yazıyorum."
    kartlar = []
    for ad, yaka, mah in D:
        kaynak = KAYNAK.get(ad, (ad, ad))[0]
        ist = P.get((kaynak, IST)); saw = P.get((kaynak, SAW))
        f = []
        if ist: f.append(f'<span>IST <em data-a="{H(kaynak)}" data-b="{IST}" data-p="{ist}">{tl(ist)}</em></span>')
        if saw: f.append(f'<span>SAW <em data-a="{H(kaynak)}" data-b="{SAW}" data-p="{saw}">{tl(saw)}</em></span>')
        if not f: f.append("<span>İskeleden alım</span>")
        alt = YAKA_AD[yaka] + (" · iskeleden" if ad == "Adalar" else "")
        ara = " ".join([ad] + mah + L[ad] + tum_mahalle(ad))
        kartlar.append(f'<a class="bk" href="/{slug(ad)}/" data-yaka="{yaka}" data-ara="{H(ara)}"><b>{H(ad)}</b><small>{alt}</small><span class="f">{"".join(f)}</span><span class="ok">›</span></a>')
    for d in DIS:
        r = dict((y, p) for y, p, km in dis_satirlar(d, 2))
        f = "".join(f'<span>{k} <em>{tl(r[y])}</em></span>' for k, y in (("IST", IST), ("SAW", SAW)) if y in r)
        ara = " ".join([d["ad"], dis_baslik(d), d["il"]] + d.get("ilceler", []) + d["lm"] + dis_mahalle(d))
        kartlar.append(f'<a class="bk" href="/{slug(d["ad"])}/" data-yaka="D" data-ara="{H(ara)}"><b>{H(dis_baslik(d))}</b><small>Şehir dışı · {H(d["il"])}</small><span class="f">{f}</span><span class="ok">›</span></a>')
    ld = [
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "tektaksi34", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Hizmet bölgeleri", "item": SITE + yol}]},
        {"@context": "https://schema.org", "@type": "ItemList", "name": "İstanbul korsan taksi hizmet bölgeleri",
         "itemListElement": [{"@type": "ListItem", "position": k + 1, "name": f"{x[0]} Korsan Taksi", "url": f"{SITE}/{slug(x[0])}/"} for k, x in enumerate(D)]},
    ]
    ld_html = "\n".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in ld)
    govde = f"""
<div class="hero ilce">
  <img src="/img/hero.jpg" width="1200" height="720" alt="tektaksi34 araçları İstanbul'da" fetchpriority="high">
  <div class="yazi">
    <nav class="yol" aria-label="Konum"><a href="/">Ana sayfa</a><span>Hizmet bölgeleri</span></nav>
    <span class="canli"><i></i>7/24 açık · <span class="bantYazi">şu an normal saat</span></span>
    <h1>İstanbul Korsan Taksi Hizmet Bölgeleri</h1>
    <p>İstanbul'un 39 ilçesinin tamamında sabit fiyatlı taksi ve havalimanı transferi. İlçenizi seçin, fiyatı görün, 7/24 çağırın.</p>
    <div class="ozet"><div><small>🗺️ İlçe</small><b>39</b></div><div><small>✈️ Havalimanı</small><b>IST · SAW</b></div><div><small>🕒 Hizmet</small><b>7/24</b></div></div>
  </div>
</div>

<main>
<section id="bolgeler">
  <div class="arac-ara" id="araKutu">
    <div class="ara-kutu">
      <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3a7 7 0 0 1 5.6 11.2l4.6 4.6-1.4 1.4-4.6-4.6A7 7 0 1 1 10 3zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/></svg>
      <input id="ara" type="search" placeholder="İlçe ya da semt ara (Moda, Levent…)" autocomplete="off" enterkeyhint="search" aria-label="İlçe ya da semt ara">
      <button type="button" id="araSil" aria-label="Temizle" hidden>✕</button>
    </div>
    <div class="yaka" role="tablist">
      <button type="button" class="on" data-y="">Tümü <small>{39 + len(DIS)}</small></button>
      <button type="button" data-y="E">Avrupa <small>{sum(1 for x in D if x[1] == "E")}</small></button>
      <button type="button" data-y="A">Anadolu <small>{sum(1 for x in D if x[1] == "A")}</small></button>
      <button type="button" data-y="D">Şehir dışı <small>{len(DIS)}</small></button>
    </div>
  </div>
  <p class="sub" id="araSonuc">İlçeye dokunun: o bölgenin fiyatları, mahalleleri ve saat saat fiyat farkı.</p>
  <div class="bolge-liste" id="liste">{''.join(kartlar)}</div>
  <div class="bos-sonuc" id="bosSonuc" hidden>Bulamadık. <a class="wa" href="#">WhatsApp'tan yazın</a>, fiyatı hemen söyleyelim.</div>
</section>

<section id="saat">
  <h2>Ne zaman daha uygun?</h2>
  <p class="sub">Fiyat, çağırdığınız saate göre değişir. Beyaz çizgi şu anı gösterir.</p>
  <div class="saat">
    {serit_html()}
    <div class="lejant"><span><i class="g"></i>En uygun −%{LEJ_DUS}</span><span><i class="n"></i>Normal</span><span><i class="y"></i>Yoğun +%{LEJ_CIK}</span></div>
  </div>
</section>

{ilet()}
</main>
"""
    veri = {"saat": SAAT, "ilce": ""}
    return ustluk(baslik, aciklama, yol, ld_html, wa_mesaj) + govde + altlik(veri)

EK_CSS = r"""
/* ===== hizmet bölgeleri / ilçe sayfaları ===== */
.hero.ilce .yazi{padding-top:22px}
.yol{display:flex;flex-wrap:wrap;gap:4px 0;font-size:12.5px;margin-bottom:12px}
.yol a,.yol span{color:#d0d3da;text-decoration:none}
.yol a::after{content:"›";margin:0 7px;color:var(--y);font-weight:900}
.yol span{color:#fff;font-weight:500}
.canli{display:inline-flex;align-items:center;gap:7px;background:rgba(37,211,102,.14);border:1px solid rgba(37,211,102,.5);color:#9af5c0;font-weight:700;font-size:12.5px;padding:5px 11px;border-radius:999px;margin-bottom:10px}
.canli i{width:8px;height:8px;border-radius:50%;background:var(--wa);animation:nabiz 1.8s ease-out infinite}
@keyframes nabiz{0%{box-shadow:0 0 0 0 rgba(37,211,102,.7)}80%,100%{box-shadow:0 0 0 9px rgba(37,211,102,0)}}
.hero .cta .cagir{background:var(--y);color:#111}
.hero .cta .cagir .ic{width:20px;height:20px}
.ozet{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:16px}
.ozet div{background:rgba(18,19,22,.72);border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:9px 10px;backdrop-filter:blur(6px)}
.ozet small{display:block;color:#c3c6ce;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ozet b{display:block;font-size:16.5px;font-weight:900;color:#fff;margin-top:2px;font-variant-numeric:tabular-nums}
.ft{background:var(--k2);border:1px solid var(--k3);border-radius:var(--rad);overflow:hidden}
.ft-ust{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:11px 14px;background:linear-gradient(90deg,rgba(255,194,14,.16),rgba(255,194,14,0));border-bottom:1px solid var(--k3);font-size:13.5px;font-weight:500}
.ft-ust .bant{color:var(--y);font-weight:700;font-size:12.5px;white-space:nowrap}
.ft .satir{display:grid;grid-template-columns:38px minmax(0,1fr) auto 14px;align-items:center;gap:11px;padding:12px 14px;border-top:1px solid var(--k3);color:#fff;text-decoration:none;transition:background .15s}
.ft .satir:first-of-type{border-top:0}
.ft .satir:active{background:var(--k3)}
.ft .ik{width:38px;height:38px;border-radius:11px;background:var(--k3);display:flex;align-items:center;justify-content:center;font-size:18px}
.ft .ad{font-size:15px;font-weight:500;line-height:1.25;min-width:0}
.ft .ad small{display:block;color:var(--mut);font-size:12px;font-weight:400}
.ft .satir b{font-size:17px;font-weight:900;white-space:nowrap;font-variant-numeric:tabular-nums}
.ft .ok{color:var(--y);font-weight:900;font-size:20px;line-height:1}
.ft .bos{padding:16px;color:var(--mut);text-align:center}
.yeni{animation:yeni 1.2s ease-out}
@keyframes yeni{0%{color:var(--y);text-shadow:0 0 12px rgba(255,194,14,.8)}100%{text-shadow:none}}
.saat{background:var(--k2);border:1px solid var(--k3);border-radius:var(--rad);padding:30px 14px 14px}
.serit{position:relative;display:flex;height:30px;border-radius:9px;background:var(--k3)}
.serit span{height:100%}
.serit span:first-child{border-radius:9px 0 0 9px}
.serit span:nth-last-child(2){border-radius:0 9px 9px 0}
.serit .g{background:linear-gradient(180deg,#2fc26b,#1d9a50)}
.serit .n{background:linear-gradient(180deg,#4a4f5c,#3a3e49)}
.serit .y{background:linear-gradient(180deg,#f06a45,#d24a2a)}
.imlec{position:absolute;top:-6px;bottom:-6px;width:3px;margin-left:-1.5px;background:#fff;border-radius:3px;box-shadow:0 0 0 3px rgba(255,194,14,.55),0 0 14px rgba(255,255,255,.6)}
.imlec[hidden]{display:none}
.imlec em{position:absolute;bottom:calc(100% + 4px);left:50%;transform:translateX(-50%);background:var(--y);color:#111;font-style:normal;font-weight:900;font-size:11.5px;padding:2px 7px;border-radius:7px;white-space:nowrap}
.saatler{position:relative;height:18px;margin-top:6px}
.saatler i{position:absolute;transform:translateX(-50%);font-style:normal;font-size:11px;color:var(--mut);font-variant-numeric:tabular-nums}
.saatler i:first-child{transform:none}
.saatler i:last-child{transform:translateX(-100%)}
.lejant{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:10px;font-size:12.5px;color:#d8dae0}
.lejant span{display:inline-flex;align-items:center;gap:6px}
.lejant i{width:12px;height:12px;border-radius:4px}
.lejant .g{background:#25b05f}.lejant .n{background:#474c58}.lejant .y{background:#e4583a}
.ornek{margin-top:12px;padding-top:11px;border-top:1px dashed var(--k3);font-size:14px;color:#d8dae0}
.ornek:empty{display:none}
.ornek b{color:#fff;font-weight:900;white-space:nowrap}
.mah{display:flex;flex-wrap:wrap;gap:8px}
.mah a{display:inline-flex;align-items:center;gap:6px;background:var(--k2);border:1px solid var(--k3);color:#fff;padding:9px 12px;border-radius:12px;font-size:14px;font-weight:500;text-decoration:none}
.mah a::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--y);box-shadow:0 0 0 3px rgba(255,194,14,.2)}
.mah a:active{background:var(--k3)}
.ilc{margin-top:12px}
.tum{margin-top:14px;background:var(--k2);border:1px solid var(--k3);border-radius:14px;padding:0 14px}
.tum summary{cursor:pointer;list-style:none;padding:13px 0;font-weight:700;font-size:15px;display:flex;align-items:center;gap:8px}
.tum summary::-webkit-details-marker{display:none}
.tum summary::after{content:"+";margin-left:auto;color:var(--y);font-size:20px;font-weight:900}
.tum[open] summary::after{content:"−"}
.tum summary small{background:var(--k3);color:var(--y);font-size:12px;padding:2px 8px;border-radius:9px}
.tml{display:flex;flex-wrap:wrap;gap:6px;padding:0 0 14px}
.tml span{font-size:13px;color:#e6e7ea;background:var(--k3);padding:5px 9px;border-radius:9px}
.dg{margin-top:12px}
.dg-b{font-size:13px;font-weight:700;color:var(--y);margin-bottom:7px;letter-spacing:.2px}
.dgl{display:flex;flex-wrap:wrap;gap:6px}
.dgl a{font-size:13px;color:#e6e7ea;background:var(--k2);border:1px solid var(--k3);padding:6px 10px;border-radius:10px;text-decoration:none}
.dgl a:active{background:var(--k3)}
.sub a{color:var(--y)}
.cekmece nav a.bu{background:var(--k3);color:var(--y)}
footer a{color:#b8bcc5}
/* ara + liste */
.arac-ara{position:sticky;top:66px;z-index:6;background:var(--bg);margin:0 -14px;padding:18px 14px 10px}
.ara-kutu{display:flex;align-items:center;gap:10px;height:48px;padding:0 6px 0 16px;background:var(--k2);border:1.5px solid var(--k3);border-radius:24px;transition:border-color .15s}
.ara-kutu:focus-within{border-color:var(--y)}
.ara-kutu .ic{width:20px;height:20px;color:var(--mut)}
.ara-kutu input{flex:1;min-width:0;height:100%;border:0;background:transparent;color:#fff;padding:0;font-size:16px;border-radius:0}
.ara-kutu input:focus{background:transparent}
.ara-kutu input::placeholder{color:#8b909a}
.ara-kutu input::-webkit-search-cancel-button{display:none}
.ara-kutu button{width:36px;height:36px;border-radius:50%;border:0;background:var(--k3);color:#fff;font-size:15px;cursor:pointer}
.ara-kutu button[hidden]{display:none}
.yaka{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px}
.yaka button{border:1px solid var(--k3);background:var(--k2);color:#d8dae0;border-radius:12px;padding:9px 2px;font-weight:700;font-size:13px;cursor:pointer;white-space:nowrap}
.yaka button small{font-weight:500;color:var(--mut);margin-left:3px}
.yaka button.on{background:var(--y);border-color:var(--y);color:#111}
.yaka button.on small{color:#5c4a12}
.bolge-liste{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.bk{position:relative;display:flex;flex-direction:column;gap:3px;background:var(--k2);border:1px solid var(--k3);border-radius:16px;padding:13px 12px 12px;color:#fff;text-decoration:none;transition:border-color .15s,transform .15s}
.bk:active{transform:scale(.98);border-color:var(--y)}
.bk b{font-size:16px;font-weight:700;padding-right:16px}
.bk small{font-size:12px;color:var(--mut)}
.bk .f{display:flex;flex-direction:column;gap:2px;margin-top:6px;padding-top:7px;border-top:1px solid var(--k3);font-size:12.5px;color:#c9ccd3}
.bk .f em{font-style:normal;font-weight:900;color:var(--y);font-variant-numeric:tabular-nums}
.bk .ok{position:absolute;top:11px;right:11px;color:var(--y);font-weight:900;font-size:18px}
.bk mark{background:rgba(37,211,102,.25);color:#9af5c0;border-radius:3px}
.bk[hidden]{display:none}
.bos-sonuc{background:var(--k2);border:1px dashed var(--k3);border-radius:16px;padding:18px;text-align:center;color:#d8dae0}
.bos-sonuc[hidden]{display:none}
.bos-sonuc a{color:var(--wa);font-weight:700}
@media (min-width:640px){.bolge-liste{grid-template-columns:repeat(3,minmax(0,1fr))}.arac-ara{margin:0;padding:18px 0 10px}}
@media (prefers-reduced-motion:reduce){.canli i,.yeni{animation:none}}
"""

JS = r"""(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var B = document.body, TEL = "905542048253";
  var VERI = {}; try { VERI = JSON.parse($("veri").textContent); } catch (e) {}
  var SAAT = VERI.saat || [];

  function wa(m) { return "https://wa.me/" + TEL + "?text=" + encodeURIComponent(m); }
  function tl(p) { return p.toLocaleString("tr-TR") + " TL"; }
  function gorunen(y) { return y === "İstanbul Havalimanı" ? y + " (IST)" : y === "Sabiha Gökçen" ? y + " (SAW)" : y; }
  function hizli(a, b, p) {
    var m = ["⚡ *tektaksi34 – HIZLI ÇAĞRI*", "", "📍 *Nereden:* " + a, "🏁 *Nereye:* " + (b || "")];
    if (p) m.push("💰 *Fiyat:* " + tl(p));
    return m.join("\n");
  }

  /* menü */
  function menuAc(ac) { B.classList.toggle("acik", ac); }
  $("menuAc").addEventListener("click", function () { menuAc(true); });
  $("menuKapat").addEventListener("click", function () { menuAc(false); });
  $("perde").addEventListener("click", function () { menuAc(false); });
  document.querySelectorAll(".cekmece nav a").forEach(function (a) { a.addEventListener("click", function () { menuAc(false); }); });

  /* genel WhatsApp bağlantıları + tıklama sayımı */
  var genel = B.getAttribute("data-wa") || "Merhaba, tektaksi34 sitesinden yazıyorum.";
  document.querySelectorAll("a.wa").forEach(function (a) { a.href = wa(genel); });
  function olcum(ad, bilgi) { try { if (window.gtag) gtag("event", ad, bilgi || {}); } catch (e) {} }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var h = a.getAttribute("href") || "", s = { sayfa: B.getAttribute("data-ilce") || "hizmet-bolgeleri" };
    if (h.indexOf("tel:") === 0) olcum("telefon_tiklama", s);
    else if (h.indexOf("wa.me") > -1) olcum("whatsapp_tiklama", s);
  }, true);

  /* saat farkı (İstanbul saati) */
  function istSaat() {
    var h = 0, m = 0, g = "";
    try {
      new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" })
        .formatToParts(new Date()).forEach(function (x) { if (x.type === "hour") h = +x.value % 24; if (x.type === "minute") m = +x.value; if (x.type === "weekday") g = x.value; });
    } catch (e) { var d = new Date(); h = d.getHours(); m = d.getMinutes(); g = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]; }
    return { h: h, m: m, hs: g === "Sat" || g === "Sun" };
  }
  function bant() { var s = istSaat(), f = null; SAAT.forEach(function (x) { if (x.hs === s.hs && s.h >= x.a && s.h < x.b) f = x; }); return f; }
  function carpan(y) { return 1 + (y || 0) / 100; }
  /* YÖN KURALI (09.12.2026, hafta içi): sabah 06-10 şehre doğru, akşam 16-21 şehirden dışarı yoğun; zam en fazla 600 TL */
  var BOLGE = {"Esenyurt":["E",3],"Beylikdüzü":["E",3],"Büyükçekmece":["E",3],"Avcılar":["E",3],"Başakşehir":["E",3],"Arnavutköy":["E",3],"Silivri":["E",3],"Çatalca":["E",3],"İstanbul Havalimanı":["E",3],"Bağcılar":["E",2],"Küçükçekmece":["E",2],"Bahçelievler":["E",2],"Esenler":["E",2],"Güngören":["E",2],"Bakırköy":["E",2],"Gaziosmanpaşa":["E",2],"Bayrampaşa":["E",2],"Sultangazi":["E",2],"Eyüpsultan":["E",2],"Fatih":["E",1],"Zeytinburnu":["E",1],"Beyoğlu":["E",1],"Şişli":["E",1],"Beşiktaş":["E",1],"Kağıthane":["E",1],"Sarıyer":["E",1],"Sultanbeyli":["A",3],"Pendik":["A",3],"Tuzla":["A",3],"Sancaktepe":["A",3],"Çekmeköy":["A",3],"Şile":["A",3],"Beykoz":["A",3],"Sabiha Gökçen":["A",3],"Gebze":["A",3],"Darıca":["A",3],"Çayırova":["A",3],"Dilovası":["A",3],"Ümraniye":["A",2],"Maltepe":["A",2],"Kartal":["A",2],"Ataşehir":["A",2],"Kadıköy":["A",1],"Üsküdar":["A",1]}, YER_IL = { "Taksim": "Beyoğlu", "Esenler Otogarı": "Esenler" };
  function il(a) { return BOLGE[a] ? a : YER_IL[a] || ""; }
  function yonEkSaat(a, b, h, hs) {
    if (hs) return 0;
    var sabah = h >= 6 && h < 10, aksam = h >= 16 && h < 21, o = BOLGE[il(a)], d = BOLGE[il(b)];
    if ((!sabah && !aksam) || !o || !d) return 0;
    if (o[0] !== d[0]) return 20;
    var f = sabah ? o[1] - d[1] : d[1] - o[1];
    if (!sabah) return f >= 2 ? 15 : f === 1 ? 10 : 0;
    return f >= 2 ? 50 : f === 1 ? 30 : (f === 0 && o[1] <= 2) ? 10 : 0;
  }
  function yonEk(a, b) { var s = istSaat(); return yonEkSaat(a, b, s.h, s.hs); }
  function fiyat(p, y, ek) { return Math.round(Math.min(p * carpan((y || 0) + (ek || 0)), p + 600) / 100) * 100; }
  function uzun(p, km, y) { var pay = Math.max(0, Math.min(1, (150 - km) / 100)); return Math.round(p * (1 + (y > 0 ? 0.2 : y === 0 ? 0.1 : 0) * pay) / 100 + 1e-9) * 100; }
  function bantAd(y) { return y > 0 ? "yoğun saat" : y < 0 ? "en uygun saat" : "normal saat"; }

  /* Fiyatlar sunucudan (Canlı Destek ile aynı hesap: km tablosu + o saatteki trafik; mahalle yoksa ilçenin en yakın/en uç ortalaması) */
  var SUNUCU = {};
  function sunucuYukle() {
    var c = [], g = {};
    document.querySelectorAll("[data-a][data-b]").forEach(function (el) { var k = el.getAttribute("data-a") + "|" + el.getAttribute("data-b"); if (!g[k]) { g[k] = 1; c.push([el.getAttribute("data-a"), el.getAttribute("data-b")]); } });
    if (!c.length || !window.fetch) return;
    fetch("/api/fiyat-tablo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ c: c }) })
      .then(function (r) { return r.json(); }).then(function (x) { SUNUCU = (x && x.f) || {}; ciz(true); }).catch(function () {});
  }
  setTimeout(sunucuYukle, 50);
  setInterval(sunucuYukle, 15 * 60 * 1000);
  function ciz(yeni) {
    var f = bant(), y = f ? f.y : 0;
    document.querySelectorAll(".bantYazi").forEach(function (el) { el.textContent = "şu an " + bantAd(y) + (y ? " (" + (y > 0 ? "+" : "−") + "%" + Math.abs(y) + ")" : ""); });
    document.querySelectorAll("[data-p]").forEach(function (el) {
      if (el.id === "ornek" || !el.getAttribute("data-p")) return;
      var sk = SUNUCU[el.getAttribute("data-a") + "|" + el.getAttribute("data-b")];
      var u = +el.getAttribute("data-u") || 0, p = sk ? sk.binek : u ? uzun(+el.getAttribute("data-p"), u, y) : fiyat(+el.getAttribute("data-p"), y, yonEk(el.getAttribute("data-a"), el.getAttribute("data-b"))), hedef = el.querySelector("b") || el, yazi = tl(p);
      if (hedef.textContent !== yazi) { hedef.textContent = yazi; if (yeni) { hedef.classList.remove("yeni"); void hedef.offsetWidth; hedef.classList.add("yeni"); } }
      if (el.tagName === "A" && el.classList.contains("satir")) el.href = wa(hizli(el.getAttribute("data-ad"), gorunen(el.getAttribute("data-b")), p));
    });
    var o = $("ornek");
    var ok = o && SUNUCU[o.getAttribute("data-a") + "|" + o.getAttribute("data-b")];
    if (ok) {
      o.innerHTML = "Örnek: " + esc(o.getAttribute("data-ad")) + " → " + esc(gorunen(o.getAttribute("data-b"))) + " şu an <b>" + tl(ok.binek) + "</b> (yaklaşık " + Math.round(ok.km) + " km, o saatteki trafikle ~" + ok.dk + " dk). Mahalleyi yazarsanız fiyat netleşir.";
    } else if (o && o.getAttribute("data-p")) {
      var b = +o.getAttribute("data-p"), ys = SAAT.map(function (x) { return x.y; }), en = Math.min.apply(null, ys), ec = Math.max.apply(null, ys);
      var oa = o.getAttribute("data-a"), ob = o.getAttribute("data-b"), yk = Math.max(yonEkSaat(oa, ob, 7, false), yonEkSaat(oa, ob, 17, false), ec);
      o.innerHTML = "Örnek: " + esc(o.getAttribute("data-ad")) + " → " + esc(gorunen(ob)) +
        " en uygun saatte <b>" + tl(fiyat(b, en)) + "</b>, normal saatte <b>" + tl(fiyat(b, 0)) + "</b>, yoğun saatte <b>" + tl(fiyat(b, 0, yk)) + "</b>." +
        " Şu an: <b>" + tl(fiyat(b, y, yonEk(oa, ob))) + "</b>";
    }
    serit();
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function serit() {
    var el = $("serit"); if (!el || !SAAT.length) return;
    var s = istSaat(), gun = SAAT.filter(function (x) { return x.hs === s.hs; });
    if (!gun.length) return;
    var im = $("imlec");
    Array.prototype.slice.call(el.querySelectorAll("span")).forEach(function (x) { x.remove(); });
    gun.forEach(function (x) {
      var sp = document.createElement("span");
      sp.className = x.y > 0 ? "y" : x.y < 0 ? "g" : "n";
      sp.style.width = ((x.b - x.a) / 24 * 100) + "%";
      el.insertBefore(sp, im);
    });
    var et = $("saatler");
    if (et) { var hs = {}; gun.forEach(function (x) { hs[x.a] = 1; }); hs[24] = 1;
      var hl = Object.keys(hs).map(Number).sort(function (a, b) { return a - b; });
      et.innerHTML = hl.filter(function (h, k) { return k + 1 === hl.length || hl[k + 1] - h >= 2; }).map(function (h) { return '<i style="left:' + (h / 24 * 100) + '%">' + (h < 10 ? "0" : "") + h + "</i>"; }).join(""); }
    var poz = (s.h + s.m / 60) / 24 * 100;
    im.style.left = poz + "%"; im.hidden = false;
    $("imlecYazi").textContent = "Şimdi " + (s.h < 10 ? "0" : "") + s.h + ":" + (s.m < 10 ? "0" : "") + s.m;
    var e = $("imlecYazi"); e.style.left = poz < 12 ? "0" : poz > 88 ? "auto" : "50%"; e.style.right = poz > 88 ? "0" : "auto"; e.style.transform = poz < 12 || poz > 88 ? "none" : "translateX(-50%)";
  }

  /* güncel fiyat listesi: sayfadaki fiyatlar her açılışta fiyatlar.txt'den tazelenir */
  function listeOku(t) {
    var P = {}, S = [], bolum = "";
    t.split(/\r?\n/).some(function (sat) {
      sat = sat.trim();
      var m = sat.match(/^=+\s*(.*?)\s*=+$/);
      if (m) { bolum = m[1]; return bolum.indexOf("TEK İLANDAN") > -1; }
      if (bolum.indexOf("SAAT FARKI") === 0) {
        m = sat.match(/hafta (içi|sonu) (\d+)-(\d+) ([+-]?\d+)/);
        if (m) S.push({ hs: m[1] === "sonu", a: +m[2], b: +m[3], y: +m[4] });
        return false;
      }
      if (bolum.indexOf("İLÇE - İLÇE") !== 0 && bolum.indexOf("SEMT") !== 0) return false;
      m = sat.match(/^(.+?) - (.+?) (\d+)$/);
      if (!m) return false;
      if (!(m[1] + "|" + m[2] in P)) P[m[1] + "|" + m[2]] = +m[3];
      if (!(m[2] + "|" + m[1] in P)) P[m[2] + "|" + m[1]] = +m[3];
      return false;
    });
    return { P: P, S: S };
  }
  ciz(false);
  setInterval(function () { ciz(false); }, 60000);
  if (window.fetch) fetch("/fiyatlar.txt", { cache: "no-cache" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
    if (!t) return;
    var L = listeOku(t), degisti = false;
    if (L.S.length) SAAT = L.S;
    document.querySelectorAll("[data-a][data-b]").forEach(function (el) {
      if (el.getAttribute("data-u")) return;
      var k = el.getAttribute("data-a") + "|" + el.getAttribute("data-b");
      if (k in L.P && String(L.P[k]) !== el.getAttribute("data-p")) { el.setAttribute("data-p", L.P[k]); degisti = true; }
    });
    ciz(degisti);
  }).catch(function () {});

  /* hizmet bölgeleri: WhatsApp aramasındaki gibi arama + yaka seçimi */
  var ara = $("ara");
  if (ara) {
    var yaka = "", kartlar = Array.prototype.slice.call(document.querySelectorAll(".bk"));
    kartlar.forEach(function (k) { k._ad = k.querySelector("b").textContent; k._alt = k.querySelector("small").textContent; });
    var norm = function (s) { return s.toLocaleLowerCase("tr-TR").replace(/[çğıöşü]/g, function (c) { return { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u" }[c]; }).replace(/â/g, "a"); };
    var suz = function () {
      var q = norm(ara.value.trim()), n = 0;
      $("araSil").hidden = !ara.value;
      kartlar.forEach(function (k) {
        var uy = (!yaka || k.getAttribute("data-yaka") === yaka) && (!q || norm(k.getAttribute("data-ara")).indexOf(q) > -1);
        k.hidden = !uy; if (uy) n++;
        var b = k.querySelector("b"), ad = k._ad, i = q ? norm(ad).indexOf(q) : -1;
        b.innerHTML = i > -1 ? esc(ad.slice(0, i)) + "<mark>" + esc(ad.slice(i, i + q.length)) + "</mark>" + esc(ad.slice(i + q.length)) : esc(ad);
        var alt = k.querySelector("small"), es = "";
        if (q && i < 0) { k.getAttribute("data-ara").split(" ").some(function (w) { if (norm(w).indexOf(q) > -1) { es = w; return true; } }); }
        alt.textContent = es ? "📍 " + es + " · " + ({ E: "Avrupa", A: "Anadolu", D: "Şehir dışı" }[k.getAttribute("data-yaka")] || "") : k._alt;
      });
      $("bosSonuc").hidden = n > 0;
      $("araSonuc").textContent = q || yaka ? n + " bölge bulundu" : "İlçeye dokunun: o bölgenin fiyatları, mahalleleri ve saat saat fiyat farkı.";
    };
    var yukari = function () { var s = $("bolgeler"), y = s.getBoundingClientRect().top + window.pageYOffset - 66; if (window.pageYOffset > y) window.scrollTo(0, y); };
    ara.addEventListener("input", function () { suz(); yukari(); });
    $("araSil").addEventListener("click", function () { ara.value = ""; suz(); ara.focus(); });
    document.querySelectorAll(".yaka button").forEach(function (b) {
      b.addEventListener("click", function () {
        document.querySelectorAll(".yaka button").forEach(function (x) { x.classList.toggle("on", x === b); });
        yaka = b.getAttribute("data-y"); suz(); yukari();
      });
    });
  }
})();
"""

def yaz(yol, icerik):
    os.makedirs(os.path.dirname(yol), exist_ok=True)
    open(yol, "w", encoding="utf-8").write(icerik)

def calistir():
    yaz(os.path.join(KOK, "bolgeler.css"), ANA_CSS.strip() + "\n" + EK_CSS)
    yaz(os.path.join(KOK, "bolgeler.js"), JS)
    yaz(os.path.join(KOK, "hizmet-bolgeleri", "index.html"), hub())
    for i, (ad, yaka, mah) in enumerate(D):
        yaz(os.path.join(KOK, slug(ad), "index.html"), ilce_sayfa(i, ad, yaka, mah))
    for j, d in enumerate(DIS):
        yaz(os.path.join(KOK, slug(d["ad"]), "index.html"), ilce_sayfa(j, d["ad"], "D", dis_one(d), d))
    # site haritası
    url = [(SITE + "/", "1.0"), (SITE + "/hizmet-bolgeleri/", "0.8")] + [(f"{SITE}/{slug(x[0])}/", "0.7") for x in D] + [(f"{SITE}/{slug(x['ad'])}/", "0.6") for x in DIS]
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
        f"  <url><loc>{u}</loc><lastmod>{BUGUN}</lastmod><changefreq>weekly</changefreq><priority>{p}</priority></url>\n" for u, p in url) + "</urlset>\n"
    yaz(os.path.join(KOK, "sitemap.xml"), sm)
    print("tamam:", 1 + len(D) + len(DIS), "sayfa")

if __name__ == "__main__":
    calistir()
