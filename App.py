"""
Main Flask Application - Handles routes and recipe matching
Imports AI logic from ai_engine.py
"""

import os
import json
import re
from flask import Flask, render_template, request, jsonify
from ai_engine import (
    classify_dish, builtin_generate, builtin_chat_reply,
    get_openai_client, is_openai_available
)

app = Flask(__name__)

# ── Load recipes ───────────────────────────────────────────────────────────
with open(os.path.join(os.path.dirname(__file__), "recipes.json"), encoding="utf-8") as f:
    RAW_RECIPES = json.load(f)

def clean_ingredient(raw: str) -> str:
    return re.sub(r"\s*\(.*?\)", "", raw).strip().lower()

EQUIPMENT_KEYWORDS = {
    "oven":            ["bake", "oven", "roast", "baked", "gratin"],
    "blender":         ["blend", "blender", "grind", "puree", "mixer grinder"],
    "tawa":            ["tawa", "griddle", "flatbread", "dosa", "roti", "chapati", "paratha"],
    "pressure cooker": ["pressure cook", "pressure cooker", "whistle"],
}

ALL_RECIPES = []
for idx, recipe in enumerate(RAW_RECIPES):
    diet_raw = recipe.get("veg/Non-veg", recipe.get("diet", "veg"))
    meal = recipe.get("meal_type", [])
    if isinstance(meal, str):
        meal = [meal]

    name_lower   = recipe.get("name", "").lower()
    method_lower = recipe.get("method", "").lower()
    combined     = name_lower + " " + method_lower

    equipment_needed = []
    for eq, keywords in EQUIPMENT_KEYWORDS.items():
        if any(kw in combined for kw in keywords):
            equipment_needed.append(eq)

    standardized = {
        "id":               idx + 1,
        "name":             recipe.get("name", ""),
        "cuisine":          recipe.get("cuisine", "Indian"),
        "time_minutes":     recipe.get("time_mins", recipe.get("time_minutes", 30)),
        "diet":             diet_raw.lower().strip(),
        "meal_type":        [m.lower().strip() for m in meal],
        "difficulty":       recipe.get("difficulty", "medium"),
        "ingredients":      [clean_ingredient(i) for i in recipe.get("ingredients", [])],
        "equipment_needed": equipment_needed,
    }
    ALL_RECIPES.append(standardized)

print(f"✅ Loaded {len(ALL_RECIPES)} recipes")

# ── Build ingredient categories ────────────────────────────────────────────
def build_ingredient_categories() -> dict:
    with open(os.path.join(os.path.dirname(__file__), "recipes.json"), encoding="utf-8") as f:
        raw = json.load(f)
    if isinstance(raw, dict) and "ingredients_db" in raw:
        return raw["ingredients_db"]

    all_ings = sorted(set(ing for r in ALL_RECIPES for ing in r["ingredients"]))

    CATEGORY_KEYWORDS = {
        "Vegetables":    ["tomato","onion","potato","carrot","spinach","cabbage",
                          "brinjal","beans","peas","corn","mushroom","gourd","pumpkin",
                          "capsicum","broccoli","cauliflower","cucumber","radish","beetroot"],
        "Fruits":        ["mango","banana","apple","lemon","lime","tamarind","coconut",
                          "pomegranate","grape","orange","pineapple","papaya"],
        "Dairy":         ["milk","curd","yogurt","paneer","butter","ghee","cream","cheese"],
        "Lentils & Dal": ["dal","lentil","moong","chana","urad","masoor","toor","rajma",
                          "kidney bean","chickpea","black-eyed"],
        "Grains & Rice": ["rice","wheat","flour","maida","suji","semolina","poha","oats",
                          "barley","ragi","bajra","jowar","atta","bread"],
        "Spices":        ["cumin","coriander","turmeric","chilli","pepper","garam masala",
                          "mustard","fenugreek","asafoetida","clove","cardamom","cinnamon",
                          "bay leaf","star anise","fennel","ajwain","hing","paprika"],
        "Oils & Fats":   ["oil","ghee","butter","margarine"],
        "Meat & Eggs":   ["chicken","mutton","egg","fish","prawn","shrimp","lamb","beef",
                          "pork","crab","squid"],
        "Herbs":         ["mint","coriander leaves","curry leaves","basil","parsley",
                          "methi","kasuri methi","dill"],
        "Others":        []
    }

    categorised = {k: [] for k in CATEGORY_KEYWORDS}
    for ing in all_ings:
        placed = False
        for cat, keywords in CATEGORY_KEYWORDS.items():
            if cat == "Others":
                continue
            if any(kw in ing for kw in keywords):
                categorised[cat].append(ing)
                placed = True
                break
        if not placed:
            categorised["Others"].append(ing)

    return {k: v for k, v in categorised.items() if v}

INGREDIENTS_DB = build_ingredient_categories()
print(f"✅ Categories: {list(INGREDIENTS_DB.keys())}")

# ── Matching helpers ───────────────────────────────────────────────────────
def ingredient_matches(user_ingredient: str, recipe_ingredient: str) -> bool:
    u = user_ingredient.lower().strip()
    r = recipe_ingredient.lower().strip()
    return u == r or u in r or r in u

def match_recipes(user_ingredients, diet="all", meal="all",
                  key_ingredient="", exclusions=None, excluded_equipment=None):
    user_list          = [i.lower().strip() for i in user_ingredients]
    exclusions         = [e.lower().strip() for e in (exclusions or [])]
    excluded_equipment = [e.lower().strip() for e in (excluded_equipment or [])]
    results            = []

    for recipe in ALL_RECIPES:
        if diet != "all":
            rd = recipe["diet"]
            if diet == "veg"        and rd not in ("veg", "vegetarian"):   continue
            if diet == "eggetarian" and rd not in ("eggetarian", "egg"):   continue
            if diet == "non-veg"    and rd not in ("non-veg","nonveg","non veg"): continue

        if meal != "all":
            if not any(meal.lower() in m for m in recipe["meal_type"]):
                continue

        if key_ingredient:
            ki = key_ingredient.lower().strip()
            if not any(ingredient_matches(ki, ri) for ri in recipe["ingredients"]):
                continue

        if exclusions:
            if any(any(ingredient_matches(excl, ri) for ri in recipe["ingredients"]) for excl in exclusions):
                continue

        if excluded_equipment:
            if any(eq in recipe.get("equipment_needed", []) for eq in excluded_equipment):
                continue

        have, missing = [], []
        for ri in recipe["ingredients"]:
            if any(ingredient_matches(u, ri) for u in user_list):
                have.append(ri)
            else:
                missing.append(ri)

        total      = len(recipe["ingredients"])
        if total   == 0: continue
        have_count = len(have)
        miss_count = len(missing)
        match_pct  = have_count / total

        if have_count == 0:                        continue
        if match_pct < 0.30 and miss_count > 5:   continue

        status = (
            "perfect" if miss_count == 0 else
            "almost"  if miss_count <= 2 else
            "partial"
        )

        results.append({
            "id":           recipe["id"],
            "name":         recipe["name"],
            "cuisine":      recipe["cuisine"],
            "diet":         recipe["diet"],
            "meal_type":    recipe["meal_type"],
            "time_minutes": recipe["time_minutes"],
            "have":         have,
            "missing":      missing,
            "match_pct":    round(match_pct * 100),
            "status":       status,
        })

    results.sort(key=lambda r: (
        0 if r["status"] == "perfect" else
        1 if r["status"] == "almost"  else 2,
        -r["match_pct"],
        len(r["missing"])
    ))
    return results

# ── Routes ─────────────────────────────────────────────────────────────────
@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/ingredients")
def get_ingredients():
    return jsonify(INGREDIENTS_DB)

@app.route("/api/find_recipes", methods=["POST"])
def find_recipes():
    data    = request.get_json()
    matches = match_recipes(
        user_ingredients   = data.get("ingredients", []),
        diet               = data.get("diet", "all"),
        meal               = data.get("meal", "all"),
        key_ingredient     = data.get("key_ingredient", ""),
        exclusions         = data.get("exclusions", []),
        excluded_equipment = data.get("excluded_equipment", []),
    )
    perfect = sum(1 for r in matches if r["status"] == "perfect")
    almost  = sum(1 for r in matches if r["status"] == "almost")

    suggestion_map = {}
    for r in matches:
        if r["missing"] and len(r["missing"]) == 1:
            ing = r["missing"][0]
            if ing not in suggestion_map:
                suggestion_map[ing] = {"ingredient": ing, "recipe_name": r["name"], "recipe_id": r["id"]}

    return jsonify({
        "recipes":     matches,
        "total":       len(matches),
        "perfect":     perfect,
        "almost":      almost,
        "suggestions": list(suggestion_map.values())[:3],
    })

@app.route("/api/recipe/<int:recipe_id>")
def get_recipe_detail(recipe_id):
    recipe = next((r for r in ALL_RECIPES if r["id"] == recipe_id), None)
    if not recipe:
        return jsonify({"error": "Recipe not found"}), 404
    return jsonify(recipe)

@app.route("/api/generate_recipe", methods=["POST"])
def generate_recipe():
    data        = request.get_json()
    recipe_name = data.get("recipe_name", "").strip()
    available   = data.get("available_ingredients", [])
    missing     = data.get("missing_ingredients",   [])

    if not recipe_name:
        return jsonify({"error": "Recipe name required"}), 400

    openai_client = get_openai_client()
    if is_openai_available() and openai_client:
        have_str = ", ".join(available) if available else "common Indian pantry items"
        missing_block = (
            "The user does NOT have these ingredients:\n" +
            "\n".join(f"  - {i}" for i in missing) +
            "\n\nFor EACH missing ingredient, within the relevant step, clearly state:\n"
            "  • What it does in the dish\n"
            "  • The best practical substitute\n"
            "  • How to adjust that step using the substitute\n"
            if missing else "The user has ALL ingredients. No substitutes needed."
        )

        prompt = f"""You are an expert Indian home cook. Write a complete, detailed recipe for **{recipe_name}**.

User has: {have_str}

{missing_block}

Use this EXACT format:

🍲 {recipe_name}

**About this dish**
[2–3 sentences about {recipe_name} — origin, taste, why it's loved]

**Ingredients**
[Full list with exact quantities — e.g. "2 medium onions, finely chopped"]

**Step-by-step Instructions**
[10–14 numbered steps SPECIFIC to {recipe_name}.
For any step using a missing ingredient, add:
  ⚠️ Missing [ingredient]: Use [substitute] instead — [how to use it in this step]]

**Pro Tips**
[3–4 tips specific to {recipe_name}]

**Serving Suggestion**
[How to plate and what to pair with {recipe_name}]

Every step must be specific to {recipe_name}. No generic curry steps. Quantities for 2–3 servings."""

        try:
            response = openai_client.chat.completions.create(
                model    = "gpt-4o-mini",
                messages = [
                    {"role": "system", "content": f"You are an expert Indian home cook specialising in {recipe_name}. Write precise, dish-specific recipes with practical substitutes. Never write generic steps."},
                    {"role": "user",   "content": prompt}
                ],
                max_tokens  = 1200,
                temperature = 0.65,
            )
            recipe_text = response.choices[0].message.content.strip()
            if recipe_text:
                return jsonify({"recipe": recipe_text})
        except Exception as e:
            print(f"⚠️  OpenAI error for '{recipe_name}': {e}")

    return jsonify({"recipe": builtin_generate(recipe_name, available, missing)})

@app.route("/api/cooking_chat", methods=["POST"])
def cooking_chat():
    """
    Accepts:
      recipe_name  : str
      have         : list of ingredients user has
      missing      : list of ingredients user is missing
      history      : list of {role, content} — previous messages
      message      : str — latest user question
    """
    data        = request.get_json()
    recipe_name = data.get("recipe_name", "Unknown dish").strip()
    have        = data.get("have",    [])
    missing     = data.get("missing", [])
    history     = data.get("history", [])
    user_msg    = data.get("message",  "").strip()

    if not user_msg:
        return jsonify({"error": "Empty message"}), 400

    # System prompt
    system_prompt = f"""You are RasoiAI, a friendly and expert cooking assistant.
The user is currently cooking or about to cook: **{recipe_name}**

Dish category: {classify_dish(recipe_name)}
Ingredients they HAVE: {", ".join(have) if have else "not specified"}
Ingredients they are MISSING: {", ".join(missing) if missing else "none"}

CRITICAL RULES:
- Your advice must ALWAYS be specific to **{recipe_name}**
- If the dish is a baked good (biscuit, cookie, cake, bread, etc.), NEVER suggest adding potatoes, curry spices, dal, or any curry-style fixes.
- If the dish is a sweet/dessert, give dessert-appropriate fixes
- If the dish is a beverage, give beverage-appropriate advice
- If the user is missing cream, explain how to make it at home (simmer milk, collect malai, chill + whip)

You help with ALL cooking doubts:
- Ingredient substitutes specific to this type of dish
- Fixing problems (texture, consistency, taste)
- Timing, temperatures, and measurements
- Step-by-step guidance
- Diet modifications"""

    messages = [{"role": "system", "content": system_prompt}]

    for msg in history[-20:]:
        if msg.get("role") in ("user", "assistant") and msg.get("content"):
            messages.append({"role": msg["role"], "content": msg["content"]})

    messages.append({"role": "user", "content": user_msg})

    openai_client = get_openai_client()
    if is_openai_available() and openai_client:
        try:
            response = openai_client.chat.completions.create(
                model       = "gpt-4o-mini",
                messages    = messages,
                max_tokens  = 500,
                temperature = 0.7,
            )
            reply = response.choices[0].message.content.strip()
            return jsonify({"reply": reply})
        except Exception as e:
            print(f"⚠️  Chat OpenAI error: {e}")

    # Fallback
    reply = builtin_chat_reply(user_msg, recipe_name, have, missing)
    return jsonify({"reply": reply})

if __name__ == "__main__":
    app.run(debug=True)