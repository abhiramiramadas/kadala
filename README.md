# Kadala

**A kitchen notebook: what's in the pantry, what to cook with it, how healthy it is, and what to buy next.**

### → [Open Kadala](https://abhiramiramadas.github.io/kadala/)

Named after the black chickpeas in puttu-kadala, the most underrated breakfast in Kerala.

## What it does

- **Today**: a greeting that knows if it's breakfast, lunch or dinner time; what you can cook right now; today's planned meals against your calorie and protein targets; and what in the fridge needs using up.
- **Kitchen**: search 200+ ingredients, by English, Malayalam or Hindi name (*vazhuthana*, *chakka*, *rajma*, *ayala*…), or add your own. Fresh things (mushrooms, spinach, paneer, curd…) count down the days until they need using.
- **Cook**: 31 recipes (Kerala classics like puttu-kadala, idli-sambar, fish curry and thoran, plus quick office lunches) sorted by how much of each you already have. Filter by meal, veg/non-veg, Kerala, "packs for office" and high protein.
- **Every recipe** shows a health score out of 100, calories, protein, fibre and carbs, the protein/carb/fat split, and plain reasons ("only 9 g protein: add an egg, paneer, dal or curd"). Scale servings, add it to the week, or send the missing ingredients to the shopping list.
- **Plan**: breakfast, lunch, snack and dinner for each day of the week, with daily totals against targets you set.
- **Shop**: everything the week's plan needs that the kitchen doesn't have, with quantities, grouped by shelf. Ticking an item moves it into the kitchen. Copy the list straight into WhatsApp.
- **Check a plate**: build any meal from ingredients and get the same honest verdict. You don't need a scale: pick "1 palm", "1 katori", "1 cup", "1 handful" or "2 eggs" and it shows roughly how many grams that is.
- **From YouTube or a video**: paste a public YouTube link, or upload a reel's video (saved or screen-recorded), and Kadala's recipe reader watches it, including what's only said out loud, and fills in the ingredients, amounts and steps for you to check. Needs sign-in. Runs as one small Vercel function ([`api/extract.js`](api/extract.js)) that keeps the Gemini key secret.
- **Cook mode**: big step-by-step text, tick off ingredients as you go, and the screen stays on.
- **From a reel's caption**: most food reels say the recipe out loud and leave the caption empty, so there are three ways in. Type the dish name and Kadala fills in a typical version (45 common dishes, from chicken 65 to avial) for you to adjust. Paste the caption and it pulls out ingredients, amounts and steps. Or tap 🎤 and say the ingredients while the reel plays. Share a reel straight to Kadala once it's installed on your phone. Anything guessed is marked.
- **Sign in with Google** (optional) to keep your kitchen, plans and saved recipes on every device.

## How the health score works

Out of 100, per serving: protein (30), fibre (25), vegetables and fruit by weight (20), calories in a sensible range for a meal or snack (15), and not too much of the energy from fat (10). Snacks are judged against snack-sized goals. It's a nudge towards "half the plate veg, a quarter protein, a quarter carbs", not a diet.

Nutrition values per 100 g come from standard food tables (IFCT 2017 / USDA) and live in [`data/foods.js`](data/foods.js). Recipes are in [`data/recipes.js`](data/recipes.js); adding one is one object.

## Portions, in plain words

| Portion | About |
|---|---|
| 1 palm (chicken, fish, paneer) | 100 g, the size and thickness of your palm |
| 1 katori (dal, curry, curd) | 150 g (90 g if it's something dry) |
| 1 cup | 200 g cooked rice, 240 g milk or water, 150 g chopped veg |
| 1 handful | 30 g nuts, 40 g chopped veg |
| 1 tbsp / 1 tsp oil | 15 g / 5 g |

## Built with

Plain HTML, CSS and JavaScript modules, no framework and no build step. Everything you enter is saved in your browser (`localStorage`); if you sign in, a copy goes to your own private Firestore document (`users/{your id}`), which the database rules let only you read or write ([`sync.js`](sync.js)). Installable as an app (`manifest.webmanifest`), with a share target for reels. Deployed to GitHub Pages by `.github/workflows/pages.yml`. Type: Instrument Serif, DM Sans and DM Mono.

## Limitations

- Numbers are estimates: brands, cooking oil and portion sizes vary.
- Instagram doesn't let apps read or watch reels from a link, so for Instagram you upload the video, or use the dish name, caption, or what you say. Dish templates are typical home versions, not the reel's exact recipe. The 🎤 button needs a browser with speech recognition (Chrome, Edge, Safari, Android).
- Targets are whatever you set; the defaults (1700 kcal, 75 g protein) are a middle ground, not advice. A dietitian can give you real numbers.

Built by [Abhirami Ramadas](https://github.com/abhiramiramadas).

## What I learned

**The hard part of a feature is often a rule you don't control.** I wanted to paste an Instagram reel link and get the recipe. It turned out Instagram doesn't let any website watch reels, and browsers won't let one site read another (CORS). No amount of clever code fixes that. What worked was changing the input: YouTube links (which Gemini can watch officially), uploaded videos, a dish name, or saying the ingredients out loud.

The whole build story, step by step, is on [View Source](https://abhiramiramadas.github.io/view-source/projects/kadala.html), where I explain the tech behind my projects in plain words.
