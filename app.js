const titleText = "TStore 3D";
const titleEl = document.getElementById("brandTitle");
const panelEl = document.getElementById("loginPanel");
const formEl = document.getElementById("loginForm");
const phoneInput = document.getElementById("phone");

let index = 0;

function typeNextLetter() {
  if (index < titleText.length) {
    titleEl.textContent += titleText[index];
    index++;
    setTimeout(typeNextLetter, 130);
  } else {
    setTimeout(() => {
      titleEl.classList.add("move-up");
      setTimeout(() => {
        panelEl.classList.add("show");
      }, 550);
    }, 350);
  }
}

window.addEventListener("DOMContentLoaded", () => {
  setTimeout(typeNextLetter, 300);
  formatPhoneInput();
});

// NÖMRƏNİ +994 10 000 00 00 FORMATINDA AVTOMATİK YÖNLƏNDİRƏN FUNKSİYA
function formatAzPhone(rawValue) {
  let digits = rawValue.replace(/\D/g, "");

  // Əgər istifadəçi 994 ilə başlayıbsa, prefiksi çıxar
  if (digits.startsWith("994")) {
    digits = digits.slice(3);
  } else if (digits.startsWith("0")) {
    // Məsələn 050... və ya 010... yazsa, əvvəldəki 0-ı atırıq
    digits = digits.slice(1);
  }

  digits = digits.slice(0, 9); // 2 rəqəm kod + 7 rəqəm nömrə

  let result = "+994";
  if (digits.length > 0) {
    result += " " + digits.slice(0, 2);
  }
  if (digits.length > 2) {
    result += " " + digits.slice(2, 5);
  }
  if (digits.length > 5) {
    result += " " + digits.slice(5, 7);
  }
  if (digits.length > 7) {
    result += " " + digits.slice(7, 9);
  }
  if (digits.length === 0) {
    result += " ";
  }

  return result;
}

function formatPhoneInput() {
  phoneInput.value = formatAzPhone(phoneInput.value);

  phoneInput.addEventListener("focus", () => {
    setTimeout(() => {
      const len = phoneInput.value.length;
      phoneInput.setSelectionRange(len, len);
    }, 0);
  });

  phoneInput.addEventListener("input", () => {
    phoneInput.value = formatAzPhone(phoneInput.value);
    const len = phoneInput.value.length;
    phoneInput.setSelectionRange(len, len);
  });

  phoneInput.addEventListener("keydown", (e) => {
    // +994 hissəsini silməyə və ya kursoru ondan sola salmağa icazə vermir
    if (
      (e.key === "Backspace" || e.key === "Delete") &&
      phoneInput.selectionStart <= 5 &&
      phoneInput.selectionEnd <= 5
    ) {
      e.preventDefault();
    }
  });
}

// HESAB AÇMA / DAXİL OLMA (AD SOYAD + NÖMRƏ ÜZRƏ)
function makeAccountKey(fullName, phone) {
  const cleanName = fullName.trim().toLowerCase().replace(/\s+/g, "_");
  const cleanPhone = phone.replace(/\D/g, "");
  return `${cleanName}__${cleanPhone}`;
}

formEl.addEventListener("submit", (e) => {
  e.preventDefault();

  const fullName = document.getElementById("fullName").value.trim();
  const phone = formatAzPhone(phoneInput.value).trim();
  const address = document.getElementById("address").value.trim();
  const digitsOnly = phone.replace(/\D/g, "");

  if (digitsOnly.length < 12) {
    alert("Zəhmət olmasa nömrəni tam yazın (+994 10 000 00 00).");
    phoneInput.focus();
    return;
  }

  const accountKey = makeAccountKey(fullName, phone);
  const accounts = JSON.parse(localStorage.getItem("tstoreAccounts") || "{}");

  // Hesab yoxdursa yaradır, varsa mövcud hesabını saxlayır
  if (!accounts[accountKey]) {
    accounts[accountKey] = {
      key: accountKey,
      fullName,
      phone,
      address,
      cart: [],
      orders: [],
      customRequests: [],
      balanceDue: 0
    };
  } else {
    accounts[accountKey].address = address;
  }

  localStorage.setItem("tstoreAccounts", JSON.stringify(accounts));
  localStorage.setItem("tstoreActiveAccount", accountKey);

  window.location.href = "store.html";
});