export type TaxonomyCategory = 
  | 'STARCH'
  | 'PROTEIN'
  | 'SOUP'
  | 'STEW'
  | 'VEGETABLE'
  | 'FRUIT'
  | 'LEGUME'
  | 'DAIRY'
  | 'GRAIN'
  | 'SNACK'
  | 'BEVERAGE'
  | 'CONDIMENT'
  | 'OIL_FAT'
  | 'DESSERT'
  | 'MIXED_MEAL'
  | 'UNKNOWN';

export type TaxonomyFamily =
  | 'RICE' | 'PLANTAIN' | 'CASSAVA' | 'YAM' | 'POTATO' | 'PASTA' | 'BREAD' | 'FUFU' | 'CORN'
  | 'FISH' | 'CHICKEN' | 'BEEF' | 'GOAT' | 'PORK' | 'EGG' | 'LEGUME_PROTEIN' | 'OTHER_PROTEIN' | 'MEAT'
  | 'LEAFY_SOUP' | 'NUT_BASED_SOUP' | 'VEGETABLE_SOUP' | 'FISH_SOUP' | 'MEAT_SOUP' | 'OTHER_SOUP' | 'LIGHT_SOUP'
  | 'TOMATO_BASED' | 'VEGETABLE_BASED' | 'MEAT_BASED' | 'OTHER_STEW'
  | 'PASTRY' | 'NUT' | 'CANDY' | 'FRIED_SNACK' | 'DAIRY_SNACK'
  | 'JUICE' | 'SODA' | 'ALCOHOL' | 'HOT_BEVERAGE' | 'WATER' | 'ENERGY_DRINK'
  | 'SAUCE' | 'SPICE'
  | 'OTHER_FAMILY' | 'UNKNOWN_FAMILY';

export interface TaxonomyClassification {
  category: TaxonomyCategory;
  family?: TaxonomyFamily;
}

export type CompatibilityLevel = 'EXACT_COMPATIBLE' | 'FAMILY_COMPATIBLE' | 'CATEGORY_COMPATIBLE' | 'INCOMPATIBLE' | 'UNKNOWN';

import { FoodAliasRegistry } from '../matching/FoodAliasRegistry';

function hasToken(text: string, pattern: RegExp): boolean {
  return pattern.test(text);
}

export class FoodTaxonomy {

  public static classifyFoodName(name: string, rawCategory?: string): TaxonomyClassification {
    const normalizedName = FoodAliasRegistry.normalize(name);
    const normalizedCat = rawCategory ? FoodAliasRegistry.normalize(rawCategory) : '';

    // Explicitly Ambiguous Queries (must evaluate to UNKNOWN before concrete food matching)
    if (['koki', 'fufu', 'couscous', 'achu', 'beans'].includes(normalizedName)) {
      return { category: 'UNKNOWN' };
    }

    // 1. Oils & Condiments first (prevents "Groundnut Oil" -> NUT, "Red wine vinegar" -> ALCOHOL, "Vegetable Oil" -> VEGETABLE)
    if (/\b(palm oil|red oil|vegetable oil|groundnut oil|peanut oil|cooking oil|olive oil|sunflower oil|huile rouge|huile de palme|huile vegetale)\b/.test(normalizedName)) {
      return { category: 'OIL_FAT' };
    }
    if (/\b(vinegar|vinaigre|mayonnaise|ketchup|butter|margarine|piment|pepper sauce|hot sauce|chili sauce)\b/.test(normalizedName)) {
      return { category: 'CONDIMENT' };
    }

    // 2. Beverages & Hot drinks early (prevents "Hot Chocolate" -> CANDY, "Ginger Juice" / "Milo" conflicts)
    if (/\b(coffee|espresso|tea|the chaud|tisane|milo|ovaltine|hot chocolate|chocolat chaud|cocoa drink)\b/.test(normalizedName)) {
      return { category: 'BEVERAGE', family: 'HOT_BEVERAGE' };
    }
    if (/\b(energy drink|red bull|monster energy)\b/.test(normalizedName)) {
      return { category: 'BEVERAGE', family: 'ENERGY_DRINK' };
    }
    if (
      /\b(beer|biere|wine|vin rouge|vin blanc|guinness|stout|lager|castel|mutzig|beaufort|kadji|isenbeck|33 export|matango|mimbo|palm wine|smirnoff ice|booster cider|sweet cider|cider)\b/.test(normalizedName) &&
      !/\bmalta\b/.test(normalizedName)
    ) {
      return { category: 'BEVERAGE', family: 'ALCOHOL' };
    }
    if (/\b(soda|malt|malta|maltina|coca|coke|cola|fanta|sprite|7up|top|planet|djino|vimto)\b/.test(normalizedName)) {
      return { category: 'BEVERAGE', family: 'SODA' };
    }
    if (/\b(coconut water|eau de coco|juice|jus|folere|bissap|zobo|lemonade|ginger juice|gnamakoudji|tangawisi|smoothie)\b/.test(normalizedName)) {
      return { category: 'BEVERAGE', family: 'JUICE' };
    }
    if (
      hasToken(normalizedName, /\b(water|eau|tangui|supermont|source du pays)\b/) &&
      !hasToken(normalizedName, /\b(watermelon|waterleaf|water fufu)\b/)
    ) {
      return { category: 'BEVERAGE', family: 'WATER' };
    }

    // 3. Mixed combo meals combining starch + legume (e.g. Rice and Beans, Beans and Plantain)
    const hasLegumeTerm = hasToken(normalizedName, /\b(beans?|haricots?)\b/);
    const hasComboStarchTerm = hasToken(normalizedName, /\b(rice|riz|plantains?|bread|pain|puff puff|corn)\b/);
    if (hasLegumeTerm && hasComboStarchTerm) {
      return { category: 'MIXED_MEAL' };
    }
    if (hasToken(normalizedName, /\b(pizza|hamburger|burger|shawarma|sandwich)\b/)) {
      return { category: 'MIXED_MEAL' };
    }

    // 4. Specific snack compounds BEFORE component words (e.g., "Plantain Chips" -> SNACK, "Popcorn" -> SNACK, "Peanut" -> NUT)
    if (/\b(plantain chips|potato chips|popcorn|kuli kuli|chin chin|puff puff|accra|fritters)\b/.test(normalizedName)) {
      return { category: 'SNACK', family: /\bpuff puff\b/.test(normalizedName) ? 'PASTRY' : 'FRIED_SNACK' };
    }
    if (/\b(groundnuts?|peanuts?|arachides?|cashews?|almonds?|tiger nuts?|walnuts?)\b/.test(normalizedName)) {
      return { category: 'SNACK', family: 'NUT' };
    }
    if (/\b(biscuits?|cookies?|cake|meat pie|pie|croissant|caravelle|doughnut|donut)\b/.test(normalizedName)) {
      return { category: 'SNACK', family: 'PASTRY' };
    }
    if (/\b(cand(y|ies)|bonbons?|chocolat(e)?)\b/.test(normalizedName)) {
      return { category: 'SNACK', family: 'CANDY' };
    }
    if (/\bice cream\b/.test(normalizedName)) {
      return { category: 'SNACK', family: 'DAIRY_SNACK' };
    }

    // 5. Soups & Stews BEFORE protein words (e.g., "Fish Soup" -> SOUP, "Chicken Stew" -> STEW)
    if (/\b(ndole|eru|kwem|sangah|okro|okra|waterleaf)\b/.test(normalizedName)) {
      return { category: 'SOUP', family: 'LEAFY_SOUP' };
    }
    if (/\b(groundnut soup|peanut soup|egusi|pistache|ogbono)\b/.test(normalizedName)) {
      return { category: 'SOUP', family: 'NUT_BASED_SOUP' };
    }
    if (/\b(fish soup|peppersoup|pepper soup)\b/.test(normalizedName)) {
      return { category: 'SOUP', family: 'FISH_SOUP' };
    }
    if (/\b(achu|yellow soup|light soup|soup|mbongo|bongo tjobi)\b/.test(normalizedName)) {
      return { category: 'SOUP', family: 'OTHER_SOUP' };
    }
    if (/\b(stew|sauce tomate|sauce)\b/.test(normalizedName)) {
      return { category: 'STEW', family: 'TOMATO_BASED' };
    }

    // 6. Vegetables & Fruits BEFORE egg/meat words (prevents "eggplant" -> EGG, "piece of avocado" -> PASTRY)
    if (/\b(eggplants?|aubergines?|cabbage|spinach|tomatoes?|onions?|carrots?|cucumber|broccoli|green beans|salad|vegetables?|steamed vegetables)\b/.test(normalizedName)) {
      return { category: 'VEGETABLE' };
    }
    if (/\b(apples?|bananas?|mangos?|mangoes|pineapples?|papayas?|watermelons?|avocados?|oranges?|guavas?|plums?|safou|prunes?|pawpaw|mandarin)\b/.test(normalizedName)) {
      return { category: 'FRUIT' };
    }

    // 7. Specific dishes whose Cameroonian identity differs from substrings
    if (/\bkati kati\b/.test(normalizedName)) {
      return { category: 'PROTEIN', family: 'CHICKEN' };
    }
    if (/\bekwang\b/.test(normalizedName)) {
      return { category: 'STARCH', family: 'CASSAVA' };
    }

    // 8. Starches
    if (hasToken(normalizedName, /\b(rice|riz)\b/)) return { category: 'STARCH', family: 'RICE' };
    if (hasToken(normalizedName, /\bplantains?\b/)) return { category: 'STARCH', family: 'PLANTAIN' };
    if (hasToken(normalizedName, /\b(cassava|manioc|bobolo|miondo|garri|gari|water fufu)\b/)) return { category: 'STARCH', family: 'CASSAVA' };
    if (hasToken(normalizedName, /\byams?\b|\bigname\b/)) return { category: 'STARCH', family: 'YAM' };
    if (hasToken(normalizedName, /\b(sweet potato|sweet potatoes|potato|potatoes|pommes? de terre)\b/)) return { category: 'STARCH', family: 'POTATO' };
    if (hasToken(normalizedName, /\b(pasta|spaghetti|macaroni|indomie|noodles?)\b/)) return { category: 'STARCH', family: 'PASTA' };
    if (hasToken(normalizedName, /\b(bread|baguette|pain)\b/)) return { category: 'STARCH', family: 'BREAD' };
    if (hasToken(normalizedName, /\b(fufu|foufou|couscous)\b/)) return { category: 'STARCH', family: 'FUFU' };
    if (hasToken(normalizedName, /\b(corn|maize|mais|pap|koki corn|koki kon|corn chaff)\b/) && !/\bcorned\b/.test(normalizedName)) {
      return { category: 'STARCH', family: 'CORN' };
    }

    // 9. Proteins (word-boundary safe so "soya milk" isn't grilled beef unless soy/milk handled below)
    if (hasToken(normalizedName, /\b(soya milk|soy milk|milk|lait|cheese|fromage|kossam|yoghurt|yogurt|yaourt)\b/)) {
      return { category: 'DAIRY' };
    }
    if (hasToken(normalizedName, /\b(fish|poisson|maquereau|tilapia|carp|catfish|sardines?)\b/)) return { category: 'PROTEIN', family: 'FISH' };
    if (hasToken(normalizedName, /\b(chicken|poulet)\b/)) return { category: 'PROTEIN', family: 'CHICKEN' };
    if (hasToken(normalizedName, /\b(corned beef|beef|steak|boeuf|suya|soya)\b/)) return { category: 'PROTEIN', family: 'BEEF' };
    if (hasToken(normalizedName, /\b(goat|chevre)\b/)) return { category: 'PROTEIN', family: 'GOAT' };
    if (hasToken(normalizedName, /\b(pork|porc|ham|bacon)\b/)) return { category: 'PROTEIN', family: 'PORK' };
    if (hasToken(normalizedName, /\b(eggs?|oeufs?|omelette)\b/)) return { category: 'PROTEIN', family: 'EGG' };
    if (hasToken(normalizedName, /\b(meat|viande|kilishi|kanda|snails?|tripes|bongo meat)\b/)) return { category: 'PROTEIN', family: 'MEAT' };

    // 10. Legumes
    if (hasToken(normalizedName, /\b(beans?|haricots?|koki|lentils?|peas|chickpeas?)\b/)) {
      return { category: 'LEGUME', family: 'LEGUME_PROTEIN' };
    }

    // Fallback to rawCategory parsing
    if (normalizedCat.includes('starch') || normalizedCat.includes('swallow')) return { category: 'STARCH' };
    if (normalizedCat.includes('protein') || normalizedCat.includes('meat') || normalizedCat.includes('fish')) return { category: 'PROTEIN' };
    if (normalizedCat.includes('soup')) return { category: 'SOUP' };
    if (normalizedCat.includes('stew')) return { category: 'STEW' };
    if (normalizedCat.includes('snack')) return { category: 'SNACK' };
    if (normalizedCat.includes('drink') || normalizedCat.includes('beverage')) return { category: 'BEVERAGE' };
    if (normalizedCat.includes('fruit')) return { category: 'FRUIT' };
    if (normalizedCat.includes('vegetable')) return { category: 'VEGETABLE' };

    return { category: 'UNKNOWN' };
  }

  public static classifyDatabaseFood(food: { name: string, category?: string }): TaxonomyClassification {
    return this.classifyFoodName(food.name, food.category);
  }

  public static getCompatibilityLevel(
    queryClass: TaxonomyClassification,
    targetClass: TaxonomyClassification
  ): CompatibilityLevel {
    const { category: qCat, family: qFam } = queryClass;
    const { category: tCat, family: tFam } = targetClass;

    if (qCat === 'UNKNOWN' || tCat === 'UNKNOWN') {
      return 'UNKNOWN';
    }

    if (qCat === tCat) {
      if (qFam && tFam && qFam === tFam) {
        return 'EXACT_COMPATIBLE';
      }
      return 'CATEGORY_COMPATIBLE';
    }

    if ((qCat === 'SOUP' && tCat === 'STEW') || (qCat === 'STEW' && tCat === 'SOUP')) {
      return 'CATEGORY_COMPATIBLE';
    }
    if ((qCat === 'STARCH' && tCat === 'MIXED_MEAL') || (qCat === 'MIXED_MEAL' && tCat === 'STARCH')) {
      return 'CATEGORY_COMPATIBLE';
    }
    if ((qCat === 'PROTEIN' && tCat === 'MIXED_MEAL') || (qCat === 'MIXED_MEAL' && tCat === 'PROTEIN')) {
      return 'CATEGORY_COMPATIBLE';
    }
    if ((qCat === 'LEGUME' && tCat === 'MIXED_MEAL') || (qCat === 'MIXED_MEAL' && tCat === 'LEGUME')) {
      return 'CATEGORY_COMPATIBLE';
    }

    const drinks = ['BEVERAGE'];
    const nonDrinks = ['STARCH', 'PROTEIN', 'SOUP', 'STEW', 'VEGETABLE', 'LEGUME', 'GRAIN', 'MIXED_MEAL'];

    if (drinks.includes(qCat) && nonDrinks.includes(tCat)) return 'INCOMPATIBLE';
    if (nonDrinks.includes(qCat) && drinks.includes(tCat)) return 'INCOMPATIBLE';

    if (qCat === 'CONDIMENT' && nonDrinks.includes(tCat) && tCat !== 'MIXED_MEAL') return 'INCOMPATIBLE';
    if (nonDrinks.includes(qCat) && qCat !== 'MIXED_MEAL' && tCat === 'CONDIMENT') return 'INCOMPATIBLE';

    return 'INCOMPATIBLE';
  }

  public static isCompatible(
    queryClass: TaxonomyClassification,
    targetClass: TaxonomyClassification
  ): boolean {
    const level = this.getCompatibilityLevel(queryClass, targetClass);
    return level !== 'INCOMPATIBLE';
  }
}
