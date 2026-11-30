#!/usr/bin/env python3
"""tektaksi34 Google Ads listesi: r/tt-5mq8.json üretir.
Reklam komut dosyası (TT Kurulum) bu dosyayı her çalışmada siteden okur.
Kural: her anahtar kelimede "korsan taksi" geçer (düz "taksi" yok).
Kullanım: python3 _uretim/reklam_veri.py   (tektaksi34 klasöründen)
"""
import json, pathlib, datetime, re

KOK = pathlib.Path(__file__).resolve().parent.parent
B = KOK / "_uretim" / "reklam"
CIKTI = KOK / "r" / "tt-5mq8.json"


def sade(t):
    t = str(t).replace('"', "").replace("[", "").replace("]", "").replace("+", "").replace("(", " ").replace(")", " ")
    t = t.replace("İ", "i").replace("I", "ı").lower()
    return " ".join(t.split())


def korsanla(t):
    out = []
    for w in sade(t).split(" "):
        if w == "taksi" and (not out or out[-1] != "korsan"):
            out.append("korsan")
        out.append(w)
    return " ".join(out)


def satirlar(ad):
    p = B / ad
    return [l.strip() for l in p.read_text(encoding="utf-8").splitlines() if l.strip()] if p.exists() else []


def temiz(liste):
    gor, out = set(), []
    for t in liste:
        t = korsanla(t)
        if "korsan taksi" not in t or t in gor or len(t) > 80 or len(t.split()) > 10:
            continue
        gor.add(t)
        out.append(t)
    return out


yer = json.loads((B / "yerler.json").read_text(encoding="utf-8"))
YER, ILCE = yer["YER"], yer["ILCE"]
DMAX = [sade(k)[len("korsan taksi "):] for k in satirlar("dmax-kelime.txt") if sade(k).startswith("korsan taksi ")]
# fiyat listesinin İLÇE ve SEMT bölümlerindeki İstanbul içi yerler
SEMT = set()
_bol = ""
for _l in (KOK / "fiyatlar.txt").read_text(encoding="utf-8").splitlines():
    if _l.startswith("====="):
        _bol = "ok" if ("İLÇE - İLÇE" in _l or "SEMT (" in _l) else ""
        continue
    _m = re.match(r"^(.+?) - (.+?) (\d+)$", _l.strip()) if _bol else None
    if _m:
        SEMT.add(sade(_m.group(1))); SEMT.add(sade(_m.group(2)))

UZAK = {"çorlu": ("çorluya", "çorludan"), "sakarya": ("sakaryaya", "sakaryadan"), "adapazarı": ("adapazarına", "adapazarından"),
        "sapanca": ("sapancaya", "sapancadan"), "gebze": ("gebzeye", "gebzeden"), "izmit": ("izmite", "izmitten"),
        "çerkezköy": ("çerkezköye", "çerkezköyden"), "tekirdağ": ("tekirdağa", "tekirdağdan"), "silivri": ("silivriye", "silivriden"),
        "büyükçekmece": ("büyükçekmeceye", "büyükçekmeceden"), "pendik": ("pendiğe", "pendikten"), "kurtköy": ("kurtköye", "kurtköyden"),
        "bursa": ("bursaya", "bursadan"), "yalova": ("yalovaya", "yalovadan"), "izmir": ("izmire", "izmirden"),
        "kartepe": ("kartepeye", "kartepeden"), "saray": ("saraya", "saraydan"), "düzce": ("düzceye", "düzceden")}


def uzak_mi(y):
    return any(w in UZAK for w in sade(y).split())


GENEL = ["korsan taksi", "istanbul korsan taksi", "korsan taksi istanbul", "korsan taksi numarası", "korsan taksi telefon",
         "korsan taksi numara", "korsan taksi telefon numarası", "en yakın korsan taksi", "yakınımdaki korsan taksi", "yakın korsan taksi",
         "ucuz korsan taksi", "ucuz korsan taksi istanbul", "uygun korsan taksi", "güvenilir korsan taksi", "korsan taksi 7/24",
         "7/24 korsan taksi", "gece korsan taksi", "acil korsan taksi", "hızlı korsan taksi", "anadolu yakası korsan taksi",
         "avrupa yakası korsan taksi", "havalimanı korsan taksi", "istanbul havalimanı korsan taksi", "sabiha gökçen korsan taksi",
         "havalimanına korsan taksi", "havalimanından korsan taksi", "otogar korsan taksi", "korsan taksi çağır", "korsan taksi lazım",
         "korsan taksi fiyatları", "korsan taksi ücreti", "korsan taksi durağı", "korsan taksi whatsapp", "korsan taksi bul",
         "lüks korsan taksi", "vip korsan taksi", "vito korsan taksi", "minibüs korsan taksi", "kalabalık korsan taksi",
         "sivil korsan taksi", "korsan taksi hizmeti", "korsan taksi iletişim"]

GENEL += ["korsan taksi whatsapp numarası", "korsan taksi whatsapp hattı", "korsan taksi whatsapp", "whatsapp korsan taksi",
          "korsan taksi iletişim numarası", "korsan taksi iletişim", "korsan taksi numarası istanbul", "korsan taksi telefonu",
          "en ucuz korsan taksi", "en yakın korsan taksi numarası", "en yakın korsan taksi istanbul", "korsan taksi hemen",
          "hemen korsan taksi", "acil korsan taksi istanbul", "gece korsan taksi istanbul", "7 24 korsan taksi", "korsan taksi 24 saat",
          "korsan taksi çağırma", "korsan taksi çağır istanbul", "korsan taksi lazım istanbul", "korsan taksi bul istanbul",
          "korsan taksi fiyat", "korsan taksi fiyatı", "korsan taksi ne kadar", "korsan taksi kaç para", "korsan taksi ücreti ne kadar",
          "korsan taksi km fiyatı", "korsan taksi durakları", "korsan taksi durağı istanbul", "korsan taksi hattı",
          "anadolu yakası korsan taksi numarası", "avrupa yakası korsan taksi numarası", "havalimanı korsan taksi numarası",
          "sabiha gökçen korsan taksi numarası", "istanbul havalimanı korsan taksi numarası", "havalimanı korsan taksi fiyatı",
          "otogar korsan taksi numarası", "esenler otogarı korsan taksi", "harem otogarı korsan taksi", "alibeyköy otogarı korsan taksi",
          "vip korsan taksi istanbul", "lüks korsan taksi istanbul", "sivil korsan taksi istanbul", "temiz korsan taksi",
          "güvenilir korsan taksi istanbul", "uygun fiyatlı korsan taksi", "uygun korsan taksi istanbul", "kadın yolcu korsan taksi",
          "aile korsan taksi", "kalabalık aile korsan taksi", "valizli korsan taksi", "bebek koltuklu korsan taksi"]
ana = list(GENEL)
ILCE_SET = set(sade(y) for y in ILCE)
for y in sorted(set(sade(x) for x in list(YER) + DMAX) | SEMT):
    if uzak_mi(y) or y in ("istanbul",):
        continue
    ana += [y + " korsan taksi", "korsan taksi " + y, y + " korsan taksi numarası", y + " korsan taksi whatsapp"]
    if y in ILCE_SET:
        continue
    ana += [y + " en yakın korsan taksi"]
for y in ILCE:
    if uzak_mi(y):
        continue
    ana += [y + " havalimanı korsan taksi", y + " sabiha gökçen korsan taksi", y + " istanbul havalimanı korsan taksi",
            y + " en yakın korsan taksi", y + " ucuz korsan taksi", y + " gece korsan taksi", y + " korsan taksi fiyatları",
            y + " korsan taksi iletişim", y + " korsan taksi telefon", y + " korsan taksi durağı", y + " vip korsan taksi",
            y + " otogar korsan taksi", y + " acil korsan taksi"]
ana = temiz(ana)

uzak = ["şehirlerarası korsan taksi", "istanbul şehirlerarası korsan taksi", "uzun yol korsan taksi", "şehir dışı korsan taksi",
        "il dışı korsan taksi", "istanbul dışı korsan taksi"]
for p, (e, d) in UZAK.items():
    uzak += [p + " korsan taksi", "korsan taksi " + p, p + " korsan taksi numarası", p + " şehirlerarası korsan taksi",
             p + " korsan taksi ücreti", p + " korsan taksi fiyatı", "istanbul " + p + " korsan taksi", p + " istanbul korsan taksi",
             "istanbul " + p + " korsan taksi fiyatı", "istanbuldan " + e + " korsan taksi", e + " korsan taksi",
             d + " istanbula korsan taksi", d + " havalimanına korsan taksi", p + " havalimanı korsan taksi",
             p + " istanbul havalimanı korsan taksi", p + " sabiha gökçen korsan taksi", "sabiha gökçen " + p + " korsan taksi",
             "istanbul havalimanı " + p + " korsan taksi", p + " korsan taksi whatsapp", p + " korsan taksi iletişim",
             p + " uzun yol korsan taksi", p + " gidiş dönüş korsan taksi"]
for y in DMAX:
    if uzak_mi(y):
        uzak += [y + " korsan taksi", "korsan taksi " + y]
uzak = [t for t in temiz(uzak) if t not in set(ana)]

# Müşteri aramaları: hiçbir yasaklı kelime bunları engellememeli
KORU = temiz(["korsan taksi " + x for x in [
    "fiyat", "fiyatı", "fiyatları", "ücret", "ücreti", "ücretleri", "tarifesi", "ne kadar", "kaç para", "kaç tl",
    "ücret hesaplama", "fiyat hesaplama", "km hesaplama", "durağı", "durağı telefon", "durağı adres", "durakları", "durak",
    "adres", "konum", "numarası", "telefon", "telefon numarası", "iletişim", "whatsapp", "çağır", "çağırma", "lazım",
    "kiralama", "servis", "nerede", "yakınımda", "minibüs", "vito", "otogar", "metro", "metrobüs"]] +
    ["minibüs korsan taksi", "en yakın korsan taksi nerede", "metro çıkışı korsan taksi", "metrobüs korsan taksi",
     "otobüs terminali korsan taksi", "havalimanı otobüs yerine korsan taksi"])

# Yasaklı kelimeler: eski + DMAX + yeni; müşteri aramasını engelleyenler atılır
neg_ham = satirlar("negatif.txt") + satirlar("dmax-negatif.txt") + satirlar("ek-negatif.txt")


def engeller(neg, sorgu):
    n, q = neg.split(), sorgu.split()
    if len(n) == 1:
        return n[0] in q
    for i in range(len(q) - len(n) + 1):
        if q[i:i + len(n)] == n:
            return True
    return False


poz = ana + uzak + KORU
kelime_dizini = {}
for i, q in enumerate(poz):
    for w in set(q.split()):
        kelime_dizini.setdefault(w, []).append(i)

negatif, atilan, gor = [], [], set()
for n in neg_ham:
    n = sade(n)
    if not n or n in gor:
        continue
    gor.add(n)
    aday = min((kelime_dizini.get(w, []) for w in n.split()), key=len)
    if any(engeller(n, poz[i]) for i in aday):
        atilan.append(n)
        continue
    negatif.append(n)


def uz(t):
    return len(t.replace("{KeyWord:", "").replace("}", ""))


ANA_BASLIK = ["{KeyWord:Korsan Taksi}", "Acil {KeyWord:Korsan Taksi}", "{KeyWord:Korsan Taksi} 7/24", "İstanbul Korsan Taksi 7/24",
              "Hemen Ara, Araç Yola Çıksın", "Sabit Fiyat, Sürpriz Yok", "Havalimanı Korsan Taksi", "Sabiha Gökçen Korsan Taksi",
              "Sivil ve Temiz Araç", "Ekonomik, Lüks ve Vito Araç", "Gece Gündüz Hizmet", "Şehirlerarası Korsan Taksi",
              "Uygun Fiyatlı Korsan Taksi", "WhatsApp'tan Hemen Yazın", "TekTaksi34 Korsan Taksi"]
ANA_ACIKLAMA = ["İstanbul'un her yerine 7/24 korsan taksi. Hemen arayın, en yakın aracımız yola çıksın.",
                "Havalimanı, otogar ve şehirlerarası yolculukta sabit fiyat. Sürpriz ücret yok.",
                "Ekonomik, lüks ve Vito araç seçenekleri. Sivil, temiz araç ve deneyimli şoför.",
                "Avrupa ve Anadolu yakasında hızlı ulaşım. Fiyatı telefonda hemen öğrenin."]
UZAK_BASLIK = ["{KeyWord:Korsan Taksi}", "Çorlu Sakarya Korsan Taksi", "İstanbul - Çorlu Korsan Taksi", "Sakarya Korsan Taksi",
               "Gebze Korsan Taksi", "Silivri Korsan Taksi", "Büyükçekmece Korsan Taksi", "Pendik Kurtköy Korsan Taksi",
               "Şehirlerarası Korsan Taksi", "Uzun Yol Korsan Taksi", "Sapanca Korsan Taksi", "Havalimanı Transferi",
               "Sabit Fiyat, Sürpriz Yok", "Hemen Ara, Araç Yola Çıksın", "Sivil ve Temiz Araç"]
UZAK_ACIKLAMA = ["Çorlu, Sakarya, Gebze, Silivri ve Kurtköy için 7/24 korsan taksi. Fiyat önceden belli.",
                 "Havalimanından uzak yollara konforlu, sabit fiyatlı yolculuk. Hemen arayın.",
                 "Ekonomik, lüks ve Vito araç seçeneği. Arayın, en yakın aracımız yola çıksın.",
                 "Şehirlerarası yolculukta sivil, temiz araç ve deneyimli şoför. Gece gündüz hizmet."]
for t in ANA_BASLIK + UZAK_BASLIK:
    assert uz(t) <= 30, t
for t in ANA_ACIKLAMA + UZAK_ACIKLAMA:
    assert uz(t) <= 90, t

veri = {
    "surum": datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3))).strftime("%d.%m.%Y %H:%M"),
    "kampanya": "TekTaksi34 Korsan Taksi", "telefon": "05542048253", "site": "https://tektaksi34.com.tr/",
    "butce": 450, "tavan": 40,
    "siteBaglanti": [["Fiyatı Hemen Gör", "Güzergâhını yaz, ücret çıksın", "Sabit fiyat, sürpriz yok", "https://tektaksi34.com.tr/?b=fiyat#cagir"],
                     ["Hizmet Bölgeleri", "İstanbul'un 39 ilçesi", "Her mahalleden 7/24 alım", "https://tektaksi34.com.tr/hizmet-bolgeleri/"],
                     ["Araçlarımız", "Binek, üst segment, Vito", "Sivil, temiz araçlar", "https://tektaksi34.com.tr/?b=arac#araclar"],
                     ["Havalimanı Fiyatları", "IST ve SAW karşılama", "Uçuş takibi, 7/24", "https://tektaksi34.com.tr/?b=havalimani#fiyatlar"],
                     ["WhatsApp'tan Çağır", "Tek tıkla mesaj atın", "Dakikalar içinde dönüş", "https://tektaksi34.com.tr/?b=whatsapp#cagir"]],
    "yogun": -15, "diger": 0,
    # reklam sadece bu saatlerde açık: [başlangıç, bitiş, teklif %]; 05-20 arası kapalı
    # -89.9: Google en düşük -%90 kabul ediyor; tam -90 yuvarlamada sınırın altına düşüyor
    # Google en fazla günde 6 saat dilimi kabul ediyor. Reklam 24 saat açık; 05-21 en düşükte.
    "saat": [[0, 2, 50], [2, 5, 120], [5, 21, -89.9], [21, 22, -70], [22, 23, -30], [23, 24, 0]],
    "saatYazi": "00-02 +%50 | 02-05 +%120 | 05-21 -%90 | 21-22 -%70 | 22-23 -%30 | 23-24 normal (reklam 24 saat açık)",
    # Reklamdaki "Ara" butonu sadece bu saatlerde çıkar; diğer saatlerde müşteri WhatsApp'a gider
    "aramaSaat": [[0, 5], [20, 24]],
    "notlar": ["7/24 Hizmet", "Sabit Fiyat", "Sivil ve Temiz Araç", "Havalimanı Transferi"],
    "uzakGrup": "Uzak Yerler", "uzakKat": 1.5,
    "anaBaslik": ANA_BASLIK, "anaAciklama": ANA_ACIKLAMA, "anaYol": ["korsan-taksi", "istanbul"],
    "uzakBaslik": UZAK_BASLIK, "uzakAciklama": UZAK_ACIKLAMA, "uzakYol": ["uzak-yol", "korsan-taksi"],
    "ana": ana, "uzak": uzak, "koru": KORU, "negatif": negatif,
}
CIKTI.parent.mkdir(parents=True, exist_ok=True)
CIKTI.write_text(json.dumps(veri, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"ana {len(ana)} | uzak {len(uzak)} | koru {len(KORU)} | negatif {len(negatif)} | atılan negatif {len(atilan)}: {', '.join(atilan)}")
