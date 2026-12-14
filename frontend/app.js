const API_BASE = "http://127.0.0.1:8000/api";

// --- 1. DOM Elements ---
const themeToggleBtn = document.getElementById("theme-toggle");

const valVibes = document.getElementById("val-vibes");
const valBase = document.getElementById("val-base");
const valEyesDesign = document.getElementById("val-eyes-design");
const valEyesScheme = document.getElementById("val-eyes-scheme");
const designMotifBox = document.getElementById("design-motif-box");
const valDesignType = document.getElementById("val-design-type");
const valLips = document.getElementById("val-lips");

const wildcardBanner = document.getElementById("wildcard-banner");
const wildcardText = document.getElementById("wildcard-text");
const spinAllBtn = document.getElementById("spin-all-btn");
const saveMakeupBtn = document.getElementById("save-makeup-btn");
const toastMsg = document.getElementById("toast-msg");
const recentGrid = document.getElementById("recent-grid");

// Modal Elements
const addModal = document.getElementById("add-modal");
const addModalTitle = document.getElementById("add-modal-title");
const addItemForm = document.getElementById("add-item-form");
const newItemInput = document.getElementById("new-item-input");

const editModal = document.getElementById("edit-modal");
const editModalTitle = document.getElementById("edit-modal-title");
const customItemsContainer = document.getElementById("custom-items-container");
const saveEditedBtn = document.getElementById("save-edited-btn");

// --- 2. App State ---
let activeCategory = "vibes";
let currentLook = {
  vibe: "",
  base: "",
  eyes: null,
  lips: "",
  wildcard: null,
};

// --- 3. Light & Dark Mode Toggle ---
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("makeup-mania-theme", theme);
  themeToggleBtn.textContent = theme === "dark" ? "☀️ LIGHT" : "🌙 DARK";
}

themeToggleBtn.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  applyTheme(current === "dark" ? "light" : "dark");
});

// Load saved theme on startup
applyTheme(localStorage.getItem("makeup-mania-theme") || "dark");

// --- 4. Render Helpers ---
function showToast(message) {
  toastMsg.textContent = message;
  setTimeout(() => {
    if (toastMsg.textContent === message) toastMsg.textContent = "";
  }, 3500);
}

function renderEyesCard(eyesData) {
  valEyesDesign.textContent = eyesData.design;
  valEyesScheme.textContent = `Max ${eyesData.color_count} Color${eyesData.color_count > 1 ? "s" : ""} · ${eyesData.color_scheme}`;

  if (eyesData.has_design && eyesData.design_type) {
    valDesignType.textContent = eyesData.design_type;
    designMotifBox.classList.remove("hidden");
  } else {
    valDesignType.textContent = "";
    designMotifBox.classList.add("hidden");
  }
}

// --- 5. Spin All Bowls & Single Bowl Re-roll ---
async function spinAllBowls() {
  spinAllBtn.disabled = true;
  spinAllBtn.textContent = "🎰 SPINNING...";

  try {
    const res = await fetch(`${API_BASE}/draw?include_wildcard=true`);
    if (!res.ok) throw new Error("API error");
    const data = await res.json();

    valVibes.textContent = data.vibe;
    valBase.textContent = data.base;
    renderEyesCard(data.eyes);
    valLips.textContent = data.lips;

    currentLook = {
      vibe: data.vibe,
      base: data.base,
      eyes: data.eyes,
      lips: data.lips,
      wildcard: data.wildcard,
    };

    if (data.wildcard) {
      wildcardText.textContent = `Wildcard Drawn: ${data.wildcard}`;
      wildcardBanner.classList.remove("hidden");
    } else {
      wildcardBanner.classList.add("hidden");
    }
  } catch (err) {
    showToast("⚠️ Could not connect to FastAPI. Is the backend running?");
    console.error(err);
  } finally {
    spinAllBtn.disabled = false;
    spinAllBtn.textContent = "🎰 SPIN ALL BOWLS";
  }
}

async function rerollSingle(category) {
  try {
    const res = await fetch(`${API_BASE}/draw/${category}`);
    if (!res.ok) throw new Error("Re-roll failed");
    const data = await res.json();

    if (category === "vibes") {
      valVibes.textContent = data.drawn_item;
      currentLook.vibe = data.drawn_item;
    } else if (category === "base") {
      valBase.textContent = data.drawn_item;
      currentLook.base = data.drawn_item;
    } else if (category === "lips") {
      valLips.textContent = data.drawn_item;
      currentLook.lips = data.drawn_item;
    } else if (category === "eyes") {
      renderEyesCard(data.drawn_item);
      currentLook.eyes = data.drawn_item;
    } else if (category === "design_type" && currentLook.eyes) {
      valDesignType.textContent = data.drawn_item;
      currentLook.eyes.design_type = data.drawn_item;
    }
  } catch (err) {
    console.error(err);
  }
}

// --- 6. Save Makeup Combination & Load Recent Strip ---
async function saveCurrentLook() {
  if (!currentLook.eyes) return;
  saveMakeupBtn.disabled = true;

  try {
    const res = await fetch(`${API_BASE}/saved-looks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(currentLook),
    });

    if (!res.ok) throw new Error("Save failed");
    const saved = await res.json();
    showToast(`✅ Combination saved (${saved.saved_at})`);
    loadRecentPreview();
  } catch (err) {
    showToast("⚠️ Failed to save combination.");
    console.error(err);
  } finally {
    saveMakeupBtn.disabled = false;
  }
}

async function loadRecentPreview() {
  try {
    const res = await fetch(`${API_BASE}/saved-looks`);
    const looks = await res.json();
    const recentThree = looks.slice(0, 3);

    recentGrid.innerHTML = "";
    if (recentThree.length === 0) {
      recentGrid.innerHTML = `<p class="bowl-desc">No saved combinations yet. Click "SAVE MAKEUP" above!</p>`;
      return;
    }

    recentThree.forEach((look, idx) => {
      const card = document.createElement("article");
      card.className = "history-card";
      card.innerHTML = `
        <div class="history-meta">
          <span>DRAW #${looks.length - idx}</span>
          <span>${look.saved_at}</span>
        </div>
        <h4 class="history-title">${look.vibe} · ${look.eyes.design}</h4>
        <span class="twist-pill">${look.lips}</span>
      `;
      recentGrid.appendChild(card);
    });
  } catch (err) {
    console.error("Could not load recent looks:", err);
  }
}

// --- 7. Pop-up Modal 1: Add New Item ---
document.querySelectorAll(".add-trigger").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeCategory = btn.dataset.category;
    addModalTitle.textContent = btn.dataset.title;
    newItemInput.value = "";
    addModal.classList.remove("hidden");
    newItemInput.focus();
  });
});

addItemForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const item = newItemInput.value.trim();
  if (!item) return;

  try {
    const res = await fetch(`${API_BASE}/prompts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: activeCategory, item }),
    });
    const data = await res.json();

    if (res.ok) {
      addModal.classList.add("hidden");
      showToast(`✨ Added "${item}" to ${activeCategory}!`);
    } else {
      alert(data.detail || "Could not add item.");
    }
  } catch (err) {
    alert("Error reaching server.");
  }
});

// --- 8. Pop-up Modal 2: Edit Category (User-Added Items Only) ---
document.querySelectorAll(".edit-trigger").forEach((btn) => {
  btn.addEventListener("click", async () => {
    activeCategory = btn.dataset.category;
    editModalTitle.textContent = btn.dataset.title;
    editModal.classList.remove("hidden");
    await renderCustomItemsList();
  });
});

async function renderCustomItemsList() {
  customItemsContainer.innerHTML = `<p class="empty-custom">Loading...</p>`;
  try {
    const res = await fetch(`${API_BASE}/custom-prompts`);
    const customData = await res.json();
    const items = customData[activeCategory] || [];

    customItemsContainer.innerHTML = "";
    if (items.length === 0) {
      customItemsContainer.innerHTML = `<p class="empty-custom">No custom items added to this category yet.</p>`;
      return;
    }

    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "custom-item-row";

      const input = document.createElement("input");
      input.type = "text";
      input.value = item;
      input.dataset.original = item;

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-delete-item";
      delBtn.textContent = "DELETE";
      delBtn.onclick = () => deleteCustomItem(item);

      row.append(input, delBtn);
      customItemsContainer.appendChild(row);
    });
  } catch (err) {
    customItemsContainer.innerHTML = `<p class="empty-custom">Error loading custom items.</p>`;
  }
}

async function deleteCustomItem(item) {
  if (!confirm(`Delete "${item}"?`)) return;
  const res = await fetch(`${API_BASE}/prompts`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category: activeCategory, item }),
  });

  if (res.ok) {
    showToast(`🗑️ Deleted "${item}"`);
    await renderCustomItemsList();
  }
}

saveEditedBtn.addEventListener("click", async () => {
  const inputs = customItemsContainer.querySelectorAll("input[type='text']");
  let updatedCount = 0;

  for (const input of inputs) {
    const oldItem = input.dataset.original;
    const newItem = input.value.trim();

    if (newItem && newItem !== oldItem) {
      const res = await fetch(`${API_BASE}/prompts`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: activeCategory,
          old_item: oldItem,
          new_item: newItem,
        }),
      });
      if (res.ok) updatedCount++;
    }
  }

  editModal.classList.add("hidden");
  if (updatedCount > 0) {
    showToast(`✏️ Saved ${updatedCount} edited item(s)!`);
  }
});

// Close Modals on CANCEL, ✕, or Backdrop Click
document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.getElementById(btn.dataset.close).classList.add("hidden");
  });
});

document.querySelectorAll(".modal-overlay").forEach((overlay) => {
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.add("hidden");
  });
});

// --- 9. Wire Up Main Buttons & Initial Load ---
spinAllBtn.addEventListener("click", spinAllBowls);
saveMakeupBtn.addEventListener("click", saveCurrentLook);

document.querySelectorAll(".reroll-btn").forEach((btn) => {
  btn.addEventListener("click", () => rerollSingle(btn.dataset.category));
});

// Check if user clicked "Load in Roulette" from the History page
const loadedFromHistory = localStorage.getItem("makeup-mania-load-look");
if (loadedFromHistory) {
  const parsed = JSON.parse(loadedFromHistory);
  localStorage.removeItem("makeup-mania-load-look");
  currentLook = parsed;
  valVibes.textContent = parsed.vibe;
  valBase.textContent = parsed.base;
  renderEyesCard(parsed.eyes);
  valLips.textContent = parsed.lips;
  if (parsed.wildcard) {
    wildcardText.textContent = `Wildcard Drawn: ${parsed.wildcard}`;
    wildcardBanner.classList.remove("hidden");
  }
} else {
  spinAllBowls();
}

loadRecentPreview();