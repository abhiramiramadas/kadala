// Nutrition per 100 g (or 100 ml for milk), as eaten in the recipes.
// Ballpark values from standard food tables (IFCT 2017 / USDA). Good enough
// to compare meals, not to count to the last calorie.
// k = kcal, p = protein g, c = carbs g, f = fat g, fb = fibre g
// cat = pantry shelf, unit = how people count it, each = grams per unit,
// keeps = days it stays good once bought (fresh things only)
export const FOODS = {
  // protein
  egg:        { name: "Eggs", cat: "Protein", unit: "egg", each: 50, keeps: 21, k: 143, p: 12.6, c: 0.7, f: 9.5, fb: 0 },
  paneer:     { name: "Paneer", cat: "Protein", unit: "g", keeps: 5, k: 265, p: 18.3, c: 1.2, f: 20.8, fb: 0 },
  chicken:    { name: "Chicken breast", cat: "Protein", unit: "g", keeps: 2, k: 120, p: 22.5, c: 0, f: 2.6, fb: 0, nonveg: true },
  fish:       { name: "Fish (mackerel / sardine)", cat: "Protein", unit: "g", keeps: 1, k: 180, p: 19.5, c: 0, f: 11, fb: 0, nonveg: true },
  soya:       { name: "Soya chunks", cat: "Protein", unit: "g", k: 345, p: 52, c: 33, f: 0.5, fb: 13 },
  curd:       { name: "Curd", cat: "Dairy", unit: "g", keeps: 5, k: 61, p: 3.5, c: 4.7, f: 3.3, fb: 0 },
  milk:       { name: "Milk", cat: "Dairy", unit: "ml", keeps: 3, k: 58, p: 3.1, c: 4.8, f: 3, fb: 0 },
  cheese:     { name: "Cheese slices", cat: "Dairy", unit: "slice", each: 20, keeps: 30, k: 300, p: 18, c: 6, f: 23, fb: 0 },
  butter:     { name: "Butter", cat: "Dairy", unit: "g", keeps: 30, k: 717, p: 0.9, c: 0.1, f: 81, fb: 0 },
  // pulses & grains
  kadala:     { name: "Kadala (black chickpeas)", cat: "Pulses & grains", unit: "g", k: 360, p: 20, c: 61, f: 6, fb: 17 },
  cherupayar: { name: "Cherupayar (green gram)", cat: "Pulses & grains", unit: "g", k: 347, p: 24, c: 63, f: 1.2, fb: 16 },
  toor:       { name: "Toor dal", cat: "Pulses & grains", unit: "g", k: 343, p: 22, c: 63, f: 1.5, fb: 15 },
  besan:      { name: "Besan (gram flour)", cat: "Pulses & grains", unit: "g", k: 387, p: 22, c: 58, f: 6.7, fb: 11 },
  oats:       { name: "Rolled oats", cat: "Pulses & grains", unit: "g", k: 379, p: 13, c: 68, f: 6.5, fb: 10 },
  rice:       { name: "Rice (cooked)", cat: "Pulses & grains", unit: "g", k: 130, p: 2.7, c: 28, f: 0.3, fb: 0.4 },
  matta:      { name: "Matta rice (cooked)", cat: "Pulses & grains", unit: "g", k: 120, p: 2.6, c: 26, f: 0.6, fb: 1.8 },
  puttupodi:  { name: "Puttu podi", cat: "Pulses & grains", unit: "g", k: 366, p: 6, c: 80, f: 1.4, fb: 2.4 },
  idlibatter: { name: "Idli / dosa batter", cat: "Pulses & grains", unit: "g", keeps: 4, k: 150, p: 4.5, c: 30, f: 0.6, fb: 1.5 },
  atta:       { name: "Whole wheat atta", cat: "Pulses & grains", unit: "g", k: 340, p: 12, c: 72, f: 1.7, fb: 11 },
  bread:      { name: "Whole wheat bread", cat: "Pulses & grains", unit: "slice", each: 30, keeps: 6, k: 247, p: 13, c: 41, f: 3.4, fb: 7 },
  wrap:       { name: "Whole wheat wraps", cat: "Pulses & grains", unit: "wrap", each: 45, keeps: 14, k: 290, p: 9, c: 48, f: 7, fb: 6 },
  cornflour:  { name: "Cornflour", cat: "Pulses & grains", unit: "g", k: 381, p: 0.3, c: 91, f: 0.1, fb: 0.9 },
  // vegetables
  mushroom:   { name: "Mushrooms", cat: "Vegetables", unit: "g", keeps: 4, k: 22, p: 3.1, c: 3.3, f: 0.3, fb: 1, veg: true },
  onion:      { name: "Onions", cat: "Vegetables", unit: "onion", each: 110, keeps: 21, k: 40, p: 1.1, c: 9.3, f: 0.1, fb: 1.7, veg: true },
  tomato:     { name: "Tomatoes", cat: "Vegetables", unit: "tomato", each: 100, keeps: 7, k: 18, p: 0.9, c: 3.9, f: 0.2, fb: 1.2, veg: true },
  garlic:     { name: "Garlic", cat: "Vegetables", unit: "clove", each: 4, keeps: 30, k: 149, p: 6.4, c: 33, f: 0.5, fb: 2.1 },
  ginger:     { name: "Ginger", cat: "Vegetables", unit: "g", keeps: 21, k: 80, p: 1.8, c: 18, f: 0.8, fb: 2 },
  chilli:     { name: "Green chillies", cat: "Vegetables", unit: "chilli", each: 5, keeps: 10, k: 40, p: 2, c: 9, f: 0.2, fb: 1.5 },
  spinach:    { name: "Spinach", cat: "Vegetables", unit: "g", keeps: 3, k: 23, p: 2.9, c: 3.6, f: 0.4, fb: 2.2, veg: true },
  capsicum:   { name: "Capsicum", cat: "Vegetables", unit: "capsicum", each: 120, keeps: 7, k: 20, p: 0.9, c: 4.6, f: 0.2, fb: 1.7, veg: true },
  carrot:     { name: "Carrots", cat: "Vegetables", unit: "carrot", each: 60, keeps: 14, k: 41, p: 0.9, c: 9.6, f: 0.2, fb: 2.8, veg: true },
  cucumber:   { name: "Cucumber", cat: "Vegetables", unit: "cucumber", each: 200, keeps: 7, k: 15, p: 0.7, c: 3.6, f: 0.1, fb: 0.5, veg: true },
  beans:      { name: "Green beans", cat: "Vegetables", unit: "g", keeps: 6, k: 31, p: 1.8, c: 7, f: 0.2, fb: 2.7, veg: true },
  cabbage:    { name: "Cabbage", cat: "Vegetables", unit: "g", keeps: 14, k: 25, p: 1.3, c: 5.8, f: 0.1, fb: 2.5, veg: true },
  broccoli:   { name: "Broccoli", cat: "Vegetables", unit: "g", keeps: 5, k: 34, p: 2.8, c: 6.6, f: 0.4, fb: 2.6, veg: true },
  lettuce:    { name: "Lettuce", cat: "Vegetables", unit: "g", keeps: 4, k: 15, p: 1.4, c: 2.9, f: 0.2, fb: 1.3, veg: true },
  sweetpotato:{ name: "Sweet potato", cat: "Vegetables", unit: "g", keeps: 21, k: 86, p: 1.6, c: 20, f: 0.1, fb: 3, veg: true },
  potato:     { name: "Potatoes", cat: "Vegetables", unit: "g", keeps: 21, k: 77, p: 2, c: 17, f: 0.1, fb: 2.2, veg: true },
  // fruit
  banana:     { name: "Bananas", cat: "Fruit", unit: "banana", each: 100, keeps: 5, k: 89, p: 1.1, c: 23, f: 0.3, fb: 2.6, veg: true },
  apple:      { name: "Apples", cat: "Fruit", unit: "apple", each: 150, keeps: 21, k: 52, p: 0.3, c: 14, f: 0.2, fb: 2.4, veg: true },
  orange:     { name: "Oranges", cat: "Fruit", unit: "orange", each: 130, keeps: 14, k: 47, p: 0.9, c: 12, f: 0.1, fb: 2.4, veg: true },
  papaya:     { name: "Papaya", cat: "Fruit", unit: "g", keeps: 4, k: 43, p: 0.5, c: 11, f: 0.3, fb: 1.7, veg: true },
  lemon:      { name: "Lemons", cat: "Fruit", unit: "lemon", each: 40, keeps: 14, k: 22, p: 0.4, c: 7, f: 0.2, fb: 0.3 },
  // extras
  coconut:    { name: "Coconut (grated)", cat: "Extras", unit: "g", keeps: 3, k: 354, p: 3.3, c: 15, f: 33, fb: 9 },
  coconutmilk:{ name: "Coconut milk", cat: "Extras", unit: "ml", keeps: 3, k: 197, p: 2, c: 3, f: 21, fb: 0 },
  oil:        { name: "Cooking oil", cat: "Extras", unit: "ml", k: 884, p: 0, c: 0, f: 100, fb: 0 },
  coconutoil: { name: "Coconut oil", cat: "Extras", unit: "ml", k: 884, p: 0, c: 0, f: 100, fb: 0 },
  peanutbutter:{ name: "Peanut butter", cat: "Extras", unit: "g", k: 588, p: 25, c: 20, f: 50, fb: 6 },
  almonds:    { name: "Almonds", cat: "Extras", unit: "g", k: 579, p: 21, c: 22, f: 50, fb: 12.5 },
  chia:       { name: "Chia seeds", cat: "Extras", unit: "g", k: 486, p: 17, c: 42, f: 31, fb: 34 },
  honey:      { name: "Honey", cat: "Extras", unit: "g", k: 304, p: 0.3, c: 82, f: 0, fb: 0 },
  // spice box: counted as zero, they're used in pinches
  spices:     { name: "Spice box (salt, turmeric, chilli, pepper, cumin, mustard)", cat: "Spice box", unit: "", k: 0, p: 0, c: 0, f: 0, fb: 0, basic: true },
  curryleaves:{ name: "Curry leaves", cat: "Spice box", unit: "", keeps: 7, k: 0, p: 0, c: 0, f: 0, fb: 0, basic: true },
  masala:     { name: "Garam / meat / sambar masala", cat: "Spice box", unit: "", k: 0, p: 0, c: 0, f: 0, fb: 0, basic: true },
};

export const SHELVES = ["Protein", "Dairy", "Vegetables", "Fruit", "Pulses & grains", "Extras", "Spice box"];
