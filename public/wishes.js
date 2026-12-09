/* =========================================================
   Flourish's Private Wish Vault — Passcode-Protected Viewer
   ========================================================= */

(() => {
  "use strict";

  const SESSION_KEY = "flourish_vault_passcode";

  const lockScreen = document.getElementById("lock-screen");
  const vaultApp = document.getElementById("vault-app");
  const unlockForm = document.getElementById("unlock-form");
  const adminKeyInput = document.getElementById("admin-key");
  const lockError = document.getElementById("lock-error");
  const btnUnlock = document.getElementById("btn-unlock");

  const grid = document.getElementById("wishes-grid");
  const searchInput = document.getElementById("vault-search");
  const refreshBtn = document.getElementById("btn-refresh");
  const exportBtn = document.getElementById("btn-export-csv");
  const lockBtn = document.getElementById("btn-lock");
  const statTotal = document.getElementById("stat-total");
  const statMoney = document.getElementById("stat-money");
  const statLatest = document.getElementById("stat-latest");

  let activePasscode = "";
  let allWishes = [];

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  }

  function parseArray(val) {
    if (Array.isArray(val)) return val;
    if (typeof val === "string") {
      try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  }

  function lockVault(message = "") {
    activePasscode = "";
    allWishes = [];
    sessionStorage.removeItem(SESSION_KEY);
    vaultApp.classList.add("hidden");
    lockScreen.classList.remove("hidden");
    adminKeyInput.value = "";
    lockError.textContent = message;
  }

  function render(list) {
    if (!list.length) {
      grid.innerHTML = `
        <div class="empty-state">
          <h2>NO WISHES YET!</h2>
          <p class="subtitle">
            Share your birthday link and every friend's wish will appear here privately for you.
          </p>
        </div>
      `;
      return;
    }

    grid.innerHTML = list
      .map((w) => {
        const words = parseArray(w.three_words);
        const stamps = parseArray(w.stamps);

        return `
          <article class="wish-card">
            <div class="wish-card-head">
              <div>
                <h3 class="wisher-name">${escapeHtml(w.viewer_name)}</h3>
                ${
                  w.relationship
                    ? `<span class="wisher-rel">${escapeHtml(w.relationship)}</span>`
                    : ""
                }
              </div>
              <span class="wish-time">${escapeHtml(formatDate(w.created_at))}</span>
            </div>

            <p class="wish-body">"${escapeHtml(w.wish_text)}"</p>

            ${
              w.voice_note_key
                ? `<div class="voice-card-wrap" data-voice-wrap="${escapeHtml(w.voice_note_key)}">
                     <button type="button" class="btn btn-lime btn-sm" data-play-voice="${escapeHtml(w.voice_note_key)}" data-wisher="${escapeHtml(w.viewer_name)}">
                       ▶ PLAY VOICE NOTE
                     </button>
                   </div>`
                : ""
            }

            ${
              words.length
                ? `<div class="wish-tags">${words
                    .map((word) => `<span class="tag-word">#${escapeHtml(word)}</span>`)
                    .join("")}</div>`
                : ""
            }

            ${
              stamps.length
                ? `<div class="wish-tags">${stamps
                    .map((st) => `<span class="tag-stamp">${escapeHtml(st)}</span>`)
                    .join("")}</div>`
                : ""
            }

            <div class="wish-foot">
              <span>${w.pledged_money ? `<span class="money-pill">★ SAID YES TO MONEY</span>` : `WISH #${escapeHtml(w.id)}`}</span>
              <button type="button" class="btn-del" data-delete-id="${escapeHtml(w.id)}">DELETE</button>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-play-voice]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.getAttribute("data-play-voice");
        const wisher = btn.getAttribute("data-wisher") || "friend";
        const wrap = btn.closest("[data-voice-wrap]");
        btn.disabled = true;
        btn.textContent = "LOADING AUDIO...";
        try {
          const res = await fetch(`/api/wishes?voiceKey=${encodeURIComponent(key)}`, {
            headers: { Authorization: `Bearer ${activePasscode}` },
          });
          if (res.status === 401) {
            lockVault("Session expired. Enter passcode again.");
            return;
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const ext = key.split(".").pop() || "webm";
          wrap.innerHTML = `
            <audio controls autoplay src="${url}" style="width:100%;height:38px;margin-bottom:6px;"></audio>
            <a href="${url}" download="voice-note-${escapeHtml(wisher.replace(/\s+/g, "-"))}.${escapeHtml(ext)}" class="btn btn-white btn-sm">↓ DOWNLOAD VOICE NOTE</a>
          `;
        } catch (err) {
          console.error("Voice load failed:", err);
          btn.disabled = false;
          btn.textContent = "▶ RETRY VOICE NOTE";
        }
      });
    });

    grid.querySelectorAll("[data-delete-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-delete-id");
        if (!confirm(`Delete wish #${id}?`)) return;
        try {
          const res = await fetch(`/api/wishes?id=${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${activePasscode}` },
          });
          if (res.status === 401) {
            lockVault("Session expired. Enter passcode again.");
            return;
          }
          if (res.ok) {
            await fetchWishes(activePasscode);
          }
        } catch (err) {
          console.error("Delete failed:", err);
        }
      });
    });
  }

  function applyFilter() {
    const q = searchInput.value.trim().toLowerCase();
    if (!q) {
      render(allWishes);
      return;
    }
    const filtered = allWishes.filter((w) => {
      const words = parseArray(w.three_words).join(" ");
      const stamps = parseArray(w.stamps).join(" ");
      return `${w.viewer_name} ${w.relationship} ${w.wish_text} ${words} ${stamps}`
        .toLowerCase()
        .includes(q);
    });
    render(filtered);
  }

  async function fetchWishes(passcode) {
    refreshBtn.textContent = "LOADING...";
    try {
      const res = await fetch("/api/wishes", {
        headers: { Authorization: `Bearer ${passcode}` },
      });

      if (res.status === 401) {
        lockVault("Incorrect passcode. Try again!");
        return false;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      allWishes = Array.isArray(data.wishes) ? data.wishes : [];

      activePasscode = passcode;
      sessionStorage.setItem(SESSION_KEY, passcode);
      lockScreen.classList.add("hidden");
      vaultApp.classList.remove("hidden");

      statTotal.textContent = String(allWishes.length);
      statMoney.textContent = String(allWishes.filter((w) => w.pledged_money).length);
      statLatest.textContent = allWishes[0] ? allWishes[0].viewer_name : "—";

      applyFilter();
      return true;
    } catch (err) {
      console.error("Vault load error:", err);
      lockError.textContent = "Couldn't reach the backend API. Try again on the live Netlify URL.";
      return false;
    } finally {
      refreshBtn.textContent = "↻ REFRESH";
    }
  }

  function exportCSV() {
    if (!allWishes.length) return;
    const headers = ["ID", "Name", "Relationship", "Wish", "3 Words", "Vibe Stamps", "Pledged Money", "Date"];
    const escapeCsv = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = allWishes.map((w) => [
      w.id,
      w.viewer_name,
      w.relationship,
      w.wish_text,
      parseArray(w.three_words).join(" | "),
      parseArray(w.stamps).join(" | "),
      w.pledged_money ? "Yes" : "No",
      w.created_at,
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCsv).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "flourish-birthday-wishes.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  unlockForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = adminKeyInput.value.trim();
    if (!code) {
      lockError.textContent = "Enter your passcode first.";
      return;
    }
    lockError.textContent = "";
    btnUnlock.textContent = "CHECKING...";
    await fetchWishes(code);
    btnUnlock.textContent = "UNLOCK VAULT →";
  });

  searchInput.addEventListener("input", applyFilter);
  refreshBtn.addEventListener("click", () => fetchWishes(activePasscode));
  exportBtn.addEventListener("click", exportCSV);
  lockBtn.addEventListener("click", () => lockVault("Vault locked."));

  // Auto-resume if already unlocked in this browser tab
  const saved = sessionStorage.getItem(SESSION_KEY);
  if (saved) {
    fetchWishes(saved);
  }
})();
