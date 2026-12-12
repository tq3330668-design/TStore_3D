// GOOGLE SHEETS .CSV LİNKİ (BOŞ QALA BİLƏR):
const GOOGLE_SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vT7a7ff8J1mI7--JhyO4YtAPNZ8jKPt4e9i9rnYmyyR8WEYHjrKOkGChrVBBFneS2wwV8beQUZLJyBM/pub?gid=0&single=true&output=csv";

// GOOGLE SHEETS "Tracking" VƏRƏQİNİN .CSV LİNKİ (başlıqlar: trackingCode,status,updatedAt,note):
const GOOGLE_TRACK_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRQZcNqBJ_yobvPS1nwDjJ4p5JsTgZU4rFfgFtb-jnxpuHrGc_5eJdoHiWlyTO0Vdeufjb8rt_xNpiK/pub?gid=0&single=true&output=csv";

// GOOGLE APPS SCRIPT WEB APP ÜNVANI (/exec). Sifarişi "Orders" vərəqinə yazır və e-poçt göndərir (apps-script.gs):
const GOOGLE_ORDERS_SCRIPT_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRg8FoaLs8vm_GZK_VqZwMhXRCKcHGyzxhUE4vAmkhIu8mRKUZ2BB8LJ6tQuO0Dibzvn5IPgQzTJziw/pub?gid=0&single=true&output=csv";

let products = [];
const activeKey = localStorage.getItem("tstoreActiveAccount");
const accounts = JSON.parse(localStorage.getItem("tstoreAccounts") || "{}");
let account = activeKey && accounts[activeKey] ? accounts[activeKey] : null;

const customerBadge = document.getElementById("customerBadge");
const productsGrid = document.getElementById("productsGrid");
const cartCount = document.getElementById("cartCount");
const cartDrawer = document.getElementById("cartDrawer");
const cartItemsEl = document.getElementById("cartItems");
const accountCustomListEl = document.getElementById("accountCustomList");
const cartTotalEl = document.getElementById("cartTotal");
const accountDueEl = document.getElementById("accountDue");
const customModal = document.getElementById("customModal");
const backdrop = document.getElementById("backdrop");
const themeToggle = document.getElementById("themeToggle");
const ordersDrawer = document.getElementById("ordersDrawer");
const checkoutModal = document.getElementById("checkoutModal");

if (!account) {
  window.location.href = "index.html";
} else {
  if (!Array.isArray(account.cart)) account.cart = [];
  if (!Array.isArray(account.orders)) account.orders = [];
  if (!Array.isArray(account.customRequests)) account.customRequests = [];
  if (typeof account.balanceDue !== "number") account.balanceDue = 0;

  if (customerBadge) {
    customerBadge.textContent = `${account.fullName} • ${account.phone}`;
  }
  saveAccount();
}

function saveAccount() {
  if (!account) return;
  const allAccounts = JSON.parse(localStorage.getItem("tstoreAccounts") || "{}");
  allAccounts[account.key] = account;
  localStorage.setItem("tstoreAccounts", JSON.stringify(allAccounts));
}

// TEMA
const savedTheme = localStorage.getItem("tstoreTheme") || "dark";
applyTheme(savedTheme);

function applyTheme(theme) {
  document.body.classList.remove("theme-dark", "theme-light");
  document.body.classList.add(theme === "light" ? "theme-light" : "theme-dark");
  localStorage.setItem("tstoreTheme", theme);
}

if (themeToggle) {
  themeToggle.addEventListener("click", () => {
    const isLight = document.body.classList.contains("theme-light");
    applyTheme(isLight ? "dark" : "light");
  });
}

// CSV SƏTRİNİ DÜZGÜN PARÇALAYAN FUNKSİYA
function parseCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

// MƏHSULLAR
async function loadProducts() {
  if (!GOOGLE_SHEET_CSV_URL) {
    products = [];
    renderProducts();
    updateCartUI();
    return;
  }

  try {
    const res = await fetch(GOOGLE_SHEET_CSV_URL);
    const csvText = await res.text();
    const lines = csvText.trim().split(/\r?\n/).slice(1);

    products = lines
      .map((line) => {
        const [id, name, price, description, image] = parseCsvLine(line);
        return {
          id: String(id || "").trim(),
          name: String(name || "").trim(),
          price: Number(String(price || "0").replace(/[^\d.]/g, "")) || 0,
          description: String(description || "").trim(),
          image: String(image || "").trim(),
        };
      })
      .filter((item) => item.name);

    renderProducts();
    updateCartUI();
  } catch (err) {
    console.error("Google Sheets yüklənmə xətası:", err);
    products = [];
    renderProducts();
    updateCartUI();
  }
}

function getProductQty(productId) {
  if (!account) return 0;
  return account.cart.filter((item) => item.id === productId).length;
}

function renderProducts() {
  if (!productsGrid) return;

  if (products.length === 0) {
    productsGrid.innerHTML = `<p style="color: var(--muted); font-size: 0.9rem;">Hazırda məhsul yoxdur.</p>`;
    return;
  }

  productsGrid.innerHTML = products
    .map((p) => {
      const qty = getProductQty(p.id);
      return `
        <article class="product-card">
          <img src="${p.image}" alt="${p.name}" />
          <div class="product-body">
            <h2>${p.name}</h2>
            <p>${p.description}</p>
            <div class="product-bottom">
              <span class="price">${p.price} AZN</span>
              <button type="button" class="add-btn ${qty > 0 ? "in-cart" : ""}" data-id="${p.id}" onclick="addToCart('${p.id}')">
                <span class="add-btn-bg"></span>
                Səbətə at
                <span class="qty-badge">${qty}</span>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function syncProductButtons() {
  document.querySelectorAll(".add-btn[data-id]").forEach((btn) => {
    const qty = getProductQty(btn.dataset.id);
    const badge = btn.querySelector(".qty-badge");
    if (badge) badge.textContent = qty;
    btn.classList.toggle("in-cart", qty > 0);
  });
}

// SƏBƏT VƏ HESAB
// Fon pərdəsi: hər hansı panel/pəncərə açıqdırsa görünür
function syncBackdrop() {
  const open =
    [cartDrawer, ordersDrawer].some((d) => d && d.classList.contains("open")) ||
    [customModal, checkoutModal].some((m) => m && !m.classList.contains("hidden"));
  if (backdrop) backdrop.classList.toggle("hidden", !open);
}

function openCart() {
  updateCartUI();
  if (cartDrawer) cartDrawer.classList.add("open");
  syncBackdrop();
}

function closeCart() {
  if (cartDrawer) cartDrawer.classList.remove("open");
  syncBackdrop();
}

function closeAll() {
  closeCart();
  closeOrders();
  closeCustomModal();
  closeCheckout();
}

const openCartBtn = document.getElementById("openCartBtn");
const closeCartBtn = document.getElementById("closeCartBtn");

if (openCartBtn) openCartBtn.addEventListener("click", openCart);
if (closeCartBtn) closeCartBtn.addEventListener("click", closeCart);

window.addToCart = function (productId) {
  const item = products.find((p) => p.id === productId);
  if (!item || !account) return;
  account.cart.push(item);
  saveAccount();
  updateCartUI();
  syncProductButtons();
};

window.removeFromCart = function (idx) {
  if (!account) return;
  account.cart.splice(idx, 1);
  saveAccount();
  updateCartUI();
  syncProductButtons();
};

function updateCartUI() {
  if (!account) return;

  if (cartCount) cartCount.textContent = account.cart.length;
  const total = account.cart.reduce((sum, item) => sum + item.price, 0);
  if (cartTotalEl) cartTotalEl.textContent = `${total} AZN`;

  const pricedCustomTotal = account.customRequests
    .filter((r) => typeof r.assignedPrice === "number" && r.assignedPrice > 0)
    .reduce((sum, r) => sum + r.assignedPrice, 0);

  const totalDue = account.balanceDue + pricedCustomTotal;
  if (accountDueEl) accountDueEl.textContent = `${totalDue} AZN`;

  if (cartItemsEl) {
    if (account.cart.length === 0) {
      cartItemsEl.innerHTML = `<p style="color: var(--muted); font-size: 0.88rem;">Səbət boşdur.</p>`;
    } else {
      cartItemsEl.innerHTML = account.cart
        .map(
          (item, idx) => `
          <div class="cart-item">
            <span>${item.name} — ${item.price} AZN</span>
            <button type="button" class="remove-btn" onclick="removeFromCart(${idx})">Sil</button>
          </div>
        `
        )
        .join("");
    }
  }

  if (accountCustomListEl) {
    if (account.customRequests.length === 0) {
      accountCustomListEl.innerHTML = "";
    } else {
      accountCustomListEl.innerHTML = account.customRequests
        .map(
          (req) => `
          <div class="custom-req-card">
            <div class="custom-req-top">
              <span>${esc(req.note)}</span>
              <span>${typeof req.assignedPrice === "number" ? req.assignedPrice + " AZN" : "Qiymət gözlənilir"}</span>
            </div>
            <span style="color: var(--muted);">${req.fileName}</span>
          </div>
        `
        )
        .join("");
    }
  }
}

// ÖZƏLLƏŞDİRMƏ / XÜSUSİ FİQUR PƏNCƏRƏSİ
function openCustomModal() {
  if (customModal) customModal.classList.remove("hidden");
  syncBackdrop();
}

function closeCustomModal() {
  if (customModal) customModal.classList.add("hidden");
  syncBackdrop();
}

const openCustomBtn = document.getElementById("openCustomBtn");
const closeCustomBtn = document.getElementById("closeCustomBtn");

if (openCustomBtn) openCustomBtn.addEventListener("click", openCustomModal);
if (closeCustomBtn) closeCustomBtn.addEventListener("click", closeCustomModal);

if (backdrop) {
  backdrop.addEventListener("click", () => {
    closeAll();
  });
}

// SİFARİŞ ET: çatdırılma məlumatları → sifariş → Sifarişlər / Track
const $ = (id) => document.getElementById(id);
const val = (id) => $(id).value.trim();
const PENDING = "Zəng gözlənilir";
const CANCELLED = "Ləğv edildi (48 saat cavabsız)";
const STEPS = ["Təsdiqləndi", "3D Çapda", "Qablaşdırılır", "Kuryerdə", "Çatdırıldı"];
const HOLD_MS = 48 * 60 * 60 * 1000;
const CALL_NOTICE =
  "Doğrulama məqsədilə sizə zəng ediləcək. Zəhmət olmasa bunu nəzərə alın: əgər zəngə cavab gəlməsə, 48 saat ərzində geri dönüş edilməlidir, əks halda sifariş avtomatik ləğv ediləcək.";

const fmt = (ms) => new Date(ms).toLocaleString("az-AZ");
const norm = (s) => String(s || "").trim().toLowerCase();
const isPending = (o) => norm(o.status) === norm(PENDING);
const isCancelled = (o) => norm(o.status).startsWith("ləğv");

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// +994 XX XXX XX XX
function formatPhone(v) {
  let d = String(v).replace(/\D/g, "");
  if (d.startsWith("994")) d = d.slice(3);
  d = d.replace(/^0+/, "").slice(0, 9);
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return "+994 " + parts.join(" ");
}

// Səbətdəki təkrarlanan məhsulları say üzrə qruplaşdırır (köhnə sifarişlərlə də işləyir)
function groupItems(items) {
  const map = new Map();
  items.forEach((i) => {
    const key = i.id || i.name;
    const qty = i.qty || 1;
    if (map.has(key)) map.get(key).qty += qty;
    else map.set(key, { id: i.id, name: i.name, price: i.price, qty });
  });
  return [...map.values()];
}

function setStep(n) {
  $("checkoutForm").classList.toggle("hidden", n !== 1);
  $("orderDone").classList.toggle("hidden", n !== 2);
  $("checkoutTitle").textContent = n === 1 ? "Çatdırılma məlumatları" : "Sifariş qəbul edildi";
}

function openCheckout() {
  if (!account || account.cart.length === 0) {
    alert("Səbət boşdur.");
    return;
  }
  closeCart();
  const total = account.cart.reduce((s, i) => s + i.price, 0);
  $("checkoutSummary").textContent = `${account.cart.length} məhsul • ${total} AZN`;
  $("buyerName").value = account.fullName || "";
  $("buyerPhone").value = formatPhone(account.phone || "");
  const lastMail = [...account.orders].reverse().map((o) => o.customer && o.customer.email).find(Boolean);
  $("buyerEmail").value = account.email || lastMail || "";
  $("callNotice").textContent = CALL_NOTICE;
  setStep(1);
  checkoutModal.classList.remove("hidden");
  syncBackdrop();
}

function closeCheckout() {
  checkoutModal.classList.add("hidden");
  syncBackdrop();
}

function newTrackingCode() {
  let code;
  do {
    code = "TRK-" + (100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  } while (account.orders.some((o) => o.trackingCode === code));
  return code;
}

$("buyerPhone").addEventListener("input", (e) => {
  e.target.value = formatPhone(e.target.value);
});

$("checkoutForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!account || account.cart.length === 0) return;

  const items = groupItems(account.cart);
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);
  const createdAt = Date.now();
  const expiresAt = createdAt + HOLD_MS;
  const trackingCode = newTrackingCode();

  const order = {
    id: trackingCode,
    trackingCode,
    createdAt,
    expiresAt,
    date: fmt(createdAt),
    items,
    total,
    customer: { name: val("buyerName"), phone: val("buyerPhone"), email: val("buyerEmail").toLowerCase() },
    delivery: { city: val("city"), district: val("district"), address: val("address"), note: val("deliveryNote") },
    status: PENDING,
    statusUpdatedAt: fmt(createdAt),
    trackNote: "",
    trackFound: null,
    paid: false,
    sync: null,
    syncTries: 0,
  };
  account.orders.push(order);
  // balanceDue = gözlənilən ödəniş. Saytdan pul çıxılmır/alınmır; yalnız ləğv olunanda və ya cədvəldə "paid" qeyd ediləndə azalır.
  account.balanceDue += total;
  account.cart = [];
  saveAccount();
  updateCartUI();
  syncProductButtons();
  e.target.reset();

  $("doneCode").textContent = trackingCode;
  $("doneInfo").textContent = `Zəng təsdiqi üçün son tarix: ${fmt(expiresAt)}`;
  $("doneNotice").textContent = CALL_NOTICE;
  setStep(2);
  renderDone(order, true);
  await sendOrder(order);
  renderDone(order, false);
});

$("viewOrdersBtn").addEventListener("click", () => {
  closeCheckout();
  openOrders();
});
$("closeCheckoutBtn").addEventListener("click", closeCheckout);
$("checkoutBtn").addEventListener("click", openCheckout);

// 48 SAAT QAYDASI: zənglə təsdiqlənməyən sifariş avtomatik ləğv olunur
function applyExpiry() {
  const now = Date.now();
  let changed = false;
  account.orders.forEach((o) => {
    if (o.expiresAt && isPending(o) && now >= o.expiresAt) {
      o.status = CANCELLED;
      o.statusUpdatedAt = fmt(now);
      if (!o.paid) account.balanceDue = Math.max(0, account.balanceDue - o.total);
      changed = true;
    }
  });
  if (changed) {
    saveAccount();
    updateCartUI();
  }
}

// MAĞAZAYA GÖNDƏRMƏ (Google Apps Script) + ÖDƏNİŞ QEYDİ
const PAID_RE = /^(paid|ödənilib|ödənildi|bəli|yes|true|1)$/i;
const sendingNow = new Set();

async function sendOrder(o) {
  if (sendingNow.has(o.trackingCode)) return;
  if (!GOOGLE_ORDERS_SCRIPT_URL) {
    o.sync = "off";
    saveAccount();
    return;
  }
  sendingNow.add(o.trackingCode);
  try {
    // text/plain: preflight-sız sorğu (Apps Script CORS preflight-ı dəstəkləmir)
    const res = await fetch(GOOGLE_ORDERS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ trackingCode: o.trackingCode, createdAt: o.createdAt, customer: o.customer, delivery: o.delivery, items: o.items }),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "Skript xətası");
    o.sync = "sent";
    if (data.mail) o.mail = data.mail;
  } catch (err) {
    console.warn("Sifariş mağazaya göndərilmədi:", err);
    o.sync = "failed";
    o.syncTries = (o.syncTries || 0) + 1;
  } finally {
    sendingNow.delete(o.trackingCode);
  }
  saveAccount();
}

function syncText(o, sending) {
  if (sending) return "Sifariş mağazaya göndərilir...";
  if (o.sync === "sent") return "Sifariş mağazaya göndərildi.";
  if (o.sync === "failed") return "Sifariş mağazaya göndərilə bilmədi (internet və ya server xətası), amma hesabınızda saxlanılıb.";
  return "Sifariş yalnız bu cihazda saxlanıldı: mağazaya göndərmə ünvanı hələ qurulmayıb.";
}

function mailText(o) {
  const email = o.customer && o.customer.email;
  if (!email) return "E-poçt yazılmadığı üçün təsdiq məktubu göndərilmir.";
  if (o.sync !== "sent" || !o.mail) return "";
  if (o.mail.customer === "ok") return `Təsdiq məktubu ${email} ünvanına göndərildi.`;
  if (o.mail.customer === "error" || o.mail.customer === "invalid") return "Təsdiq məktubu göndərilə bilmədi, e-poçt ünvanını yoxlayın.";
  return "";
}

function renderDone(o, sending) {
  $("doneSync").textContent = `${syncText(o, sending)} ${sending ? "" : mailText(o)}`.trim();
}

function syncLineHtml(o) {
  if (!o.sync) return "";
  const retry =
    o.sync === "failed" && !isCancelled(o)
      ? ` <button type="button" class="remove-btn" onclick="retryOrderSync('${o.trackingCode}')">Yenidən göndər</button>`
      : "";
  return `<div class="order-info ${o.sync === "sent" ? "" : "warn"}">${syncText(o)} ${esc(mailText(o))}${retry}</div>`;
}

function paymentLineHtml(o) {
  if (!o.trackingCode || isCancelled(o)) return "";
  return `<div class="order-info">${o.paid ? "Ödəniş: alınıb." : "Ödəniş saytda alınmır. Məbləği mağaza sizinlə əlaqə saxlayaraq alacaq."}</div>`;
}

window.retryOrderSync = async function (code) {
  const o = account && account.orders.find((x) => x.trackingCode === code);
  if (!o || isCancelled(o)) return;
  o.syncTries = 0;
  await sendOrder(o);
  renderOrders();
};

// SİFARİŞLƏR / TRACK
function stepsHtml(o) {
  const idx = STEPS.findIndex((s) => norm(s) === norm(o.status));
  if (idx < 0 && !isPending(o)) return "";
  return `<div class="track-steps">${STEPS.map(
    (s, i) => `<div class="track-step ${i <= idx ? "done" : ""} ${i === idx ? "current" : ""}"><i></i><small>${s}</small></div>`
  ).join("")}</div>`;
}

function renderOrders() {
  const list = $("ordersList");
  const top = list.scrollTop;
  if (account.orders.length === 0) {
    list.innerHTML = `<p style="color: var(--muted); font-size: 0.88rem;">Hələ sifariş yoxdur.</p>`;
    return;
  }

  list.innerHTML = [...account.orders]
    .reverse()
    .map((o) => {
      const status = o.status || "Qeydə alındı";
      const pill = isCancelled(o) ? "cancelled" : norm(status) === norm(STEPS[STEPS.length - 1]) ? "done" : "";
      const lines = groupItems(o.items || [])
        .map((i) => `<div class="order-line"><span>${esc(i.name)} × ${i.qty} <small>(${i.price} AZN)</small></span><span>${i.price * i.qty} AZN</span></div>`)
        .join("");
      const d = o.delivery;
      const address = d ? [d.city, d.district, d.address].filter(Boolean).map(esc).join(", ") : "";
      return `
        <article class="order-card">
          <div class="order-top">
            <strong class="track-code">${esc(o.trackingCode || "—")}</strong>
            <span class="status-pill ${pill}">${esc(status)}</span>
          </div>
          <div class="order-meta">Sifariş: ${esc(o.date)}<br />Son yenilənmə: ${esc(o.statusUpdatedAt || o.date)}</div>
          ${stepsHtml(o)}
          ${o.trackNote ? `<div class="order-info"><b>Qeyd:</b> ${esc(o.trackNote)}</div>` : ""}
          ${o.trackFound === false ? `<div class="order-info">Cədvəldə bu kod üçün sətir tapılmadı, son məlum status göstərilir.</div>` : ""}
          ${o.expiresAt ? `<div class="call-notice">${CALL_NOTICE}${isPending(o) ? `<br /><b>Son tarix:</b> ${fmt(o.expiresAt)}` : ""}</div>` : ""}
          ${syncLineHtml(o)}
          <div class="order-items">${lines}</div>
          <div class="order-line order-total"><span>Ümumi</span><span>${o.total} AZN</span></div>
          ${paymentLineHtml(o)}
          ${o.customer ? `<div class="order-info"><b>Alıcı:</b> ${esc(o.customer.name)} • ${esc(o.customer.phone)}${o.customer.email ? `<br /><b>E-poçt:</b> ${esc(o.customer.email)}` : ""}</div>` : ""}
          ${address ? `<div class="order-info"><b>Ünvan:</b> ${address}${d.note ? `<br /><b>Qeyd:</b> ${esc(d.note)}` : ""}</div>` : ""}
        </article>
      `;
    })
    .join("");
  list.scrollTop = top;
}

// Google Sheets-dən statusları çəkir. Cədvələ çatılıbsa (və ya link yoxdursa) true qaytarır.
async function refreshTracking(silent) {
  const msg = $("trackMessage");
  const btn = $("refreshTrackBtn");
  const tracked = account.orders.filter((o) => o.trackingCode && !isCancelled(o));
  if (tracked.length === 0) return true;
  if (!GOOGLE_TRACK_CSV_URL) {
    if (!silent) msg.textContent = "İzləmə cədvəli (GOOGLE_TRACK_CSV_URL) hələ konfiqurasiya olunmayıb. İlkin status göstərilir.";
    return true;
  }

  if (!silent) {
    btn.disabled = true;
    msg.textContent = "Yenilənir...";
  }
  try {
    const sep = GOOGLE_TRACK_CSV_URL.includes("?") ? "&" : "?";
    const res = await fetch(`${GOOGLE_TRACK_CSV_URL}${sep}_=${Date.now()}`);
    if (!res.ok) throw new Error(res.status);
    const rows = (await res.text()).trim().split(/\r?\n/).slice(1).map(parseCsvLine);

    // Eyni kod bir neçə dəfə varsa, sonuncu sətir qüvvədədir
    const latest = new Map();
    rows.forEach(([code, status, updatedAt, note, payment]) => {
      if (code) latest.set(code.trim().toUpperCase(), { status: (status || "").trim(), updatedAt: (updatedAt || "").trim(), note: (note || "").trim(), paid: PAID_RE.test((payment || "").trim()) });
    });

    const now = fmt(Date.now());
    let found = 0;
    tracked.forEach((o) => {
      const r = latest.get(o.trackingCode.toUpperCase());
      if (r && r.status) {
        o.status = r.status;
        o.statusUpdatedAt = r.updatedAt || now;
        o.trackNote = r.note;
        o.trackFound = true;
        if (r.paid && !o.paid) {
          o.paid = true;
          account.balanceDue = Math.max(0, account.balanceDue - o.total);
        }
        found++;
      } else {
        o.trackFound = false;
      }
    });
    saveAccount();
    updateCartUI();
    if (!silent) {
      msg.textContent = found
        ? `${found} sifariş yeniləndi (${now}).`
        : "Cədvəldə hələ sifarişləriniz üçün sətir yoxdur. İlkin status saxlanıldı.";
    }
    return true;
  } catch {
    if (!silent) msg.textContent = "Yeniləmə alınmadı. İnternetə və cədvəl linkinə baxın.";
    return false;
  } finally {
    btn.disabled = false;
  }
}

// Əvvəl cədvəldən yenilə, sonra 48 saat qaydasını tətbiq et (cədvələ çatılmayıbsa ləğv etmə)
async function syncOrders(silent) {
  if (!account) return;
  if (await refreshTracking(silent)) applyExpiry();
  for (const o of account.orders) if (o.sync === "failed" && !isCancelled(o) && (o.syncTries || 0) < 5) await sendOrder(o);
  renderOrders();
}

function openOrders() {
  renderOrders();
  ordersDrawer.classList.add("open");
  syncBackdrop();
  syncOrders(false);
}

function closeOrders() {
  ordersDrawer.classList.remove("open");
  syncBackdrop();
}

$("openOrdersBtn").addEventListener("click", openOrders);
$("closeOrdersBtn").addEventListener("click", closeOrders);
$("refreshTrackBtn").addEventListener("click", () => syncOrders(false));

syncOrders(true);
setInterval(() => {
  if (account && account.orders.some(isPending)) syncOrders(true);
}, 60000);

// XÜSUSİ FİQUR GÖNDƏR
const customOrderForm = document.getElementById("customOrderForm");
if (customOrderForm) {
  customOrderForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!account) return;

    const file = document.getElementById("customImage").files[0];
    const note = document.getElementById("customNote").value.trim();

    const reader = new FileReader();
    reader.onload = () => {
      account.customRequests.push({
        fileName: file ? file.name : "şəkil",
        imageData: reader.result,
        note,
        status: "Baxılır",
        assignedPrice: null,
        date: new Date().toLocaleString("az-AZ"),
      });

      saveAccount();
      updateCartUI();
      e.target.reset();
      closeCustomModal();
      alert("Müraciət göndərildi. Qiymət təyin olunduqdan sonra hesabınızda görünəcək.");
    };

    if (file) {
      reader.readAsDataURL(file);
    }
  });
}

loadProducts();