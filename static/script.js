// ═══════════════════════════════════════════════════════════════════════════
//  Rasoi Finder – script.js  (with chat integration + voice recognition)
// ═══════════════════════════════════════════════════════════════════════════

// ── State ──────────────────────────────────────────────────────────────────
const state = {
  selected:          new Set(),
  exclusions:        new Set(),
  customIngredients: [],
  liked:             [],
  usageCount:        {},
  allIngredients:    {},
  currentRecipe:     null,
  lastRecipes:       [],
};

// ── Chat state (per recipe session) ───────────────────────────────────────
var chatHistory = [];   // [{role, content}]
var chatRecipe  = null; // current recipe context

// ── Suggested quick questions ──────────────────────────────────────────────
var QUICK_QUESTIONS = [
  "I don't have one ingredient, what can I substitute?",
  "My dish is too spicy, how to fix?",
  "My curry is too watery, what to do?",
  "How long should I cook this?",
  "How to make this vegan?",
  "How to store leftovers?",
  "Dish is too salty, help!",
  "How many whistles in pressure cooker?",
];

// ── DOM refs ───────────────────────────────────────────────────────────────
const ingList         = document.getElementById("ingList");
const ingSearch       = document.getElementById("ingSearch");
const selCountBadge   = document.getElementById("selCount");
const customIn        = document.getElementById("customIn");
const addBtn          = document.getElementById("addBtn");
const ctagsWrap       = document.getElementById("ctags");
const exclIn          = document.getElementById("exclIn");
const exclAddBtn      = document.getElementById("exclAddBtn");
const exclTagsWrap    = document.getElementById("excltags");
const findBtn         = document.getElementById("findBtn");
const clearBtn        = document.getElementById("clearBtn");
const grid            = document.getElementById("grid");
const statsBar        = document.getElementById("statsBar");
const missPanel       = document.getElementById("missPanel");
const missList        = document.getElementById("missList");
const selectedSummary = document.getElementById("selectedSummary");
const sumList         = document.getElementById("sumList");
const freqSection     = document.getElementById("freqSection");
const freqList        = document.getElementById("freqList");
const likedCountEl    = document.getElementById("likedCount");
const showLikedBtn    = document.getElementById("showLikedBtn");
const recipeModal     = document.getElementById("recipeModal");
const modalTitle      = document.getElementById("modalTitle");
const modalMeta       = document.getElementById("modalMeta");
const modalLikeBtn    = document.getElementById("modalLikeBtn");
const shareWaBtn      = document.getElementById("shareWaBtn");
const shareMailBtn    = document.getElementById("shareMailBtn");
const modalClose      = document.getElementById("modalClose");
const aiLoading       = document.getElementById("aiLoading");
const recipeContent   = document.getElementById("recipeContent");
const likedModal      = document.getElementById("likedModal");
const likedModalClose = document.getElementById("likedModalClose");
const likedContent    = document.getElementById("likedContent");
const dietBtns        = document.querySelectorAll("#dietFilter .toggle-btn");
const mealFilter      = document.getElementById("mealFilter");
const keyIngInput     = document.getElementById("keyIngInput");
const eqCheckboxes    = document.querySelectorAll("#eqExclusions input[type=checkbox]");

// ── Boot ───────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", function() {
  loadFromStorage();
  fetchIngredients();
  bindEvents();
  bindChatEvents();
  initVoiceRecognition();
});

// ── LocalStorage ───────────────────────────────────────────────────────────
function saveToStorage() {
  try {
    localStorage.setItem("rf_selected",   JSON.stringify([...state.selected]));
    localStorage.setItem("rf_exclusions", JSON.stringify([...state.exclusions]));
    localStorage.setItem("rf_custom",     JSON.stringify(state.customIngredients));
    localStorage.setItem("rf_liked",      JSON.stringify(state.liked));
    localStorage.setItem("rf_usage",      JSON.stringify(state.usageCount));
  } catch(e) {}
}

function loadFromStorage() {
  try {
    JSON.parse(localStorage.getItem("rf_selected")   || "[]").forEach(function(i){ state.selected.add(i); });
    JSON.parse(localStorage.getItem("rf_exclusions") || "[]").forEach(function(i){ state.exclusions.add(i); });
    state.customIngredients = JSON.parse(localStorage.getItem("rf_custom") || "[]");
    state.liked             = JSON.parse(localStorage.getItem("rf_liked")  || "[]");
    state.usageCount        = JSON.parse(localStorage.getItem("rf_usage")  || "{}");
  } catch(e) {}
  updateSelCount();
  updateLikedCount();
}

// ── Fetch ingredients ──────────────────────────────────────────────────────
function fetchIngredients() {
  ingList.innerHTML = '<div class="loading-ings">Loading ingredients…</div>';

  fetch("/api/ingredients")
    .then(function(res) {
      if (!res.ok) throw new Error("Server returned " + res.status);
      return res.json();
    })
    .then(function(data) {
      if (!data || typeof data !== "object") throw new Error("Invalid data from server");
      state.allIngredients = data;
      renderIngredients(data, "");
      renderCustomTags();
      renderExclTags();
      renderSelectedSummary();
      renderFrequent();
    })
    .catch(function(err) {
      console.error("fetchIngredients failed:", err);
      ingList.innerHTML = '<div class="error-ings">Could not load ingredients.<br><small>' + err.message + '</small></div>';
    });
}

// ── Render ingredient grid ─────────────────────────────────────────────────
function renderIngredients(db, filter) {
  ingList.innerHTML = "";
  var q = (filter || "").trim().toLowerCase();
  var anyVisible = false;

  Object.keys(db).forEach(function(category) {
    var items = db[category];
    if (!Array.isArray(items)) return;

    var visible = q
      ? items.filter(function(item){ return item.toLowerCase().indexOf(q) !== -1; })
      : items;

    if (!visible.length) return;
    anyVisible = true;

    var section = document.createElement("div");
    section.className = "ing-category";

    var header = document.createElement("div");
    header.className = "cat-header";
    header.textContent = category;
    section.appendChild(header);

    var pills = document.createElement("div");
    pills.className = "ing-pills";

    visible.forEach(function(item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ing-pill" + (state.selected.has(item) ? " selected" : "");
      btn.dataset.ing = item;
      btn.textContent = item;
      btn.addEventListener("click", function() { toggleIngredient(item, btn); });
      pills.appendChild(btn);
    });

    section.appendChild(pills);
    ingList.appendChild(section);
  });

  // Custom ingredients section
  if (!q && state.customIngredients.length > 0) {
    var csec = document.createElement("div");
    csec.className = "ing-category";
    var ch = document.createElement("div");
    ch.className = "cat-header";
    ch.textContent = "Custom Added";
    csec.appendChild(ch);
    var cp = document.createElement("div");
    cp.className = "ing-pills";
    state.customIngredients.forEach(function(item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ing-pill custom-pill" + (state.selected.has(item) ? " selected" : "");
      btn.dataset.ing = item;
      btn.textContent = item;
      btn.addEventListener("click", function() { toggleIngredient(item, btn); });
      cp.appendChild(btn);
    });
    csec.appendChild(cp);
    ingList.appendChild(csec);
  }

  if (!anyVisible && q) {
    var msg = document.createElement("div");
    msg.className = "no-results-ings";
    msg.innerHTML = 'No match for <strong>"' + filter + '"</strong>. Add it using the box below.';
    ingList.appendChild(msg);
  }
}

// ── Toggle selection ───────────────────────────────────────────────────────
function toggleIngredient(item, btnEl) {
  if (state.selected.has(item)) {
    state.selected.delete(item);
    if (btnEl) btnEl.classList.remove("selected");
  } else {
    state.selected.add(item);
    if (btnEl) btnEl.classList.add("selected");
    state.usageCount[item] = (state.usageCount[item] || 0) + 1;
  }
  updateSelCount();
  renderSelectedSummary();
  renderFrequent();
  saveToStorage();
}

function updateSelCount() {
  selCountBadge.textContent = state.selected.size;
}

// ── Selected summary ───────────────────────────────────────────────────────
function renderSelectedSummary() {
  if (state.selected.size === 0) { selectedSummary.style.display = "none"; return; }
  selectedSummary.style.display = "";
  sumList.innerHTML = "";
  state.selected.forEach(function(item) {
    var span = document.createElement("span");
    span.className = "sum-tag";
    span.innerHTML = item + ' <button class="sum-remove">×</button>';
    span.querySelector(".sum-remove").addEventListener("click", function() {
      state.selected.delete(item);
      var pill = ingList.querySelector('[data-ing="' + item + '"]');
      if (pill) pill.classList.remove("selected");
      updateSelCount();
      renderSelectedSummary();
      saveToStorage();
    });
    sumList.appendChild(span);
  });
}

// ── Frequently used ────────────────────────────────────────────────────────
function renderFrequent() {
  var top = Object.entries(state.usageCount)
    .sort(function(a, b){ return b[1] - a[1]; })
    .slice(0, 8).map(function(e){ return e[0]; });

  if (!top.length) { freqSection.style.display = "none"; return; }
  freqSection.style.display = "";
  freqList.innerHTML = "";
  top.forEach(function(item) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "freq-pill" + (state.selected.has(item) ? " selected" : "");
    btn.textContent = item;
    btn.addEventListener("click", function() {
      var gridPill = ingList.querySelector('[data-ing="' + item + '"]');
      toggleIngredient(item, gridPill || null);
      btn.classList.toggle("selected", state.selected.has(item));
    });
    freqList.appendChild(btn);
  });
}

// ── Custom ingredients ─────────────────────────────────────────────────────
function addCustomIngredient() {
  var val = customIn.value.trim().toLowerCase();
  if (!val) return;
  if (state.customIngredients.indexOf(val) !== -1) { customIn.value = ""; return; }
  state.customIngredients.push(val);
  state.selected.add(val);
  customIn.value = "";
  updateSelCount();
  renderIngredients(state.allIngredients, ingSearch.value);
  renderCustomTags();
  renderSelectedSummary();
  saveToStorage();
}

function renderCustomTags() {
  ctagsWrap.innerHTML = "";
  state.customIngredients.forEach(function(item) {
    var span = document.createElement("span");
    span.className = "ctag" + (state.selected.has(item) ? " active" : "");
    span.innerHTML = item + ' <button class="ctag-remove">×</button>';
    span.querySelector(".ctag-remove").addEventListener("click", function() {
      state.customIngredients = state.customIngredients.filter(function(i){ return i !== item; });
      state.selected.delete(item);
      updateSelCount();
      renderIngredients(state.allIngredients, ingSearch.value);
      renderCustomTags();
      renderSelectedSummary();
      saveToStorage();
    });
    ctagsWrap.appendChild(span);
  });
}

// ── Exclusions ─────────────────────────────────────────────────────────────
function addExclusion() {
  var val = exclIn.value.trim().toLowerCase();
  if (!val) return;
  state.exclusions.add(val);
  exclIn.value = "";
  renderExclTags();
  saveToStorage();
}

function renderExclTags() {
  exclTagsWrap.innerHTML = "";
  state.exclusions.forEach(function(item) {
    var span = document.createElement("span");
    span.className = "excl-tag";
    span.innerHTML = "🚫 " + item + ' <button class="excl-remove">×</button>';
    span.querySelector(".excl-remove").addEventListener("click", function() {
      state.exclusions.delete(item);
      renderExclTags();
      saveToStorage();
    });
    exclTagsWrap.appendChild(span);
  });
}

// ── Active diet ────────────────────────────────────────────────────────────
function getActiveDiet() {
  var active = document.querySelector("#dietFilter .toggle-btn.active");
  return active ? active.dataset.d : "all";
}

// ── Find recipes ───────────────────────────────────────────────────────────
function findRecipes() {
  if (state.selected.size === 0) {
    grid.innerHTML = '<div class="empty-state"><div class="ei">🧺</div><h3>Pick some ingredients first!</h3><p>Select what you have at home, then tap <em>Find Recipes</em>.</p></div>';
    statsBar.style.display = "none";
    missPanel.style.display = "none";
    return;
  }

  var excludedEquipment = [];
  eqCheckboxes.forEach(function(cb){ if (cb.checked) excludedEquipment.push(cb.value); });

  var payload = {
    ingredients:        Array.from(state.selected),
    diet:               getActiveDiet(),
    meal:               mealFilter.value,
    key_ingredient:     keyIngInput.value.trim(),
    exclusions:         Array.from(state.exclusions),
    excluded_equipment: excludedEquipment
  };

  findBtn.disabled = true;
  findBtn.textContent = "⏳ Searching…";
  grid.innerHTML = '<div class="empty-state"><div class="spinner-lg"></div><p>Finding recipes…</p></div>';
  statsBar.style.display = "none";
  missPanel.style.display = "none";

  fetch("/api/find_recipes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  })
  .then(function(res) {
    if (!res.ok) throw new Error("Server error " + res.status);
    return res.json();
  })
  .then(function(data) {
    renderResults(data);
  })
  .catch(function(err) {
    console.error("findRecipes error:", err);
    grid.innerHTML = '<div class="empty-state"><div class="ei">⚠️</div><h3>Something went wrong</h3><p>' + err.message + '</p></div>';
  })
  .finally(function() {
    findBtn.disabled = false;
    findBtn.textContent = "🍽️ Find Recipes";
  });
}

// ── Render results ─────────────────────────────────────────────────────────
function renderResults(data) {
  var recipes     = data.recipes     || [];
  var suggestions = data.suggestions || [];

  state.lastRecipes = recipes;

  // Stats bar
  statsBar.style.display = "flex";
  document.getElementById("sTotal").textContent   = data.total   || 0;
  document.getElementById("sPerfect").textContent = data.perfect || 0;
  document.getElementById("sAlmost").textContent  = data.almost  || 0;

  // Suggestions panel
  if (suggestions.length > 0) {
    missPanel.style.display = "";
    missList.innerHTML = "";
    suggestions.forEach(function(s) {
      var div = document.createElement("div");
      div.className = "miss-item";
      div.innerHTML =
        '<span class="miss-ing">+ ' + s.ingredient + '</span>' +
        '<span class="miss-arrow">→</span>' +
        '<span class="miss-recipe" style="cursor:pointer">' + s.recipe_name + '</span>';
      div.querySelector(".miss-recipe").addEventListener("click", function() {
        openRecipeModal(s.recipe_id);
      });
      missList.appendChild(div);
    });
  } else {
    missPanel.style.display = "none";
  }

  // Recipe cards
  if (!recipes.length) {
    grid.innerHTML = '<div class="empty-state"><div class="ei">😔</div><h3>No recipes found</h3><p>Try selecting more ingredients or relaxing your filters.</p></div>';
    return;
  }

  grid.innerHTML = "";
  recipes.forEach(function(r, idx) {
    var card = document.createElement("div");
    card.className = "recipe-card";
    card.dataset.id = r.id;
    card.style.animationDelay = (idx * 0.04) + "s";
    card.innerHTML = buildCardHTML(r);
    card.addEventListener("click", function() { openRecipeModal(r.id); });
    grid.appendChild(card);
  });
}

function buildCardHTML(r) {
  var dietIcon    = r.diet === "veg" ? "🟢" : (r.diet === "eggetarian" ? "🟡" : "🔴");
  var statusClass = r.status === "perfect" ? "status-perfect" : (r.status === "almost" ? "status-almost" : "status-partial");
  var statusLabel = r.status === "perfect" ? "✅ Perfect Match" : (r.status === "almost" ? "🟡 Almost There" : ("⚪ " + r.match_pct + "% Match"));
  var mealStr     = (r.meal_type || []).join(", ");
  var have        = r.have    ? r.have.length    : 0;
  var missing     = r.missing ? r.missing.length : 0;
  var missingStr  = "";
  if (r.missing && r.missing.length) {
    var shown = r.missing.slice(0, 3).join(", ");
    var extra = r.missing.length > 3 ? " +" + (r.missing.length - 3) + " more" : "";
    missingStr = '<div class="card-missing">Need: ' + shown + extra + '</div>';
  }
  return (
    '<div class="card-top">' +
      '<span class="card-diet">' + dietIcon + '</span>' +
      '<span class="card-status ' + statusClass + '">' + statusLabel + '</span>' +
    '</div>' +
    '<h3 class="card-name">' + r.name + '</h3>' +
    '<div class="card-meta">' +
      '<span>⏱ ' + r.time_minutes + ' min</span>' +
      '<span>🍽 ' + mealStr + '</span>' +
      '<span>📍 ' + r.cuisine + '</span>' +
    '</div>' +
    '<div class="card-match-bar"><div class="match-fill" style="width:' + r.match_pct + '%"></div></div>' +
    '<div class="card-have">✓ Have ' + have + ' of ' + (have + missing) + ' ingredients</div>' +
    missingStr
  );
}

// ── Recipe Modal ───────────────────────────────────────────────────────────
function openRecipeModal(recipeId) {
  var recipe = null;
  state.lastRecipes.forEach(function(r){ if (r.id === recipeId) recipe = r; });
  if (!recipe) state.liked.forEach(function(r){ if (r.id === recipeId) recipe = r; });

  state.currentRecipe = recipe;
  chatRecipe          = recipe;
  chatHistory         = [];

  modalTitle.textContent = recipe ? recipe.name : "Recipe";
  modalMeta.innerHTML = recipe
    ? "<span>" + recipe.cuisine + "</span> · <span>⏱ " + recipe.time_minutes + " min</span> · <span>" + (recipe.meal_type || []).join(", ") + "</span>"
    : "";

  modalLikeBtn.textContent = state.liked.some(function(l){ return l.id === recipeId; }) ? "❤️" : "🤍";

  recipeModal.classList.add("open");
  aiLoading.style.display     = "flex";
  recipeContent.style.display = "none";
  recipeContent.innerHTML     = "";

  var chatPanel = document.getElementById("chatPanel");
  var chatMessages = document.getElementById("chatMessages");
  if (chatPanel)   chatPanel.style.display = "none";
  if (chatMessages) chatMessages.innerHTML = "";

  fetch("/api/generate_recipe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipe_name:           recipe ? recipe.name : String(recipeId),
      available_ingredients: recipe ? (recipe.have    || []) : Array.from(state.selected),
      missing_ingredients:   recipe ? (recipe.missing || []) : []
    })
  })
  .then(function(res) {
    if (!res.ok) throw new Error("Server error " + res.status);
    return res.json();
  })
  .then(function(data) {
    aiLoading.style.display     = "none";
    recipeContent.style.display = "";
    recipeContent.innerHTML = data.error
      ? '<p class="error-msg">⚠️ ' + data.error + '</p>'
      : formatRecipeText(data.recipe || "");

    var askBtn = document.getElementById("askAiBtn");
    if (askBtn) askBtn.style.display = "flex";
  })
  .catch(function(err) {
    aiLoading.style.display     = "none";
    recipeContent.style.display = "";
    recipeContent.innerHTML = '<p class="error-msg">⚠️ Failed to load recipe: ' + err.message + '</p>';
  });
}

function formatRecipeText(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .split("\n")
    .map(function(line){ return "<p>" + (line.trim() || "&nbsp;") + "</p>"; })
    .join("");
}

// ── Chat Functions ─────────────────────────────────────────────────────────
function toggleChatPanel() {
  var chatPanel = document.getElementById("chatPanel");
  if (!chatPanel) return;
  var isOpen = chatPanel.style.display !== "none";
  chatPanel.style.display = isOpen ? "none" : "flex";

  if (!isOpen && chatHistory.length === 0) {
    appendChatMessage("assistant",
      "👩‍🍳 Hi! I'm RasoiAI, your cooking assistant for **" + (chatRecipe ? chatRecipe.name : "this recipe") + "**!\n\nAsk me anything — substitutes, fixing issues, timing, diet changes, storage... I'm here to help! 😊"
    );
    renderQuickQuestions();
  }

  var msgs = document.getElementById("chatMessages");
  if (msgs) msgs.scrollTop = msgs.scrollHeight;
}

function renderQuickQuestions() {
  var wrap = document.getElementById("quickQuestions");
  if (!wrap) return;
  wrap.innerHTML = "";
  QUICK_QUESTIONS.forEach(function(q) {
    var chip = document.createElement("button");
    chip.className   = "quick-chip";
    chip.textContent = q;
    chip.addEventListener("click", function() {
      sendChatMessage(q);
      wrap.style.display = "none";
    });
    wrap.appendChild(chip);
  });
  wrap.style.display = "flex";
}

function appendChatMessage(role, text) {
  var msgs = document.getElementById("chatMessages");
  if (!msgs) return;

  var bubble = document.createElement("div");
  bubble.className = "chat-bubble chat-" + role;

  var html = text
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br>");
  bubble.innerHTML = html;

  msgs.appendChild(bubble);
  msgs.scrollTop = msgs.scrollHeight;
}

function showTyping() {
  var msgs = document.getElementById("chatMessages");
  if (!msgs) return;
  var typing = document.createElement("div");
  typing.className = "chat-bubble chat-assistant chat-typing";
  typing.id        = "typingIndicator";
  typing.innerHTML = "<span></span><span></span><span></span>";
  msgs.appendChild(typing);
  msgs.scrollTop = msgs.scrollHeight;
}

function hideTyping() {
  var el = document.getElementById("typingIndicator");
  if (el) el.remove();
}

function sendChatMessage(text) {
  var input = document.getElementById("chatInput");
  var msg   = (text || (input ? input.value.trim() : "")).trim();
  if (!msg) return;
  if (input) input.value = "";

  var wrap = document.getElementById("quickQuestions");
  if (wrap) wrap.style.display = "none";

  appendChatMessage("user", msg);
  chatHistory.push({ role: "user", content: msg });

  showTyping();

  fetch("/api/cooking_chat", {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipe_name: chatRecipe ? chatRecipe.name    : "Unknown",
      have:        chatRecipe ? (chatRecipe.have    || []) : [],
      missing:     chatRecipe ? (chatRecipe.missing || []) : [],
      history:     chatHistory.slice(0, -1),
      message:     msg
    })
  })
  .then(function(res) { return res.json(); })
  .then(function(data) {
    hideTyping();
    var reply = data.reply || data.error || "Sorry, I couldn't understand that. Please try again!";
    appendChatMessage("assistant", reply);
    chatHistory.push({ role: "assistant", content: reply });
  })
  .catch(function(err) {
    hideTyping();
    appendChatMessage("assistant", "⚠️ Something went wrong. Please try again!");
    console.error("Chat error:", err);
  });
}

function bindChatEvents() {
  var chatInput   = document.getElementById("chatInput");
  var chatSendBtn = document.getElementById("chatSendBtn");
  var askAiBtn    = document.getElementById("askAiBtn");

  if (chatInput) {
    chatInput.addEventListener("keydown", function(e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendChatMessage();
      }
    });
  }
  if (chatSendBtn) {
    chatSendBtn.addEventListener("click", function() { sendChatMessage(); });
  }
  if (askAiBtn) {
    askAiBtn.addEventListener("click", toggleChatPanel);
  }
}

// ══════════════════════════════════════════════════════════════════════════
//  VOICE RECOGNITION — select ingredients by speaking
// ══════════════════════════════════════════════════════════════════════════

var voiceRecognition      = null;  // SpeechRecognition instance
var voiceActive           = false; // currently listening?
var voiceStatusTimeout    = null;  // timer to clear status text

/**
 * Inject the mic button next to the ingredient search bar, and
 * set up the Web Speech API.  Called once on DOMContentLoaded.
 */
function initVoiceRecognition() {
  // ── Check browser support ──────────────────────────────────────────────
  var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    console.warn("Voice recognition not supported in this browser.");
    return;
  }

  // ── Inject mic button next to the search input ─────────────────────────
  injectMicButton();

  // ── Inject voice status banner (hidden by default) ────────────────────
  injectVoiceStatusBanner();

  // ── Create recognition instance ────────────────────────────────────────
  voiceRecognition = new SpeechRecognition();
  voiceRecognition.continuous      = false;  // single utterance per press
  voiceRecognition.interimResults  = false;
  voiceRecognition.lang            = "en-IN"; // Indian English for ingredient names

  voiceRecognition.onstart = function() {
    voiceActive = true;
    setVoiceStatus("🎙️ Listening… say ingredient names", "listening");
    setMicState(true);
  };

  voiceRecognition.onresult = function(event) {
    var transcript = event.results[0][0].transcript.toLowerCase().trim();
    console.log("Voice transcript:", transcript);
    handleVoiceTranscript(transcript);
  };

  voiceRecognition.onerror = function(event) {
    voiceActive = false;
    setMicState(false);
    if (event.error === "no-speech") {
      setVoiceStatus("🔇 No speech detected. Try again.", "error");
    } else if (event.error === "not-allowed") {
      setVoiceStatus("🚫 Microphone access denied. Please allow mic in browser settings.", "error");
    } else {
      setVoiceStatus("⚠️ Voice error: " + event.error, "error");
    }
    clearVoiceStatusAfter(3500);
  };

  voiceRecognition.onend = function() {
    voiceActive = false;
    setMicState(false);
    // Status will be updated by onresult or onerror
  };
}

/** Build and insert the mic button beside the search input */
function injectMicButton() {
  // Wrap the search input in a relative container if not already
  var searchParent = ingSearch.parentElement;
  searchParent.style.position = "relative";
  searchParent.style.display  = searchParent.style.display || "flex";

  var micBtn = document.createElement("button");
  micBtn.type      = "button";
  micBtn.id        = "voiceMicBtn";
  micBtn.title     = "Speak ingredient names";
  micBtn.innerHTML = "🎙️";
  micBtn.style.cssText = [
    "margin-left: 6px",
    "padding: 6px 10px",
    "border: 2px solid #e0e0e0",
    "border-radius: 8px",
    "background: #fff",
    "cursor: pointer",
    "font-size: 1.1rem",
    "transition: background 0.2s, border-color 0.2s, transform 0.15s",
    "flex-shrink: 0",
    "line-height: 1"
  ].join(";");

  micBtn.addEventListener("click", toggleVoiceListening);

  // Hover styles
  micBtn.addEventListener("mouseenter", function() {
    if (!voiceActive) micBtn.style.background = "#fff8f0";
  });
  micBtn.addEventListener("mouseleave", function() {
    if (!voiceActive) micBtn.style.background = "#fff";
  });

  searchParent.appendChild(micBtn);
}

/** Inject a small status banner below the search row */
function injectVoiceStatusBanner() {
  var banner = document.createElement("div");
  banner.id = "voiceStatusBanner";
  banner.style.cssText = [
    "display: none",
    "margin-top: 6px",
    "padding: 7px 12px",
    "border-radius: 8px",
    "font-size: 0.85rem",
    "font-weight: 500",
    "transition: opacity 0.3s"
  ].join(";");

  // Insert right after the search row's parent element
  var searchParent = ingSearch.parentElement;
  searchParent.insertAdjacentElement("afterend", banner);
}

/** Start or stop voice listening */
function toggleVoiceListening() {
  if (!voiceRecognition) return;
  if (voiceActive) {
    voiceRecognition.stop();
  } else {
    try {
      voiceRecognition.start();
    } catch(e) {
      console.error("Voice start error:", e);
    }
  }
}

/** Update mic button visual state */
function setMicState(isListening) {
  var micBtn = document.getElementById("voiceMicBtn");
  if (!micBtn) return;
  if (isListening) {
    micBtn.innerHTML = "⏹️";
    micBtn.style.background   = "#ff5722";
    micBtn.style.borderColor  = "#ff5722";
    micBtn.style.color        = "#fff";
    micBtn.style.transform    = "scale(1.08)";
    micBtn.title              = "Stop listening";
  } else {
    micBtn.innerHTML = "🎙️";
    micBtn.style.background   = "#fff";
    micBtn.style.borderColor  = "#e0e0e0";
    micBtn.style.color        = "inherit";
    micBtn.style.transform    = "scale(1)";
    micBtn.title              = "Speak ingredient names";
  }
}

/** Show a status message in the banner */
function setVoiceStatus(msg, type) {
  var banner = document.getElementById("voiceStatusBanner");
  if (!banner) return;
  banner.textContent = msg;
  banner.style.display = "block";

  // Colour by type
  if (type === "listening") {
    banner.style.background = "#fff3e0";
    banner.style.color      = "#e65100";
    banner.style.border     = "1px solid #ffb74d";
  } else if (type === "success") {
    banner.style.background = "#e8f5e9";
    banner.style.color      = "#2e7d32";
    banner.style.border     = "1px solid #81c784";
  } else if (type === "error") {
    banner.style.background = "#fce4ec";
    banner.style.color      = "#b71c1c";
    banner.style.border     = "1px solid #ef9a9a";
  } else if (type === "info") {
    banner.style.background = "#e3f2fd";
    banner.style.color      = "#0d47a1";
    banner.style.border     = "1px solid #90caf9";
  }
}

/** Hide the status banner after a delay */
function clearVoiceStatusAfter(ms) {
  if (voiceStatusTimeout) clearTimeout(voiceStatusTimeout);
  voiceStatusTimeout = setTimeout(function() {
    var banner = document.getElementById("voiceStatusBanner");
    if (banner) banner.style.display = "none";
  }, ms || 3000);
}

/**
 * Parse the voice transcript and select any matching ingredients.
 * Strategy:
 *   1. Build a flat list of all known ingredient names.
 *   2. For each ingredient name, check if it appears in the transcript.
 *   3. Select (toggle on) every match that isn't already selected.
 *   4. Report results in the status banner.
 */
function handleVoiceTranscript(transcript) {
  if (!transcript) {
    setVoiceStatus("🔇 Could not hear anything. Please try again.", "error");
    clearVoiceStatusAfter(3000);
    return;
  }

  // Collect all known ingredients into a flat array
  var allKnown = [];
  Object.keys(state.allIngredients).forEach(function(cat) {
    var items = state.allIngredients[cat];
    if (Array.isArray(items)) {
      items.forEach(function(item) { allKnown.push(item.toLowerCase()); });
    }
  });
  // Also include custom ingredients
  state.customIngredients.forEach(function(item) {
    allKnown.push(item.toLowerCase());
  });

  var matched   = [];
  var alreadySel = [];

  allKnown.forEach(function(ing) {
    // Check if the ingredient word/phrase appears in the spoken transcript
    if (transcript.indexOf(ing) !== -1) {
      if (state.selected.has(ing)) {
        alreadySel.push(ing);
      } else {
        matched.push(ing);
      }
    }
  });

  // Select newly matched ingredients
  matched.forEach(function(ing) {
    var pill = ingList.querySelector('[data-ing="' + ing + '"]');
    toggleIngredient(ing, pill || null);
    // Briefly flash the pill to show it was selected by voice
    if (pill) {
      pill.style.outline = "3px solid #ff5722";
      setTimeout(function() { pill.style.outline = ""; }, 1200);
    }
  });

  // Build feedback message
  var total = matched.length + alreadySel.length;
  if (total === 0) {
    // Nothing matched — show transcript so user knows what was heard
    setVoiceStatus('🤔 Heard: "' + transcript + '" — no matching ingredients found. Try again!', "info");
    clearVoiceStatusAfter(4000);
  } else {
    var parts = [];
    if (matched.length)    parts.push("✅ Selected: " + matched.join(", "));
    if (alreadySel.length) parts.push("(already selected: " + alreadySel.join(", ") + ")");
    setVoiceStatus(parts.join("  ·  "), "success");
    clearVoiceStatusAfter(4000);
  }
}

// ── Like ───────────────────────────────────────────────────────────────────
modalLikeBtn.addEventListener("click", function() {
  if (!state.currentRecipe) return;
  var r = state.currentRecipe;
  var idx = state.liked.findIndex(function(l){ return l.id === r.id; });
  if (idx === -1) { state.liked.push(r); modalLikeBtn.textContent = "❤️"; }
  else            { state.liked.splice(idx, 1); modalLikeBtn.textContent = "🤍"; }
  updateLikedCount();
  saveToStorage();
});

function updateLikedCount() { likedCountEl.textContent = state.liked.length; }

// ── Share ──────────────────────────────────────────────────────────────────
shareWaBtn.addEventListener("click", function() {
  if (!state.currentRecipe) return;
  window.open("https://wa.me/?text=" + encodeURIComponent("Check out this recipe: *" + state.currentRecipe.name + "* 🍽️ (Rasoi Finder)"), "_blank");
});
shareMailBtn.addEventListener("click", function() {
  if (!state.currentRecipe) return;
  var r = state.currentRecipe;
  window.open("mailto:?subject=" + encodeURIComponent("Recipe: " + r.name) + "&body=" + encodeURIComponent(r.name + "\nCuisine: " + r.cuisine + "\nTime: " + r.time_minutes + " min"));
});

// ── Liked modal ────────────────────────────────────────────────────────────
showLikedBtn.addEventListener("click", function() {
  likedContent.innerHTML = "";
  if (!state.liked.length) {
    likedContent.innerHTML = '<p style="padding:1.2rem;color:#888;">No liked recipes yet.</p>';
  } else {
    state.liked.forEach(function(r) {
      var div = document.createElement("div");
      div.className = "liked-item";
      div.innerHTML = "<strong>" + r.name + "</strong><span>" + r.cuisine + " · ⏱ " + r.time_minutes + " min</span>";
      div.addEventListener("click", function() { likedModal.classList.remove("open"); openRecipeModal(r.id); });
      likedContent.appendChild(div);
    });
  }
  likedModal.classList.add("open");
});
likedModalClose.addEventListener("click", function(){ likedModal.classList.remove("open"); });
likedModal.addEventListener("click", function(e){ if (e.target === likedModal) likedModal.classList.remove("open"); });

// ── Modal close ────────────────────────────────────────────────────────────
modalClose.addEventListener("click", function(){ recipeModal.classList.remove("open"); });
recipeModal.addEventListener("click", function(e){ if (e.target === recipeModal) recipeModal.classList.remove("open"); });

// ── Clear all ──────────────────────────────────────────────────────────────
function clearAll() {
  state.selected.clear();
  state.exclusions.clear();
  state.customIngredients = [];
  state.lastRecipes = [];
  updateSelCount();
  renderIngredients(state.allIngredients, "");
  renderCustomTags();
  renderExclTags();
  renderSelectedSummary();
  renderFrequent();
  grid.innerHTML = '<div class="empty-state"><div class="ei">🥘</div><h3>Select your ingredients</h3><p>Tick what you have at home,<br/>then hit <em>Find Recipes</em>.</p></div>';
  statsBar.style.display = "none";
  missPanel.style.display = "none";
  ingSearch.value = "";
  mealFilter.value = "all";
  keyIngInput.value = "";
  eqCheckboxes.forEach(function(cb){ cb.checked = false; });
  dietBtns.forEach(function(b){
    b.classList.remove("active", "active-all");
    if (b.dataset.d === "all") b.classList.add("active-all");
  });
  saveToStorage();
}

// ── Bind events ────────────────────────────────────────────────────────────
function bindEvents() {
  ingSearch.addEventListener("input", function(){ renderIngredients(state.allIngredients, ingSearch.value); });
  addBtn.addEventListener("click", addCustomIngredient);
  customIn.addEventListener("keydown", function(e){ if (e.key === "Enter") addCustomIngredient(); });
  exclAddBtn.addEventListener("click", addExclusion);
  exclIn.addEventListener("keydown", function(e){ if (e.key === "Enter") addExclusion(); });
  findBtn.addEventListener("click", findRecipes);
  keyIngInput.addEventListener("keydown", function(e){ if (e.key === "Enter") findRecipes(); });
  clearBtn.addEventListener("click", clearAll);
  dietBtns.forEach(function(btn) {
    btn.addEventListener("click", function() {
      dietBtns.forEach(function(b){ b.classList.remove("active", "active-all"); });
      btn.classList.add(btn.dataset.d === "all" ? "active-all" : "active");
    });
  });
}