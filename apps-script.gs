/**
 * apps-script.gs — TStore 3D
 * Sifarişi "Orders" vərəqinə yazır, sahibə və (e-poçt yazılıbsa) müştəriyə Gmail ilə məktub göndərir.
 *
 * QURAŞDIRMA: Google Sheets → Extensions → Apps Script → bu kodu yapışdırın → Deploy → New deployment →
 * Web app (Execute as: Me, Who has access: Anyone) → /exec ünvanını store.js-dəki GOOGLE_ORDERS_SCRIPT_URL-ə qoyun.
 * Kodu sonradan dəyişsəniz: Deploy → Manage deployments → Edit → New version.
 */
const CONFIG = {
  OWNER_EMAIL: "", // boş qalsa, skriptin sahibinin (sizin) Gmail ünvanı istifadə olunur
  SHOP_NAME: "TStore 3D",
  SHEET_NAME: "Orders",
  SPREADSHEET_ID: "", // boş qalsa, skript bağlı olduğu cədvəldən istifadə edir
  TIMEZONE: "Asia/Baku",
  HOLD_HOURS: 48,
  MAX_ORDERS_PER_HOUR: 30, // saytdan kənar sui-istifadəyə qarşı limit
};

const STATUS_PENDING = "Zəng gözlənilir";
const CALL_NOTICE =
  "Doğrulama məqsədilə sizə zəng ediləcək. Zəhmət olmasa bunu nəzərə alın: əgər zəngə cavab gəlməsə, 48 saat ərzində geri dönüş edilməlidir, əks halda sifariş avtomatik ləğv ediləcək.";
const PAYMENT_NOTE = "Ödəniş saytda alınmır. Məbləği mağaza sizinlə əlaqə saxlayaraq alacaq.";
const HEADERS = ["İzləmə kodu", "Tarix", "Müştəri adı", "Telefon", "E-poçt", "Ünvan", "Qeyd", "Məhsullar", "Məbləğ (AZN)", "Status", "Son geri dönüş", "Mail"];

function doGet() {
  return json_({ ok: true, service: CONFIG.SHOP_NAME });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, error: "Server məşğuldur, yenidən cəhd edin." });
  try {
    const o = parseOrder_(e);
    const sheet = getSheet_();
    if (findRow_(sheet, o.trackingCode)) return json_({ ok: true, duplicate: true }); // təkrar göndərmə: yeni sətir/məktub yoxdur
    checkRate_();

    const row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, HEADERS.length).setNumberFormat("@").setValues([toRow_(o)]); // "@" = düz mətn (formula yazılmasın)
    sheet.getRange(row, 9).setNumberFormat("0.##").setValue(o.total);

    const mail = {
      owner: trySend_(() => sendOwnerMail_(o)),
      customer: !o.email ? "skipped" : !o.emailValid ? "invalid" : trySend_(() => sendCustomerMail_(o)),
    };
    sheet.getRange(row, HEADERS.length).setValue("sahib: " + mail.owner + " | müştəri: " + mail.customer);
    return json_({ ok: true, mail: mail });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function parseOrder_(e) {
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (_) {
    throw new Error("Yanlış sorğu formatı");
  }
  const s = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, max);
  const c = d.customer || {};
  const a = d.delivery || {};
  const o = {
    trackingCode: s(d.trackingCode, 20),
    name: s(c.name, 100),
    phone: s(c.phone, 20),
    email: s(c.email, 120).toLowerCase(),
    note: s(a.note, 300),
  };
  if (!/^TRK-\d{6}$/.test(o.trackingCode)) throw new Error("Yanlış izləmə kodu");
  if (!o.name) throw new Error("Ad boşdur");
  if (!/^\+994 \d{2} \d{3} \d{2} \d{2}$/.test(o.phone)) throw new Error("Yanlış telefon formatı");
  o.emailValid = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(o.email);
  o.address = [a.city, a.district, a.address].map((x) => s(x, 150)).filter(Boolean).join(", ");
  if (!o.address) throw new Error("Ünvan boşdur");

  const items = (Array.isArray(d.items) ? d.items : [])
    .slice(0, 50)
    .map((i) => ({ name: s(i.name, 120), qty: Math.max(1, Math.min(999, Math.floor(Number(i.qty)) || 1)), price: Math.max(0, Number(i.price) || 0) }))
    .filter((i) => i.name);
  if (!items.length) throw new Error("Məhsul yoxdur");
  o.itemsText = items.map((i) => i.name + " × " + i.qty + " (" + i.price + " AZN)").join("\n");
  o.total = items.reduce((sum, i) => sum + i.price * i.qty, 0); // məbləği serverdə yenidən hesablayırıq

  const now = Date.now();
  const ts = Number(d.createdAt);
  o.createdAt = ts > now - 7 * 864e5 && ts < now + 36e5 ? ts : now;
  o.expiresAt = o.createdAt + CONFIG.HOLD_HOURS * 36e5;
  return o;
}

function toRow_(o) {
  return [o.trackingCode, fmt_(o.createdAt), o.name, o.phone, o.email, o.address, o.note, o.itemsText, o.total, STATUS_PENDING, fmt_(o.expiresAt), "göndərilir..."];
}

function getSheet_() {
  const ss = CONFIG.SPREADSHEET_ID ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(CONFIG.SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function findRow_(sheet, code) {
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const hit = sheet.getRange(2, 1, last - 1, 1).createTextFinder(code).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}

function checkRate_() {
  const cache = CacheService.getScriptCache();
  const key = "orders_" + Math.floor(Date.now() / 36e5);
  const n = Number(cache.get(key) || 0);
  if (n >= CONFIG.MAX_ORDERS_PER_HOUR) throw new Error("Çox sayda sifariş sorğusu. Bir az sonra yenidən cəhd edin.");
  cache.put(key, String(n + 1), 3600);
}

// MƏKTUBLAR
function sendOwnerMail_(o) {
  const to = CONFIG.OWNER_EMAIL || Session.getEffectiveUser().getEmail();
  const rows = baseRows_(o).concat([
    ["Telefon", o.phone],
    ["E-poçt", o.email || "yazılmayıb"],
    ["Zəng / 48 saat", "Müştəriyə zəng edib təsdiqləyin. Cavab gəlməzsə müştəri 48 saat ərzində geri dönməlidir, əks halda sifariş saytda avtomatik ləğv olunur (son tarix: " + fmt_(o.expiresAt) + ")."],
    ["Ödəniş", "Saytda alınmır: məbləği müştəri ilə əlaqə saxlayıb özünüz alırsınız."],
    ["Yoxlama", "Qiymətlər müştərinin brauzerindən gəlir. Zəng zamanı məbləği məhsul cədvəli ilə yoxlayın."],
  ]);
  const opts = o.emailValid ? { replyTo: o.email } : {};
  sendMail_(to, "[" + CONFIG.SHOP_NAME + "] Yeni sifariş " + o.trackingCode + " — " + o.total + " AZN", "Yeni sifariş daxil oldu.", rows, "Statusu Tracking vərəqində izləmə koduna görə yeniləyin.", opts);
}

function sendCustomerMail_(o) {
  const outro = [CALL_NOTICE, "Son tarix: " + fmt_(o.expiresAt), PAYMENT_NOTE, "Sifarişi saytda “Sifarişlər” bölməsində izləmə kodu ilə izləyə bilərsiniz."].join("\n\n");
  sendMail_(o.email, CONFIG.SHOP_NAME + ": sifarişiniz qəbul olundu (" + o.trackingCode + ")", "Salam, " + o.name + "! Sifarişiniz qəbul olundu.", baseRows_(o), outro, {});
}

function baseRows_(o) {
  return [
    ["İzləmə kodu", o.trackingCode],
    ["Tarix", fmt_(o.createdAt)],
    ["Ad, soyad", o.name],
    ["Ünvan", o.address + (o.note ? "\nQeyd: " + o.note : "")],
    ["Məhsullar", o.itemsText],
    ["Ümumi məbləğ", o.total + " AZN"],
  ];
}

function sendMail_(to, subject, intro, rows, outro, extra) {
  const text = [intro, ""].concat(rows.map((r) => r[0] + ": " + r[1]), ["", outro]).join("\n");
  const cell = "border:1px solid #ddd;padding:6px;vertical-align:top;";
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:14px;color:#12161f">' +
    "<p>" + esc_(intro) + "</p>" +
    '<table style="border-collapse:collapse">' +
    rows.map((r) => '<tr><td style="' + cell + 'font-weight:bold">' + esc_(r[0]) + '</td><td style="' + cell + '">' + esc_(r[1]).replace(/\n/g, "<br>") + "</td></tr>").join("") +
    "</table><p>" + esc_(outro).replace(/\n/g, "<br>") + "</p></div>";
  MailApp.sendEmail(to, subject, text, Object.assign({ name: CONFIG.SHOP_NAME, htmlBody: html }, extra));
}

function trySend_(fn) {
  try {
    fn();
    return "ok";
  } catch (err) {
    console.error(err);
    return "error";
  }
}

// KÖMƏKÇİLƏR
function fmt_(ms) {
  return Utilities.formatDate(new Date(ms), CONFIG.TIMEZONE, "dd.MM.yyyy HH:mm");
}

function esc_(v) {
  return String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// TEST: redaktorda bu funksiyanı işə salın (Run). Orders vərəqinə test sətri yazır və məktubları öz Gmail-inizə göndərir.
function testOrder() {
  const mine = Session.getEffectiveUser().getEmail();
  const fake = {
    postData: {
      contents: JSON.stringify({
        trackingCode: "TRK-" + (100000 + Math.floor(Math.random() * 900000)),
        customer: { name: "Test Müştəri", phone: "+994 50 123 45 67", email: mine },
        delivery: { city: "Bakı", district: "Nərimanov", address: "Test küçəsi 1", note: "Test qeydi" },
        items: [{ name: "Test fiqur", qty: 2, price: 10 }],
      }),
    },
  };
  Logger.log(doPost(fake).getContent());
}
