"""
AI Engine Module - Contains all AI logic for the recipe app
Includes: dish profiles, category classifier, builtin generator, chat reply
"""

import json
import os
from typing import Dict, List, Optional, Tuple

# ── Try to load OpenAI ─────────────────────────────────────────────────────
try:
    from openai import OpenAI
    _openai_client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY", ""))
    OPENAI_AVAILABLE = bool(os.environ.get("OPENAI_API_KEY", "").strip())
    print("✅ OpenAI client ready" if OPENAI_AVAILABLE else "⚠️  OPENAI_API_KEY not set – using built-in generator")
except ImportError:
    _openai_client = None
    OPENAI_AVAILABLE = False
    print("⚠️  openai not installed – using built-in generator")

# ── Per-dish knowledge for fallback generation ─────────────────────────────
DISH_PROFILES = {
    # ── Specific dishes ────────────────────────────────────────────────────
    "biscuit": {
        "about": "Biscuits are crisp, buttery baked treats enjoyed as a snack or with tea. They get their snap from the balance of fat, flour, and a short baking time.",
        "steps": [
            "Preheat your oven to 170°C (340°F) and line a baking tray with parchment paper.",
            "In a bowl, cream the butter and sugar together until pale and fluffy (3–4 min).",
            "Sift in the flour and any other dry ingredients; mix until a soft dough forms.",
            "Do not over-knead — stop as soon as the dough comes together.",
            "Roll the dough to about 5 mm thickness on a lightly floured surface.",
            "Cut into desired shapes with a cookie cutter or knife.",
            "Place on the lined tray with small gaps between each piece.",
            "Bake for 12–15 min until the edges are just turning golden.",
            "Remove from oven — they will still feel soft but firm up as they cool.",
            "Cool completely on a wire rack before storing.",
        ],
        "tips": [
            "Cold butter gives flakier, crispier biscuits — chill the dough for 20 min before baking if it feels soft.",
            "Don't over-mix the dough; too much gluten development makes biscuits tough.",
            "Every oven is different — check at 10 min and adjust time as needed.",
            "Store in an airtight tin at room temperature; they stay crisp for 5–7 days.",
        ],
        "serving": "Serve with a cup of masala chai or filter coffee. Great as a gift packed in a tin! ☕🍪",
    },
    "cookie": {
        "about": "Cookies are soft or chewy baked treats with endless variations — chocolate chip, oatmeal, almond, and more. The fat-to-flour ratio determines whether they are chewy or crisp.",
        "steps": [
            "Preheat oven to 175°C (350°F). Line a baking tray with parchment.",
            "Cream butter and sugar until light and fluffy.",
            "Beat in eggs and vanilla extract.",
            "Fold in sifted flour, baking soda, and salt — don't over-mix.",
            "Stir in any add-ins (chocolate chips, nuts, dried fruit).",
            "Scoop tablespoon-sized balls of dough onto the tray, spaced 5 cm apart.",
            "Flatten slightly with your palm.",
            "Bake for 10–12 min until edges are set but centre looks slightly underdone.",
            "Cool on tray for 5 min — they firm up as they cool.",
            "Transfer to a wire rack to cool completely.",
        ],
        "tips": [
            "Under-bake slightly for chewy cookies; they continue cooking on the hot tray.",
            "Chill the dough for 30 min for thicker, chewier cookies that spread less.",
            "Use brown sugar for more moisture and a caramel flavour.",
            "Room-temperature butter creams much better than cold butter.",
        ],
        "serving": "Enjoy warm with a glass of cold milk or a scoop of vanilla ice cream. Perfect for gifting! 🍪🥛",
    },
    "cake": {
        "about": "Cakes are celebratory bakes prized for their soft, tender crumb. Getting the right rise depends on correctly measuring ingredients and not over-mixing.",
        "steps": [
            "Preheat oven to 175°C (350°F). Grease and flour your cake tin.",
            "Sift together flour, baking powder, and salt in a bowl.",
            "In another bowl, beat butter and sugar until pale and fluffy (5 min).",
            "Add eggs one at a time, beating well after each addition.",
            "Fold in the dry ingredients alternately with milk in three additions.",
            "Add vanilla extract and mix gently until just combined.",
            "Pour batter into the prepared tin and tap to remove air bubbles.",
            "Bake for 30–35 min or until a toothpick inserted in the centre comes out clean.",
            "Cool in tin for 10 min, then turn out onto a wire rack.",
            "Frost or dust with icing sugar once completely cooled.",
        ],
        "tips": [
            "All ingredients should be at room temperature for an even batter.",
            "Do not open the oven door in the first 20 min or the cake may sink.",
            "Fold, don't beat, once flour is added — over-mixing creates a dense cake.",
            "A clean toothpick is the most reliable doneness test.",
        ],
        "serving": "Slice and serve with fresh whipped cream and berries, or simply dusted with icing sugar. ❤️🎂",
    },
    "halwa": {
        "about": "Halwa is a rich, ghee-laden Indian sweet with a fudgy, melt-in-the-mouth texture. Slow roasting the base ingredient in ghee is what gives it its distinctive nutty aroma.",
        "steps": [
            "Heat ghee generously in a heavy-bottomed pan on medium-low flame.",
            "Add the main ingredient (rava, gajar, atta, etc.) and roast, stirring continuously.",
            "Roast until it turns golden and releases a nutty fragrance (8–12 min).",
            "Carefully pour in warm milk or water — it will splutter, so stand back.",
            "Stir vigorously to prevent lumps from forming.",
            "Cover and cook on low flame for 5 min until liquid is absorbed.",
            "Add sugar and mix well — the mixture will loosen first, then tighten.",
            "Continue stirring on low heat until halwa leaves the sides of the pan.",
            "Add cardamom powder and mix.",
            "Garnish with roasted cashews, raisins, and saffron strands.",
        ],
        "tips": [
            "Never rush the roasting step — raw flour or rava tastes bitter.",
            "Use warm milk/water to avoid drastic temperature shock in the pan.",
            "Keep stirring once sugar is added to prevent it from sticking and burning.",
            "A little extra ghee at the end makes the halwa glossy and richer.",
        ],
        "serving": "Serve hot as prasad, a festive dessert, or a warming winter breakfast. Pairs well with puri. 🙏✨",
    },
    "kheer": {
        "about": "Kheer is a creamy, slow-cooked Indian rice pudding perfumed with cardamom and saffron. The secret is patience — long simmering develops its silky, reduced-milk richness.",
        "steps": [
            "Wash rice and soak for 20 min, then drain.",
            "Bring full-fat milk to a boil in a heavy pan, stirring to prevent skin.",
            "Add drained rice and reduce heat to low.",
            "Simmer uncovered, stirring every 5 min, for 30–40 min until rice is very soft.",
            "Add sugar and stir until dissolved.",
            "Add cardamom powder and saffron soaked in 2 tbsp warm milk.",
            "Continue to simmer for another 10 min until kheer thickens to your liking.",
            "Add roasted nuts and raisins.",
            "Remove from heat — kheer thickens further as it cools.",
            "Serve warm or chill for 2 hours for a cold dessert.",
        ],
        "tips": [
            "Use full-fat milk for the creamiest result — low-fat milk gives a thin kheer.",
            "Stir frequently to prevent the milk from scorching at the bottom.",
            "Kheer always thickens on cooling — take it off heat a bit earlier than you think.",
            "Condensed milk can be added for extra richness and sweetness.",
        ],
        "serving": "Serve chilled in earthen bowls, garnished with pistachios and rose petals. A classic for festivals and weddings. 🌸",
    },
    "biryani": {
        "about": "Biryani is a layered, aromatic rice dish slow-cooked with whole spices, caramelised onions, and marinated meat or vegetables. The dum (steam) cooking is what makes it exceptional.",
        "steps": [
            "Wash and soak basmati rice for 30 min. Par-boil to 70% done with whole spices.",
            "Marinate the main protein or vegetables with curd, spices, and ginger-garlic paste for at least 1 hour.",
            "Fry thinly sliced onions in oil until deep golden and crispy — this is the biryani base.",
            "Cook the marinated ingredient until 80% done.",
            "In a heavy pot, layer rice and cooked filling alternately.",
            "Top with fried onions, saffron milk, fresh mint, and coriander.",
            "Seal the pot with a tight lid or foil to trap steam.",
            "Cook on dum: high flame for 5 min, then lowest flame for 20–25 min.",
            "Rest for 10 min before opening.",
            "Gently mix from the sides to preserve the layers.",
        ],
        "tips": [
            "Crispy fried onions (birista) are the soul of biryani — don't skip them.",
            "Par-cooking the rice to exactly 70% is crucial; over-cooked rice turns mushy.",
            "A heavy pot with a tight lid retains steam best; a tawa under the pot prevents burning.",
            "Resting after dum lets steam redistribute and grains separate beautifully.",
        ],
        "serving": "Serve with raita, mirchi ka salan, and a wedge of lemon. Always more delicious the next day! 🍋",
    },
    "dosa": {
        "about": "Dosa is a crispy South Indian crepe made from fermented rice and lentil batter. The fermentation process gives it a subtle tang and makes it light and digestible.",
        "steps": [
            "Ensure batter is well-fermented (bubbly and slightly risen, 8–12 hr).",
            "Stir the batter and add water to reach a thin, pourable consistency.",
            "Heat a flat tawa or non-stick pan on medium-high heat.",
            "Sprinkle a few drops of water — they should evaporate immediately.",
            "Grease lightly with oil using a cut onion or paper towel.",
            "Pour a ladleful of batter in the centre and spread in quick circular motions outward.",
            "Drizzle a few drops of oil around the edges.",
            "Cook until the edges lift and the surface looks set and cooked (no wet batter visible).",
            "For crispy dosa, let it cook until golden on the bottom before folding.",
            "Fold and serve immediately.",
        ],
        "tips": [
            "The tawa temperature is everything — too hot and batter sticks, too cool and it won't spread.",
            "The first dosa is always a trial — use it to season the pan.",
            "Thin batter makes crispy dosas; thicker batter makes soft, set dosas.",
            "Don't flip a regular dosa — it cooks from one side only.",
        ],
        "serving": "Serve hot with coconut chutney, tomato chutney, and a bowl of piping hot sambar. 🥥",
    },
    "lassi": {
        "about": "Lassi is a creamy, cooling yogurt-based drink from Punjab — sweet, salty, or fruit-flavoured. Thick full-fat curd and a good blending create its signature frothy texture.",
        "steps": [
            "Chill the curd/yogurt and any fruits in the fridge for at least 1 hour.",
            "Add curd, sugar or salt, and your flavouring to a blender.",
            "Add a few ice cubes.",
            "Blend on high speed for 60–90 seconds until smooth and frothy.",
            "Taste and adjust sweetness or saltiness.",
            "For mango lassi: add ripe mango pulp and a pinch of cardamom.",
            "For salted lassi: add roasted cumin powder and a pinch of chaat masala.",
            "Pour into tall chilled glasses.",
            "Top with a layer of thick cream (malai) for the authentic touch.",
            "Serve immediately.",
        ],
        "tips": [
            "Full-fat, thick curd gives the best body — thin curd makes a watery lassi.",
            "Blend longer for a frothier, more authentic texture.",
            "Chill all ingredients first for the coldest, most refreshing result.",
            "Rose water (1 tsp) adds a beautiful fragrance to sweet lassi.",
        ],
        "serving": "Serve in tall glasses with a drizzle of cream on top. Perfect with a heavy Punjabi meal. 🌸",
    },
}

# Category-level fallback profiles
CATEGORY_PROFILES = {
    "baked_good": {
        "about": "{name} is a baked treat best known for its satisfying texture and flavour. Precise measurements and oven temperature control are the keys to a great result.",
        "steps": [
            "Preheat the oven to the temperature specified (typically 160–180°C).",
            "Prepare your baking tray — line with parchment or grease and flour.",
            "Combine all dry ingredients (flour, sugar, baking powder, salt) in one bowl.",
            "Combine all wet ingredients (butter/oil, eggs, milk) in another bowl.",
            "Gently fold wet ingredients into dry — do not over-mix.",
            "Pour or scoop into the prepared tray.",
            "Bake for the required time; check with a toothpick or by pressing lightly.",
            "Remove from oven; cool in the tray for 5–10 min before transferring.",
            "Cool completely on a wire rack before cutting or decorating.",
        ],
        "tips": [
            "Measure ingredients by weight (grams) rather than cups for consistent results.",
            "Always preheat the oven — putting bakes into a cold oven ruins texture.",
            "Don't open the oven door in the first two-thirds of baking time.",
            "Cool completely before storing — heat creates steam that makes bakes soggy.",
        ],
        "serving": "Serve at room temperature. Pairs beautifully with tea, coffee, or a glass of cold milk. ☕",
    },
    "beverage": {
        "about": "{name} is a refreshing Indian drink best served very cold or piping hot depending on the season. Fresh, quality ingredients make the biggest difference.",
        "steps": [
            "Chill all dairy and fruit ingredients in advance.",
            "Prepare any flavouring pastes or extracts.",
            "Combine all ingredients in a blender or saucepan.",
            "Blend thoroughly or simmer as required.",
            "Taste and adjust sweetness, sourness, or spice.",
            "For cold drinks: add ice and blend again, or pour over ice.",
            "For hot drinks: strain into cups and serve immediately.",
            "Garnish as desired.",
        ],
        "tips": [
            "Chill ingredients before blending for the coldest result.",
            "Adjust sweetness gradually — it's easy to over-sweeten.",
            "Fresh ingredients always taste better than pre-packaged.",
            "For frothy drinks, blend a little longer and serve immediately before foam settles.",
        ],
        "serving": "Serve in tall chilled glasses or small kulhad cups. Perfect with snacks or as a standalone refreshment. 🥤",
    },
    "general": {
        "about": "{name} is a well-loved Indian dish with a distinctive flavour that reflects the rich culinary traditions of its region.",
        "steps": [
            "Gather and prep all ingredients before starting.",
            "Heat oil or ghee in a heavy-bottomed pan.",
            "Build your flavour base: aromatics first, then spices, then main ingredients.",
            "Cook on medium heat to develop flavour without burning.",
            "Add liquids as needed and adjust consistency.",
            "Taste and adjust salt and spice levels.",
            "Cook until everything is cooked through and flavours have melded.",
            "Add finishing touches: fresh herbs, a squeeze of lemon, a knob of butter.",
            "Rest for a couple of minutes before serving.",
        ],
        "tips": [
            "Taste and season as you go — final seasoning alone isn't enough.",
            "Cooking on low flame for longer always develops deeper flavour.",
            "Fresh herbs at the end add brightness and colour.",
            "A short rest before serving lets the flavours settle.",
        ],
        "serving": "Serve hot with an appropriate accompaniment — rice, bread, or chutney on the side. ❤️",
    },
}

# Category classifier keywords
CATEGORY_KEYWORDS_MAP = {
    "baked_good": ["biscuit", "cookie", "brownie", "cake", "muffin", "bread", "scone", "shortbread", "pastry", "tart", "pie", "pudding", "custard", "cheesecake"],
    "indian_sweet": ["halwa", "kheer", "ladoo", "barfi", "gulab jamun", "rasgulla", "jalebi", "payasam", "phirni", "sheera", "sweet", "dessert", "mithai", "laddoo", "modak", "sandesh"],
    "fermented_batter": ["dosa", "idli", "uttapam", "appam", "pesarattu"],
    "flatbread": ["roti", "chapati", "paratha", "naan", "puri", "bhatura", "kulcha", "flatbread", "tortilla"],
    "rice_dish": ["rice", "biryani", "pulao", "khichdi", "fried rice", "pongal", "congee"],
    "dal_soup": ["dal", "lentil", "sambar", "rasam", "soup", "shorba", "stew", "broth"],
    "salad_condiment": ["salad", "raita", "chutney", "pickle", "achar", "slaw", "dip"],
    "beverage": ["juice", "lassi", "smoothie", "shake", "chai", "tea", "coffee", "drink", "sherbet", "nimbu pani"],
    "non_veg_curry": ["chicken", "mutton", "fish", "prawn", "egg", "keema", "seekh", "kebab", "tikka", "kofte"],
    "veg_curry": ["paneer", "tofu", "chole", "rajma", "chana", "aloo", "gobi", "baingan", "palak", "matar", "sabzi", "curry", "masala"],
}

def classify_dish(recipe_name: str) -> str:
    """Return a broad category string for a recipe name."""
    n = recipe_name.lower()
    for category, keywords in CATEGORY_KEYWORDS_MAP.items():
        if any(w in n for w in keywords):
            return category
    return "general"

def get_dish_profile(recipe_name: str) -> Dict:
    """Return the best matching profile for a recipe name."""
    n = recipe_name.lower()
    
    # Try specific dish match
    for key, profile in DISH_PROFILES.items():
        if key in n or n.startswith(key):
            return profile
    
    # Fall back to category
    cat = classify_dish(recipe_name)
    profile = CATEGORY_PROFILES.get(cat, CATEGORY_PROFILES["general"]).copy()
    profile["about"] = profile["about"].format(name=recipe_name)
    return profile

def builtin_generate(recipe_name: str, available: List[str], missing: List[str]) -> str:
    """Generate recipe using built-in profiles."""
    profile = get_dish_profile(recipe_name)
    have_str = ", ".join(available) if available else "your ingredients"
    
    ing_lines = "\n".join("• " + i for i in available) if available else "• (ingredients not specified)"
    
    missing_block = ""
    if missing:
        missing_block = "\n\n**Missing Ingredients & Substitutes**\n"
        missing_block += "\n".join(f"• {i} — skip or substitute with a similar ingredient" for i in missing)
    
    steps_text = "\n".join(f"{i+1}. {step}" for i, step in enumerate(profile.get("steps", [])))
    tips_text = "\n".join(f"• {tip}" for tip in profile.get("tips", []))
    
    return f"""🍲 {recipe_name}

**About this dish**
{profile['about']}{missing_block}

**Ingredients**
{ing_lines}

**Step-by-step Instructions**
{steps_text}

**Pro Tips**
{tips_text}

**Serving Suggestion**
{profile['serving']}"""

def builtin_chat_reply(msg: str, recipe_name: str, have: List[str], missing: List[str]) -> str:
    """Keyword-based fallback when OpenAI is unavailable."""
    m = msg.lower()
    cat = classify_dish(recipe_name)
    
    # Substitute / missing ingredient
    if any(w in m for w in ["substitute", "replace", "instead", "alternative", "don't have", "dont have", "without", "no "]):
        if cat == "baked_good":
            return f"""🔄 **Common substitutes for {recipe_name}:**

• Butter → equal amount of coconut oil or neutral vegetable oil
• Eggs → 1 egg = 3 tbsp aquafaba OR 1 tbsp flaxseed + 3 tbsp water
• Milk → any plant milk (oat, almond, soy) in the same quantity
• Cream → coconut cream OR cashew cream (blend soaked cashews with water)
• Baking powder → ¼ tsp baking soda + ½ tsp vinegar per 1 tsp baking powder

Tell me which ingredient you're missing and I'll help more specifically! 😊"""
        
        if cat == "beverage":
            return f"""🔄 **Common substitutes for {recipe_name}:**

• Dairy milk → oat milk, almond milk, or coconut milk
• Sugar → honey, jaggery, or any sweetener to taste
• Fresh fruit → frozen fruit works well; thaw first if blending
• Ice cream → frozen bananas blended with milk
• Cream → thick coconut cream or cashew cream

Tell me which ingredient you're missing! 😊"""
    
    # Too watery
    if any(w in m for w in ["watery", "too thin", "not thick", "runny"]):
        if cat == "baked_good":
            return f"""💧 **{recipe_name} batter too watery? Fix it:**

1. Add flour 1 tbsp at a time and fold gently — don't over-mix
2. Chill the dough/batter for 20–30 min — it firms up
3. For cake: a runny batter is normal; it sets during baking
4. For cookies: chill the dough before baking

Never add potatoes or starch to baked goods!"""
        
        if cat == "beverage":
            return f"""💧 **{recipe_name} too watery? Fix it:**

1. Add more yogurt/fruit and blend again
2. Add a few ice cubes for thickness
3. For lassi: add more curd and blend longer
4. For chai: simmer longer to reduce
5. Add a frozen banana for creaminess (works for smoothies/lassis)"""
    
    return f"""👩‍🍳 I'm here to help you cook **{recipe_name}** perfectly!

You can ask me:
• 'I don't have cream, what can I use?'
• 'My dish is too watery, how to fix?'
• 'How to make it vegan?'
• 'How long to cook?'

What's your question? 😊"""

def get_openai_client():
    """Returns OpenAI client if available."""
    return _openai_client if OPENAI_AVAILABLE else None

def is_openai_available():
    """Returns True if OpenAI is available."""
    return OPENAI_AVAILABLE