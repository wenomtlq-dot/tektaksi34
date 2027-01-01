// tektaksi34: tek adres kuralı + site sayacı.
// Ana adres dışındaki adresler (www vb.) kalıcı olarak ana adrese yönlenir.
// workers.dev önizleme adresleri yönlendirilmez.
// Sayaç: her sayfaya küçük bir izleyici eklenir (giren, reklamdan gelen, Ara, WhatsApp).
// Reklam tıklaması (gclid) siteye ulaştığında sunucuda da sayılır: tıklama › siteye ulaştı › sayfa açıldı › aradı.
// Sayaç ekranı: /?sayac=ANAHTAR   Google Ads verisi: POST /s/ads (TT Sayaç komut dosyası)
import { DurableObject } from "cloudflare:workers";
import EKRAN from "./sayac-ekran.html";
import { Masa, sohbet, islerApi, islerEkrani, PANEL, masaAl } from "./asistan.js";
import { fiyatHesapla, tabloFiyatlari, gidisDonusHesap, piyasaAl, piyasaDenetle, piyasaBellekSil, gizle, beklemeliDonus, istDakika, artisDenetle, artisAl, artisBellekSil } from "./fiyat.js";
export { Masa };
// Konuşma paneli herkese açık mı? false iken sadece ?deneme=1 ile açılan tarayıcıda görünür.
const PANEL_HERKES = true;

const ANA = "tektaksi34.com.tr";
const ANAHTAR = "a1lsvp5g0i4vqtau1p";
const BOT = /bot|crawl|spider|slurp|lighthouse|headless|facebookexternalhit|bingpreview|adsbot|mediapartners|google-inspectiontool|preview/i;

const IZCI = `<script id="bp-sayac">
(function(){try{
var U='/s/say';
var L=null,S=null;try{L=window.localStorage}catch(e){}try{S=window.sessionStorage}catch(e){}
function g(s,k){try{return s?s.getItem(k):null}catch(e){return null}}
function p(s,k,v){try{if(s)s.setItem(k,v)}catch(e){}}
if(g(L,'bp_sayma')==='1'||navigator.webdriver)return;
var v=g(L,'bp_v');if(!v||!/^[a-z0-9]{6,32}$/.test(v)){v=(Date.now().toString(36)+Math.random().toString(36).slice(2,10)).slice(0,24);p(L,'bp_v',v);}
function prm(n){var m=location.search.match(new RegExp('[?&]'+n+'=([^&#]*)','i'));if(!m)return '';try{return decodeURIComponent(m[1].replace(/\\+/g,' '))}catch(e){return m[1]}}
var q=location.search.toLowerCase(),r=(document.referrer||'').toLowerCase(),h=location.hostname.replace(/^www\\./,'');
var k=null,w='';
if(/[?&](gclid|gbraid|wbraid|gad_source|gad_campaignid)=/.test(q)||/[?&]utm_medium=(cpc|ppc|paid)/.test(q)){k='reklam';w=(prm('utm_term')||prm('kw')).slice(0,100);}
else if(r&&r.indexOf(h)===-1){k=/google\\.|googlequicksearchbox/.test(r)?'google':'diger';}
var ss=g(S,'bp_k'),ilk=0,now=Date.now();
if(k){if(ss!==k){ilk=1;}p(S,'bp_k',k);p(S,'bp_w',w);p(L,'bp_son',k+'|'+now+'|'+w);}
else if(ss){k=ss;w=g(S,'bp_w')||'';}
else{var o=(g(L,'bp_son')||'').split('|');if(o.length>=2&&now-(+o[1])<1800000){k=o[0];w=o[2]||'';}else{k='diger';ilk=1;}p(S,'bp_k',k);p(S,'bp_w',w);p(L,'bp_son',k+'|'+now+'|'+w);}
if(!ilk&&g(S,'bp_say')!=='1')ilk=1;p(S,'bp_say','1');
var gc=(prm('gclid')||prm('gbraid')||prm('wbraid')).replace(/[^A-Za-z0-9_-]/g,'').slice(0,100);
function send(t){var f=new FormData();f.append('t',t);f.append('g',t==='ziyaret'?gc:'');f.append('v',v);f.append('k',k);f.append('w',w);f.append('i',t==='ziyaret'&&ilk?'1':'0');f.append('s',location.pathname.slice(0,190));f.append('b',(document.title||'').slice(0,190));
try{if(navigator.sendBeacon&&navigator.sendBeacon(U,f))return;}catch(e){}
try{fetch(U,{method:'POST',body:f,keepalive:true,credentials:'same-origin'});}catch(e){}}
send('ziyaret');
var son={};
function olay(t){var n=Date.now();if(son[t]&&n-son[t]<2000)return;son[t]=n;send(t);}
function tur(u){u=String(u||'').toLowerCase();if(u.indexOf('tel:')===0)return 'ara';if(/wa\\.me\\/|whatsapp\\.com|whatsapp:\\/\\/|com\\.whatsapp/.test(u))return 'wa';return null;}
document.addEventListener('click',function(e){var el=e.target;if(!el||!el.closest)return;var a=el.closest('a[href]');var t=a?tur(a.getAttribute('href')):null;if(t)olay(t);},true);
var wo=window.open;if(typeof wo==='function'){window.open=function(u){var t=tur(u);if(t)olay(t);return wo.apply(window,arguments);};}
var la=location.assign;try{location.assign=function(u){var t=tur(u);if(t)olay(t);return la.call(location,u);};}catch(e){}
}catch(e){}})();
</script>`;

const WA_HER_ZAMAN = true; // true: "Ara" düğmeleri her saat WhatsApp'a döner (Tolga söyleyene kadar). false: sadece aşağıdaki saatlerde.

/* "Ara" düğmeleri WhatsApp'a döner. WA_HER_ZAMAN true ise her saat; false ise sadece İstanbul saatiyle hafta içi 05:30-17:00, hafta sonu 05:00-20:00. O saatlerde müşteriyle WhatsApp'tan yazışılır. */
const WA_SAAT = `<script id="tt-wa-saat">
(function(){try{
var d=new Date(Date.now()+3*3600e3),g=d.getUTCDay(),m=d.getUTCHours()*60+d.getUTCMinutes();
var hs=(g===0||g===6);
var zor=${WA_HER_ZAMAN};
if(!zor&&(hs?(m<300||m>=1200):(m<330||m>=1020)))return;
var W='https://wa.me/905542048253?text='+encodeURIComponent('Merhaba, araç çağırmak istiyorum.');
function cevir(){var a=document.querySelectorAll('a[href^="tel:"]');for(var i=0;i<a.length;i++){var e=a[i],t=(e.textContent||'').trim();
e.setAttribute('href',W);e.setAttribute('target','_blank');e.setAttribute('rel','noopener');e.setAttribute('aria-label',"WhatsApp'tan yaz");
if(/hemen ara/i.test(t))e.textContent="💬 WhatsApp'tan yaz";else if(/(^|\\s)ara$/i.test(t))e.textContent='💬 Yaz';else e.textContent=t.replace('📞','💬')||'💬';}}
cevir();document.addEventListener('DOMContentLoaded',cevir);
}catch(e){}})();
</script>`;

/* ---- PostHog: ziyaret, Ara / WhatsApp tıklaması, reklamdan hızlı çıkış ve ekran kaydı (yazılan bilgiler gizli) ---- */
const PH_ANAHTAR = "phc_kE5b8o8WAGeJGLd3aF3mpAWBmZqbogirLYojESPxBoqB"; // PostHog proje anahtarı (phc_...). Boşsa PostHog hiç yüklenmez.
const PH_KOD = `<script id="tt-ph">
(function(){try{
var L=null,S=null;try{L=window.localStorage}catch(e){}try{S=window.sessionStorage}catch(e){}
function g(s,k){try{return s?s.getItem(k):null}catch(e){return null}}
function p(s,k,v){try{if(s)s.setItem(k,v)}catch(e){}}
if(g(L,'bp_sayma')==='1'||g(L,'tt_izin')==='hayir')return;
var KEY='__PH__',HOST='https://eu.i.posthog.com';
var q=location.search.toLowerCase(),r=(document.referrer||'').toLowerCase(),h=location.hostname.replace(/^www\\./,'');
var reklam=/[?&](gclid|gbraid|wbraid|gad_source|gad_campaignid)=/.test(q)||/[?&]utm_medium=(cpc|ppc|paid)/.test(q);
var tur=reklam?'Google reklamı':(r&&r.indexOf(h)===-1?(/google\\.|googlequicksearchbox/.test(r)?'Google arama':'Başka site'):'');
if(tur)p(S,'tt_tur',tur);else tur=g(S,'tt_tur')||'Doğrudan';
var t0=Date.now()-((window.performance&&performance.now)?Math.round(performance.now()):0);
var ham=g(L,'tt_phid');if(!ham){ham='tt-'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);p(L,'tt_phid',ham);}
var yuklendi=0,bas=0,cikti=0,son={};
!function(t,e){var o,n,p,r;e.__SV||(window.posthog&&window.posthog.__loaded)||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag isFeatureEnabled onFeatureFlags identify setPersonProperties reset get_distinct_id get_session_id get_session_replay_url set_config startSessionRecording stopSessionRecording opt_in_capturing opt_out_capturing has_opted_out_capturing".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
posthog.init(KEY,{api_host:HOST,ui_host:'https://eu.posthog.com',person_profiles:'identified_only',capture_pageview:true,capture_pageleave:true,
session_recording:{maskAllInputs:true,maskTextSelector:'.oneri, .ph-gizli'},loaded:function(){yuklendi=1;}});
posthog.register_for_session({ziyaretci_turu:tur,reklamdan:tur==='Google reklamı'});
function yolla(ad,o){o=o||{};o.sayfa=location.pathname;o.ziyaretci_turu=tur;o.reklamdan=tur==='Google reklamı';try{posthog.capture(ad,o,{transport:'sendBeacon'});}catch(e){}}
function tip(u){u=String(u||'').toLowerCase();if(u.indexOf('tel:')===0)return 'Ara butonu';if(/wa\\.me\\/|whatsapp\\.com|whatsapp:\\/\\/|com\\.whatsapp/.test(u))return 'WhatsApp butonu';return null;}
function olay(t,yazi){var n=Date.now();if(son[t]&&n-son[t]<2000)return;son[t]=n;bas=1;yolla(t,{buton_yazisi:String(yazi||'').trim().slice(0,40)});}
document.addEventListener('click',function(e){var el=e.target;if(!el||!el.closest)return;var a=el.closest('a[href]');var t=a?tip(a.getAttribute('href')):null;if(t)olay(t,a.textContent||a.getAttribute('aria-label'));},true);
var wo=window.open;if(typeof wo==='function'){window.open=function(u){var t=tip(u);if(t)olay(t,'form');return wo.apply(window,arguments);};}
function cik(){if(cikti||bas||!reklam)return;var sn=Date.now()-t0;if(sn>3000)return;cikti=1;
var o={sure_ms:sn,sayfa:location.pathname,ziyaretci_turu:tur,reklamdan:true};
if(yuklendi){try{posthog.capture('Reklamdan hızlı çıkış',o,{transport:'sendBeacon'});return;}catch(e){}}
try{o.$current_url=location.href;o.$process_person_profile=false;navigator.sendBeacon(HOST+'/i/v0/e/',new Blob([JSON.stringify({api_key:KEY,event:'Reklamdan hızlı çıkış',distinct_id:ham,properties:o,timestamp:new Date().toISOString()})],{type:'text/plain'}));}catch(e){}}
addEventListener('pagehide',cik);document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')cik();});
}catch(e){}})();
</script>
<div id="tt-cerez" hidden role="dialog" aria-label="Gizlilik notu"><div class="tc-m"><b>Gizlilik notu</b> Siteyi geliştirmek için ziyaret istatistiği ve ekran kaydı tutuyoruz. Yazdığınız ad, telefon, adres gibi bilgiler kayda geçmez. <a href="/gizlilik/">Ayrıntı</a></div><div class="tc-b"><button type="button" data-c="evet">Tamam</button><button type="button" data-c="hayir">İstemiyorum</button></div></div>
<style>
#tt-cerez{position:fixed;left:10px;right:100px;bottom:calc(96px + env(safe-area-inset-bottom));z-index:60;max-width:520px;padding:12px 14px;border-radius:16px;background:rgba(8,14,28,.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(34,227,242,.35);box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 18px rgba(34,227,242,.12);color:#eaf6ff;font:13.5px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;animation:tcGel .35s ease-out}
#tt-cerez[hidden]{display:none}
#tt-cerez b{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#22e3f2;margin-bottom:3px}
#tt-cerez a{color:#22e3f2}
#tt-cerez .tc-b{display:flex;gap:8px;margin-top:10px}
#tt-cerez button{flex:1;border:0;border-radius:11px;padding:9px 10px;font:700 14px system-ui,sans-serif;cursor:pointer}
#tt-cerez [data-c=evet]{background:linear-gradient(135deg,#22e3f2,#12bccd);color:#04121c}
#tt-cerez [data-c=hayir]{background:transparent;color:#8ea3bf;border:1px solid #1d2c47}
@keyframes tcGel{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){#tt-cerez{animation:none}}
</style>
<script>
(function(){try{var L=null;try{L=window.localStorage}catch(e){}
var k=document.getElementById('tt-cerez');if(!k)return;var v=null;try{v=L&&L.getItem('tt_izin')}catch(e){}
if(v)return;k.hidden=false;
k.addEventListener('click',function(e){var c=e.target&&e.target.getAttribute&&e.target.getAttribute('data-c');if(!c)return;
try{L&&L.setItem('tt_izin',c)}catch(e){}
if(c==='hayir'){try{window.posthog&&posthog.opt_out_capturing();}catch(e){}}
k.hidden=true;});
}catch(e){}})();
</script>`;

/* İstanbul saati (Türkiye'de yaz saati yok: her zaman UTC+3) */
function simdi(ekGun) {
  const d = new Date(Date.now() + 3 * 3600e3 + (ekGun || 0) * 86400e3);
  const s = d.toISOString();
  return { zaman: s.slice(0, 10) + " " + s.slice(11, 19), gun: s.slice(0, 10), saat: d.getUTCHours(), hafta: d.getUTCDay(), ay: d.getUTCMonth(), gunNo: d.getUTCDate(), yil: d.getUTCFullYear() };
}

function kes(s, n) { return String(s == null ? "" : s).slice(0, n); }
function kelimeNorm(w) {
  return kes(String(w || "").replace(/İ/g, "i").replace(/I/g, "ı").replace(/[+"\[\]]/g, " ").toLowerCase().replace(/̇/g, "").replace(/\s+/g, " ").trim(), 100);
}
function tarihMi(g) { return typeof g === "string" && /^\d{4}-\d{2}-\d{2}$/.test(g); }

const BASLIK_YOK = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
function json(o, durum) {
  return new Response(JSON.stringify(o), { status: durum || 200, headers: { "Content-Type": "application/json; charset=utf-8", ...BASLIK_YOK } });
}

/* ---------- Sayaç veritabanı (tek kopya, SQLite) ---------- */
export class Sayac extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS olay (
      id INTEGER PRIMARY KEY AUTOINCREMENT, zaman TEXT NOT NULL, gun TEXT NOT NULL, saat INTEGER NOT NULL DEFAULT 0,
      tur TEXT NOT NULL DEFAULT '', vid TEXT NOT NULL DEFAULT '', kaynak TEXT NOT NULL DEFAULT '', ilk INTEGER NOT NULL DEFAULT 0,
      kelime TEXT NOT NULL DEFAULT '', sayfa TEXT NOT NULL DEFAULT '', baslik TEXT NOT NULL DEFAULT '');
      CREATE INDEX IF NOT EXISTS olay_gun_tur ON olay(gun, tur);
      CREATE TABLE IF NOT EXISTS reklam (gun TEXT NOT NULL, kelime TEXT NOT NULL DEFAULT '', tiklama INTEGER NOT NULL DEFAULT 0,
      gosterim INTEGER NOT NULL DEFAULT 0, mikro INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (gun, kelime));
      CREATE TABLE IF NOT EXISTS ayar (ad TEXT PRIMARY KEY, deger TEXT NOT NULL DEFAULT '');`);
    /* Reklam tıklama kimliği (gclid) kolonu: sunucu sayımı ve sayfa açılma sayımı için */
    let tikVar = false;
    try { tikVar = this.sql.exec("PRAGMA table_info(olay)").toArray().some((r) => r.name === "tik"); } catch (e) {}
    if (!tikVar) { try { this.sql.exec("ALTER TABLE olay ADD COLUMN tik TEXT NOT NULL DEFAULT ''"); } catch (e) {} }
    /* İndeksler: ekran sorguları olay_gun_tur (gün aralığı + tür), sunucu sayımı olay_sunucu (yalnız 'sunucu' satırları) kullanır.
       Eski üç indeks bir kez kaldırılır; yazma hakkı doluysa eskiler kalır, sonraki açılışta yeniden denenir. Veri silinmez. */
    try {
      this.sql.exec("CREATE INDEX IF NOT EXISTS olay_sunucu ON olay(tik) WHERE tur = 'sunucu'");
      for (const ad of ["olay_zaman", "olay_vid", "olay_tik"]) this.sql.exec("DROP INDEX IF EXISTS " + ad);
    } catch (e) {}
    if (!this.ayarAl("tik_ilk")) this.ayarYaz("tik_ilk", simdi().zaman);
  }

  ayarAl(ad) { const r = this.sql.exec("SELECT deger FROM ayar WHERE ad = ?", ad).toArray(); return r.length ? String(r[0].deger) : ""; }
  ayarYaz(ad, deger) { this.sql.exec("INSERT OR REPLACE INTO ayar (ad, deger) VALUES (?, ?)", ad, String(deger)); }

  kaydet(o) {
    const n = simdi();
    if (o.t === "ziyaret") {
      const once = simdi(-20 / 86400);
      const var_ = this.sql.exec("SELECT id FROM olay WHERE gun >= ? AND vid = ? AND tur = 'ziyaret' AND sayfa = ? AND tik = ? AND zaman >= ? LIMIT 1", once.gun, o.v, o.s, o.g || "", once.zaman).toArray();
      if (var_.length) return;
    }
    this.sql.exec("INSERT INTO olay (zaman, gun, saat, tur, vid, kaynak, ilk, kelime, sayfa, baslik, tik) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      n.zaman, n.gun, n.saat, o.t, o.v, o.k, o.i, o.w, o.s, o.b, o.g || "");
    this.temizle(n.gun);
  }

  /* 70 günden eski olaylar günde bir kez silinir (son temizlik günü kayıtlı) */
  temizle(gun) {
    if (this.temizlik === gun) return;
    if (this.ayarAl("temizlik") !== gun) {
      this.sql.exec("DELETE FROM olay WHERE gun < ?", simdi(-70).gun);
      this.ayarYaz("temizlik", gun);
    }
    this.temizlik = gun;
  }

  /* Reklama tıklayan siteye ulaştığı an sunucuda sayılır (sayfa açılmadan çıksa bile). Aynı tıklama bir kez sayılır. */
  sunucu(o) {
    if (!o.g) return;
    if (this.sql.exec("SELECT id FROM olay WHERE tik = ? AND tur = 'sunucu' LIMIT 1", o.g).toArray().length) return;
    const n = simdi();
    this.sql.exec("INSERT INTO olay (zaman, gun, saat, tur, vid, kaynak, ilk, kelime, sayfa, baslik, tik) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      n.zaman, n.gun, n.saat, "sunucu", "", "reklam", 1, o.w || "", o.s || "", "", o.g);
  }

  ozet(a, b) {
    const r = this.sql.exec(`SELECT
      COUNT(DISTINCT CASE WHEN tur = 'ziyaret' THEN vid END) AS ziyaretci,
      COUNT(DISTINCT CASE WHEN tur = 'ziyaret' AND kaynak = 'reklam' THEN vid END) AS reklam,
      COUNT(DISTINCT CASE WHEN tur = 'ziyaret' AND kaynak = 'google' THEN vid END) AS google,
      COUNT(DISTINCT CASE WHEN tur = 'ziyaret' AND kaynak = 'diger' THEN vid END) AS diger,
      COUNT(DISTINCT CASE WHEN tur = 'ara' THEN vid END) AS ara,
      COUNT(DISTINCT CASE WHEN tur = 'wa' THEN vid END) AS wa,
      COUNT(DISTINCT CASE WHEN tur = 'ara' AND kaynak = 'reklam' THEN vid END) AS r_ara,
      COUNT(DISTINCT CASE WHEN tur = 'wa' AND kaynak = 'reklam' THEN vid END) AS r_wa,
      COUNT(DISTINCT CASE WHEN tur IN ('ara','wa') AND kaynak = 'reklam' THEN vid END) AS r_iletisim,
      COUNT(DISTINCT CASE WHEN tur = 'sunucu' THEN tik END) AS s_tik,
      COUNT(DISTINCT CASE WHEN tur = 'ziyaret' AND kaynak = 'reklam' AND tik <> '' THEN tik END) AS r_tik,
      COUNT(DISTINCT CASE WHEN tur = 'ziyaret' AND kaynak = 'reklam' AND tik <> '' THEN vid END) AS r_tik_kisi
      FROM olay WHERE gun BETWEEN ? AND ?`, a, b).one();
    const out = {};
    for (const f of ["ziyaretci", "reklam", "google", "diger", "ara", "wa", "r_ara", "r_wa", "r_iletisim", "s_tik", "r_tik", "r_tik_kisi"]) out[f] = Number(r[f]) || 0;
    return out;
  }

  reklamOzet(a, b) {
    const r = this.sql.exec("SELECT COALESCE(SUM(tiklama),0) AS t, COALESCE(SUM(gosterim),0) AS g, COALESCE(SUM(mikro),0) AS m FROM reklam WHERE kelime = '*' AND gun BETWEEN ? AND ?", a, b).one();
    const ara = this.sql.exec("SELECT COALESCE(SUM(tiklama),0) AS t FROM reklam WHERE kelime = '#ara' AND gun BETWEEN ? AND ?", a, b).one();
    return { ara: Number(ara.t) || 0, tiklama: Number(r.t) || 0, gosterim: Number(r.g) || 0, maliyet: Math.round((Number(r.m) || 0) / 1e4) / 100 };
  }

  veri(p) {
    if (["bugun", "dun", "7", "30"].indexOf(p) < 0) p = "bugun";
    const gun = (x) => simdi(x).gun;
    const X = { bugun: [0, 0, -1, -1], dun: [-1, -1, -2, -2], "7": [-6, 0, -13, -7], "30": [-29, 0, -59, -30] }[p];
    const a = gun(X[0]), b = gun(X[1]);

    const saatler = new Array(24).fill(0);
    for (const r of this.sql.exec("SELECT saat, COUNT(DISTINCT vid) AS n FROM olay WHERE tur = 'ziyaret' AND gun BETWEEN ? AND ? GROUP BY saat", a, b)) {
      const h = Number(r.saat);
      if (h >= 0 && h < 24) saatler[h] = Number(r.n);
    }
    const sayfalar = this.sql.exec("SELECT sayfa, MAX(baslik) AS baslik, COUNT(DISTINCT vid) AS n FROM olay WHERE tur = 'ziyaret' AND gun BETWEEN ? AND ? GROUP BY sayfa ORDER BY n DESC LIMIT 6", a, b)
      .toArray().map((r) => ({ sayfa: r.sayfa, baslik: r.baslik, n: Number(r.n) }));

    const kel = {};
    for (const r of this.sql.exec(`SELECT kelime,
      COUNT(DISTINCT CASE WHEN tur = 'ziyaret' THEN vid END) AS giren,
      COUNT(DISTINCT CASE WHEN tur = 'ara' THEN vid END) AS ara,
      COUNT(DISTINCT CASE WHEN tur = 'wa' THEN vid END) AS wa,
      COUNT(DISTINCT CASE WHEN tur IN ('ara','wa') THEN vid END) AS iletisim
      FROM olay WHERE kaynak = 'reklam' AND kelime <> '' AND tur <> 'sunucu' AND gun BETWEEN ? AND ? GROUP BY kelime`, a, b)) {
      kel[r.kelime] = { kelime: r.kelime, maliyet: 0, tiklama: 0, giren: Number(r.giren), ara: Number(r.ara), wa: Number(r.wa), iletisim: Number(r.iletisim) };
    }
    /* Sayaç kurulmadan önceki günlerde arama sayılmadığı için maliyet hesabı kurulum gününden başlar */
    const ilkR = this.sql.exec("SELECT MIN(gun) AS g FROM olay").one();
    const ilk = ilkR && ilkR.g ? String(ilkR.g) : "";
    const ea = ilk !== "" && ilk > a ? ilk : a;
    for (const r of this.sql.exec("SELECT kelime, SUM(tiklama) AS t, SUM(mikro) AS m FROM reklam WHERE kelime <> '*' AND kelime <> '#ara' AND gun BETWEEN ? AND ? GROUP BY kelime", ea, b)) {
      if (!kel[r.kelime]) kel[r.kelime] = { kelime: r.kelime, maliyet: 0, tiklama: 0, giren: 0, ara: 0, wa: 0, iletisim: 0 };
      kel[r.kelime].maliyet = Math.round((Number(r.m) || 0) / 1e4) / 100;
      kel[r.kelime].tiklama = Number(r.t) || 0;
    }
    const kelimeler = Object.values(kel).sort((x, y) => (y.maliyet - x.maliyet) || (y.iletisim - x.iletisim) || (y.giren - x.giren)).slice(0, 15);

    const reklamVar = Number(this.sql.exec("SELECT COUNT(*) AS n FROM reklam WHERE kelime = '*'").one().n) > 0;
    const son = this.sql.exec("SELECT zaman, tur, kaynak, kelime, sayfa, baslik FROM olay WHERE tur IN ('ara','wa') OR (tur = 'ziyaret' AND ilk = 1) ORDER BY id DESC LIMIT 12").toArray();
    const son5 = simdi(-5 / 1440);
    const canli = Number(this.sql.exec("SELECT COUNT(DISTINCT vid) AS n FROM olay WHERE gun >= ? AND zaman >= ? AND tur <> 'sunucu'", son5.gun, son5.zaman).one().n) || 0;
    const toplam = Number(this.sql.exec("SELECT COUNT(*) AS n FROM olay WHERE tur <> 'sunucu'").one().n) || 0;

    const n = simdi();
    const AY = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
    const GN = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
    return {
      p, ozet: this.ozet(a, b), onceki: this.ozet(gun(X[2]), gun(X[3])), saatler, sayfalar, kelimeler,
      reklam: {
        var: reklamVar, son: this.ayarAl("ads_son"), butce: Math.round((Number(this.ayarAl("ads_butce")) || 0) / 1e4) / 100,
        simdi: this.reklamOzet(a, b), eslesen: this.reklamOzet(ea, b), kisitli: ea !== a, ilk, onceki: this.reklamOzet(gun(X[2]), gun(X[3])),
      },
      son, canli, toplam, bugun: gun(0), dun: gun(-1), tik_ilk: this.ayarAl("tik_ilk"),
      tarih_yazi: n.gunNo + " " + AY[n.ay] + " " + n.yil + ", " + GN[n.hafta], saat_yazi: n.zaman.slice(11, 16),
    };
  }

  /* Google Ads verisi: gelen satırlar mevcutla karşılaştırılır; yalnız değişen/yeni satır yazılır, artık gelmeyen kelime satırı silinir */
  ads(d) {
    const satir = {};
    let enkucuk = "", ng = 0, nk = 0;
    for (const g of (Array.isArray(d.gunler) ? d.gunler : []).slice(0, 70)) {
      if (!Array.isArray(g) || g.length < 4 || !tarihMi(g[0])) continue;
      satir[g[0] + "|*"] = [g[0], "*", Math.round(+g[1] || 0), Math.round(+g[2] || 0), Math.max(0, Math.round(+g[3] || 0))];
      ng++;
    }
    for (const g of (Array.isArray(d.aramalar) ? d.aramalar : []).slice(0, 70)) {
      if (!Array.isArray(g) || g.length < 2 || !tarihMi(g[0])) continue;
      satir[g[0] + "|#ara"] = [g[0], "#ara", Math.max(0, Math.round(+g[1] || 0)), 0, 0];
    }
    if (d.kelime_var) {
      const top = {};
      for (const g of (Array.isArray(d.kelimeler) ? d.kelimeler : []).slice(0, 8000)) {
        if (!Array.isArray(g) || g.length < 5 || !tarihMi(g[0])) continue;
        const w = kelimeNorm(g[1]);
        if (!w || w === "*" || w === "#ara") continue;
        const key = g[0] + "|" + w;
        if (!top[key]) top[key] = [g[0], w, 0, 0, 0];
        top[key][2] += Math.round(+g[2] || 0);
        top[key][3] += Math.round(+g[3] || 0);
        top[key][4] += Math.max(0, +g[4] || 0);
        if (enkucuk === "" || g[0] < enkucuk) enkucuk = g[0];
      }
      for (const key in top) { top[key][4] = Math.round(top[key][4]); satir[key] = top[key]; nk++; }
      for (const key in satir) if (enkucuk === "" || satir[key][0] < enkucuk) enkucuk = satir[key][0];
    }
    let ilkGun = enkucuk;
    for (const key in satir) if (ilkGun === "" || satir[key][0] < ilkGun) ilkGun = satir[key][0];
    const eski = {};
    if (ilkGun !== "") for (const r of this.sql.exec("SELECT gun, kelime, tiklama, gosterim, mikro FROM reklam WHERE gun >= ?", ilkGun).toArray()) eski[r.gun + "|" + r.kelime] = r;
    if (enkucuk !== "") {
      for (const key in eski) {
        const r = eski[key];
        if (r.kelime !== "*" && r.kelime !== "#ara" && r.gun >= enkucuk && !satir[key]) this.sql.exec("DELETE FROM reklam WHERE gun = ? AND kelime = ?", r.gun, r.kelime);
      }
    }
    for (const key in satir) {
      const v = satir[key], r = eski[key];
      if (r && Number(r.tiklama) === v[2] && Number(r.gosterim) === v[3] && Number(r.mikro) === v[4]) continue;
      if (r) this.sql.exec("UPDATE reklam SET tiklama = ?, gosterim = ?, mikro = ? WHERE gun = ? AND kelime = ?", v[2], v[3], v[4], v[0], v[1]);
      else this.sql.exec("INSERT OR REPLACE INTO reklam (gun, kelime, tiklama, gosterim, mikro) VALUES (?,?,?,?,?)", v[0], v[1], v[2], v[3], v[4]);
    }
    this.ayarYaz("ads_son", simdi().zaman);
    const butce = String(Math.max(0, Math.round(+d.butce || 0)));
    if (d.butce != null && this.ayarAl("ads_butce") !== butce) this.ayarYaz("ads_butce", butce);
    this.sql.exec("DELETE FROM reklam WHERE gun < ?", simdi(-70).gun);
    return { ok: true, gun: ng, kelime: nk };
  }
}

function sayac(env) { return env.SAYAC.get(env.SAYAC.idFromName("tt")); }
// Anahtar karşılaştırması: süreye göre ipucu vermesin; değerler hiçbir yere yazılmaz
function ayni(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let f = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) f |= x[i] ^ (y[i % (y.length || 1)] || 0);
  return f === 0;
}
// Geçiş ayarı (depoda "piyasa-ayar"): eskiAnahtarPay = eski açık anahtarla da şoför payı dönsün mü (varsayılan: evet). 30 sn bellekte.
let ayarBellek = { zaman: 0, ayar: null };
async function piyasaAyar(env) {
  if (Date.now() - ayarBellek.zaman > 30e3) {
    let a = ayarBellek.ayar;
    try { a = (await masaAl(env).piyasaOku("piyasa-ayar")) || {}; } catch (e) {}
    ayarBellek = { zaman: Date.now(), ayar: a };
  }
  const a = ayarBellek.ayar || {};
  return { eskiAnahtarPay: a.eskiAnahtarPay !== false };
}
// Fiyat servisine (/api/fiyat) giriş: gizli anahtarlar ya da eski açık anahtar (asistanın eski sürümü için her zaman açık)
function fiyatAnahtari(k, env) { return ayni(k, env.SOFOR_ANAHTAR) || ayni(k, env.ISLER_ANAHTAR) || ayni(k, ANAHTAR); }
// Şoför payı / komisyon: SOFOR_ANAHTAR ya da ISLER_ANAHTAR ile her zaman; eski açık anahtarla yalnız geçiş ayarı açıkken
async function payAnahtari(k, env) {
  if (ayni(k, env.SOFOR_ANAHTAR) || ayni(k, env.ISLER_ANAHTAR)) return true;
  if (ayni(k, ANAHTAR)) { try { return (await piyasaAyar(env)).eskiAnahtarPay; } catch (e) { return true; } }
  return false;
}

// Fiyat cevabına eklenir: ekonomik fiyat piyasa tablosundaki satırdan geldiyse tablo: true, tarifeden geldiyse false (gidiş-dönüşte gidiş yolu)
const tabloAlani = (o) => (o && o.fiyatlar ? { ...o, tablo: o.kaynak === "tablo" } : o);

// Site formu IP sınırı: çalışan kopyanın belleğinde tutulur, veritabanına yazılmaz (IP başına 1 saatlik pencerede en çok ust istek)
const ipSayim = new Map();
function ipSinir(ip, sure, ust) {
  const n = Date.now(), r = ipSayim.get(ip);
  if (r && r.bitis >= n) { if (r.adet >= ust) return false; r.adet++; return true; }
  if (ipSayim.size >= 5000) { for (const [k, v] of ipSayim) if (v.bitis < n) ipSayim.delete(k); if (ipSayim.size >= 5000) ipSayim.clear(); }
  ipSayim.set(ip, { adet: 1, bitis: n + sure });
  return true;
}

async function olayAl(request, env) {
  const bos = new Response(null, { status: 204, headers: BASLIK_YOK });
  const ua = request.headers.get("user-agent") || "";
  if (!ua || BOT.test(ua)) return bos;
  let f;
  try { f = await request.formData(); } catch (e) { return bos; }
  const t = String(f.get("t") || "");
  if (["ziyaret", "ara", "wa"].indexOf(t) < 0) return bos;
  const v = String(f.get("v") || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 32);
  if (v.length < 6) return bos;
  let k = String(f.get("k") || "");
  if (["reklam", "google", "diger"].indexOf(k) < 0) k = "diger";
  const o = {
    t, v, k, i: String(f.get("i")) === "1" ? 1 : 0,
    w: k === "reklam" ? kelimeNorm(f.get("w")) : "",
    s: kes(f.get("s"), 190), b: kes(f.get("b"), 190),
    g: k === "reklam" ? String(f.get("g") || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100) : "",
  };
  try { await sayac(env).kaydet(o); } catch (e) {}
  return bos;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname !== ANA && !url.hostname.endsWith(".workers.dev") && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
      url.protocol = "https:";
      url.hostname = ANA;
      url.port = "";
      return Response.redirect(url.toString(), 301);
    }

    if (url.pathname === "/s/say" && request.method === "POST") return olayAl(request, env);
    if (url.pathname === "/s/veri") {
      if (url.searchParams.get("k") !== ANAHTAR) return json({ hata: "yetki" }, 403);
      try { return json(await sayac(env).veri(String(url.searchParams.get("p") || "bugun"))); } catch (e) { return json({ hata: "gecici" }, 503); }
    }
    if (url.pathname === "/s/ads" && request.method === "POST") {
      let d = null;
      try { d = await request.json(); } catch (e) {}
      if (!d || d.k !== ANAHTAR) return json({ ok: false, hata: "yetki" }, 403);
      try { return json(await sayac(env).ads(d)); } catch (e) { return json({ ok: false, hata: "gecici" }, 503); }
    }
    if (url.pathname === "/api/sohbet" && request.method === "POST") return sohbet(request, env, ctx);
    if (url.pathname === "/api/isler" || url.pathname === "/api/sohbetler") return islerApi(request, env, url);
    if (url.pathname === "/api/fiyat-tablo" && request.method === "POST") {
      let d = null; try { d = await request.json(); } catch (e) {}
      const c = Array.isArray(d && d.c) ? d.c.filter((x) => Array.isArray(x) && x.length === 2).map((x) => [String(x[0]).slice(0, 60), String(x[1]).slice(0, 60)]) : [];
      return json({ f: tabloFiyatlari(c, new Date(), await piyasaAl(env).catch(() => null), await artisAl(env).catch(() => null)) });
    }
    if (url.pathname === "/api/fiyat-site") {
      const ip = request.headers.get("cf-connecting-ip") || "?";
      if (!ipSinir(ip, 3600e3, 300)) return json({ hata: "cok_istek" }, 429);
      const q = url.searchParams, nk = (v) => { const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(v || ""); return m ? { lat: m[1], lon: m[2] } : {}; };
      const A = { adres: (q.get("a") || "").slice(0, 160), ...nk(q.get("al")) }, B = { adres: (q.get("b") || "").slice(0, 160), ...nk(q.get("bl")) };
      const zs = q.get("zaman");
      let z = zs && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(zs) ? new Date(zs.slice(0, 16) + ":00+03:00") : new Date();
      if (isNaN(z.getTime()) || z.getTime() < Date.now()) z = new Date();
      // İsteğe bağlı gidiş-dönüş: donus=YYYY-AA-GGTSS:DD (dönüş saati) → dönüş yolu ayrıca hesaplanır; toplam = gidiş + dönüş.
      // bekle=DK: dönüş saati yerine varıştan sonraki bekleme (0 = hemen dönüş); dönüş saati = gidiş saati + yol süresi + bekleme
      const ds = q.get("donus");
      let dz = ds && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(ds) ? new Date(ds.slice(0, 16) + ":00+03:00") : null;
      if (dz && (isNaN(dz.getTime()) || dz.getTime() < z.getTime())) dz = null;
      const bk = !dz && /^\d{1,4}$/.test(q.get("bekle") || "") ? Math.min(1440, +q.get("bekle")) : null;
      // kaynak: sitenin kendi formu (tarayıcıdan aynı siteden) ya da dışarıdan fiyat servisi (Oto Asistan vb.)
      const sf = request.headers.get("sec-fetch-site") || "", rf = request.headers.get("referer") || "";
      const kaynak = sf === "same-origin" || rf.indexOf("://" + ANA + "/") > 0 ? "site formu" : "fiyat-site";
      // Şoför payı ve komisyon yalnız geçerli anahtarla (k=) gelen isteğe döner; site formu anahtarsızdır, müşteri görmez
      // taslak=1: form yazılırken gelen ara istek; fiyat aynı hesaplanır, sabitleme ve hesap kaydı yazılmaz. Anahtarlı istek her zaman kesindir
      const taslak = q.get("taslak") === "1" && !q.get("k");
      const yetkili = await payAnahtari(q.get("k"), env), cik = (o) => json(tabloAlani(yetkili ? o : gizle(o)));
      // ham=1: artışsız fiyat (uygulama artışı kendisi ekler)
      const ham = q.get("ham") === "1";
      try {
        if (!dz && bk === null) return cik(await fiyatHesapla(A, B, z, env, kaynak, null, taslak, ham));
        const gs = fiyatHesapla(A, B, z, env, kaynak, null, taslak, ham);
        if (!dz) { const g0 = await gs; if (g0.hata) return cik(g0); dz = beklemeliDonus(z, g0.dakika, bk); }
        const [g, d] = await Promise.all([gs, fiyatHesapla(B, A, dz, env, kaynak, null, taslak, ham)]);
        if (g.hata) return cik(g);
        if (d.hata) return cik({ ...g, donusHata: d.hata });
        const gd = await gidisDonusHesap(g, d, env);
        return cik({ ...g, donus: { nereden: d.nereden, nereye: d.nereye, km: d.km, dakika: d.dakika, fiyatlar: d.fiyatlar, trafik: d.trafik, hizliYol: d.hizliYol, secilenYol: d.secilenYol, yolSecenek: d.yolSecenek, kusUcusu: d.kusUcusu, kmDuzeltme: d.kmDuzeltme, karsiYaka: d.karsiYaka, noktalar: d.noktalar,
            kaynak: d.kaynak, kaynakArac: d.kaynakArac, soforPayi: d.soforPayi, komisyon: d.komisyon, piyasa: d.piyasa, artis: d.artis },
          gidisDonus: gd.gidisDonus, indirimYuzde: 0, donusZaman: istDakika(dz), gidisDonusKaynak: gd.kaynak, gidisDonusPay: gd.soforPayi ? { soforPayi: gd.soforPayi, komisyon: gd.komisyon } : undefined });
      } catch (e) { return json({ hata: "hesaplanamadi" }, 500); }
    }
    if (url.pathname === "/api/fiyat") {
      if (!fiyatAnahtari(url.searchParams.get("k"), env)) return json({ hata: "yetki" }, 403);
      const parca = (on) => ({ il: url.searchParams.get(on + "_il") || "", ilce: url.searchParams.get(on + "_ilce") || "", mahalle: url.searchParams.get(on + "_mahalle") || "", adres: url.searchParams.get(on) || url.searchParams.get(on + "_adres") || "" });
      const zs = url.searchParams.get("zaman");
      const z = zs && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(zs) ? new Date(zs.slice(0, 16) + ":00+03:00") : new Date();
      const yetkili = await payAnahtari(url.searchParams.get("k"), env);
      try { const r = await fiyatHesapla(parca("nereden"), parca("nereye"), z, env, "fiyat-api", null, false, url.searchParams.get("ham") === "1"); return json(tabloAlani(yetkili ? r : gizle(r))); } catch (e) { return json({ hata: "hesaplanamadi" }, 500); }
    }
    // Uygulamadan gelen fiyat artışı: POST {"genel": 0-200, "bolgeler": [...]}; her istek öncekinin yerine geçer (bkz. artisDenetle)
    if (url.pathname === "/api/artis") {
      if (!env.ISLER_ANAHTAR || !ayni(url.searchParams.get("k"), env.ISLER_ANAHTAR)) return json({ hata: "yetki" }, 403);
      if (request.method !== "POST") return json({ hata: "yontem" }, 405);
      const govde = await request.text();
      if (govde.length > 1e6) return json({ tamam: false, hata: "gövde çok büyük" }, 413);
      let d = null;
      try { d = JSON.parse(govde); } catch (e) { return json({ tamam: false, hata: "gövde geçerli JSON değil" }, 400); }
      const r = artisDenetle(d);
      if (!r.ok) return json({ tamam: false, hata: r.hata }, 400);
      try { await masaAl(env).depoYaz("artis", { zaman: Date.now(), ...r.kayit }); } catch (e) { return json({ tamam: false, hata: "gecici" }, 503); }
      artisBellekSil();
      return json({ tamam: true });
    }
    // Şoför payı geçiş ayarı: GET durum; PUT/POST {"eskiAnahtarPay": true|false} (false = eski açık anahtarla şoför payı dönmez)
    if (url.pathname === "/api/piyasa-ayar") {
      if (!env.ISLER_ANAHTAR || !ayni(url.searchParams.get("k"), env.ISLER_ANAHTAR)) return json({ hata: "yetki" }, 403);
      const m = masaAl(env);
      if (request.method === "PUT" || request.method === "POST") {
        let d = null;
        try { d = JSON.parse(await request.text()); } catch (e) {}
        if (!d || typeof d.eskiAnahtarPay !== "boolean") return json({ ok: false, hata: "gövde {\"eskiAnahtarPay\": true|false} olmalı" }, 400);
        await m.depoYaz("piyasa-ayar", { eskiAnahtarPay: d.eskiAnahtarPay });
        ayarBellek = { zaman: 0, ayar: null };
      } else if (request.method !== "GET") return json({ hata: "yontem" }, 405);
      const a = (await m.piyasaOku("piyasa-ayar")) || {}, zaman = await m.piyasaZaman("piyasa-ayar");
      return json({ ok: true, eskiAnahtarPay: a.eskiAnahtarPay !== false, soforAnahtarTanimli: !!env.SOFOR_ANAHTAR,
        guncelleme: zaman ? new Date(zaman + 3 * 3600e3).toISOString().slice(0, 19).replace("T", " ") : null });
    }
    // Piyasa tablosu (şoför payı): PUT/POST yükler (önceki "piyasa-onceki" olarak saklanır), GET okur (&ozet=1: sürüm, tarih, yol sayısı)
    if (url.pathname === "/api/piyasa") {
      if (!env.ISLER_ANAHTAR || url.searchParams.get("k") !== env.ISLER_ANAHTAR) return json({ hata: "yetki" }, 403);
      const m = masaAl(env);
      if (request.method === "PUT" || request.method === "POST") {
        let d = null;
        try { d = JSON.parse(await request.text()); } catch (e) { return json({ ok: false, hata: "json", ayrinti: ["gövde geçerli JSON değil"] }, 400); }
        const r = piyasaDenetle(d);
        if (!r.ok) return json({ ok: false, hata: "denetim", ayrinti: r.hatalar }, 400);
        const y = await m.piyasaYaz(r.kayit);
        piyasaBellekSil();
        return json({ ok: true, surum: r.kayit.surum, tarih: r.kayit.tarih, yol: r.yol, onceki: y.onceki });
      }
      if (request.method !== "GET") return json({ hata: "yontem" }, 405);
      const ad = url.searchParams.get("onceki") ? "piyasa-onceki" : "piyasa";
      const k = await m.piyasaOku(ad);
      if (!k) return json({ kayit: null, not: "piyasa kaydı yok: fiyatlar tamamen tarifeden" });
      const d = piyasaDenetle(k), zaman = await m.piyasaZaman(ad);
      const yuklenme = zaman ? new Date(zaman + 3 * 3600e3).toISOString().slice(0, 19).replace("T", " ") : null;
      if (url.searchParams.get("ozet")) return json({ surum: k.surum, tarih: k.tarih, yol: d.ok ? d.yol : 0, gecerli: d.ok, yuklenme });
      return json({ kayit: k, gecerli: d.ok, yol: d.ok ? d.yol : 0, yuklenme, hatalar: d.ok ? undefined : d.hatalar });
    }
    // Fiyat hesap kaydı (son 14 gün): GET /api/fiyat-kayit?k=ISLER_ANAHTAR&gun=7
    if (url.pathname === "/api/fiyat-kayit") {
      if (!env.ISLER_ANAHTAR || url.searchParams.get("k") !== env.ISLER_ANAHTAR) return json({ hata: "yetki" }, 403);
      const gun = parseInt(url.searchParams.get("gun"), 10) || 7;
      return json({ kayitlar: await masaAl(env).fiyatKayitlar(gun) });
    }
    if (url.searchParams.has("isler")) {
      if (!env.ISLER_ANAHTAR || url.searchParams.get("isler") !== env.ISLER_ANAHTAR) return new Response("Bulunamadı", { status: 404 });
      return new Response(islerEkrani(env, env.ISLER_ANAHTAR), { headers: { "Content-Type": "text/html; charset=utf-8", ...BASLIK_YOK } });
    }
    if (url.searchParams.has("sayac")) {
      if (url.searchParams.get("sayac") !== ANAHTAR) return new Response("Bulunamadı", { status: 404 });
      const html = EKRAN.replace("__U__", JSON.stringify("/s/veri")).replace("__K__", JSON.stringify(ANAHTAR));
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", ...BASLIK_YOK } });
    }

    if (request.method === "GET") {
      const gc = String(url.searchParams.get("gclid") || url.searchParams.get("gbraid") || url.searchParams.get("wbraid") || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100);
      const ua = request.headers.get("user-agent") || "";
      if (gc && ua && !BOT.test(ua)) {
        const w = kelimeNorm(url.searchParams.get("kw") || url.searchParams.get("utm_term") || "");
        ctx.waitUntil(sayac(env).sunucu({ g: gc, w, s: kes(url.pathname, 190) }).catch(() => {}));
      }
    }

    const res = await env.ASSETS.fetch(request);
    const tip = res.headers.get("content-type") || "";
    if (res.status !== 200 || tip.indexOf("text/html") < 0) return res;
    const deneme = url.searchParams.get("deneme");
    const cerez = request.headers.get("cookie") || "";
    const panelAcik = deneme !== "0" && ((PANEL_HERKES && !!env.ASISTAN_ANAHTAR) || deneme === "1" || /(^|;\s*)tt_deneme=1/.test(cerez));
    const ph = PH_ANAHTAR && /^phc_[A-Za-z0-9]{20,80}$/.test(PH_ANAHTAR) ? PH_KOD.replace("__PH__", PH_ANAHTAR) : "";
    const cikti = new HTMLRewriter()
      .on("body", { element(e) { e.append(WA_SAAT + IZCI + ph + (panelAcik ? PANEL : ""), { html: true }); } })
      .on("footer", { element(e) { if (ph) e.append(' · <a href="/gizlilik/" style="color:#b8bcc5">Gizlilik</a>', { html: true }); } })
      .transform(res);
    if (deneme === "1" || deneme === "0") {
      const h = new Headers(cikti.headers);
      h.append("Set-Cookie", "tt_deneme=" + (deneme === "1" ? "1; Max-Age=2592000" : "0; Max-Age=0") + "; Path=/; Secure; SameSite=Lax");
      h.set("Cache-Control", "no-store");
      return new Response(cikti.body, { status: cikti.status, headers: h });
    }
    return cikti;
  },
};
