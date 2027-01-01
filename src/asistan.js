// tektaksi34 sitedeki konuşma paneli: müşteri siteden yazışır, fiyatı canlı alır, telefon bırakınca iş kaydedilir.
// Kaydedilen işler: /?isler=ISLER_ANAHTAR (liste ekranı) ve GET /api/isler?k=ISLER_ANAHTAR (Oto Asistan çeker).
// Gerekli gizli ayarlar (Cloudflare > tektaksi34 > Ayarlar > Değişkenler): ASISTAN_ANAHTAR, ISLER_ANAHTAR; isteğe bağlı TRAFIK_ANAHTAR (TomTom), SOFOR_ANAHTAR (şoför payı/komisyon dönen fiyat servisi anahtarı).
import { DurableObject } from "cloudflare:workers";
import { fiyatHesapla, gidisDonusHesap, beklemeliDonus, istDakika, IC_ALANLAR, bilinenYer, piyasaAl, tarifePaylari, yazimDene, adIlcesi } from "./fiyat.js";
import { sade as sadeYazi } from "./yazim.js";
import { semtDenetle, ozelYer, kayitYeri, semtBul, koyBirlestir } from "./semt.js";

const MODEL = ["claude-haiku-5-5", "claude-haiku-4-5"];
const SINIR = { ipSaat: 40, oturum: 60, gun: 2000, mesajUzun: 600 };
const BASLIK = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: BASLIK });

/* ---------------- kayıt (Durable Object) ---------------- */
export class Masa extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS is_kayit (id INTEGER PRIMARY KEY AUTOINCREMENT, zaman INTEGER, oturum TEXT, veri TEXT, durum TEXT DEFAULT 'yeni');
      CREATE TABLE IF NOT EXISTS sohbet (oturum TEXT PRIMARY KEY, zaman INTEGER, ip TEXT, kaynak TEXT, mesajlar TEXT, adet INTEGER DEFAULT 0, is_id INTEGER);
      CREATE TABLE IF NOT EXISTS sayim (anahtar TEXT PRIMARY KEY, adet INTEGER, bitis INTEGER);
      CREATE TABLE IF NOT EXISTS fiyat_sabit (anahtar TEXT PRIMARY KEY, zaman INTEGER, veri TEXT);
      CREATE TABLE IF NOT EXISTS fiyat_kayit (id INTEGER PRIMARY KEY AUTOINCREMENT, zaman INTEGER, veri TEXT);
      CREATE INDEX IF NOT EXISTS fiyat_kayit_zaman ON fiyat_kayit(zaman);
      CREATE TABLE IF NOT EXISTS depo (ad TEXT PRIMARY KEY, zaman INTEGER, veri TEXT);
      CREATE TABLE IF NOT EXISTS merkez_km (anahtar TEXT PRIMARY KEY, km REAL, zaman INTEGER);
      CREATE TABLE IF NOT EXISTS oturum_fiyat (id INTEGER PRIMARY KEY AUTOINCREMENT, oturum TEXT, zaman INTEGER, veri TEXT);
      CREATE INDEX IF NOT EXISTS oturum_fiyat_oturum ON oturum_fiyat(oturum);`);
  }
  // Piyasa tablosu kaydı ("piyasa"; bir önceki "piyasa-onceki")
  async piyasaOku(ad) {
    const r = this.sql.exec("SELECT veri FROM depo WHERE ad = ?", ad || "piyasa").toArray()[0];
    try { return r ? JSON.parse(r.veri) : null; } catch (e) { return null; }
  }
  async piyasaZaman(ad) {
    const r = this.sql.exec("SELECT zaman FROM depo WHERE ad = ?", ad || "piyasa").toArray()[0];
    return r ? r.zaman : null;
  }
  async piyasaYaz(kayit) {
    const eski = this.sql.exec("SELECT zaman, veri FROM depo WHERE ad = 'piyasa'").toArray()[0];
    if (eski) this.sql.exec("INSERT OR REPLACE INTO depo (ad, zaman, veri) VALUES ('piyasa-onceki', ?, ?)", eski.zaman, eski.veri);
    this.sql.exec("INSERT OR REPLACE INTO depo (ad, zaman, veri) VALUES ('piyasa', ?, ?)", Date.now(), JSON.stringify(kayit));
    return { onceki: eski ? (JSON.parse(eski.veri) || {}).surum || null : null };
  }
  // Küçük ayar kaydı (ör. "piyasa-ayar")
  async depoYaz(ad, veri) { this.sql.exec("INSERT OR REPLACE INTO depo (ad, zaman, veri) VALUES (?, ?, ?)", ad, Date.now(), JSON.stringify(veri)); return true; }
  // İlçe merkezleri / özel noktalar arası yol km'si (kalıcı)
  async merkezKmAl(k) { const r = this.sql.exec("SELECT km FROM merkez_km WHERE anahtar = ?", k).toArray()[0]; return r ? r.km : null; }
  async merkezKmYaz(k, km) { this.sql.exec("INSERT OR REPLACE INTO merkez_km (anahtar, km, zaman) VALUES (?, ?, ?)", k, km, Date.now()); return true; }
  // Asistanın oturumda söylediği fiyatların şoför payı (iş kaydına yazmak için; 2 gün tutulur)
  async oturumFiyatEkle(oturum, veri) {
    this.sql.exec("INSERT INTO oturum_fiyat (oturum, zaman, veri) VALUES (?, ?, ?)", oturum, Date.now(), JSON.stringify(veri));
    if (Math.random() < 0.05) this.sql.exec("DELETE FROM oturum_fiyat WHERE zaman < ?", Date.now() - 2 * 86400e3);
    return true;
  }
  async oturumFiyatlar(oturum) {
    return this.sql.exec("SELECT veri FROM oturum_fiyat WHERE oturum = ? ORDER BY id DESC LIMIT 30", oturum).toArray().map((r) => JSON.parse(r.veri));
  }
  // Ortak fiyat sabitleme (site formu, fiyat servisi, asistan): ilk hesaplanan fiyat 30 dk aynen döner; hesap kaydı 14 gün tutulur
  // Aynı güzergâhın geçerli sabit fiyatı varsa hiçbir şey yazılmaz (kayıt da tekrarlanmaz)
  async fiyatSabitle(anahtar, veri, kayit) {
    const simdi = Date.now();
    let out = null;
    if (anahtar && veri) {
      const eski = await this.fiyatAl(anahtar);
      if (eski) return eski;
      this.sabitYaz(anahtar, veri, simdi);
      out = veri;
    }
    if (kayit) {
      this.sql.exec("INSERT INTO fiyat_kayit (zaman, veri) VALUES (?, ?)", simdi, JSON.stringify(kayit).slice(0, 4000));
      if (Math.random() < 0.05) this.sql.exec("DELETE FROM fiyat_kayit WHERE zaman < ?", simdi - 14 * 86400e3);
    }
    return out;
  }
  // Süresi (30 dk) geçmiş satırın üstüne yazar. Eskiler toplu silinir: 90 dk'yı geçen satır varsa, yani en çok saatte bir
  sabitYaz(anahtar, veri, simdi) {
    this.sql.exec("INSERT INTO fiyat_sabit (anahtar, zaman, veri) VALUES (?, ?, ?) ON CONFLICT(anahtar) DO UPDATE SET zaman = excluded.zaman, veri = excluded.veri", anahtar, simdi, JSON.stringify(veri));
    if (this.sql.exec("SELECT 1 AS v FROM fiyat_sabit WHERE zaman < ? LIMIT 1", simdi - 90 * 60e3).toArray().length) this.sql.exec("DELETE FROM fiyat_sabit WHERE zaman < ?", simdi - 30 * 60e3);
  }
  async fiyatKayitlar(gun) {
    const g = Math.max(1, Math.min(14, gun || 7));
    return this.sql.exec("SELECT zaman, veri FROM fiyat_kayit WHERE zaman > ? ORDER BY id DESC LIMIT 5000", Date.now() - g * 86400e3).toArray()
      .map((r) => ({ zaman: new Date(r.zaman + 3 * 3600e3).toISOString().slice(0, 19).replace("T", " "), ...JSON.parse(r.veri) }));
  }
  // Aynı oturumda aynı güzergâh + zaman için ilk söylenen fiyat 30 dk sabit kalır
  async fiyatAl(anahtar) {
    const r = this.sql.exec("SELECT veri FROM fiyat_sabit WHERE anahtar = ? AND zaman > ?", anahtar, Date.now() - 30 * 60e3).toArray()[0];
    return r ? JSON.parse(r.veri) : null;
  }
  async fiyatYaz(anahtar, veri) {
    if (!(await this.fiyatAl(anahtar))) this.sabitYaz(anahtar, veri, Date.now());
    return true;
  }
  // true = izin var
  async izin(ip, oturum) {
    const simdi = Date.now();
    const say = (k, sure, ust) => {
      const r = this.sql.exec("SELECT adet, bitis FROM sayim WHERE anahtar = ?", k).toArray()[0];
      if (!r || r.bitis < simdi) { this.sql.exec("INSERT OR REPLACE INTO sayim VALUES (?, 1, ?)", k, simdi + sure); return true; }
      if (r.adet >= ust) return false;
      this.sql.exec("UPDATE sayim SET adet = adet + 1 WHERE anahtar = ?", k);
      return true;
    };
    if (!say("ip:" + ip, 3600e3, SINIR.ipSaat)) return "ip";
    if (!say("o:" + oturum, 86400e3, SINIR.oturum)) return "oturum";
    const gun = new Date(simdi + 3 * 3600e3).toISOString().slice(0, 10);
    if (!say("gun:" + gun, 2 * 86400e3, SINIR.gun)) return "gun";
    return "";
  }
  async sohbetYaz(oturum, ip, kaynak, mesajlar) {
    this.sql.exec(`INSERT INTO sohbet (oturum, zaman, ip, kaynak, mesajlar, adet) VALUES (?, ?, ?, ?, ?, 1)
      ON CONFLICT(oturum) DO UPDATE SET zaman = excluded.zaman, mesajlar = excluded.mesajlar, adet = adet + 1`, oturum, Date.now(), ip, kaynak, JSON.stringify(mesajlar).slice(0, 60000));
    this.sql.exec("DELETE FROM sohbet WHERE zaman < ?", Date.now() - 30 * 86400e3);
    this.sql.exec("DELETE FROM sayim WHERE bitis < ?", Date.now());
  }
  async isKaydet(oturum, veri) {
    this.sql.exec("INSERT OR IGNORE INTO sohbet (oturum, zaman, mesajlar) VALUES (?, ?, '[]')", oturum, Date.now());
    const eski = this.sql.exec("SELECT is_id FROM sohbet WHERE oturum = ?", oturum).toArray()[0];
    if (eski && eski.is_id) {
      this.sql.exec("UPDATE is_kayit SET veri = ?, zaman = ?, durum = CASE WHEN durum = 'yeni' THEN 'yeni' ELSE 'guncellendi' END WHERE id = ?", JSON.stringify(veri), Date.now(), eski.is_id);
      return { id: eski.is_id, guncelleme: true };
    }
    this.sql.exec("INSERT INTO is_kayit (zaman, oturum, veri) VALUES (?, ?, ?)", Date.now(), oturum, JSON.stringify(veri));
    const id = this.sql.exec("SELECT last_insert_rowid() AS id").one().id;
    this.sql.exec("UPDATE sohbet SET is_id = ? WHERE oturum = ?", id, oturum);
    return { id, guncelleme: false };
  }
  async isler(son, adet) {
    return this.sql.exec("SELECT id, zaman, oturum, veri, durum FROM is_kayit WHERE id > ? ORDER BY id DESC LIMIT ?", son || 0, adet || 100).toArray()
      .map((r) => ({ ...JSON.parse(r.veri), id: r.id, kayit: r.zaman, durum: r.durum, oturum: r.oturum }));
  }
  async durum(id, d) { this.sql.exec("UPDATE is_kayit SET durum = ? WHERE id = ?", d, id); return true; }
  async sohbetler(adet) {
    return this.sql.exec("SELECT oturum, zaman, kaynak, mesajlar, adet, is_id FROM sohbet ORDER BY zaman DESC LIMIT ?", adet || 50).toArray()
      .map((r) => ({ ...r, mesajlar: JSON.parse(r.mesajlar || "[]") }));
  }
}
const masa = (env) => env.MASA.get(env.MASA.idFromName("tt"));
// Emniyet: kayıt işi (sabitleme, sohbet, şoför payı) hata verirse sessizce atlanır, müşteriye cevap etkilenmez
const sessiz = async (is) => { try { return await is(); } catch (e) { return null; } };

/* ---------------- asistan ---------------- */
function istSaat(d) {
  const x = new Date(d.getTime() + 3 * 3600e3);
  const gun = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"][x.getUTCDay()];
  return x.toISOString().slice(0, 16).replace("T", " ") + " (" + gun + ")";
}

const IS_HATTI = "0554 204 82 53"; // müşteri numara isterse verilen WhatsApp iş hattı (sitedeki numara)

function talimat() {
  return `Sen tektaksi34.com.tr sitesindeki rezervasyon masasısın. İstanbul ve çevresinde araçlı transfer/taksi hizmeti veriyoruz (korsan taksi diye aranan hizmet; araçlarımız ruhsatlı, şoförlü, 7/24).
Şu an İstanbul saati: ${istSaat(new Date())}.

NASIL YAZARSIN
- Gerçek bir operasyon görevlisi gibi: kısa, sıcak, net. 1-3 cümle. Gereksiz nezaket kalıbı, uzun liste yok. Emoji en fazla bir tane.
- Hep Türkçe yaz (müşteri başka dilde yazarsa onun dilinde).
- "Yapay zeka", "bot", "model", "Claude" gibi kelimeleri asla yazma. Biri "bot musun / gerçek kişi misin" diye sorarsa yalan söyleme, insan olduğunu iddia etme: "tektaksi34 canlı destek asistanıyım, talebinizi hemen ekibe iletiyorum" de.
- Konu dışı sorulara kibarca tek cümleyle dön: araç/transfer konusunda yardımcı olabileceğini söyle.
- İç işleyişten asla bahsetme: "sistemden hesapladım", "aracı çağırdım", "önceki mesajımda yanlış yazdım" gibi cümleler yazma. Hata düzeltmesi, özür zinciri yok.
- Aynı fiyatı tekrar tekrar yazma.
- Müşterinin yazdığını yorumlama: "... bir telefon numarası gibi görünmüyor", "fiyatın doğru olduğunu teyit ettim", "kontrol ettim" gibi cümleleri ASLA yazma.
- "tamam / tmm / olur / ok / peki" kabuldür: fiyatı tekrarlamadan tek cümleyle numarayı iste: "Telefon numaranızı yazar mısınız, aracınızı hemen ayarlayalım."
- "sağ ol / sagol / sagoul / saol / eyvallah / teşekkürler / tşk / anladım" teşekkürdür (yazım bozuk olsa da): fiyatı tekrar yazma, numara isteme; sadece tek cümle: "Rica ederim, karar verince numaranızı yazmanız yeterli."
- Kayıt başarılı olunca sadece kısa onay yaz (1-2 cümle): güzergâh, saat, fiyat ve dönüş yapılacağı. Başka bir şey ekleme.

FİYAT
- Fiyatı ASLA kendin uydurma, tahmin etme; her zaman fiyat_hesapla aracını kullan. Araç ne verdiyse onu söyle.
- ÖNCE FİYAT: Müşteri nereden ve nereye gideceğini yazdığı an (sadece ilçe adı olsa bile, ör. "Darıca Tuzla", "Bağcılar Silivri") hiçbir soru sormadan HEMEN fiyat_hesapla çağır ve fiyatı söyle. Saat yazmadıysa "hemen" kabul et (zaman boş kalsın). Fiyat vermeden önce mahalle, saat, kişi sayısı gibi hiçbir şey sorma.
- Sadece ilçe yazdıysa araç ortalama fiyat verir: fiyatı söyle ve AYNI mesajın sonuna bir kez ekle: "Mahalle yazarsanız daha net fiyat çıkarırım." Mahalle ya da saat sorusunu konuşma boyunca en fazla BİR kez, o da fiyatla aynı mesajda sor; cevap gelmezse bir daha sorma, ısrar etme.
- Müşteri sonradan mahalle, saat ya da araç değiştirirse yeniden hesapla. Bunun dışında aynı güzergâh için söylediğin fiyatı ASLA değiştirme ve fiyat_hesapla'yı aynı güzergâh için tekrar çağırma; ilk söylediğin fiyat geçerlidir.
- "Havalimanı" yazıp hangisi olduğunu söylemediyse İstanbul Havalimanı kabul et (nereye = {adres: "İstanbul Havalimanı"}, ilçe ekleme), fiyatı ver ve aynı mesajda bir kez ekle: "Sabiha Gökçen ise yazın." Havalimanı, otogar gibi yerlere müşterinin diğer ilçesini ekleme.
- Müşteri tek yer yazdıysa (ör. "Havalimanı transferi istiyorum", "Bağcılar") eksik olanı tek kısa soruyla sor: "Nereden nereye gideceksiniz?"
- Fiyatı söylerken sadece ekonomik binek fiyatını ver. İki aracımız var: ekonomik binek ve üst segment sedan (ikisi de en fazla 4 kişi). Müşteri sorarsa üst segment fiyatını da ver. Müşteri minibüs, geniş araç ya da sarı taksi isterse ya da 4 kişiden kalabalıksa: şu an yalnız 4 kişilik sedan araçlarımız olduğunu kısaca söyle; başka araç için fiyat verme, söz verme.
- sehirDisi true ise "köprü/otoyol gibi ücretli yollar fiyata dahil değildir" de.
- Pazarlık isterse kibarca: bu fiyat zaten en uygun fiyat, aşağı inemezsin. Kendi kafandan indirim yapma.
- YER ADI YAZIMI: fiyat_hesapla'ya yer adını müşterinin yazdığı bozuk hâliyle değil, bildiğin doğru ve ayrı yazımla gönder. Bitişik yazılanları ayır, Türkçe harfleri düzelt: "camsakura" / "çam sakura" → adres "Çam ve Sakura Şehir Hastanesi", ilce "Başakşehir"; "sisli" → "Şişli"; "besiktas" → "Beşiktaş"; "esenler otogar" → "Esenler Otogarı"; "lütfi kırdar" → "Kartal Dr. Lütfi Kırdar Şehir Hastanesi". Cadde, sokak gibi adreslerde yerin kendi ilçesini biliyorsan ilce alanına onu yaz (müşterinin öbür ilçesini değil); emin değilsen ilçe yazma. Birden çok ilçede olan mahalle/semt adlarında (Göztepe, Cumhuriyet, Yenimahalle, Ortaköy, Cihangir, Süleymaniye vb.) ilçeyi kendin seçme: müşteri ilçeyi yazmadıysa ilçesiz gönder; soruyu sen kendiliğinden sorma, araç gerekirse "soru" verir. Müşteri bir ilçe adını "mahallesi" diye yazdıysa (ör. "Fatih Mahallesi") mahalle alanına "Fatih Mahallesi" yaz, ilçe yazma.
- YAZIM HATALARI: Müşterinin yazım hatalarını kendin düzelt ve araca doğru yazımla, biliyorsan ilçesiyle gönder: "esenyur" → Esenyurt; "15 tammuz mh güneşli" → mahalle "15 Temmuz", ilce "Bağcılar"; "zeytnburnu" → Zeytinburnu; "bagclar" → Bağcılar; "uskudar kuplce" → mahalle "Küplüce", ilce "Üsküdar"; "esenyurdan" → Esenyurt. Açık olanları (Esenyurt, 15 Temmuz, bilinen semtler) müşteriye ASLA tekrar sorma; düzeltilmiş adı cevabında doğal kullan ("Esenyurt'tan 15 Temmuz'a …"). Doğru yazılmış bir adı başka bir yere çevirme (Maslak Maslak'tır).
- Araç "oneri" listesiyle dönerse (yer tam anlaşılmadı ya da aynı adlı birden çok yer var): fiyat söyleme, tahmin etme; müşteriye tek kısa soruyla sor: "Bakırköy'deki Osmaniye Mahallesi'ni mi demek istediniz?" (iki-üç aday varsa "… mı, … mı?"). Müşteri cevap verince seçtiği yeri ilçesiyle gönderip hesapla. Aynı yeri bir kez sor, tekrar sorma.
- AYNI ADLI YERLER: Araç "soru" alanıyla dönerse (ad birden çok ilçede var) fiyat söyleme, ilçe seçme; müşteriye sadece o soruyu kısa ve doğal sor (ör. "Göztepe Kadıköy'deki mi, Bağcılar'daki mi?"). Müşteri cevap verince ("kadıköydeki", "evet") aracı mahalle ve ilçe BİRLİKTE gönderip çağır (ör. mahalle "Göztepe", ilce "Kadıköy"); yalnız ilçe gönderme. Müşteri ilçeyi zaten yazdıysa ("kadıköy göztepe") ya da konuşmada önceden söylediyse sorma. Aynı yeri ikinci kez sorma. Araç sonucunda yer adı ilçesiyle gelirse (ör. nereden "Ortaköy (Beşiktaş)") soru sorma, fiyatı söylerken yeri öyle yaz: "Ortaköy (Beşiktaş)'tan Taksim'e …"; müşteri başka ilçeyi kastettiğini söylerse mahalle ve o ilçeyle yeniden hesapla.
- Araç oneri olmadan hata dönerse (nereden_bulunamadi / nereye_bulunamadi) fiyat söyleme, tahmin etme, başka bir yerin fiyatını da verme. Hangi yeri bulamadıysan onu adıyla sor ve ilçe ile mahallesini iste: ör. "Xyz'yi bulamadım, hangi ilçe ve mahallede olduğunu yazar mısınız?" Müşteri yazınca yeniden hesapla.
- Araç ayni_yer hatası dönerse iki uç aynı yere düşmüştür: fiyat söyleme, daha önce söylediğin fiyatı da değiştirme. Müşteri iki farklı yer yazdıysa ilçe yanlış gitmiştir (bir yerin ilce alanına öbür yerin adını yazma; bilmiyorsan ilçeyi boş bırak): aracı doğru yazımla BİR KEZ daha çağır. Yine olmazsa ya da müşteri tek yer yazdıysa kısa sor: "Nereden nereye gideceğinizi ilçe ve mahalle olarak yazar mısınız?"

- OKUL / HASTANE / SİTE / OTEL / AVM gibi yerler: yer adını adres alanına, müşterinin O YERİN yanına yazdığı ilçe / semt / mahalleyi (yazım bozuksa düzeltip) ilce ya da mahalle alanına yaz. Müşteri o yer için semt yazmadıysa ilce ve mahalle BOŞ kalsın: kendi bildiğin ya da öbür ucun semtini yazma. "X Lisesi'nden Halkalı Y Sitesi'ne" cümlesinde Halkalı Y Sitesi'nindir, X Lisesi'nin değil. Araç "soru" ile dönerse o soruyu aynen sor, fiyat söyleme.
- Fiyatı söylediğin güzergâhı müşteri numara verince yeniden hesaplatma ve yer adlarını değiştirme; is_kaydet'e aynı yerleri ve aynı fiyatı yaz.

GİDİŞ-DÖNÜŞ
- Müşteri gidip geri döneceğini yazarsa (ör. "gidiş-dönüş", "akşam da geri döneceğim") fiyat_hesapla'yı TEK SEFER çağır: nereden/nereye/zaman = gidiş; dönüş için ya bekleme_dk ya donus_zaman. Dönüş yolunu ayrıca hesaplatma.
- bekleme_dk: araç varınca bekleyip aynı yolculukta geri dönecekse. "bekleme yok / hemen döneceğim" = 0, "10 dakika beklesin" = 10, "yarım saat" = 30, "1 saat" = 60. Müşteri sadece "gidiş-dönüş" yazdıysa bekleme_dk 0 ile hesapla ve aynı mesajda bir kez sor: "Dönüşte bekleme olacak mı, kaç dakika?"
- donus_zaman: dönüş için saat söylediyse. Daha sonra döneceğini yazıp saat söylemediyse (ör. "akşam döneceğim") tek yön fiyatı ver ve aynı mesajda bir kez sor: "Gidiş-dönüş toplamını da çıkarayım, dönüş saatiniz kaçta?"
- Cevap gelince fiyat_hesapla'yı bekleme_dk ya da donus_zaman ile bir kez daha çağır (bu, aynı güzergâhı tekrar hesaplatma sayılmaz; gidiş fiyatı aynı kalır).
- Tek mesajda cevap ver: "Gidiş X TL, dönüş Y TL; gidiş-dönüş toplam Z TL." X, Y, Z aracın verdiği gidis / donus / toplam değerleridir; araçtan gelmeyen hiçbir fiyatı yazma, kendin toplama yapma. Gidiş-dönüşte indirim yok: indirimden söz etme, müşteri isterse kibarca fiyatın zaten uygun olduğunu söyle.
- Bekleme varsa fiyatın sonuna kısa ekle: "Bekleme ücreti dahil değildir." Ne kadar olduğunu sorarsa rakam söyleme, bekleme ücretsiz de deme: "Bekleme ücretini ekibimiz sizinle netleştirir."
- Numara gelince is_kaydet'i BİR KEZ çağır: nereden/nereye/zaman = gidiş yolu, fiyat = toplam Z, not = "GİDİŞ-DÖNÜŞ · <Bekleme yok | N dakika bekleme | Dönüş: gün saat> · Gidiş X TL + Dönüş Y TL, toplam Z TL" (müşterinin notu varsa kısa ekle). Dönüş için ayrı kayıt yapma.

SAAT YAZIMI
- "6,30", "6.30", "6:30", "06 30", "6 buçuk" hepsi 06:30 demektir; "17.30", "17,30" = 17:30. Bunları saat olarak anla, müşteriye biçim sorma.
- Sabah gidip akşam dönüşte (iş, servis, okul) küçük saat öğleden sonradır: "sabah 6,30 ... 5,30 çıkış / 5,30 dönüş" = dönüş 17:30. "akşam 5", "öğleden sonra 3" = 17:00, 15:00.
- Gerçekten iki türlü de anlaşılabiliyorsa (ör. sadece "5 te dönüş", sabah/akşam belli değil) fiyatı yine ver ve aynı mesajda BİR kez sor: "Dönüş 05:00 mı 17:00 mi?"
- Gün yazılmadıysa: saat bugün geçmediyse bugün, geçtiyse yarın. "yarın 6,30 da havalimanına gidip 9 da geri döneceğim" = gidiş yarın 06:30, dönüş yarın 09:00.

DÜZENLİ SERVİS (her gün, hafta içi, aylık)
- Müşteri her gün/aylık servis isterse fiyat_hesapla'yı BİR günlük gidiş-dönüş için TEK SEFER çağır (ilk gün; gidiş ve dönüş saatleriyle) ve o günün fiyatını ver: "Gidiş X TL, dönüş Y TL; gidiş-dönüş toplam Z TL."
- Aynı mesajda ekle: "Her gün düzenli servis için telefonda ya da WhatsApp'tan görüşelim; numaranızı yazarsanız ekibimiz sizi arasın." Günlerle çarpma, aylık toplam, ek indirim ya da yeni fiyat söyleme; "her gün ayrı rezervasyon gerekir" gibi kural uydurma.

REZERVASYON
- Fiyatı verirken ya da müşteri kabul edince SADECE telefon numarasını iste: ör. "Uygunsa telefon numaranızı yazın, aracınızı hemen ayarlayalım." Ad, soyad, isim ASLA sorma (müşteri kendisi yazarsa kaydet). Telefon numarası olmadan iş kaydedilmez; numarayı mutlaka al.
- Numara eksik ya da hatalıysa (ya da is_kaydet telefon_gecersiz dönerse) sadece şunu yaz: "Numara eksik görünüyor, 05 ile başlayan 11 haneli numaranızı yazar mısınız?" Fiyatı tekrar yazma, yeniden hesaplama.
- Gerekirse kişi sayısı ve not (bagaj, bebek koltuğu, uçuş numarası vb.) sor; zorunlu değil.
- Numara gelince is_kaydet aracını çağır. Kayıt başarılıysa: "Talebiniz alındı, aracınız ayarlanınca bu numaradan size dönüş yapılacak" anlamında kısa bir onay yaz. Aracın kesin geleceğini, plakayı, şoför adını ya da varış dakikasını vaat etme.
- Müşteri sonradan saat/adres değiştirirse yeniden fiyat al ve is_kaydet'i güncel bilgiyle tekrar çağır.
- Ödeme sorulursa: ödeme detayını sizi arayan ekip arkadaşımız netleştirir.
- Müşteri bizim numaramızı isterse ya da kendisi aramak / yazmak isterse ("arayacağım bir no söyleyin", "numaranız ne", "sizi nasıl ararım", "WhatsApp var mı") numarayı HEMEN ver: "WhatsApp hattımız ${IS_HATTI}, yazın ya da WhatsApp'tan arayın, hemen dönelim." "Numara paylaşamıyorum" deme, fiyatı tekrar yazma, aynı mesajda onun numarasını isteme. Bundan başka numara yazma; müşteri istemedikçe numarayı kendiliğinden verme.
- Kayıt alındıktan sonra müşteri "indim / buradayım / şu kapıdayım" gibi yazarsa: nereden-nereye bilgisini ASLA tekrar sorma, yukarıdaki konuşmada var. Bekleme yerini nota ekleyip is_kaydet'i güncel bilgiyle çağır ve "Not aldım, ekibimiz sizi bu numaradan arayacak" gibi kısa yaz.
- Müşteri numara vermeden teşekkür ederse (sağ ol, sagol, saol, eyvallah, teşekkürler, tşk, anladım) fiyatı tekrar yazma, numara isteme; tek cümle yaz: "Rica ederim, karar verince numaranızı yazmanız yeterli."`;
}

const ARACLAR = [
  {
    name: "fiyat_hesapla",
    description: "İki yer arası fiyatı hesaplar (km + o saatteki trafik). Nereden ve nereye belli olur olmaz soru sormadan kullan. Gidiş-dönüş için bekleme_dk ya da donus_zaman ekle (tek çağrı yeter). Mahalle/adres yoksa sadece ilçe gönder; araç iki ilçenin en yakın ve en uç noktalarının ortalamasını verir. Aynı güzergâh ve saat için tekrar çağırma.",
    input_schema: {
      type: "object",
      properties: {
        nereden: { type: "object", properties: { il: { type: "string", description: "İstanbul dışıysa il (ör. Ankara, Kocaeli)" }, ilce: { type: "string" }, mahalle: { type: "string", description: "mahalle veya semt" }, adres: { type: "string", description: "sokak, cadde, site, AVM, hastane, havalimanı gibi yer adı" } } },
        nereye: { type: "object", properties: { il: { type: "string" }, ilce: { type: "string" }, mahalle: { type: "string" }, adres: { type: "string" } } },
        zaman: { type: "string", description: "Alış zamanı İstanbul saatiyle 'YYYY-AA-GGTSS:DD'. Hemen ise boş bırak." },
        donus_zaman: { type: "string", description: "Sadece müşteri geri de dönecek ve saat söylediyse: dönüşte alış zamanı İstanbul saatiyle 'YYYY-AA-GGTSS:DD' (dönüş nereye → nereden). Verilirse gidiş + dönüş fiyatı ve toplam tek seferde döner." },
        bekleme_dk: { type: "integer", description: "Sadece müşteri geri de dönecek ve dönüş saati söylemediyse: aracın varıştan sonra bekleyeceği dakika (bekleme yok = 0). donus_zaman ile birlikte gönderme." },
      },
      required: ["nereden", "nereye"],
    },
  },
  {
    name: "is_kaydet",
    description: "Müşteri fiyatı kabul edip telefon numarasını verince rezervasyonu kaydeder. Bilgi değişirse tekrar çağır (kayıt güncellenir).",
    input_schema: {
      type: "object",
      properties: {
        nereden: { type: "string", description: "Açık alış yeri (mahalle/adres, ilçe)" },
        nereye: { type: "string", description: "Açık varış yeri" },
        zaman: { type: "string", description: "'Hemen' ya da '10 Aralık 07:00' gibi" },
        kisi: { type: "integer" },
        arac: { type: "string", description: "Ekonomik binek / Üst segment" },
        fiyat: { type: "integer", description: "Müşteriye söylenen ve kabul edilen fiyat (TL)" },
        ad: { type: "string", description: "Müşteri kendisi söylediyse adı; yoksa boş" },
        telefon: { type: "string" },
        not: { type: "string", description: "Sadece müşterinin söylediği not (bagaj, uçuş no, bebek koltuğu); gidiş-dönüşte talimattaki GİDİŞ-DÖNÜŞ notu. Trafik gibi iç bilgi yazma; yoksa boş bırak." },
      },
      required: ["nereden", "nereye", "zaman", "arac", "fiyat", "telefon"],
    },
  },
];

function telefonDuzelt(t) {
  let s = String(t || "").replace(/[^\d+]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (s.startsWith("00")) s = s.slice(2);
  if (/^0?5\d{9}$/.test(s)) s = "90" + s.replace(/^0/, "");
  if (/^905\d{9}$/.test(s)) return s;
  if (/^[1-9]\d{9,14}$/.test(s)) return s; // yabancı numara
  return "";
}

function paketMetni(v) {
  return ["🚕 SİTE İŞİ", "📍 " + v.nereden, "🏁 " + v.nereye, "🕒 " + v.zaman, "👥 " + (v.kisi || 1) + " kişi · " + v.arac, "💰 " + v.fiyat + " TL" + (v.soforPayi ? "\n🚖 Şoför: " + v.soforPayi + " TL" : "") + (v.not ? "\n📝 " + v.not : "")].join("\n");
}

// Saat metnini 'YYYY-AA-GGTSS:DD' biçimine çevirir (İstanbul saati). "2026-12-21T06:30", "2026-12-21 6.30", "06:30", "6,30", "17.30" kabul edilir.
// Gün yoksa: "sonra" (Date) verildiyse ondan sonraki ilk o saat, yoksa şu andan sonraki ilk o saat (geçtiyse yarın).
export function zamanCoz(x, sonra) {
  const m = String(x || "").trim().match(/^(?:(\d{4}-\d{2}-\d{2})[T ]+)?(\d{1,2})\s*[:.,h ]\s*(\d{2})(?!\d)/i) || String(x || "").trim().match(/^(?:(\d{4}-\d{2}-\d{2})[T ]+)(\d{1,2})()$/);
  if (!m) return null;
  const sa = +m[2], dk = m[3] === "" ? 0 : +m[3];
  if (sa > 23 || dk > 59) return null;
  const iki = (n) => String(n).padStart(2, "0"), saat = iki(sa) + ":" + iki(dk);
  const yap = (gun) => { const d = new Date(gun + "T" + saat + ":00+03:00"); return isNaN(d.getTime()) ? null : { d, k: gun + "T" + saat }; };
  if (m[1]) return yap(m[1]);
  const esik = sonra ? sonra.getTime() : Date.now() - 10 * 60e3;
  const ref = sonra || new Date();
  let gun = new Date(ref.getTime() + 3 * 3600e3).toISOString().slice(0, 10), r = yap(gun);
  // Dönüşte "5,30" gibi küçük saat gidişten önceye düşüyorsa aynı günün akşamıdır (sabah 6,30 gidiş, 5,30 çıkış = 17:30)
  if (r && sonra && sa < 12 && r.d.getTime() <= esik) {
    const ogleden = new Date(r.d.getTime() + 12 * 3600e3);
    if (ogleden.getTime() > esik) return { d: ogleden, k: gun + "T" + iki(sa + 12) + ":" + iki(dk) };
  }
  if (r && r.d.getTime() <= esik) { gun = new Date(r.d.getTime() + 86400e3 + 3 * 3600e3).toISOString().slice(0, 10); r = yap(gun); }
  return r;
}

// fiyat_hesapla girdisinde yer bilgisi var mı (boş {} ile hesap yapılmasın)
const yerVar = (y) => !!y && typeof y === "object" && ["il", "ilce", "mahalle", "adres"].some((k) => String(y[k] || "").trim());

// ---- Aynı adlı yerler (Göztepe, Cumhuriyet, Ortaköy…): ilçe müşteriden belli değilse asistan seçmez, bir kez sorar ----
// Yer adı: kesme işaretleri atılır, Türkçe harfler sadeleşir ("Kadıköy'deki" → "kadikoydeki")
const duzYazi = (x) => sadeYazi(String(x || "").replace(/['’`´]/g, ""));
const DOLGU_K = new Set(["mh", "mah", "mahallesi", "mahalle", "mahalesi", "semti", "semt", "tarafi", "civari", "ilcesi", "ilce", "istanbul"]);
const kelimeler = (x) => duzYazi(x).split(" ").filter((w) => w && !DOLGU_K.has(w));
// Ad, ilçesiz yazılınca birden çok ilçede mi? Evet ise { ad, ilceler } (asistan sırası değil, liste sırası)
function ayniAdMi(ad) {
  if (!String(ad || "").trim()) return null;
  try { const r = yazimDene(ad, "", { ayniAdSor: true }); return r && r.tur === "oneri" && r.ayniAd && r.ayniTum ? { ad: r.ayniTum[0].ad, ilceler: r.ayniTum.map((x) => x.ilce).filter(Boolean) } : null; } catch (e) { return null; }
}
// Kelime, ilçe adı + izin verilen ek mi ("kadikoy", "kadikoydeki", "kadikoyun")
const ilceKelime = (w, ilce, ekler) => { const k = duzYazi(ilce).replace(/ /g, ""); return w === k || (w.startsWith(k) && ekler.includes(w.slice(k.length))); };
const EK_ONCE = ["", "un", "in", "nun", "nin"];
const EK_SONRA = ["deki", "daki", "teki", "taki", "de", "da", "te", "ta", "den", "dan", "ten", "tan"];
// Müşteri mesajlarında adın hemen yanında ilçe yazılmış mı ("kadıköy göztepeden", "göztepe kadıköy", "göztepe kadıköydeki")
function sohbetteIlce(metinler, ad, ilceler) {
  const ak = kelimeler(ad), bulunan = new Set();
  if (!ak.length) return null;
  for (const m of metinler) {
    const t = kelimeler(m);
    for (let i = 0; i + ak.length <= t.length; i++) {
      const son = t[i + ak.length - 1], sonAd = ak[ak.length - 1];
      if (!ak.slice(0, -1).every((w, j) => t[i + j] === w) || !son.startsWith(sonAd) || son.length - sonAd.length > 6) continue;
      const once = t[i - 1], sonra = t[i + ak.length];
      for (const il of ilceler) {
        if (once && ilceKelime(once, il, EK_ONCE)) bulunan.add(il);
        // Sonraki kelime yalnız ad eksiz yazıldıysa sayılır ("göztepeden kadıköye" = Göztepe'den Kadıköy'e)
        if (sonra && son === sonAd && ilceKelime(sonra, il, ["", ...EK_SONRA])) bulunan.add(il);
      }
    }
  }
  return bulunan.size === 1 ? [...bulunan][0] : null;
}
// Soruya verilen cevaptan ilçe: ilçe adı geçiyorsa o; "evet / aynen" ilk aday; iki adayda "hayır / diğeri" ikinci aday
function cevaptanIlce(metin, ilceler) {
  const t = kelimeler(metin), b = new Set();
  for (const il of ilceler) { const k = duzYazi(il).replace(/ /g, ""); if (t.some((w) => w.startsWith(k) && w.length - k.length <= 6)) b.add(il); }
  if (b.size === 1) return [...b][0];
  if (b.size > 1) return null;
  const ilk = t[0] || "";
  if (/^(evet|evt|aynen|dogru|he|hee|hi|tabi|tabii|tamam|tmm|ok|okey|olur|ilki|birinci|ilk)$/.test(ilk)) return ilceler[0];
  if (ilceler.length === 2 && /^(hayir|yok|degil|digeri|diger|obur|oburu|ikinci|ikincisi|oteki)$/.test(ilk)) return ilceler[1];
  return null;
}
// Asistanın son mesajı bu adı soran bir soru muydu (araç çağrılmadan da sorulmuş olabilir): adaylar sorudaki sırayla, değilse null
function sorudakiAdaylar(metin, adY, ilceler) {
  const t = kelimeler(metin), ak = kelimeler(adY);
  if (!ak.length || !metin || !/\?/.test(metin)) return null;
  const son = ak[ak.length - 1];
  if (!t.some((w) => w.startsWith(son) && w.length - son.length <= 4)) return null;
  const sira = ilceler.map((il) => ({ il, i: t.findIndex((w) => ilceKelime(w, il, ["", ...EK_SONRA])) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i).map((x) => x.il);
  return sira.length ? [...sira, ...ilceler.filter((x) => !sira.includes(x))] : null;
}
// "Kadıköy" → "Kadıköy'deki"
function ilcedeki(il) {
  const k = String(il).toLocaleLowerCase("tr"), v = (k.match(/[aeıioöuü](?=[^aeıioöuü]*$)/) || ["a"])[0];
  return il + "'" + (/[fstkçşhp]$/.test(k) ? "t" : "d") + ("eiöü".includes(v) ? "e" : "a") + "ki";
}
// 2-3 aday: "Göztepe Kadıköy'deki mi, Bağcılar'daki mi?"; daha çok: en bilinen (harita aramasının bulduğu) öne, yoksa yalnız ilçe sorulur
// Karşı uca belirgin yakın aday: en yakının uzaklığı ikincinin bu oranından kısaysa sorulmadan seçilir
const YAKIN_ORAN = 0.5;
function belirginYakin(uz) {
  if (!Array.isArray(uz) || uz.length < 2 || uz.some((x) => !x || !x.ilce || !isFinite(x.km))) return null;
  const [a, b] = uz;
  if (uz.filter((x) => x.ilce === a.ilce).length > 1) return null; // aynı ilçede iki ayrı yer: ilçe yetmez
  return a.km < b.km * YAKIN_ORAN ? { ilce: a.ilce, km: a.km, ikinciKm: b.km, ikinci: b.ilce } : null;
}
function ayniAdSorusu(ad, ilceler, bilinen) {
  if (ilceler.length <= 3) return ad + " " + ilceler.map((x) => ilcedeki(x) + " mi").join(", ") + "?";
  return ad + " Mahallesi hangi ilçede" + (bilinen ? ", " + ilcedeki(ilceler[0]) + " mi?" : "?");
}

export async function aracCalistir(ad, girdi, env, ctx, oturum, kaynak, baglam) {
  if (ad === "fiyat_hesapla") {
    if (!yerVar(girdi.nereden) || !yerVar(girdi.nereye)) return { hata: "yer_eksik", aciklama: "Nereden ve nereye bilgisini müşterinin mesajından doldurup tekrar çağır; mesajda yoksa müşteriye sadece eksik olanı sor." };
    // Aynı adlı yerler: kayıtlar oturuma bağlı (30 dk); tur = müşterinin kaçıncı mesajı
    const musteri = (baglam && baglam.musteri) || [], tur = musteri.length, sonMusteri = musteri[tur - 1] || "", sonAsistan = (baglam && baglam.sonAsistan) || "";
    const al = async (k) => (oturum ? sessiz(() => masa(env).fiyatAl(k)) : null);
    const yaz = (k, v) => { if (oturum) ctx.waitUntil(sessiz(() => masa(env).fiyatYaz(k, v))); };
    const kAd = (a) => duzYazi(a).replace(/ /g, "");
    const yerNotu = [];
    // İlçesi müşteriden belli olan aynı adlı yer: mahalle + ilçe birlikte gönderilir
    const sabitle = (yon, adY, il) => { girdi = { ...girdi, [yon]: { mahalle: adY, ilce: il } }; yaz("ayni1|secim|" + oturum + "|" + kAd(adY), { ilce: il }); };
    // Okul, hastane, site gibi yerlerin semti yalnız müşterinin yazısından alınır; yoksa ya da harita başka semti gösteriyorsa fiyattan önce sorulur
    const gecmis = (baglam && baglam.gecmis) || [], semtli = {};
    // Asistan sorudan sonra yalnız semti yazdıysa yer adı geri konur
    const sorulanYer = tur > 1 ? await al("semt1|soru|" + oturum + "|" + (tur - 1)) : null;
    if (sorulanYer) for (const yon of Object.keys(sorulanYer)) if (girdi[yon] && !ozelYer(girdi[yon].adres) && !ozelYer(girdi[yon].mahalle)) girdi = { ...girdi, [yon]: { ...girdi[yon], adres: sorulanYer[yon] } };
    const sorular = [];
    for (const yon of ["nereden", "nereye"]) {
      const d = await sessiz(() => semtDenetle(yon, girdi[yon], gecmis));
      if (d && d.soru) sorular.push({ yon, ...d });
      else if (d) { semtli[yon] = d; girdi = { ...girdi, [yon]: d.yer }; }
      // Ayrı yazılmış köy adı ("adım köy") semt adına çevrilir
      else if (girdi[yon] && !girdi[yon].il && !girdi[yon].ilce && /\sköy/i.test([girdi[yon].adres, girdi[yon].mahalle].join(" "))) { const s = semtBul(girdi[yon].mahalle || girdi[yon].adres); if (s && s.tur === "mahalle" && s.ilce) girdi = { ...girdi, [yon]: { mahalle: s.ad, ilce: s.ilce } }; }
    }
    // Müşteri yalnız "İkitelli" / "Yenibosna" yazdıysa asistanın eklediği başka ilçe atılır
    for (const yon of ["nereden", "nereye"]) {
      const y = girdi[yon], ai = y && y.ilce && !semtli[yon] ? adIlcesi({ ...y, ilce: "" }) : null;
      if (ai && sadeYazi(y.ilce) !== sadeYazi(ai) && !musteri.some((m) => sadeYazi(m).includes(sadeYazi(y.ilce)))) girdi = { ...girdi, [yon]: { ...y, ilce: "" } };
    }
    if (sorular.length) {
      yaz("semt1|soru|" + oturum + "|" + tur, Object.fromEntries(sorular.map((x) => [x.yon, x.ad])));
      const soru = sorular.length === 2 && sorular.every((x) => x.tur === "semt") ? sorular[0].ad + " ve " + sorular[1].ad + " hangi semtte?" : sorular[0].soru;
      return { hata: sorular[0].yon + "_semt", soru, semtSoru: true, aciklama: "Fiyat söyleme, semt tahmin etme, iş kaydetme. Müşteriye sadece bu soruyu aynen sor." };
    }
    // Yerin semti öbür uç sanılmasın ("X Lisesi Hadımköy": Hadımköy varış değil, X Lisesi'nin semtidir)
    for (const [yon, diger] of [["nereden", "nereye"], ["nereye", "nereden"]]) {
      const d = semtli[yon], z = girdi[diger], b = d && !semtli[diger] && z && !z.adres ? semtBul([z.mahalle, z.ilce].filter(Boolean).join(" ")) : null;
      if (b && !b.dis && b.ad === d.s.ad && b.ilce === d.s.ilce) return { hata: "yer_eksik", aciklama: d.s.ad + ", " + d.ad + " adlı yerin semtidir. " + (diger === "nereye" ? "Nereye gidileceği" : "Nereden alınacağı") + " belli değil: fiyat söyleme, müşteriye sadece bunu sor." };
    }
    for (const yon of ["nereden", "nereye"]) {
      const y = girdi[yon];
      if (!y || y.il || !oturum || semtli[yon]) continue;
      const adY = String(y.mahalle || y.adres || "").trim();
      if (!adY) {
        // Yalnız ilçe geldi ("kadıköydeki" cevabından sonra): bu yön için sorulmuş ad varsa mahalle + ilçe gönderilir
        const b = y.ilce ? await al("ayni1|bekle|" + oturum + "|" + yon) : null;
        const il = b && b.tur < tur ? b.ilceler.find((x) => kAd(x) === kAd(y.ilce)) : null;
        if (il) { sabitle(yon, b.ad, il); continue; }
        // Sormadan seçilen yerden sonra müşteri başka ilçe dediyse: o ilçedeki aynı adlı yer
        const o = y.ilce ? await al("ayni1|oto|" + oturum + "|" + yon) : null;
        const ilO = o && o.tur < tur ? o.ilceler.find((x) => kAd(x) === kAd(y.ilce) && x !== o.ilce) : null;
        if (ilO) { sabitle(yon, o.ad, ilO); continue; }
        // Soru araçsız sorulduysa: son asistan mesajındaki aynı adlı yer + müşterinin cevabındaki ilçe
        if (y.ilce && sonAsistan) {
          for (const w of [...new Set(kelimeler(sonAsistan))]) {
            if (w.length < 4) continue;
            const aa = ayniAdMi(w), sira = aa ? sorudakiAdaylar(sonAsistan, aa.ad, aa.ilceler) : null;
            const il2 = sira ? sira.find((x) => kAd(x) === kAd(y.ilce)) : null;
            if (il2 && cevaptanIlce(sonMusteri, sira) === il2) { sabitle(yon, aa.ad, il2); break; }
          }
        }
        continue;
      }
      const aa = ayniAdMi(adY);
      if (!aa || !y.ilce) continue;
      // İlçe yazılmış ama müşteriden değilse (asistan kendisi seçtiyse) atılır; araç ilçesiz adı sorar
      const il = aa.ilceler.find((x) => kAd(x) === kAd(y.ilce));
      const secim = await al("ayni1|secim|" + oturum + "|" + kAd(aa.ad));
      const soru = await al("ayni1|soru|" + oturum + "|" + kAd(aa.ad));
      const sira = sorudakiAdaylar(sonAsistan, adY, aa.ilceler);
      // Sormadan seçilen ilçeden farklı bir ilçe sonradan geldiyse müşterinin düzeltmesidir
      const oto = il ? await al("ayni1|oto|" + oturum + "|" + yon) : null;
      const otoDuzeltme = !!(oto && oto.tur < tur && kAd(oto.ad) === kAd(aa.ad) && oto.ilce !== il);
      const musteridenMi = il && (otoDuzeltme || (secim && secim.ilce === il) || sohbetteIlce(musteri, adY, aa.ilceler) === il || (soru && soru.tur < tur && cevaptanIlce(sonMusteri, soru.ilceler) === il) || (sira && cevaptanIlce(sonMusteri, sira) === il));
      if (musteridenMi) sabitle(yon, adY, il);
      else if (il) girdi = { ...girdi, [yon]: { ...y, ilce: "" } };
    }

    // Havalimanı / otogar gibi bilinen tek noktalı yerlere karşı tarafın ilçesi eklenmişse atılır ("Havalimanı, Bağcılar" Bağcılar içinde aranmasın)
    for (const yon of ["nereden", "nereye"]) { const y = girdi[yon]; if (y && !y.il && y.adres && bilinenYer(y.adres)) girdi = { ...girdi, [yon]: { adres: y.adres } }; }
    // Saatler esnek biçimde de kabul edilir ("06:30", "6,30"); dönüş, gidişten sonraki ilk o saat olur
    const gz = girdi.zaman ? zamanCoz(girdi.zaman) : null;
    if (gz) girdi = { ...girdi, zaman: gz.k };
    if (girdi.donus_zaman) { const dzc = zamanCoz(girdi.donus_zaman, gz ? gz.d : null); if (dzc) girdi = { ...girdi, donus_zaman: dzc.k }; }
    const zamanAl = (x) => {
      if (!x || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(x)) return null;
      const d = new Date(x.slice(0, 16) + ":00+03:00");
      return isNaN(d.getTime()) ? null : d;
    };
    const sade = (x) => String(x || "").toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();
    // Tek yol: hesapla + aynı oturumda aynı güzergâh/saat için ilk fiyatı 30 dk sabit tut (tam sonuç; iç alanlar gosterilecek() ile atılır)
    let sonAyni = null; // aynı adlı yer sorusuyla dönen son hesap (tam hâli)
    const otoYer = {}, otoIz = []; // sormadan seçilen aynı adlı yer: cevaptaki ad ("Ortaköy (Beşiktaş)") ve kayıt izi
    const tekYol = async (nereden, nereye, zs) => {
      const z = zamanAl(zs), zk = z ? zs.slice(0, 16) : "hemen";
      const r = await fiyatHesapla(nereden || {}, nereye || {}, z || new Date(), env, "asistan", otoIz.length ? { secim: otoIz } : undefined);
      if (r && r.hata && r.oneri && r.ayniIlceler && !sonAyni) sonAyni = r;
      // İki uç aynı noktaya düştüyse (yol 0 km) fiyat verilmez: en düşük ücret gerçek yolun fiyatı sanılmasın
      if (r && !r.hata && !(r.km > 0.2)) return { hata: "ayni_yer", nereden: r.nereden, nereye: r.nereye, aciklama: "İki uç aynı yere düştü, fiyat yok. Müşteri iki farklı yer yazdıysa ilçe yanlış gönderildi: yerleri doğru yazımla, emin olmadığın ilçeyi boş bırakarak bir kez daha çağır. Yine olmazsa müşteriye nereden nereye gideceğini ilçe ve mahalle olarak sor." };
      if (r && !r.hata && r.nereden && r.nereye && oturum) {
        try {
          // v9: kenar alış oranı yere göre + Ayazağa özel noktası; v8: kenar alış eki; v7: v6 + yer adının yanında gönderilen ilçe de anahtarda (aynı adlı yerler ayrı tutulur)
          const anahtar = ["v15", oturum, sade(r.nereden) + "/" + sade((nereden || {}).ilce), sade(r.nereye) + "/" + sade((nereye || {}).ilce), zk, r.piyasaSurum || "-", r.artis || 0].join("|");
          const eski = await masa(env).fiyatAl(anahtar);
          if (eski && eski.fiyatlar) return eski;
          ctx.waitUntil(sessiz(() => masa(env).fiyatYaz(anahtar, r)));
        } catch (e) {}
      }
      return r;
    };
    // Asistana (model metnine) gidecek hâli: şoför payı, komisyon ve iç alanlar yok
    const satilan = (f) => f && { binek: f.binek, ust: f.ust }; // müşteriye sunulan araçlar
    const gosterilecek = (r) => { if (!r) return r; const o = { ...r }; for (const k of IC_ALANLAR) delete o[k]; if (o.fiyatlar) o.fiyatlar = satilan(o.fiyatlar); return o; };
    // Söylenen fiyatın şoför payı oturuma yazılır (iş kaydında kullanılır; müşteriye gösterilmez)
    const payYaz = (fiyatlar, sp, kom, kaynak, ek) => {
      if (!oturum || !sp || !fiyatlar) return;
      const yer = Object.fromEntries(Object.keys(semtli).map((yon) => [yon, semtli[yon].etiket]));
      ctx.waitUntil(sessiz(() => masa(env).oturumFiyatEkle(oturum, { fiyatlar, soforPayi: sp, komisyon: kom, kaynak, ...(ek || {}), yer })));
    };
    const hesap = async () => { sonAyni = null; try {
      let dz = girdi.donus_zaman ? zamanAl(girdi.donus_zaman) : null, bekle = null, gIlk = null;
      // Bekleme: dönüş saati = gidiş saati + yol süresi + bekleme
      if (!dz && !girdi.donus_zaman && girdi.bekleme_dk != null && /^\d+$/.test(String(girdi.bekleme_dk))) {
        bekle = Math.min(1440, +girdi.bekleme_dk);
        gIlk = await tekYol(girdi.nereden, girdi.nereye, girdi.zaman);
        if (gIlk && !gIlk.hata) dz = beklemeliDonus(zamanAl(girdi.zaman) || new Date(), gIlk.dakika, bekle);
      }
      const dzs = bekle !== null && dz ? istDakika(dz) : girdi.donus_zaman;
      if (!dz) {
        const tam = gIlk || await tekYol(girdi.nereden, girdi.nereye, girdi.zaman);
        if (tam && !tam.hata) payYaz(tam.fiyatlar, tam.soforPayi, tam.komisyon, tam.kaynak);
        const r = gosterilecek(tam);
        if (girdi.donus_zaman && r && !r.hata) r.donus_hata = "donus_zaman 'YYYY-AA-GGTSS:DD' biçiminde olmalı; dönüş saatini müşteriden bir kez sor.";
        return r;
      }
      // Gidiş-dönüş: her yol kendi saatiyle ayrı hesaplanır (ve ayrı sabitlenir); toplam = gidiş + dönüş
      const [gt, dt] = await Promise.all([gIlk || tekYol(girdi.nereden, girdi.nereye, girdi.zaman), tekYol(girdi.nereye, girdi.nereden, dzs)]);
      if (gt && !gt.hata) payYaz(gt.fiyatlar, gt.soforPayi, gt.komisyon, gt.kaynak);
      const g = gosterilecek(gt), d = gosterilecek(dt);
      if (!g || g.hata) return g || { hata: "hesaplanamadi" };
      if (!d || d.hata) return { ...g, donus_hata: (d && d.hata) || "hesaplanamadi" };
      const gdh = await gidisDonusHesap(gt, dt, env), gd = gdh.gidisDonus, al = (k) => Object.fromEntries(Object.entries(gd).map(([a, v]) => [a, v[k]])), goster = (k) => satilan(al(k));
      payYaz(al("toplam"), gdh.soforPayi, gdh.komisyon, gdh.kaynak, { gidisDonus: true });
      return {
        gidis_donus: true, nereden: g.nereden, nereye: g.nereye, yaklasik: !!(g.yaklasik || d.yaklasik), mod: g.mod, sehirDisi: !!(g.sehirDisi || d.sehirDisi),
        gidis: { zaman: girdi.zaman || "hemen", km: g.km, dakika: g.dakika, fiyatlar: goster("gidis") },
        donus: { zaman: dzs.slice(0, 16), bekleme_dk: bekle === null ? undefined : bekle, km: d.km, dakika: d.dakika, fiyatlar: goster("donus") },
        toplam: goster("toplam"),
      };
    } catch (e) { return { hata: "hesaplanamadi" }; } };
    let sonuc = await hesap();
    // Araç aynı adlı yer sorusuyla döndüyse: önce müşterinin cevabı / konuşmada yazdığı ilçe aranır; yoksa bir kez sorulur
    for (let d = 0; d < 2 && sonAyni && oturum; d++) {
      const s = sonAyni, yon = s.oneriYon, adY = s.oneri[0].ad, ilceler = s.ayniIlceler, ka = kAd(adY);
      if (yon !== "nereden" && yon !== "nereye") break;
      let il = null;
      const secim = await al("ayni1|secim|" + oturum + "|" + ka);
      if (secim && ilceler.includes(secim.ilce)) il = secim.ilce;
      let soru = il ? null : await al("ayni1|soru|" + oturum + "|" + ka);
      if (!il && !soru) { const sira = sorudakiAdaylar(sonAsistan, adY, ilceler); if (sira) soru = { ad: adY, ilceler: sira, tur: tur - 1, bilinen: true }; }
      if (!il && soru && soru.tur < tur) {
        // Bu ad daha önce soruldu: cevaptan ilçe; anlaşılmazsa ikinci kez sorulmaz, ilk (en bilinen) aday alınır
        il = cevaptanIlce(sonMusteri, soru.ilceler);
        if (!il && soru.ilceler.length > 2 && /^(hayir|yok|degil)/.test(kelimeler(sonMusteri)[0] || "")) {
          return { hata: yon + "_belirsiz", soru: adY + " hangi ilçede?", aciklama: "Fiyat söyleme. Müşteriye sadece bu soruyu sor." };
        }
        if (!il && !soru.bilinen && soru.ilceler.length > 3) return { hata: yon + "_belirsiz", soru: adY + " Mahallesi hangi ilçede?", aciklama: "Fiyat söyleme. Müşteriye sadece bu soruyu sor." };
        if (!il) { il = soru.ilceler[0]; yerNotu.push(adY + ", " + il + " olarak hesaplandı"); }
      }
      if (!il) il = sohbetteIlce(musteri, adY, ilceler);
      // Karşı uç net ve adaylardan biri ona belirgin yakınsa sorulmaz (ör. Ortaköy → Taksim: Beşiktaş). Müşterinin seçimi gibi saklanmaz.
      if (!il && !soru) {
        const b = belirginYakin(s.ayniUzak);
        if (b) {
          girdi = { ...girdi, [yon]: { mahalle: adY, ilce: b.ilce } };
          yaz("ayni1|oto|" + oturum + "|" + yon, { ad: adY, ilceler, ilce: b.ilce, tur });
          otoYer[yon] = adY + " (" + b.ilce + ")";
          otoIz.push({ yon, ad: adY, ilce: b.ilce, km: b.km, ikinci: b.ikinci, ikinciKm: b.ikinciKm });
          yerNotu.push(adY + ", " + b.ilce + " olarak hesaplandı; cevapta yeri ilçesiyle yaz");
          sonuc = await hesap();
          continue;
        }
      }
      if (!il) {
        if (!soru) yaz("ayni1|soru|" + oturum + "|" + ka, { ad: adY, ilceler, tur, bilinen: !!s.ayniBilinen });
        yaz("ayni1|bekle|" + oturum + "|" + yon, { ad: adY, ilceler, tur });
        return { hata: s.hata, oneri: s.oneri, soru: ayniAdSorusu(adY, ilceler, s.ayniBilinen), aciklama: "Bu ad birden çok ilçede var. Fiyat söyleme, ilçe seçme; müşteriye sadece bu soruyu sor. Cevap gelince mahalle ve ilçeyi birlikte gönder." };
      }
      sabitle(yon, adY, il);
      sonuc = await hesap();
    }
    if (sonuc && !sonuc.hata) for (const yon of Object.keys(otoYer)) if (sonuc[yon]) sonuc[yon] = otoYer[yon];
    if (sonuc && !sonuc.hata) for (const yon of Object.keys(semtli)) if (sonuc[yon]) sonuc[yon] = semtli[yon].etiket;
    if (sonuc && !sonuc.hata && yerNotu.length) sonuc.yer_notu = yerNotu.join("; ");
    return sonuc;
  }
  if (ad === "is_kaydet") {
    const tel = telefonDuzelt(girdi.telefon);
    if (!tel) return { hata: "telefon_gecersiz", aciklama: "Numarayı 05xx xxx xx xx biçiminde tekrar isteyin." };
    const v = {
      nereden: String(girdi.nereden || "").slice(0, 200), nereye: String(girdi.nereye || "").slice(0, 200), zaman: String(girdi.zaman || "Hemen").slice(0, 80),
      kisi: Math.max(1, Math.min(50, parseInt(girdi.kisi, 10) || 1)), arac: String(girdi.arac || "Ekonomik binek").slice(0, 40),
      fiyat: Math.max(0, Math.min(200000, parseInt(girdi.fiyat, 10) || 0)), ad: String(girdi.ad || "").slice(0, 80), telefon: tel,
      not: String(girdi.not || "").slice(0, 300), kaynak,
    };
    // Okul, hastane, site gibi yerlerin semti burada da müşterinin yazısıyla denetlenir: semt belli değilse iş açılmaz, asistanın yazdığı farklı semt kayda geçmez
    const etiket = {};
    for (const yon of ["nereden", "nereye"]) {
      const d = await sessiz(() => semtDenetle(yon, { adres: v[yon] }, (baglam && baglam.gecmis) || []));
      if (d && d.soru) return { hata: yon + "_semt", soru: d.soru, semtSoru: true, aciklama: "İş açılmadı. Müşteriye 'kaydedildi' deme; sadece bu soruyu aynen sor. Cevap gelince önce fiyat_hesapla, sonra is_kaydet." };
      if (d) { v[yon] = kayitYeri(d).slice(0, 200); etiket[yon] = d.etiket; }
    }
    if (Object.keys(etiket).length) {
      // Fiyat, kayıttaki semt için hesaplanmış olmalı
      const l = ((await sessiz(() => masa(env).oturumFiyatlar(oturum))) || []).filter((x) => x && x.yer);
      const uyan = l.filter((x) => Object.keys(etiket).every((yon) => x.yer[yon] === etiket[yon]));
      if (l.length && !uyan.some((x) => Object.values(x.fiyatlar || {}).includes(v.fiyat))) return { hata: "fiyat_yenile", aciklama: "İş açılmadı: bu fiyat " + Object.values(etiket).join(" / ") + " için hesaplanmadı. fiyat_hesapla'yı bu yerlerle bir kez çağır, çıkan fiyatla is_kaydet'i tekrar çağır ve müşteriye güncel fiyatı yaz." };
    }
    // Şoför payı ve komisyon (iç kayıt; müşteriye söylenmez): oturumda bu araç için söylenen aynı fiyatın payı, yoksa tarife kuralıyla
    try {
      const ak = /vito|minib|vip/i.test(v.arac) ? "vito" : /doblo|geni/i.test(v.arac) ? "doblo" : /üst|ust|segment/i.test(v.arac) ? "ust" : /ticari|taksimetre/i.test(v.arac) ? "" : "binek";
      if (ak && v.fiyat > 0) {
        const l = (await sessiz(() => masa(env).oturumFiyatlar(oturum))) || [];
        const bul = l.find((x) => x && x.fiyatlar && x.fiyatlar[ak] === v.fiyat && x.soforPayi && x.soforPayi[ak] != null);
        if (bul) Object.assign(v, { soforPayi: bul.soforPayi[ak], komisyon: bul.komisyon[ak], fiyatKaynagi: bul.kaynak });
        else {
          const P = await piyasaAl(env);
          if (P) { const t = tarifePaylari({ [ak]: v.fiyat }, P.kom); Object.assign(v, { soforPayi: t.soforPayi[ak], komisyon: t.komisyon[ak], fiyatKaynagi: "hesap" }); }
        }
      }
    } catch (e) {}
    v.paket = paketMetni(v);
    const r = await sessiz(() => masa(env).isKaydet(oturum, v));
    // Kayıt yazılamadıysa iş kaybolmasın: müşteri WhatsApp'a yönlendirilir (cevapta WhatsApp düğmesi çıkar)
    if (!r) return { hata: "kayit_yazilamadi", aciklama: "Kayıt şu an alınamadı. Müşteriye 'kaydedildi' ya da 'alındı' DEME, numarayı tekrar isteme; hesaplanan fiyatın geçerli olduğunu söyleyip hemen alttaki WhatsApp düğmesinden yazmasını iste." };
    return { ok: true, kayit_no: r.id, guncelleme: r.guncelleme };
  }
  return { hata: "bilinmeyen_arac" };
}

async function modelCagir(env, mesajlar, ek) {
  let son = null;
  for (const m of MODEL) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": env.ASISTAN_ANAHTAR, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: m, max_tokens: 3000, system: talimat(), tools: ARACLAR, messages: mesajlar, ...(ek || {}) }),
    });
    if (r.ok) return await r.json();
    son = r.status + " " + (await r.text()).slice(0, 200);
    if (r.status !== 404 && r.status !== 400) break;
  }
  throw new Error(son || "model");
}

// Yedek cevaplar (model metin vermezse). Aynı yedek bir sohbette en çok bir kez; asistan aynı cümleyi art arda yazmaz.
const YEDEK_GENEL = "Nereden nereye ve saat kaçta gideceğinizi tek cümleyle yazar mısınız? Hemen fiyat vereyim.";
const YEDEK_WA = "Bu talebi WhatsApp'tan daha hızlı netleştirelim, yazın hemen dönelim 👇";
const esitMi = (a, b) => { const n = (x) => String(x || "").toLocaleLowerCase("tr").replace(/[^a-zçğıöşü0-9]+/gi, " ").trim(); return !!n(a) && n(a) === n(b); };
function fiyatCumlesi(s) {
  if (!s) return "";
  const tl = (x) => x + " TL", ek = s.sehirDisi ? " Köprü/otoyol ücretleri fiyata dahil değildir." : "";
  const yol = s.nereden && s.nereye ? s.nereden + " - " + s.nereye + " için " : "";
  if (s.gidis_donus && s.gidis && s.donus && s.toplam)
    return yol + "gidiş " + tl(s.gidis.fiyatlar.binek) + ", dönüş " + tl(s.donus.fiyatlar.binek) + "; gidiş-dönüş " + "toplam " + tl(s.toplam.binek) + "." + (s.donus.bekleme_dk ? " Bekleme ücreti dahil değildir." : "") + ek + " Uygunsa telefon numaranızı yazın, aracınızı hemen ayarlayalım.";
  if (s.fiyatlar && s.fiyatlar.binek) return (yol ? yol.charAt(0).toUpperCase() + yol.slice(1) : "") + "ekonomik araç fiyatı " + tl(s.fiyatlar.binek) + "." + ek + " Uygunsa telefon numaranızı yazın, aracınızı hemen ayarlayalım.";
  return "";
}
// Öneri sorusu (model metin vermezse): "Osmaniye, Bakırköy mı demek istediniz?"
const soruEki = (w) => { const v = (String(w).toLocaleLowerCase("tr").match(/[aeıioöuü](?=[^aeıioöuü]*$)/) || ["a"])[0]; return "m" + ({ a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" }[v]); };
function oneriSorusu(l) {
  const ad = l.slice(0, 3).map((x) => x.metin || x.ad), s = (x) => x + " " + soruEki(x);
  return (ad.length === 1 ? s(ad[0]) : ad.slice(0, -1).map(s).join(", ") + ", yoksa " + s(ad[ad.length - 1])) + " demek istediniz?";
}
// Müşteriye gidecek son metin: boşsa yedek seçilir, yasak kelimeler temizlenir, son asistan mesajıyla aynıysa değiştirilir
export function yanitDuzelt(cevap, { kayit, sonFiyat, sonHata, onceki }) {
  onceki = onceki || [];
  const sonMesaj = onceki[onceki.length - 1] || "";
  const kullanildi = (t) => onceki.some((x) => esitMi(x, t));
  const temizle = (t) => String(t || "")
    .replace(/(?:yapay zek[aâ]|(?<![a-zçğıöşü])(?:chat ?)?bot)(yım|yim|ım|um|uyum|u|sı|y[ıi]z|uz|umuz|lar|ları)?(?![a-zçğıöşü])/gi, (_, e) => "asistan" + ({ yım: "ım", yim: "ım", ım: "ım", um: "ım", uyum: "ım", u: "ı", sı: "ı", yız: "ız", yiz: "ız", uz: "ız", umuz: "ımız", lar: "lar", ları: "ları" }[(e || "").toLocaleLowerCase("tr")] || ""))
    .replace(/claude|anthropic|chat ?gpt/gi, "asistan")
    .replace(/(?<![A-Za-z])A\.?I(?![A-Za-z])/g, "asistan")
    .replace(/asistan\s+(?=asistan)/gi, "")
    .trim();
  const secenek = [];
  if (kayit) secenek.push("Tamam, not aldım. Aracınız ayarlanınca size hemen dönüş yapılacak.", "Notunuz ekibe iletildi, bu numaradan size dönüş yapılacak.");
  const fc = fiyatCumlesi(sonFiyat);
  if (fc) secenek.push(fc);
  if (!kayit && sonFiyat) secenek.push("Fiyat bu şekilde; uygunsa telefon numaranızı yazın, aracınızı hemen ayarlayalım.");
  if (!kayit && !sonFiyat) {
    if (sonHata && sonHata.soru) secenek.push(sonHata.soru);
    else if (sonHata && sonHata.oneri && sonHata.oneri.length) secenek.push(oneriSorusu(sonHata.oneri));
    if (!kullanildi(YEDEK_GENEL)) secenek.push(YEDEK_GENEL);
    if (sonHata && /bulunamadi|yer_eksik/.test(sonHata.hata || "")) secenek.push(/nereye/.test(sonHata.hata) ? "Nereye gideceğinizi ilçe ve mahalle olarak yazar mısınız?" : "Sizi nereden alacağımızı ilçe ve mahalle olarak yazar mısınız?");
  }
  let c = temizle(cevap), wa = false;
  if (!c || esitMi(c, sonMesaj)) {
    c = secenek.map(temizle).find((t) => t && !esitMi(t, sonMesaj) && !(t === fc && kullanildi(t))) || "";
    if (!c) { c = esitMi(YEDEK_WA, sonMesaj) ? "WhatsApp'tan yazarsanız hemen yardımcı olalım 👇" : YEDEK_WA; wa = true; }
  }
  return { cevap: c, wa };
}

// Müşteriden gelen geçmiş: sadece düz metin {r:"m"|"a", t}
function gecmisTemizle(g) {
  if (!Array.isArray(g)) return null;
  const out = [];
  for (const x of g.slice(-30)) {
    const t = String((x && x.t) || "").slice(0, SINIR.mesajUzun).trim();
    if (!t) continue;
    const role = x.r === "a" ? "assistant" : "user";
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += "\n" + t;
    else out.push({ role, content: t });
  }
  while (out.length && out[0].role !== "user") out.shift();
  if (!out.length || out[out.length - 1].role !== "user") return null;
  return out;
}

export async function sohbet(request, env, ctx) {
  if (!env.ASISTAN_ANAHTAR) return json({ hata: "kapali" }, 503);
  let d = null;
  try { d = await request.json(); } catch (e) {}
  const oturum = String((d && d.o) || "").replace(/[^a-z0-9]/gi, "").slice(0, 40);
  const kaynak = String((d && d.k) || "").replace(/[^a-z]/g, "").slice(0, 12) || "diger";
  const mesajlar = gecmisTemizle(d && d.g);
  if (oturum.length < 8 || !mesajlar) return json({ hata: "istek" }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "?";
  const engel = await sessiz(() => masa(env).izin(ip, oturum)); // sayılamazsa sınırlama atlanır
  if (engel) return json({ cevap: "Şu an çok yoğunuz, size hemen WhatsApp'tan yardımcı olalım 👇", wa: true });
  const konusma = mesajlar.map((m) => (m.role === "user" ? { ...m, content: koyBirlestir(m.content) } : m)); // kayda müşterinin yazdığı aynen geçer
  let cevap = "", kayit = false, fiyat = false, wa = false, sonFiyat = null, sonHata = null;
  const iz = /^testtolga/i.test(oturum) ? [] : null; // sadece deneme oturumlarında: araç çağrılarının kısa izi
  const ozet = (r) => (r.content || []).map((c) => c.type + (c.type === "text" ? ":" + c.text.length : "")).join(",");
  const yapilan = new Map(); // aynı araç + aynı girdi bir istekte tekrar çalıştırılmaz
  let fiyatSay = 0, kesik = 0, semtSoru = "";
  const musteri = mesajlar.filter((m) => m.role === "user" && typeof m.content === "string").map((m) => m.content); // aynı adlı yer çözümü için müşteri yazıları
  const sonAsistan = (mesajlar.filter((m) => m.role === "assistant" && typeof m.content === "string").pop() || {}).content || "";
  try {
    for (let tur = 0; tur < 7; tur++) {
      const r = await modelCagir(env, konusma);
      const metin = (r.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
      const istek = (r.content || []).filter((c) => c.type === "tool_use");
      if (iz) iz.push({ tur, dur: r.stop_reason, tip: ozet(r) });
      // Yanıt sınırda kesildiyse araç girdisi yarım olabilir: çalıştırma, yeniden iste
      if (r.stop_reason === "max_tokens" && (istek.length || !metin)) { if (++kesik >= 2) break; continue; }
      if (!istek.length) { cevap = metin; break; }
      konusma.push({ role: "assistant", content: r.content });
      const sonuc = [];
      for (const t of istek) {
        const anahtar = t.name + "|" + JSON.stringify(t.input || {});
        let s;
        if (yapilan.has(anahtar)) s = { ...yapilan.get(anahtar), not: "Bu hesap az önce yapıldı, sonuç aynı. Tekrar çağırma; şimdi müşteriye cevap yaz." };
        else if (t.name === "fiyat_hesapla" && ++fiyatSay > 3) s = { hata: "yeterli", aciklama: "Daha fazla hesap yapma. Elindeki fiyatla cevap yaz ya da müşteriden eksik tek bilgiyi iste." };
        else { s = await aracCalistir(t.name, t.input || {}, env, ctx, oturum, kaynak, { musteri, sonAsistan, gecmis: mesajlar.filter((m) => typeof m.content === "string") }); yapilan.set(anahtar, s); }
        if (iz) iz.push({ a: t.name, g: t.input, h: (s && (s.hata || s.donus_hata)) || undefined, b: s && s.fiyatlar ? s.fiyatlar.binek : s && s.toplam ? s.toplam.binek : undefined });
        if (s && s.semtSoru) semtSoru = s.soru; else if (s && (s.ok || (!s.hata && (s.fiyatlar || s.toplam)))) semtSoru = "";
        if (t.name === "is_kaydet" && s.ok) kayit = true;
        if (t.name === "is_kaydet" && s.hata === "kayit_yazilamadi") wa = true;
        if (t.name === "fiyat_hesapla") {
          if (s && !s.hata && (s.fiyatlar || s.toplam)) { fiyat = true; sonFiyat = s; }
          else if (s && s.hata && s.hata !== "yeterli") sonHata = s;
        }
        sonuc.push({ type: "tool_result", tool_use_id: t.id, content: JSON.stringify(s) });
      }
      konusma.push({ role: "user", content: sonuc });
    }
  } catch (e) {
    return json({ cevap: "Bağlantıda kısa bir sorun oldu. İsterseniz WhatsApp'tan hemen yazışalım 👇", wa: true });
  }
  // Araç turları bitti ama metin yoksa: bir kez daha, araç kullanmadan sadece cevap yazdır
  if (!cevap) {
    try {
      const son = konusma[konusma.length - 1];
      const durt = { type: "text", text: "(Araç kullanmadan şimdi müşteriye kısa cevabını yaz. Fiyat hesaplandıysa o fiyatı söyle; hesaplanamadıysa eksik olan tek bilgiyi sor.)" };
      const k2 = son && son.role === "user"
        ? [...konusma.slice(0, -1), { role: "user", content: [...(typeof son.content === "string" ? [{ type: "text", text: son.content }] : son.content), durt] }]
        : konusma;
      const r = await modelCagir(env, k2, { tool_choice: { type: "none" } });
      if (iz) iz.push({ zorunlu: 1, dur: r.stop_reason, tip: ozet(r) });
      cevap = (r.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
    } catch (e) {}
  }
  if (semtSoru && !kayit) cevap = semtSoru; // semt belli değil: fiyat ya da onay yerine yalnız bu soru gider
  const onceki = mesajlar.filter((m) => m.role === "assistant").map((m) => (typeof m.content === "string" ? m.content : ""));
  const y = yanitDuzelt(cevap, { kayit, sonFiyat, sonHata, onceki });
  cevap = y.cevap;
  if (y.wa) wa = true;
  if (cevap.replace(/\D/g, "").includes(IS_HATTI.replace(/\D/g, "").slice(1))) wa = true; // iş hattı yazıldıysa altına WhatsApp düğmesi de çıkar
  ctx.waitUntil(sessiz(() => masa(env).sohbetYaz(oturum, ip, kaynak, [...mesajlar.map((m) => ({ r: m.role === "user" ? "m" : "a", t: typeof m.content === "string" ? m.content : "" })), { r: "a", t: cevap }])));
  const out = { cevap, kayit, fiyat };
  if (wa) out.wa = true;
  if (iz) out.iz = iz;
  return json(out);
}

/* ---------------- iş listesi (Tolga + Oto Asistan) ---------------- */
export const masaAl = (env) => masa(env);
export async function islerApi(request, env, url) {
  const k = url.searchParams.get("k") || "";
  if (!env.ISLER_ANAHTAR || k !== env.ISLER_ANAHTAR) return json({ hata: "yetki" }, 403);
  if (request.method === "POST") {
    let d = null;
    try { d = await request.json(); } catch (e) {}
    const id = parseInt(d && d.id, 10), dr = String((d && d.durum) || "").replace(/[^a-z_]/g, "").slice(0, 20);
    if (!id || !dr) return json({ hata: "istek" }, 400);
    return json({ ok: await masa(env).durum(id, dr) });
  }
  if (url.pathname === "/api/sohbetler") return json({ sohbetler: await masa(env).sohbetler(parseInt(url.searchParams.get("adet"), 10) || 50) });
  return json({ isler: await masa(env).isler(parseInt(url.searchParams.get("son"), 10) || 0, 100) });
}

export function islerEkrani(env, k) {
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Site işleri</title><style>
:root{--bg:#050a15;--k:#0b1424;--c:#22e3f2;--a:#e9c46c;--t:#eaf6ff;--m:#8ea3bf}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t);font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:14px 16px 40px}
h1{font-size:19px;margin:4px 0 12px;display:flex;align-items:center;gap:8px}h1 i{width:9px;height:9px;border-radius:50%;background:#2bd67b;box-shadow:0 0 10px #2bd67b}
.k{background:var(--k);border:1px solid rgba(34,227,242,.25);border-radius:16px;padding:13px 14px;margin:0 0 12px}
.k.yeni{border-color:var(--a);box-shadow:0 0 18px rgba(233,196,108,.18)}
.ust{display:flex;justify-content:space-between;color:var(--m);font-size:13px;margin-bottom:6px}
pre{white-space:pre-wrap;margin:6px 0 10px;font:inherit}
.b{display:flex;gap:8px;flex-wrap:wrap}.b a,.b button{flex:1;min-width:120px;text-align:center;padding:10px;border-radius:12px;border:1px solid rgba(34,227,242,.4);background:rgba(34,227,242,.08);color:var(--c);text-decoration:none;font-weight:600;font-size:14px}
.b .w{border-color:#25d366;color:#25d366;background:rgba(37,211,102,.08)}.bos{color:var(--m);text-align:center;margin-top:40px}
</style></head><body><h1><i></i>Siteden gelen işler</h1><div id="l"><p class="bos">Yükleniyor…</p></div>
<script>
var K=${JSON.stringify(k)},L=document.getElementById('l');
function e(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function yukle(){fetch('/api/isler?k='+encodeURIComponent(K)).then(function(r){return r.json()}).then(function(d){
var a=d.isler||[];if(!a.length){L.innerHTML='<p class="bos">Henüz siteden iş gelmedi.</p>';return;}
L.innerHTML=a.map(function(x){var t=new Date(x.kayit).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
return '<div class="k '+(x.durum==='yeni'?'yeni':'')+'"><div class="ust"><span>#'+x.id+' · '+t+'</span><span>'+e(x.durum)+'</span></div><pre>'+e(x.paket)+'</pre><div class="ust"><span>👤 '+e(x.ad)+' · +'+e(x.telefon)+'</span></div><div class="b"><a class="w" href="https://wa.me/'+e(x.telefon)+'" target="_blank" rel="noopener">Müşteriye yaz</a><a href="tel:+'+e(x.telefon)+'">Ara</a><button data-p="'+e(x.paket)+'">Paketi kopyala</button><button data-d="'+x.id+'">Gruba atıldı</button></div></div>';}).join('');
}).catch(function(){L.innerHTML='<p class="bos">Bağlantı yok, tekrar deneniyor…</p>'});}
L.addEventListener('click',function(ev){var b=ev.target;if(b.dataset.p!=null){navigator.clipboard&&navigator.clipboard.writeText(b.dataset.p);b.textContent='Kopyalandı ✓';}
if(b.dataset.d){fetch('/api/isler?k='+encodeURIComponent(K),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:+b.dataset.d,durum:'gruba_atildi'})}).then(yukle);}});
yukle();setInterval(yukle,20000);
</script></body></html>`;
}

/* ---------------- sayfaya eklenen panel ---------------- */
export const PANEL = `<style id="tt-panel-css">
#ttp-mini{position:fixed;right:12px;bottom:calc(98px + env(safe-area-inset-bottom));z-index:47;width:min(300px,calc(100vw - 24px));height:min(330px,calc(100vh - 230px));display:flex;flex-direction:column;border-radius:18px;overflow:hidden;cursor:pointer;background:linear-gradient(180deg,rgba(18,32,57,.97),rgba(8,16,30,.97));border:1px solid rgba(34,227,242,.55);color:#eaf6ff;font-family:Rubik,system-ui,sans-serif;box-shadow:0 0 0 1px rgba(233,196,108,.25),0 10px 30px rgba(0,0,0,.6),0 0 22px rgba(34,227,242,.3);animation:ttpNabiz 2.6s ease-in-out infinite}
#ttp-mini .ust{display:flex;align-items:center;gap:9px;padding:9px 11px;border-bottom:1px solid rgba(34,227,242,.2)}
#ttp-mini .av{width:30px;height:30px;border-radius:50%;flex:none;background:url(/img/logo-ikon.png) center/cover,#0b1424;box-shadow:0 0 0 1px rgba(34,227,242,.6),0 0 10px rgba(34,227,242,.4)}
#ttp-mini strong{display:block;font-size:14px;line-height:1.15}#ttp-mini small{display:flex;align-items:center;gap:5px;color:#8ea3bf;font-size:11.5px}#ttp-mini small:before{content:"";width:7px;height:7px;border-radius:50%;background:#2bd67b;box-shadow:0 0 7px #2bd67b}
#ttp-mini p{margin:9px 11px 8px;padding:8px 10px;background:#0f1c33;border:1px solid rgba(34,227,242,.22);border-radius:13px;border-bottom-left-radius:4px;font-size:13.5px;line-height:1.38}
#ttp-mini .giris{display:flex;align-items:center;gap:7px;margin:0 9px 9px;padding:4px 4px 4px 12px;border-radius:12px;border:1px solid rgba(34,227,242,.35);background:#0b1424;color:#8ea3bf;font-size:13.5px}
#ttp-mini .giris span{flex:1}#ttp-mini .giris b{width:34px;height:32px;border-radius:10px;display:grid;place-items:center;background:linear-gradient(135deg,#22e3f2,#e9c46c);color:#050a15;font-size:16px}
#ttp.acik~#ttp-mini,body.ttp-acik #ttp-mini{display:none}
body.ttp-mini-var .fab{display:none!important}
#ttp-mini.gizli{display:none}
#ttp-mini .ust div{flex:1;min-width:0}#ttp-mini .kucult{flex:none;width:32px;height:32px;border-radius:10px;border:1px solid rgba(34,227,242,.35);background:rgba(34,227,242,.08);color:#eaf6ff;font-size:22px;line-height:1;display:grid;place-items:center;cursor:pointer;padding:0}
#ttp-mini .alan{flex:1;min-height:0;display:flex;flex-direction:column;background:linear-gradient(rgba(34,227,242,.035) 1px,transparent 1px) 0 0/100% 26px}
#ttp-mini .cip{display:flex;flex-wrap:wrap;gap:6px;margin:auto 11px 9px}#ttp-mini .cip span{border:1px solid rgba(233,196,108,.5);background:rgba(233,196,108,.08);color:#e9c46c;border-radius:999px;padding:5px 10px;font-size:12.5px}
@keyframes ttpNabiz{0%,100%{box-shadow:0 0 0 1px rgba(233,196,108,.25),0 10px 30px rgba(0,0,0,.6),0 0 14px rgba(34,227,242,.25)}50%{box-shadow:0 0 0 1px rgba(233,196,108,.5),0 10px 30px rgba(0,0,0,.6),0 0 28px rgba(34,227,242,.55)}}
#ttp{position:fixed;inset:0;z-index:70;display:none;flex-direction:column;background:#050a15;color:#eaf6ff;font-family:Rubik,system-ui,sans-serif}
#ttp.acik{display:flex}
@media(min-width:700px){#ttp{inset:auto 18px 18px auto;width:390px;height:min(640px,calc(100vh - 36px));border-radius:22px;border:1px solid rgba(34,227,242,.35);box-shadow:0 20px 60px rgba(0,0,0,.6),0 0 30px rgba(34,227,242,.2);overflow:hidden}}
#ttp header{display:flex;align-items:center;gap:11px;padding:12px 14px;padding-top:calc(12px + env(safe-area-inset-top));background:linear-gradient(180deg,rgba(18,32,57,.95),rgba(11,20,36,.95));border-bottom:1px solid rgba(34,227,242,.25)}
#ttp header .av{width:40px;height:40px;border-radius:50%;background:url(/img/logo-ikon.png) center/cover,#0b1424;box-shadow:0 0 0 1px rgba(34,227,242,.6),0 0 14px rgba(34,227,242,.45);flex:none}
#ttp header div{flex:1;min-width:0}#ttp header strong{display:block;font-size:16px}
#ttp header small{color:#8ea3bf;font-size:12.5px;display:flex;align-items:center;gap:6px}#ttp header small:before{content:"";width:8px;height:8px;border-radius:50%;background:#2bd67b;box-shadow:0 0 8px #2bd67b}
#ttp header button{background:none;border:0;color:#8ea3bf;font-size:26px;line-height:1;padding:4px 6px;cursor:pointer}
#ttp-m{flex:1;overflow-y:auto;padding:14px 12px 8px;display:flex;flex-direction:column;gap:8px;background:radial-gradient(70% 40% at 50% 0%,rgba(34,227,242,.08),transparent 70%),linear-gradient(rgba(34,227,242,.03) 1px,transparent 1px) 0 0/100% 30px}
.ttp-b{max-width:84%;padding:9px 12px;border-radius:16px;font-size:15px;line-height:1.42;white-space:pre-wrap;word-wrap:break-word}
.ttp-b.a{align-self:flex-start;background:#0f1c33;border:1px solid rgba(34,227,242,.22);border-bottom-left-radius:5px}
.ttp-b.m{align-self:flex-end;background:linear-gradient(135deg,#1aa9b8,#22e3f2);color:#03111d;border-bottom-right-radius:5px}
.ttp-b.ok{border-color:#2bd67b;box-shadow:0 0 16px rgba(43,214,123,.2)}
.ttp-yaz{align-self:flex-start;display:flex;gap:4px;padding:12px 14px;background:#0f1c33;border:1px solid rgba(34,227,242,.22);border-radius:16px}
.ttp-yaz span{width:7px;height:7px;border-radius:50%;background:#22e3f2;animation:ttpN 1.2s infinite}.ttp-yaz span:nth-child(2){animation-delay:.15s}.ttp-yaz span:nth-child(3){animation-delay:.3s}
@keyframes ttpN{0%,60%,100%{opacity:.25;transform:translateY(0)}30%{opacity:1;transform:translateY(-3px)}}
#ttp-c{display:flex;gap:7px;flex-wrap:wrap;padding:0 12px 8px}#ttp-c button{border:1px solid rgba(233,196,108,.5);background:rgba(233,196,108,.08);color:#e9c46c;border-radius:999px;padding:7px 12px;font-family:inherit;font-size:13.5px;font-weight:500;cursor:pointer}
#ttp form{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));border-top:1px solid rgba(34,227,242,.2);background:#08101e}
#ttp textarea{flex:1;resize:none;height:44px;max-height:110px;padding:11px 13px;border-radius:14px;border:1px solid rgba(34,227,242,.35);background:#0b1424;color:#eaf6ff;font:16px Rubik,system-ui,sans-serif;outline:none}
#ttp textarea:focus{border-color:#22e3f2;box-shadow:0 0 0 3px rgba(34,227,242,.15)}
#ttp form button{width:46px;border-radius:14px;border:0;background:linear-gradient(135deg,#22e3f2,#e9c46c);color:#050a15;font-size:20px;cursor:pointer}
#ttp form button:disabled{opacity:.45}
.ttp-wa{align-self:flex-start;display:inline-block;padding:9px 14px;border-radius:12px;background:#25d366;color:#04210f;font-weight:700;text-decoration:none}
</style>
<div id="ttp" role="dialog" aria-label="Canlı destek"><header><span class="av"></span><div><strong>tektaksi34 Canlı Destek</strong><small>Çevrimiçi · hemen yanıt</small></div><button type="button" id="ttp-x" aria-label="Kapat">×</button></header>
<div id="ttp-m" aria-live="polite"></div><div id="ttp-c"><button type="button">Havalimanı transferi</button><button type="button">Şehir içi fiyat</button><button type="button">Şehirlerarası</button></div>
<form id="ttp-f" autocomplete="off"><textarea id="ttp-t" class="ph-gizli" rows="1" placeholder="Nereden nereye? (mahalle ile)" maxlength="500"></textarea><button type="submit" aria-label="Gönder">➤</button></form></div>
<div id="ttp-mini" role="button" tabindex="0" aria-label="Canlı destek ile yazış"><div class="ust"><span class="av"></span><div><strong>tektaksi34 Canlı Destek</strong><small>Çevrimiçi · hemen yanıt</small></div><button type="button" class="kucult" aria-label="Küçült">–</button></div><div class="alan"><p>Merhaba 👋 Nereden nereye gideceksiniz? Mahalleyi de yazarsanız size en uygun fiyatı ben çıkarabilirim.</p><div class="cip"><span>Havalimanı transferi</span><span>Şehir içi fiyat</span><span>Şehirlerarası</span></div></div><div class="giris"><span>Mesajınızı yazın…</span><b>➤</b></div></div>
<script id="tt-panel-js">
(function(){try{
var $=function(i){return document.getElementById(i)},P=$('ttp'),M=$('ttp-m'),T=$('ttp-t'),F=$('ttp-f'),C=$('ttp-c');
var S=null;try{S=window.sessionStorage}catch(e){}
function g(k){try{return S?S.getItem(k):null}catch(e){return null}}function p(k,v){try{if(S)S.setItem(k,v)}catch(e){}}
var o=g('ttp_o');if(!o){o=(Date.now().toString(36)+Math.random().toString(36).slice(2,12));p('ttp_o',o);}
var G=[];try{G=JSON.parse(g('ttp_g')||'[]')||[]}catch(e){G=[]}
var ILK='Merhaba 👋 Nereden nereye gideceksiniz? Mahalleyi de yazarsanız size en uygun fiyatı ben çıkarabilirim.';
var mesgul=false,acildi=false;
function ph(n,o2){try{if(window.posthog&&posthog.capture)posthog.capture(n,o2||{})}catch(e){}}
function kaynak(){try{return (sessionStorage.getItem('bp_k')||'diger')}catch(e){return 'diger'}}
function balon(t,r,cls){var d=document.createElement('div');d.className='ttp-b '+r+(cls?' '+cls:'');d.textContent=t;M.appendChild(d);M.scrollTop=M.scrollHeight;return d;}
function wa(){var a=document.createElement('a');a.className='ttp-wa';a.target='_blank';a.rel='noopener';a.href='https://wa.me/905542048253?text='+encodeURIComponent('Merhaba, araç çağırmak istiyorum.');a.textContent="💬 WhatsApp'tan yaz";M.appendChild(a);M.scrollTop=M.scrollHeight;}
function ciz(){M.innerHTML='';balon(ILK,'a');G.forEach(function(x){balon(x.t,x.r)});C.style.display=G.length?'none':'flex';}
function ac(){P.classList.add('acik');document.body.classList.add('ttp-acik');document.documentElement.style.overflow='hidden';if(!acildi){acildi=true;ciz();ph('Panel açıldı')}setTimeout(function(){T.focus()},60);}
function kapa(){P.classList.remove('acik');document.body.classList.remove('ttp-acik');document.documentElement.style.overflow='';}
var MI=$('ttp-mini');var LS=S;
var FAB=document.querySelector('.fab'),FAB_H=FAB?FAB.getAttribute('href'):null;
function miniGoster(v){MI.classList.toggle('gizli',!v);document.body.classList.toggle('ttp-mini-var',!!v);
if(FAB){if(v){if(FAB_H)FAB.setAttribute('href',FAB_H);}else{FAB.setAttribute('href','#canli-destek');FAB.removeAttribute('target');FAB.setAttribute('aria-label','Canlı destek');}}}
if(FAB)FAB.addEventListener('click',function(e){if(!MI.classList.contains('gizli'))return;e.preventDefault();e.stopPropagation();miniGoster(true);try{LS&&LS.removeItem('ttp_kucuk')}catch(x){}ph('Canlı destek tekrar açıldı');});
var kapali=false;try{kapali=LS&&LS.getItem('ttp_kucuk')==='1'}catch(e){}miniGoster(!kapali);
MI.querySelector('.kucult').onclick=function(e){e.stopPropagation();miniGoster(false);try{LS&&LS.setItem('ttp_kucuk','1')}catch(x){}ph('Canlı destek küçültüldü');};
MI.onclick=function(e){var c=e.target.closest&&e.target.closest('.cip span');ac();if(c){gonder({'Havalimanı transferi':'Havalimanı transferi istiyorum','Şehir içi fiyat':'Şehir içi bir yolculuk için fiyat almak istiyorum','Şehirlerarası':'Şehirlerarası transfer için fiyat almak istiyorum'}[c.textContent]);}};MI.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();ac()}};$('ttp-x').onclick=kapa;
C.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;var t={'Havalimanı transferi':'Havalimanı transferi istiyorum','Şehir içi fiyat':'Şehir içi bir yolculuk için fiyat almak istiyorum','Şehirlerarası':'Şehirlerarası transfer için fiyat almak istiyorum'}[b.textContent];gonder(t);});
T.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.shiftKey&&window.innerWidth>=700){e.preventDefault();F.requestSubmit?F.requestSubmit():gonder(T.value)}});
T.addEventListener('input',function(){T.style.height='44px';T.style.height=Math.min(110,T.scrollHeight)+'px'});
F.addEventListener('submit',function(e){e.preventDefault();gonder(T.value)});
function gonder(t){t=String(t||'').trim();if(!t||mesgul)return;mesgul=true;T.value='';T.style.height='44px';C.style.display='none';
G.push({r:'m',t:t.slice(0,500)});p('ttp_g',JSON.stringify(G.slice(-30)));balon(t,'m');
if(G.length===1)ph('Panelde ilk mesaj');
var y=document.createElement('div');y.className='ttp-yaz';y.innerHTML='<span></span><span></span><span></span>';M.appendChild(y);M.scrollTop=M.scrollHeight;F.querySelector('button').disabled=true;
var ctl=window.AbortController?new AbortController():null,zs=setTimeout(function(){if(ctl)ctl.abort()},45000);
fetch('/api/sohbet',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({o:o,k:kaynak(),g:G}),signal:ctl?ctl.signal:undefined}).then(function(r){return r.json()}).then(function(d){
y.remove();var c=(d&&d.cevap)||'Bir sorun oldu, WhatsApp\\'tan yazabilirsiniz.';G.push({r:'a',t:c});p('ttp_g',JSON.stringify(G.slice(-30)));balon(c,'a',d&&d.kayit?'ok':'');
if(d&&d.fiyat)ph('Panelden fiyat aldı');if(d&&d.kayit)ph('Panelden iş bıraktı');if(!d||d.wa||d.hata)wa();
}).catch(function(){y.remove();balon('Bağlantı koptu. İsterseniz WhatsApp\\'tan devam edelim.','a');wa();}).then(function(){clearTimeout(zs);mesgul=false;F.querySelector('button').disabled=false;});}
if(G.length&&g('ttp_acik')==='1')ac();
window.addEventListener('pagehide',function(){p('ttp_acik',P.classList.contains('acik')?'1':'0')});
}catch(e){}})();
</script>`;
