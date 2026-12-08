# -*- coding: utf-8 -*-
"""İlçe sayfalarına ek: her ilçenin bütün mahalleleri (PTT listesi) ve şehir dışı yer sayfaları.
mahalleler.json bu dosyanın yanındadır (il kodu -> ilçe -> mahalleler)."""
import json, os

_M = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "mahalleler.json"), encoding="utf-8"))

def tum_mahalle(ilce, il="34"):
    """İstanbul ilçesinin bütün mahalleleri (alfabetik)."""
    return list(_M.get(il, {}).get(ilce, []))

# Şehir dışı sayfalar. kaynak: mahallelerin alındığı (il kodu, ilçe) listesi.
# ilceler: il sayfalarında ayrıca gösterilen ilçe adları. kok: reklam kelimelerinde aranan kök(ler).
# tt: tektaksi34'te de açılsın mı (tektaksi34 Bursa, Yalova, Düzce'ye hizmet vermiyor).
DIS = [
    dict(ad="Gebze", il="Kocaeli", kaynak=[("41", "Gebze")], kok=["gebze"], tt=True,
         lm=["Gebze Center AVM", "Gebze Organize Sanayi", "Gebze Marmaray istasyonu"], one=["Osman Yılmaz", "Hacıhalil", "Mustafapaşa", "Beylikbağı", "Güzeller"]),
    dict(ad="İzmit", il="Kocaeli", kaynak=[("41", "İzmit")], kok=["izmit", "kocaeli"], tt=True,
         lm=["İzmit Otogarı", "Symbol AVM", "Kocaeli Üniversitesi Umuttepe"], one=["Yahyakaptan", "Kuruçeşme", "Ömerağa", "Tavşantepe", "Yenişehir"]),
    dict(ad="Kartepe", il="Kocaeli", kaynak=[("41", "Kartepe")], kok=["kartepe"], tt=True,
         lm=["Kartepe Kayak Merkezi", "Maşukiye", "Köseköy"], one=["Maşukiye", "Uzuntarla", "Köseköy", "Arslanbey", "Ataevler"]),
    dict(ad="Sapanca", il="Sakarya", kaynak=[("54", "Sapanca")], kok=["sapanca"], tt=True,
         lm=["Sapanca Gölü kıyısı", "Kırkpınar", "Sapanca otelleri"], one=["Kırkpınar", "Göl", "Rüstempaşa", "Mahmudiye", "Kurtköy"]),
    dict(ad="Sakarya", il="Sakarya", baslik="Sakarya (Adapazarı)", kaynak=[("54", "Adapazarı"), ("54", "Serdivan"), ("54", "Erenler"), ("54", "Arifiye")],
         ilceler=["Adapazarı", "Serdivan", "Erenler", "Arifiye", "Hendek", "Akyazı", "Karasu", "Geyve"], kok=["sakarya", "adapazar"], tt=True,
         lm=["Adapazarı Otogarı", "Serdivan AVM'leri", "Sakarya Üniversitesi"], one=["Tığcılar", "Semerciler", "Cumhuriyet", "Karaman", "Yağcılar"]),
    dict(ad="Çorlu", il="Tekirdağ", kaynak=[("59", "Çorlu")], kok=["corlu"], tt=True,
         lm=["Tekirdağ Çorlu Havalimanı", "Çorlu Organize Sanayi", "Orion AVM"], one=["Hıdırağa", "Cemaliye", "Reşadiye", "Silahtarağa", "Muhittin"]),
    dict(ad="Çerkezköy", il="Tekirdağ", kaynak=[("59", "Çerkezköy")], kok=["cerkezkoy"], tt=True,
         lm=["Çerkezköy Organize Sanayi", "Çerkezköy tren istasyonu", "Çerkezköy merkez"], one=["Gazi Mustafa Kemalpaşa", "Fatih", "İstasyon", "Kızılpınar", "Veliköy"]),
    dict(ad="Kapaklı", il="Tekirdağ", kaynak=[("59", "Kapaklı")], kok=["kapakli"], tt=True,
         lm=["Kapaklı merkez", "Karaağaç", "Çerkezköy OSB yolu"], one=["İnönü", "Atatürk", "Cumhuriyet", "Karaağaç", "Pınarça"]),
    dict(ad="Saray", il="Tekirdağ", kaynak=[("59", "Saray")], kok=["saray"], tt=True,
         lm=["Saray merkez", "Saray otogarı", "Saray sanayi"], one=["Cumhuriyet", "Bahçeköy", "Büyükyoncalı", "Ayvacık", "Güngörmez"]),
    dict(ad="Tekirdağ", il="Tekirdağ", kaynak=[("59", "Süleymanpaşa")], ilceler=["Süleymanpaşa", "Çorlu", "Çerkezköy", "Kapaklı", "Ergene", "Marmaraereğlisi", "Saray", "Şarköy", "Malkara"],
         kok=["tekirdag", "suleymanpasa"], tt=True,
         lm=["Tekirdağ sahili", "Tekirdağ Otogarı", "Namık Kemal Üniversitesi"], one=["Hürriyet", "Ertuğrul", "Çiftlikönü", "Aydoğdu", "Yavuz"]),
    dict(ad="Bursa", il="Bursa", kaynak=[("16", "Osmangazi"), ("16", "Nilüfer"), ("16", "Yıldırım")],
         ilceler=["Osmangazi", "Nilüfer", "Yıldırım", "Mudanya", "Gemlik", "İnegöl", "Gürsu", "Kestel", "Karacabey"], kok=["bursa"], tt=False,
         lm=["Bursa Terminali", "Bursa Yenişehir Havalimanı", "Nilüfer"], one=["Altınşehir", "Görükle", "Beşevler", "Setbaşı", "Çekirge"]),
    dict(ad="Yalova", il="Yalova", kaynak=[("77", "Merkez"), ("77", "Çınarcık"), ("77", "Termal")], ilceler=["Merkez", "Çınarcık", "Termal", "Çiftlikköy", "Altınova", "Armutlu"],
         kok=["yalova"], tt=False, lm=["Yalova İskelesi", "Termal", "Çınarcık sahili"], one=["Bahçelievler", "Kadıköy", "Gaziosmanpaşa", "Rüstempaşa", "Süleyman Bey"]),
    dict(ad="Düzce", il="Düzce", kaynak=[("81", "Merkez"), ("81", "Akçakoca")], ilceler=["Merkez", "Akçakoca", "Kaynaşlı", "Gölyaka", "Cumayeri", "Gümüşova", "Çilimli", "Yığılca"],
         kok=["duzce"], tt=False, lm=["Düzce Otogarı", "Akçakoca sahili", "Düzce Üniversitesi"], one=["Cedidiye", "Kültür", "Cumhuriyet", "Camikebir", "Azmimilli"]),
]

def dis_mahalle(d):
    out = []
    for il, ilce in d["kaynak"]:
        for x in _M.get(il, {}).get(ilce, []):
            if x not in out: out.append(x)
    return out

def dis_one(d):
    """Giriş cümlesinde kullanılacak 5 mahalle: listede gerçekten olanlar, yoksa ilk beş."""
    tum = dis_mahalle(d)
    iyi = [x for x in d["one"] if x in tum]
    for x in tum:
        if len(iyi) >= 5: break
        if x not in iyi: iyi.append(x)
    return iyi[:5]

def dis_baslik(d):
    return d.get("baslik", d["ad"])
