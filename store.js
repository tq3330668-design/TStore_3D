// GOOGLE SHEETS .CSV LİNKİ (BOŞ QALA BİLƏR):
const GOOGLE_SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vT7a7ff8J1mI7--JhyO4YtAPNZ8jKPt4e9i9rnYmyyR8WEYHjrKOkGChrVBBFneS2wwV8beQUZLJyBM/pub?gid=0&single=true&output=csv";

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
function openCart() {
  updateCartUI();
  if (backdrop) backdrop.classList.remove("hidden");
  if (cartDrawer) cartDrawer.classList.add("open");
}

function closeCart() {
  if (cartDrawer) cartDrawer.classList.remove("open");
  if (backdrop && customModal && customModal.classList.contains("hidden")) {
    backdrop.classList.add("hidden");
  }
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
              <span>${req.note}</span>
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
  if (backdrop) backdrop.classList.remove("hidden");
  if (customModal) customModal.classList.remove("hidden");
}

function closeCustomModal() {
  if (customModal) customModal.classList.add("hidden");
  if (backdrop && cartDrawer && !cartDrawer.classList.contains("open")) {
    backdrop.classList.add("hidden");
  }
}

const openCustomBtn = document.getElementById("openCustomBtn");
const closeCustomBtn = document.getElementById("closeCustomBtn");

if (openCustomBtn) openCustomBtn.addEventListener("click", openCustomModal);
if (closeCustomBtn) closeCustomBtn.addEventListener("click", closeCustomModal);

if (backdrop) {
  backdrop.addEventListener("click", () => {
    closeCart();
    closeCustomModal();
  });
}

// SİFARİŞ ET
const checkoutBtn = document.getElementById("checkoutBtn");
if (checkoutBtn) {
  checkoutBtn.addEventListener("click", () => {
    if (!account || account.cart.length === 0) {
      alert("Səbət boşdur.");
      return;
    }

    const orderTotal = account.cart.reduce((s, i) => s + i.price, 0);
    account.orders.push({
      items: [...account.cart],
      total: orderTotal,
      date: new Date().toLocaleString("az-AZ"),
    });
    account.balanceDue += orderTotal;
    account.cart = [];
    saveAccount();
    updateCartUI();
    syncProductButtons();
    alert("Sifariş qeydə alındı və hesabınıza əlavə olundu.");
  });
}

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