# Rasoi Finder – Setup Guide
# ════════════════════════════════

## 1. Install dependencies
```
pip install -r requirements.txt
```

## 2. Set your Gemini API Key
Get a free key at: https://aistudio.google.com/app/apikey

**Option A – Environment variable (recommended)**
```
# Linux/Mac
export GEMINI_API_KEY="your_key_here"

# Windows CMD
set GEMINI_API_KEY=your_key_here
```

**Option B – Edit app.py directly**
Change line: `GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "YOUR_GEMINI_API_KEY_HERE")`
Replace `YOUR_GEMINI_API_KEY_HERE` with your actual key.

## 3. Run the app
```
python app.py
```
Open http://localhost:5000 in your browser.

## Project Structure
```
rasoi_finder/
├── app.py              # Flask backend + Gemini AI integration
├── recipes.json        # Recipe dataset (add more recipes here!)
├── requirements.txt
├── templates/
│   └── index.html      # Main UI
└── static/
    ├── style.css       # Styles
    └── script.js       # Frontend logic
```

## Adding More Recipes to recipes.json
Each recipe follows this format:
```json
{
  "id": 41,
  "name": "Your Recipe Name",
  "meal_type": ["lunch", "dinner"],
  "diet": "veg",              // "veg", "non-veg", or "eggetarian"
  "cuisine": "South Indian",
  "ingredients": ["rice", "onion", "tomato"],
  "equipment": ["pressure cooker"],  // optional equipment needed
  "time_minutes": 30,
  "difficulty": "Easy"        // "Easy", "Medium", or "Hard"
}
```

## Features
- ✅ Ingredient selection by category (predefined + custom)
- ✅ Meal type filter (breakfast, lunch, dinner, snack, soup, dessert…)
- ✅ Diet filter (Veg / Egg / Non-Veg)
- ✅ "Must have" key ingredient filter
- ✅ Equipment exclusion (no oven? no blender?)
- ✅ Exclude specific ingredients (allergies, dislikes)
- ✅ AI-generated recipe steps via Gemini
- ✅ "1 ingredient missing" smart suggestions
- ✅ Like & save recipes (localStorage)
- ✅ Share via WhatsApp & Email
- ✅ Frequently used ingredients tracking