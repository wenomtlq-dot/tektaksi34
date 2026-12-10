(function () {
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
