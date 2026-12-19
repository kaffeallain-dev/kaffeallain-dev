export function foldText(value: string | undefined | null): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function hay(foodName: string, category?: string): string {
  return `${foldText(foodName)} ${foldText(category)}`;
}

const SOLID_COMBO_TOKENS = [
  'water fufu',
  'and bread',
  'and juice',
  'with juice',
  'et jus',
  'avec jus',
  'pastry and',
  'croissant and',
  'bread and',
  'plate',
  'meal',
  'sandwich',
  'omelette',
  'rice',
  'riz',
  'plantain',
  'porridge',
  'bouillie'
];

export function isSolidComboNotDrink(foodName: string, category?: string): boolean {
  const fName = foldText(foodName);
  const fCat = foldText(category);
  if (fCat === 'drink' || fCat === 'drinks' || fCat === 'beverage' || fCat === 'boisson') {
    return false;
  }
  return SOLID_COMBO_TOKENS.some(tok => fName.includes(tok));
}

export function isAlcoholicDrink(foodName: string, category?: string): boolean {
  const text = hay(foodName, category);
  if (/\b0\.0\b|zero alcohol|non-alcoholic|sans alcool/.test(text)) {
    return false;
  }
  if (/\bginger beer\b|\bmalta\s*guinness\b|\b(djino|planet|fanta|top|fruit|tropical)\s+cocktail\b/.test(text)) {
    return false;
  }
  return /\b(beer|biere|bière|lager|pilsner|stout|castel|33 export|kadji|mutzig|beaufort|heineken|guinness|manyan|doppel|tuborg|amstel|harp|orijin|origin|panache|shandy|bil-bil|bilbil|raphia|booster|cider|cidre|smirnoff|wine|vin|whisky|whiskey|vodka|rum|rhum|gin|cocktail|champagne|palm wine|vin de palme|matango|odontol)\b/.test(
    text
  );
}

export function isWaterOrUnsweetenedDrink(
  foodName: string,
  sugarGrams?: number,
  calories?: number,
  category?: string
): boolean {
  if (isSolidComboNotDrink(foodName, category)) return false;
  const fName = foldText(foodName);
  const fCat = foldText(category);
  const isDrinkLike =
    fCat === 'drink' ||
    fCat === 'drinks' ||
    fCat === 'beverage' ||
    fCat === 'boisson' ||
    /\b(water(?!\s*fufu)|eau|tea|the|coffee|cafe|infusion|tisane|zero|diet|light|sugar free|sans sucre|sparkling|mineral|tangui|supermont)\b/.test(
      fName
    );
  if (!isDrinkLike) return false;
  if (/\b(water(?!\s*fufu)|eau|tangui|supermont|mineral|sparkling)\b/.test(fName) && (sugarGrams ?? 0) <= 1) {
    return true;
  }
  if (/\b(zero|diet|light|sans sucre|sugar free)\b/.test(fName)) {
    return true;
  }
  if (/\b(black coffee|cafe noir|unsweetened|nature)\b/.test(fName) && (sugarGrams ?? 0) <= 2) {
    return true;
  }
  return (calories ?? 0) <= 15 && (sugarGrams ?? 0) <= 2 && !isAlcoholicDrink(foodName, category);
}

export function isSweetenedDrink(
  foodName: string,
  sugarGrams?: number,
  calories?: number,
  category?: string
): boolean {
  if (isSolidComboNotDrink(foodName, category)) return false;
  if (isWaterOrUnsweetenedDrink(foodName, sugarGrams, calories, category)) return false;
  if (isAlcoholicDrink(foodName, category)) return false;

  const fName = foldText(foodName);
  const fCat = foldText(category);
  const isDrinkCat = fCat === 'drink' || fCat === 'drinks' || fCat === 'beverage' || fCat === 'boisson';
  const hasTopDrink = isDrinkCat ? /\btop\b/.test(fName) : /\btop\s+(?:grenadine|ananas|orange|pamplemousse|cola|citron|tropical|ginger|soda)\b/.test(fName);

  const isDrinkContext =
    isDrinkCat ||
    hasTopDrink ||
    /\b(juice|jus|soda|cola|coca|coke|fanta|sprite|pepsi|mirinda|7up|orangina|schweppes|planet|djino|vimto|malta|maltina|maltaguinness|power malt|bissap|folere|ginger beer|ginger juice|jus de gingembre|gnamakoudji|baobab|smoothie|milkshake|syrup|sirop|nectar|energy drink|red bull|reaktor|xxl|lucozade|sweet tea|the sucre|ice tea|iced tea|hot chocolate|chocolat chaud|latte|milo|ovaltine|sweetened|drink|boisson)\b/.test(
      fName
    );

  if (!isDrinkContext) return false;

  if (typeof sugarGrams === 'number' && Number.isFinite(sugarGrams) && sugarGrams >= 10) {
    return true;
  }
  return (
    hasTopDrink ||
    /\b(soda|cola|coca|coke|fanta|sprite|planet|djino|vimto|malta|maltina|bissap|folere|ginger beer|ginger juice|jus de gingembre|gnamakoudji|baobab juice|juice|jus|smoothie|milkshake|energy drink|red bull|sweetened|sweet|nectar|hot chocolate|chocolat chaud)\b/.test(
      fName
    )
  );
}

export function isVegetableOrLeafyDish(
  foodName: string,
  fiberGrams?: number,
  category?: string
): boolean {
  const text = hay(foodName, category);
  if (
    /\b(ndole|eru|okok|kelen|kelen-kelen|folong|zom|jama jama|jamajama|njama njama|njamajama|keleng|mbongo|sanga|koki|spinach|epinard|epinards|okra|gombo|cabbage|chou|salad|salade|vegetable|vegetables|legume|legumes|greens|avocado|avocat|cucumber|concombre|tomato|tomate|carrot|carotte|green bean|haricot vert|aubergine|eggplant|garden egg|courgette|zucchini|broccoli|pepper soup)\b/.test(
      text
    )
  ) {
    return true;
  }
  if (foldText(category) === 'vegetable' || foldText(category) === 'vegetables') {
    return true;
  }
  return typeof fiberGrams === 'number' && fiberGrams >= 6 && !isSweetenedDrink(foodName, undefined, undefined, category);
}

export function isProteinRichMeal(
  proteinGrams?: number,
  calories?: number,
  foodName?: string,
  category?: string
): boolean {
  const p = Number.isFinite(proteinGrams) ? (proteinGrams as number) : 0;
  const cal = Number.isFinite(calories) ? (calories as number) : 0;
  if (p >= 18) return true;
  if (p >= 14 && cal > 0 && (p * 4) / cal >= 0.2) return true;
  const text = hay(foodName || '', category);
  return (
    /\b(fish|poisson|maquereau|tilapia|carp|chicken|poulet|beef|boeuf|goat|chevre|mutton|pork|porc|egg|eggs|oeuf|oeufs|omelette|beans|haricots|lentils|lentilles|soy|soja|tofu|tuna|thon|sardine|shrimp|crevette|meat|viande|suya|soya|brochette)\b/.test(
      text
    ) && p >= 10
  );
}

export function isLargePortionMeal(calories?: number, baseServingGrams?: number | null): boolean {
  const cal = Number.isFinite(calories) ? (calories as number) : 0;
  if (cal >= 750) return true;
  if (typeof baseServingGrams === 'number' && Number.isFinite(baseServingGrams) && baseServingGrams >= 600 && cal >= 550) {
    return true;
  }
  return false;
}

export function isFoodBlockedByDietaryPreference(
  foodName: string,
  category?: string,
  preferences?: string[] | null,
  allergies?: string[] | null
): boolean {
  const text = hay(foodName, category);
  const prefs = (preferences || []).map(foldText).filter(Boolean);
  const allergyTokens = (allergies || []).map(foldText).filter(Boolean);

  for (const allergy of allergyTokens) {
    if (allergy && text.includes(allergy)) return true;
    if ((allergy.includes('peanut') || allergy.includes('arachide') || allergy.includes('groundnut')) && /\b(peanut|arachide|groundnut|kuli|ndole)\b/.test(text)) {
      return true;
    }
    if ((allergy.includes('fish') || allergy.includes('poisson') || allergy.includes('seafood') || allergy.includes('shellfish')) && /\b(fish|poisson|maquereau|tilapia|silure|carpe|capitaine|sole|bossu|hareng|morue|shrimp|crevette|crevettes|crayfish|ecrevisse|ecrevisses|gambas|calamar|encornet|sardine|sardines|tuna|thon|crab|crabe|lobster|prawn|prawns|stockfish|catfish|bonga|mackerel|salmon|saumon|mbongo|ndomba|thieboudienne|garba)\b/.test(text)) {
      return true;
    }
    if ((allergy.includes('dairy') || allergy.includes('milk') || allergy.includes('lactose') || allergy.includes('lait')) && /\b(milk|lait|cheese|fromage|yogurt|yaourt|butter|beurre|cream|creme|ice cream|milkshake)\b/.test(text)) {
      return true;
    }
    if ((allergy.includes('egg') || allergy.includes('oeuf')) && /\b(egg|eggs|oeuf|oeufs|omelette)\b/.test(text)) {
      return true;
    }
  }

  for (const pref of prefs) {
    if (pref.includes('vegetarian') || pref.includes('vegetarien')) {
      if (/\b(beef|boeuf|chicken|poulet|pork|porc|goat|chevre|mutton|lamb|agneau|lapin|rabbit|fish|poisson|silure|carpe|capitaine|sole|bossu|hareng|morue|stockfish|catfish|bonga|sardine|sardines|tilapia|mackerel|maquereau|tuna|thon|salmon|saumon|prawn|prawns|gambas|calamar|encornet|crab|crabe|lobster|meat|viande|suya|soya|brochette|sausage|saucisse|saucisson|merguez|pepperoni|pate|bacon|ham|jambon|shrimp|crevette|crevettes|crayfish|ecrevisse|ecrevisses|snail|escargot|kilishi|kilichi|kanda|pomo|muleba|cow skin|shawarma|hamburger|burger|steak|duck|canard|turkey|dinde|eru|kati kati|ndole|mbongo|ndomba|kondre|pepper soup|gizzard|gesier|gesiers|tripe|tripes|foie|rognon|rognons|bolognese|carbonara|lasagne|thieboudienne|garba|mafe)\b/.test(text)) {
        return true;
      }
    }
    if (pref.includes('vegan') || pref.includes('vegetalien')) {
      if (/\b(beef|boeuf|chicken|poulet|pork|porc|goat|chevre|mutton|lamb|agneau|lapin|rabbit|fish|poisson|silure|carpe|capitaine|sole|bossu|hareng|morue|stockfish|catfish|bonga|sardine|sardines|tilapia|mackerel|maquereau|tuna|thon|salmon|saumon|prawn|prawns|gambas|calamar|encornet|crab|crabe|lobster|meat|viande|suya|soya|brochette|sausage|saucisse|saucisson|merguez|pepperoni|pate|egg|eggs|oeuf|oeufs|omelette|milk|lait|camlait|dolait|cheese|fromage|yogurt|yaourt|butter|beurre|honey|miel|cream|creme|ice cream|milkshake|shrimp|crevette|crevettes|crayfish|ecrevisse|ecrevisses|snail|escargot|kilishi|kilichi|kanda|pomo|muleba|cow skin|shawarma|hamburger|burger|steak|duck|canard|turkey|dinde|eru|kati kati|ndole|mbongo|ndomba|kondre|pepper soup|gizzard|gesier|gesiers|tripe|tripes|foie|rognon|rognons|bolognese|carbonara|lasagne|thieboudienne|garba|mafe)\b/.test(text)) {
        return true;
      }
    }
    if (pref.includes('no pork') || pref.includes('sans porc') || pref.includes('halal')) {
      if (/\b(pork|porc|bacon|ham|jambon|lard|sausage|saucisse|saucisson|pepperoni)\b/.test(text)) {
        return true;
      }
    }
    if (pref.includes('halal') && isAlcoholicDrink(foodName, category)) {
      return true;
    }
    if (pref.includes('pescatarian') || pref.includes('pescetarien')) {
      if (/\b(beef|boeuf|chicken|poulet|pork|porc|goat|chevre|mutton|lamb|agneau|lapin|rabbit|meat|viande|suya|soya|bacon|ham|jambon|sausage|saucisse|saucisson|merguez|pepperoni|pate|kilishi|kilichi|kanda|pomo|muleba|cow skin|shawarma|hamburger|burger|steak|duck|canard|turkey|dinde|kati kati|kondre|gizzard|gesier|gesiers|tripe|tripes|foie|rognon|rognons|bolognese|carbonara|lasagne|mafe)\b/.test(text)) {
        return true;
      }
    }
    if (pref.includes('dairy-free') || pref.includes('no dairy') || pref.includes('sans lactose')) {
      if (/\b(milk|lait|camlait|dolait|cheese|fromage|yogurt|yaourt|butter|beurre|cream|creme|ice cream|milkshake)\b/.test(text)) {
        return true;
      }
    }
    if ((pref.includes('low sugar') || pref.includes('sans sucre') || pref.includes('diabetic')) && isSweetenedDrink(foodName)) {
      return true;
    }
  }

  return false;
}
