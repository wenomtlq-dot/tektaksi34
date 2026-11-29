# -*- coding: utf-8 -*-
"""İlçe sayfaları için ortak veri: 39 ilçe, mahalleler, bilinen yerler, Türkçe ekler, fiyat listesi okuma."""
import re

# (ilçe, yaka E=Avrupa A=Anadolu, mahalleler)
D = [
("Adalar","A",["Büyükada","Heybeliada","Burgazada","Kınalıada"]),
("Arnavutköy","E",["Hadımköy","Taşoluk","Bolluca","Haraççı","Durusu"]),
("Ataşehir","A",["Atatürk","Kayışdağı","İçerenköy","Küçükbakkalköy","Barbaros"]),
("Avcılar","E",["Ambarlı","Firuzköy","Denizköşkler","Gümüşpala","Cihangir"]),
("Bağcılar","E",["Güneşli","Mahmutbey","Kirazlı","Yenimahalle","Demirkapı"]),
("Bahçelievler","E",["Şirinevler","Yenibosna","Kocasinan","Siyavuşpaşa","Soğanlı"]),
("Bakırköy","E",["Ataköy","Yeşilköy","Florya","Yeşilyurt","Kartaltepe"]),
("Başakşehir","E",["Bahçeşehir","Kayaşehir","Altınşehir","Ziya Gökalp","Şahintepe"]),
("Bayrampaşa","E",["Yıldırım","Kartaltepe","Altıntepsi","Muratpaşa","Kocatepe"]),
("Beşiktaş","E",["Levent","Etiler","Ortaköy","Bebek","Ulus","Arnavutköy"]),
("Beykoz","A",["Kavacık","Paşabahçe","Anadoluhisarı","Çubuklu","Riva"]),
("Beylikdüzü","E",["Adnan Kahveci","Yakuplu","Gürpınar","Kavaklı","Cumhuriyet"]),
("Beyoğlu","E",["Taksim","Cihangir","Galata","Karaköy","Kasımpaşa"]),
("Büyükçekmece","E",["Mimaroba","Sinanoba","Kumburgaz","Celaliye","Tepecik"]),
("Çatalca","E",["Ferhatpaşa","Kaleiçi","Binkılıç","Karacaköy","Çiftlikköy"]),
("Çekmeköy","A",["Taşdelen","Alemdağ","Ömerli","Mimar Sinan","Merkez"]),
("Esenler","E",["Menderes","Oruçreis","Davutpaşa","Fevzi Çakmak","Tuna"]),
("Esenyurt","E",["Cumhuriyet","Mehterçeşme","Saadetdere","Kıraç","Fatih"]),
("Eyüpsultan","E",["Alibeyköy","Göktürk","Kemerburgaz","Rami","İslambey"]),
("Fatih","E",["Aksaray","Sultanahmet","Eminönü","Balat","Çapa"]),
("Gaziosmanpaşa","E",["Küçükköy","Karayolları","Yıldıztabya","Bağlarbaşı","Karadeniz"]),
("Güngören","E",["Merter","Tozkoparan","Haznedar","Gençosman","Sanayi"]),
("Kadıköy","A",["Moda","Fenerbahçe","Göztepe","Bostancı","Suadiye","Kozyatağı"]),
("Kağıthane","E",["Seyrantepe","Çağlayan","Gültepe","Hamidiye","Merkez"]),
("Kartal","A",["Yakacık","Soğanlık","Atalar","Kordonboyu","Uğur Mumcu"]),
("Küçükçekmece","E",["Sefaköy","Halkalı","Atakent","Cennet","İnönü"]),
("Maltepe","A",["Bağlarbaşı","İdealtepe","Küçükyalı","Altayçeşme","Zümrütevler","Cevizli"]),
("Pendik","A",["Kurtköy","Kaynarca","Yenişehir","Güzelyalı","Esenyalı"]),
("Sancaktepe","A",["Samandıra","Sarıgazi","Yenidoğan","Osmangazi","Abdurrahmangazi"]),
("Sarıyer","E",["Maslak","İstinye","Tarabya","Emirgan","Zekeriyaköy"]),
("Silivri","E",["Selimpaşa","Değirmenköy","Gümüşyaka","Alibey","Piri Mehmet Paşa"]),
("Sultanbeyli","A",["Mehmet Akif","Hasanpaşa","Battalgazi","Orhangazi","Necip Fazıl"]),
("Sultangazi","E",["Cebeci","Habibler","Esentepe","Uğur Mumcu","Gazi"]),
("Şile","A",["Ağva","Kumbaba","Balibey","Hacıllı","Doğancılı"]),
("Şişli","E",["Mecidiyeköy","Nişantaşı","Osmanbey","Bomonti","Fulya","Kurtuluş"]),
("Tuzla","A",["Aydınlı","İçmeler","Orhanlı","Postane","Şifa"]),
("Ümraniye","A",["Çakmak","Yukarı Dudullu","Atakent","Esenkent","Tantavi"]),
("Üsküdar","A",["Altunizade","Acıbadem","Çengelköy","Kuzguncuk","Beylerbeyi"]),
("Zeytinburnu","E",["Merkezefendi","Seyitnizam","Kazlıçeşme","Telsiz","Beştelsiz"]),
]
assert len(D) == 39

# Her ilçede bilinen, insanların "buradan al" dediği yerler
L = {
"Adalar":["Büyükada İskelesi","Bostancı İskelesi","Kabataş İskelesi"],
"Arnavutköy":["İstanbul Havalimanı","Hadımköy sanayi bölgesi","Taşoluk"],
"Ataşehir":["İstanbul Finans Merkezi","Ataşehir Bulvarı","Kayışdağı"],
"Avcılar":["Avcılar sahili","İstanbul Üniversitesi Avcılar Kampüsü","E-5 metrobüs durakları"],
"Bağcılar":["Mahmutbey metro","Güneşli iş merkezleri","Kirazlı metro"],
"Bahçelievler":["Şirinevler meydanı","Yenibosna metro","Bahçelievler metrobüs"],
"Bakırköy":["Ataköy Marina","Bakırköy meydanı","Florya sahili"],
"Başakşehir":["Başakşehir Şehir Hastanesi","Bahçeşehir Gölet","Mall of İstanbul"],
"Bayrampaşa":["Forum İstanbul","Bayrampaşa metro","Kocatepe"],
"Beşiktaş":["Levent iş merkezleri","Ortaköy Meydanı","Bebek sahili"],
"Beykoz":["Kavacık","Anadoluhisarı","Riva"],
"Beylikdüzü":["Beylikdüzü metrobüs son durak","Marmara Park","sahil siteleri"],
"Beyoğlu":["Taksim Meydanı","Galata Kulesi","Karaköy"],
"Büyükçekmece":["Mimaroba sahili","Kumburgaz yazlıkları","Büyükçekmece Gölü"],
"Çatalca":["Çatalca merkez","Ferhatpaşa","Binkılıç"],
"Çekmeköy":["Taşdelen","Ömerli","Alemdağ"],
"Esenler":["Büyük İstanbul Otogarı","Davutpaşa","Esenler metro"],
"Esenyurt":["Esenyurt Meydanı","Mehterçeşme","Kıraç"],
"Eyüpsultan":["Eyüp Sultan Camii","Göktürk","Alibeyköy cep otogarı"],
"Fatih":["Sultanahmet","Eminönü","Çapa hastaneleri"],
"Gaziosmanpaşa":["Gaziosmanpaşa Meydanı","Karayolları","Küçükköy"],
"Güngören":["Merter","Güngören metro","Tozkoparan"],
"Kadıköy":["Kadıköy İskelesi","Bağdat Caddesi","Moda sahili"],
"Kağıthane":["Çağlayan Adliyesi","Seyrantepe","Vadi İstanbul"],
"Kartal":["Kartal sahili","Yakacık","Kartal metro"],
"Küçükçekmece":["Halkalı Marmaray","Sefaköy","Küçükçekmece Gölü"],
"Maltepe":["Maltepe sahili","Cevizli","Küçükyalı"],
"Pendik":["Sabiha Gökçen Havalimanı","Pendik Marina","Kurtköy"],
"Sancaktepe":["Samandıra","Sarıgazi","Sancaktepe merkez"],
"Sarıyer":["Maslak","İstinye Park","Tarabya"],
"Silivri":["Silivri merkez","Selimpaşa","Gümüşyaka"],
"Sultanbeyli":["Sultanbeyli merkez","Hasanpaşa","Battalgazi"],
"Sultangazi":["Cebeci","Habibler","Gazi"],
"Şile":["Şile Feneri","Ağva","Şile sahili"],
"Şişli":["Mecidiyeköy","Nişantaşı","Cevahir"],
"Tuzla":["Tuzla tersaneleri","İçmeler","Aydınlı"],
"Ümraniye":["Dudullu","Çakmak","Ümraniye iş merkezleri"],
"Üsküdar":["Üsküdar İskelesi","Altunizade","Acıbadem"],
"Zeytinburnu":["Kazlıçeşme Marmaray","Olivium","Merkezefendi"],
}
assert set(L) == {x[0] for x in D}

YAKA_AD = {"E": "Avrupa Yakası", "A": "Anadolu Yakası"}
IST, SAW = "İstanbul Havalimanı", "Sabiha Gökçen"

# ---------- Türkçe ekler ----------
ON, ARKA, SERT = "eiöü", "aıou", "çfhkpsşt"
# "-u/-ı" iyelik ekiyle biten adlar araya "n" alır: Beyoğlu'nda, Havalimanı'na
N_ALAN = {"Beyoğlu", "Zeytinburnu", "İstanbul Havalimanı", "Esenler Otogarı", "Kozyatağı", "Kayışdağı", "Anadoluhisarı", "Eminönü", "Bostancı İskelesi"}

def _son_unlu(ad):
    s = ad.replace("İ", "i").replace("I", "ı").lower()
    return [c for c in s if c in ON + ARKA][-1], s

def de(ad):
    """Kadıköy'de, Ataşehir'de, Beyoğlu'nda"""
    v, s = _son_unlu(ad)
    u = "e" if v in ON else "a"
    if ad in N_ALAN: return "'n" + "d" + u
    return "'" + ("t" if s[-1] in SERT else "d") + u

def den(ad):
    return de(ad) + "n"

def nin(ad):
    """Kadıköy'ün, Fatih'in, Maltepe'nin, Beyoğlu'nun"""
    v, s = _son_unlu(ad)
    h = {"a": "ı", "ı": "ı", "o": "u", "u": "u", "e": "i", "i": "i", "ö": "ü", "ü": "ü"}[v]
    return ("'n" if s[-1] in ON + ARKA else "'") + h + "n"

def e(ad):
    """Kadıköy'e, Taksim'e, Maltepe'ye, Havalimanı'na"""
    v, s = _son_unlu(ad)
    u = "e" if v in ON else "a"
    if ad in N_ALAN: return "'n" + u
    if s[-1] in ON + ARKA: return "'y" + u
    return "'" + u

TR = str.maketrans("çğıöşüâ", "cgiosua")
def slug(ad):
    return ad.replace("İ", "i").replace("I", "ı").lower().translate(TR).replace(" ", "-") + "-korsan-taksi"

def tl(p):
    return f"{p:,}".replace(",", ".") + " TL"

def gorunen(y):
    return y + " (IST)" if y == IST else y + " (SAW)" if y == SAW else y

# ---------- Fiyat listesi ----------
def fiyat_oku(metin):
    """İlçe-ilçe ve semt fiyatları + saat farkı. 'TEK İLANDAN' bölümü kullanılmaz (sitedeki gibi)."""
    P, SAAT, bolum = {}, [], ""
    for satir in metin.splitlines():
        satir = satir.strip()
        m = re.match(r"=+\s*(.*?)\s*=+$", satir)
        if m:
            bolum = m.group(1)
            if "TEK İLANDAN" in bolum: break
            continue
        if bolum.startswith("SAAT FARKI"):
            m = re.match(r"hafta (içi|sonu) (\d+)-(\d+) ([+-]?\d+)", satir)
            if m: SAAT.append({"hs": m.group(1) == "sonu", "a": int(m.group(2)), "b": int(m.group(3)), "y": int(m.group(4))})
            continue
        if not (bolum.startswith("İLÇE - İLÇE") or bolum.startswith("SEMT")): continue
        m = re.match(r"^(.+?) - (.+?) (\d+)$", satir)
        if not m: continue
        a, b, p = m.group(1), m.group(2), int(m.group(3))
        P.setdefault((a, b), p); P.setdefault((b, a), p)
    return P, SAAT

# Her ilçe sayfasındaki fiyat tablosuna konacak yerler (sırayla, ilk 8 tanesi)
POPULER = [IST, SAW, "Taksim", "Esenler Otogarı", "Kadıköy", "Beşiktaş", "Şişli", "Fatih", "Üsküdar",
           "Bakırköy", "Ataşehir", "Beylikdüzü", "Sarıyer", "Pendik", "Esenyurt"]
YER_ILCE = {"Taksim": "Beyoğlu", "Esenler Otogarı": "Esenler"}

def hedefler(ad, P, adet=8):
    out = []
    for y in POPULER:
        if y == ad or YER_ILCE.get(y) == ad: continue
        if (ad, y) in P: out.append((y, P[(ad, y)]))
        if len(out) >= adet: break
    return out

def yuvarla(p, carpan=1.0, oran=0.0):
    import math
    return int(math.floor(p * (1 + oran) * carpan / 100.0 + 0.5)) * 100
