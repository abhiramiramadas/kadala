# Kadala

**A kitchen notebook: what's in the pantry, what to cook with it, how healthy it is, and what to buy next.**

### → [Open Kadala](https://abhiramiramadas.github.io/kadala/)

Named after the black chickpeas in puttu-kadala, the most underrated breakfast in Kerala.

## What it does

- **Today**: a greeting that knows if it's breakfast, lunch or dinner time; what you can cook right now; today's planned meals against your calorie and protein targets; and what in the fridge needs using up.
- **Kitchen**: tap what you have, shelf by shelf. Fresh things (mushrooms, spinach, paneer, curd…) count down the days until they need using.
- **Cook**: 31 recipes (Kerala classics like puttu-kadala, idli-sambar, fish curry and thoran, plus quick office lunches) sorted by how much of each you already have. Filter by meal, veg/non-veg, Kerala, "packs for office" and high protein.
- **Every recipe** shows a health score out of 100, calories, protein, fibre and carbs, the protein/carb/fat split, and plain reasons ("only 9 g protein: add an egg, paneer, dal or curd"). Scale servings, add it to the week, or send the missing ingredients to the shopping list.
- **Plan**: breakfast, lunch, snack and dinner for each day of the week, with daily totals against targets you set.
- **Shop**: everything the week's plan needs that the kitchen doesn't have, with quantities, grouped by shelf. Ticking an item moves it into the kitchen. Copy the list straight into WhatsApp.
- **Check a plate**: build any meal from ingredients and grams and get the same honest verdict.

## How the health score works

Out of 100, per serving: protein (30), fibre (25), vegetables and fruit by weight (20), calories in a sensible range for a meal or snack (15), and not too much of the energy from fat (10). Snacks are judged against snack-sized goals. It's a nudge towards "half the plate veg, a quarter protein, a quarter carbs", not a diet.

Nutrition values per 100 g come from standard food tables (IFCT 2017 / USDA) and live in [`data/foods.js`](data/foods.js). Recipes are in [`data/recipes.js`](data/recipes.js); adding one is one object.

## Built with

Plain HTML, CSS and JavaScript modules, no framework and no build step. Everything you enter stays in your browser (`localStorage`). Deployed to GitHub Pages by `.github/workflows/pages.yml`. Type: Instrument Serif, DM Sans and DM Mono.

## Limitations

- Numbers are estimates: brands, cooking oil and portion sizes vary.
- Your data lives in one browser and doesn't sync between devices.
- Targets are whatever you set; the defaults (1700 kcal, 75 g protein) are a middle ground, not advice. A dietitian can give you real numbers.

Built by [Abhirami Ramadas](https://github.com/abhiramiramadas).
