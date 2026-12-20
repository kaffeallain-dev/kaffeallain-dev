import type { FoodCategory, FoodItemTemplate } from '../types';

type RawFoodTuple = [
  id: string,
  name: string,
  category: FoodCategory,
  calories: number,
  protein: number,
  carbs: number,
  fat: number,
  servingSizeText: string,
  preparationMethod: string,
  aliases?: string[],
  sugar?: number,
  fiber?: number,
  sodium?: number,
  notes?: string
];

function computeGoalCompatibility(
  calories: number,
  protein: number,
  carbs: number,
  fat: number,
  sugar: number | undefined,
  fiber: number | undefined,
  category: FoodCategory,
  name: string
): FoodItemTemplate['goalCompatibility'] {
  const isAlcohol = /\b(beer|lager|stout|wine|cider|panaché|panache|bitters|orijin|smirnoff|booster|bil-bil|raphia|guinness smooth|guinness foreign|manyan|doppel|tuborg|heineken|amstel|harp)\b/i.test(name);
  const isSugaryDrink = category === 'Drinks' && (sugar ?? 0) >= 18;
  const highProtein = protein >= 18;
  const leanCal = calories <= 250;
  const energyDense = calories >= 380;

  return {
    'Lose Weight': isAlcohol || isSugaryDrink
      ? { level: 'Poor', reason: 'High in liquid calories with minimal satiety; keep portions occasional.' }
      : leanCal && ((fiber ?? 0) >= 2 || protein >= 8)
        ? { level: 'Excellent', reason: 'Moderate calories with nutrients that help manage daily hunger.' }
        : calories >= 550
          ? { level: 'Poor', reason: 'Energy-dense serving; consider a smaller portion or pairing with greens.' }
          : { level: 'Moderate', reason: 'Fits a balanced calorie budget when portions are measured.' },
    'Maintain Weight': isAlcohol || isSugaryDrink
      ? { level: 'Moderate', reason: 'Enjoy occasionally alongside balanced whole meals and water.' }
      : { level: 'Excellent', reason: 'Fits smoothly into a varied everyday Cameroonian diet.' },
    'Gain Weight': energyDense || isSugaryDrink
      ? { level: 'Excellent', reason: 'Provides convenient energy to help reach a daily calorie surplus.' }
      : isAlcohol
        ? { level: 'Poor', reason: 'Prefer nutrient-rich whole foods and snacks over alcohol for weight gain.' }
        : calories <= 120
          ? { level: 'Moderate', reason: 'Light option; pair with starches, nuts, or protein for extra energy.' }
          : { level: 'Excellent', reason: 'Useful building block for steady calorie intake.' },
    'Build Muscle': isAlcohol
      ? { level: 'Poor', reason: 'Alcohol does not support muscle recovery; keep occasional.' }
      : highProtein
        ? { level: 'Excellent', reason: 'Strong protein contribution supporting repair and muscle maintenance.' }
        : carbs >= 35 && fat <= 15 && !isSugaryDrink
          ? { level: 'Moderate', reason: 'Good carbohydrate fuel; pair with eggs, fish, beans, or chicken.' }
          : { level: 'Moderate', reason: 'Can complement a protein-centered meal plan.' },
    'Eat Healthier': isAlcohol || isSugaryDrink
      ? { level: 'Poor', reason: 'Limit added sugars or alcohol and favor water, unsweetened drinks, or whole fruit.' }
      : (fiber ?? 0) >= 4 || (highProtein && fat <= 15) || calories <= 180
        ? { level: 'Excellent', reason: 'Whole-food or nutrient-dense choice supporting balanced eating.' }
        : { level: 'Moderate', reason: 'Balanced in moderation alongside vegetables and water.' }
  };
}

function buildFood(t: RawFoodTuple): FoodItemTemplate {
  const [
    id,
    name,
    category,
    calories,
    protein,
    carbs,
    fat,
    servingSizeText,
    preparationMethod,
    aliases = [],
    sugar,
    fiber,
    sodium,
    notes
  ] = t;

  const isDrink = category === 'Drinks';
  const isAlcohol = isDrink && /\b(beer|lager|stout|wine|cider|panaché|panache|bitters|orijin|smirnoff|booster|bil-bil|raphia|guinness smooth|guinness foreign|manyan|doppel|tuborg|heineken|amstel|harp)\b/i.test(name);
  const isSweetDrink = isDrink && !isAlcohol && (sugar ?? 0) >= 18;
  const isZeroWater = isDrink && calories <= 15 && (sugar ?? 0) <= 2 && !isAlcohol;

  const satietyScore = isDrink
    ? isZeroWater ? 20 : 18
    : Math.max(25, Math.min(95, Math.round(40 + protein * 1.4 + (fiber ?? 0) * 3.2 - Math.max(0, (sugar ?? 0) - 12) * 0.6)));

  const healthScore = isAlcohol
    ? 22
    : isSweetDrink
      ? 30
      : isZeroWater
        ? 95
        : Math.max(
            32,
            Math.min(
              95,
              Math.round(
                62 +
                  (fiber ?? 0) * 2.5 +
                  Math.min(18, protein * 0.7) -
                  Math.max(0, fat - 16) * 1.1 -
                  Math.max(0, (sugar ?? 0) - 10) * 1.2
              )
            )
          );

  const frequency: FoodItemTemplate['frequency'] =
    isAlcohol || isSweetDrink || calories >= 650
      ? 'Rarely'
      : healthScore >= 72
        ? 'Daily'
        : 'Occasional';

  const popularity: FoodItemTemplate['popularity'] =
    category === 'Drinks' || category === 'Frequently Eaten by Students' || category === 'Street Foods'
      ? 'Common'
      : 'Occasional';

  const concerns: string[] = [];
  if (isAlcohol) concerns.push('Contains alcohol');
  if ((sugar ?? 0) >= 20) concerns.push('High added/natural sugar');
  if (fat >= 22) concerns.push('High fat content');
  if ((sodium ?? 0) >= 650) concerns.push('High sodium');

  return {
    id,
    name,
    aliases,
    category,
    calories,
    protein,
    carbs,
    fat,
    ...(sugar !== undefined ? { sugar } : {}),
    ...(fiber !== undefined ? { fiber } : {}),
    ...(sodium !== undefined ? { sodium } : {}),
    servingSizeText,
    confidenceLevel: isDrink ? 'High' : 'Medium',
    preparationMethod,
    preparationNotes: notes || 'Standard Cameroonian reference estimate — actual recipe, oil, and portion may vary.',
    popularity,
    bestFor:
      isAlcohol || isSweetDrink
        ? ['Occasional Refreshment']
        : protein >= 18
          ? ['Protein Support', 'Meal Satiety']
          : category === 'Fruits'
            ? ['Vitamins', 'Light Snack']
            : ['Everyday Energy', 'Local Diet'],
    concerns,
    pairings: [],
    alternatives: [],
    frequency,
    satietyScore,
    healthScore,
    foodType: 'Individual',
    goalCompatibility: computeGoalCompatibility(calories, protein, carbs, fat, sugar, fiber, category, name)
  };
}

const RAW_EXPANDED_FOODS: RawFoodTuple[] = [
  // =========================================================================
  // DRINKS — Soft Drinks, Fanta Formats, Local Sodas, Beers, Juices, Dairy, Hot
  // =========================================================================
  ['xdr1', 'Fanta Orange (650ml Glass Bottle)', 'Drinks', 273, 0, 69, 0, '1 bottle (650ml)', 'Ready-to-drink', ['fanta', 'grande fanta', 'fanta orange 650', 'soda orange'], 69, 0, 65],
  ['xdr2', 'Fanta Orange (1 Glass)', 'Drinks', 105, 0, 26, 0, '1 glass (250ml)', 'Ready-to-drink', ['fanta verre', 'orange soda glass'], 26, 0, 25],
  ['xdr3', 'Fanta Citron (330ml Can)', 'Drinks', 145, 0, 36, 0, '1 can (330ml)', 'Ready-to-drink', ['fanta lemon', 'fanta citron can'], 36, 0, 33],
  ['xdr4', 'Fanta Citron (500ml Bottle)', 'Drinks', 220, 0, 55, 0, '1 bottle (500ml)', 'Ready-to-drink', ['fanta lemon 500', 'citron soda'], 55, 0, 50],
  ['xdr5', 'Fanta Citron (650ml Glass Bottle)', 'Drinks', 286, 0, 71, 0, '1 bottle (650ml)', 'Ready-to-drink', ['grande fanta citron', 'fanta lemon 650'], 71, 0, 65],
  ['xdr6', 'Fanta Fruit Twist (330ml Can)', 'Drinks', 142, 0, 35, 0, '1 can (330ml)', 'Ready-to-drink', ['fanta cocktail', 'fruit twist soda'], 35, 0, 30],
  ['xdr7', 'Fanta Fruit Twist (500ml Bottle)', 'Drinks', 215, 0, 53, 0, '1 bottle (500ml)', 'Ready-to-drink', ['fanta cocktail 500'], 53, 0, 45],
  ['xdr8', 'Fanta Grenadine (500ml Bottle)', 'Drinks', 225, 0, 56, 0, '1 bottle (500ml)', 'Ready-to-drink', ['fanta rouge', 'fanta grenadine'], 56, 0, 45],
  ['xdr9', 'Coca-Cola (650ml Glass Bottle)', 'Drinks', 273, 0, 69, 0, '1 bottle (650ml)', 'Ready-to-drink', ['grand coca', 'coke 650', 'coca 650ml'], 69, 0, 30],
  ['xdr10', 'Coca-Cola Cherry (330ml Can)', 'Drinks', 142, 0, 36, 0, '1 can (330ml)', 'Ready-to-drink', ['coke cherry', 'coca cerise'], 36, 0, 15],
  ['xdr11', 'Sprite (650ml Glass Bottle)', 'Drinks', 254, 0, 64, 0, '1 bottle (650ml)', 'Ready-to-drink', ['grand sprite', 'sprite 650'], 64, 0, 65],
  ['xdr12', 'Sprite (1 Glass)', 'Drinks', 98, 0, 25, 0, '1 glass (250ml)', 'Ready-to-drink', ['sprite verre'], 25, 0, 25],
  ['xdr13', 'Top Ananas (330ml Can)', 'Drinks', 148, 0, 37, 0, '1 can (330ml)', 'Ready-to-drink', ['top pineapple', 'top ananas can'], 37, 0, 30],
  ['xdr14', 'Top Grenadine (330ml Can)', 'Drinks', 152, 0, 38, 0, '1 can (330ml)', 'Ready-to-drink', ['top rouge', 'top grenadine can'], 38, 0, 30],
  ['xdr15', 'Top Orange (330ml Can)', 'Drinks', 145, 0, 36, 0, '1 can (330ml)', 'Ready-to-drink', ['top orange can'], 36, 0, 30],
  ['xdr16', 'Top Pamplemousse (330ml Can)', 'Drinks', 148, 0, 37, 0, '1 can (330ml)', 'Ready-to-drink', ['top grapefruit', 'top pamplemousse can'], 37, 0, 30],
  ['xdr17', 'Top Citron (330ml Can)', 'Drinks', 140, 0, 35, 0, '1 can (330ml)', 'Ready-to-drink', ['top lemon', 'top citron can'], 35, 0, 30],
  ['xdr18', 'Top Citron (500ml Bottle)', 'Drinks', 212, 0, 53, 0, '1 bottle (500ml)', 'Ready-to-drink', ['top lemon 500'], 53, 0, 45],
  ['xdr19', 'Top Citron (650ml Glass Bottle)', 'Drinks', 276, 0, 69, 0, '1 bottle (650ml)', 'Ready-to-drink', ['grand top citron'], 69, 0, 58],
  ['xdr20', 'Top Cola (330ml Can)', 'Drinks', 142, 0, 35, 0, '1 can (330ml)', 'Ready-to-drink', ['top cola can'], 35, 0, 20],
  ['xdr21', 'Top Cola (500ml Bottle)', 'Drinks', 215, 0, 53, 0, '1 bottle (500ml)', 'Ready-to-drink', ['top cola 500'], 53, 0, 30],
  ['xdr22', 'Top Cola (650ml Glass Bottle)', 'Drinks', 280, 0, 69, 0, '1 bottle (650ml)', 'Ready-to-drink', ['grand top cola'], 69, 0, 40],
  ['xdr23', 'Orangina (330ml Can)', 'Drinks', 135, 0, 33, 0, '1 can (330ml)', 'Ready-to-drink', ['orangina can', 'orangina bottle'], 31, 0, 20],
  ['xdr24', 'Orangina (500ml Bottle)', 'Drinks', 205, 0, 50, 0, '1 bottle (500ml)', 'Ready-to-drink', ['orangina 500'], 47, 0, 30],
  ['xdr25', 'Pepsi Cola (330ml Can)', 'Drinks', 139, 0, 36, 0, '1 can (330ml)', 'Ready-to-drink', ['pepsi', 'pepsi can'], 36, 0, 15],
  ['xdr26', 'Pepsi Cola (500ml Bottle)', 'Drinks', 210, 0, 55, 0, '1 bottle (500ml)', 'Ready-to-drink', ['pepsi 500'], 55, 0, 25],
  ['xdr27', 'Pepsi Max / Zero Sugar (330ml Can)', 'Drinks', 1, 0, 0, 0, '1 can (330ml)', 'Ready-to-drink', ['pepsi zero', 'diet pepsi'], 0, 0, 20],
  ['xdr28', 'Mirinda Orange (330ml Can)', 'Drinks', 148, 0, 37, 0, '1 can (330ml)', 'Ready-to-drink', ['mirinda', 'mirinda orange'], 37, 0, 30],
  ['xdr29', 'Mirinda Orange (500ml Bottle)', 'Drinks', 225, 0, 56, 0, '1 bottle (500ml)', 'Ready-to-drink', ['mirinda 500'], 56, 0, 45],
  ['xdr30', '7Up (330ml Can)', 'Drinks', 132, 0, 33, 0, '1 can (330ml)', 'Ready-to-drink', ['seven up', '7 up'], 33, 0, 25],
  ['xdr31', '7Up (500ml Bottle)', 'Drinks', 200, 0, 50, 0, '1 bottle (500ml)', 'Ready-to-drink', ['seven up 500'], 50, 0, 40],
  ['xdr32', 'Schweppes Tonic Water (330ml Can)', 'Drinks', 119, 0, 29, 0, '1 can (330ml)', 'Ready-to-drink', ['schweppes', 'tonic water'], 29, 0, 10],
  ['xdr33', 'Schweppes Agrum (330ml Can)', 'Drinks', 132, 0, 32, 0, '1 can (330ml)', 'Ready-to-drink', ['schweppes agrum', 'citrus soda'], 32, 0, 15],
  ['xdr34', 'Schweppes Agrum (500ml Bottle)', 'Drinks', 200, 0, 49, 0, '1 bottle (500ml)', 'Ready-to-drink', ['schweppes 500'], 49, 0, 25],
  ['xdr35', 'Schweppes Ginger Ale (330ml Can)', 'Drinks', 115, 0, 29, 0, '1 can (330ml)', 'Ready-to-drink', ['ginger ale'], 28, 0, 15],
  ['xdr36', 'Djino Cocktail (500ml Bottle)', 'Drinks', 225, 0, 56, 0, '1 bottle (500ml)', 'Ready-to-drink', ['djino', 'djino 500'], 55, 0, 30],
  ['xdr37', 'Djino Cocktail (650ml Glass Bottle)', 'Drinks', 292, 0, 73, 0, '1 bottle (650ml)', 'Ready-to-drink', ['grand djino'], 71, 0, 40],
  ['xdr38', 'Planet Cocktail (650ml Glass Bottle)', 'Drinks', 286, 0, 71, 0, '1 bottle (650ml)', 'Ready-to-drink', ['grand planet'], 70, 0, 40],
  ['xdr39', 'Malta Quench (330ml Bottle/Can)', 'Drinks', 165, 1.5, 39, 0, '1 bottle (330ml)', 'Ready-to-drink', ['malta quench', 'boisson malt'], 35, 0, 25],
  ['xdr40', 'Malta Quench (500ml Bottle)', 'Drinks', 250, 2.2, 59, 0, '1 bottle (500ml)', 'Ready-to-drink', ['malta 500'], 53, 0, 38],
  ['xdr41', 'Maltina Classic (500ml Bottle)', 'Drinks', 255, 2.5, 60, 0, '1 bottle (500ml)', 'Ready-to-drink', ['maltina 500'], 54, 0, 35],
  ['xdr42', 'Power Malt (330ml Can)', 'Drinks', 190, 2, 44, 0, '1 can (330ml)', 'Ready-to-drink', ['power malt'], 38, 0, 30],
  ['xdr43', 'Red Bull Energy Drink (250ml Can)', 'Drinks', 112, 0, 27, 0, '1 can (250ml)', 'Ready-to-drink', ['red bull', 'redbull'], 27, 0, 100],
  ['xdr44', 'Reaktor / XXL Energy Drink (330ml Can)', 'Drinks', 155, 0, 38, 0, '1 can (330ml)', 'Ready-to-drink', ['reaktor', 'xxl energy', 'boisson energisante'], 36, 0, 110],
  ['xdr45', 'Lucozade Original (380ml Bottle)', 'Drinks', 148, 0, 36, 0, '1 bottle (380ml)', 'Ready-to-drink', ['lucozade'], 17, 0, 55],
  ['xdr46', 'Fresh Soursop / Corossol Juice (1 Glass)', 'Drinks', 150, 1.5, 36, 0.5, '1 glass (250ml)', 'Blended', ['corossol', 'jus de corossol', 'soursop juice'], 28, 3, 15],
  ['xdr47', 'Fresh Mango Juice (1 Glass)', 'Drinks', 140, 1, 34, 0.4, '1 glass (250ml)', 'Blended', ['jus de mangue', 'mango juice'], 30, 2, 5],
  ['xdr48', 'Fresh Guava Juice (1 Glass)', 'Drinks', 135, 1.2, 32, 0.5, '1 glass (250ml)', 'Blended', ['jus de goyave', 'guava juice'], 26, 3, 8],
  ['xdr49', 'Tamarind Juice (1 Glass)', 'Drinks', 130, 0.5, 33, 0.1, '1 glass (250ml)', 'Steeped', ['jus de tamarin', 'tamarind drink'], 29, 1, 12],
  ['xdr50', 'Passion Fruit / Maracuja Juice (1 Glass)', 'Drinks', 138, 1, 34, 0.2, '1 glass (250ml)', 'Blended', ['jus de passion', 'maracuja', 'jus de grenadille'], 29, 2, 10],
  ['xdr51', 'Fresh Papaya Juice (1 Glass)', 'Drinks', 115, 0.8, 28, 0.2, '1 glass (250ml)', 'Blended', ['jus de papaye', 'papaya juice'], 24, 2, 10],
  ['xdr52', 'Fresh Watermelon Juice (1 Glass)', 'Drinks', 85, 1.4, 21, 0.3, '1 glass (250ml)', 'Blended', ['jus de pasteque', 'watermelon juice'], 17, 1, 3],
  ['xdr53', 'Fresh Orange Juice (1 Glass)', 'Drinks', 112, 1.7, 26, 0.5, '1 glass (250ml)', 'Squeezed', ['jus d orange', 'fresh orange'], 21, 0.5, 2],
  ['xdr54', 'Pineapple-Ginger Juice (330ml Bottle)', 'Drinks', 155, 0.8, 38, 0.2, '1 bottle (330ml)', 'Blended', ['ananas gingembre', 'jus ananas gingembre'], 33, 1, 10],
  ['xdr55', 'Beetroot-Ginger Juice (330ml Bottle)', 'Drinks', 120, 1.8, 28, 0.2, '1 bottle (330ml)', 'Blended', ['betterave gingembre', 'beet juice'], 22, 2, 65],
  ['xdr56', 'Sugarcane Juice (1 Glass)', 'Drinks', 180, 0.4, 44, 0.1, '1 glass (250ml)', 'Pressed', ['jus de canne', 'canne a sucre'], 42, 0, 8],
  ['xdr57', 'Lemon & Mint Iced Drink (1 Glass)', 'Drinks', 90, 0.2, 23, 0, '1 glass (250ml)', 'Mixed', ['citron menthe', 'citronnade'], 21, 0.5, 5],
  ['xdr58', 'CamLait / Dolait Drinking Yogurt (250ml)', 'Drinks', 205, 6, 33, 5.2, '1 bottle (250ml)', 'Fermented', ['camlait', 'dolait', 'yaourt a boire'], 28, 0, 95],
  ['xdr59', 'CamLait / Dolait Drinking Yogurt (500ml)', 'Drinks', 410, 12, 66, 10.4, '1 bottle (500ml)', 'Fermented', ['grand camlait', 'dolait 500'], 56, 0, 190],
  ['xdr60', 'Sweetened Lait Caillé (1 Cup)', 'Drinks', 210, 6.5, 28, 7.5, '1 cup (250ml)', 'Fermented', ['lait caille sucre', 'curdled milk'], 23, 0, 90],
  ['xdr61', 'Whole Milk (1 Glass)', 'Drinks', 150, 8, 12, 8, '1 glass (250ml)', 'Ready-to-drink', ['lait entier', 'fresh milk'], 12, 0, 105],
  ['xdr62', 'Evaporated Milk / Peak Milk (2 Tbsp)', 'Drinks', 42, 2.2, 3.2, 2.4, '2 tbsp (30ml)', 'Ready-to-drink', ['lait concentre non sucre', 'peak milk', 'bonnet rouge'], 3.2, 0, 32],
  ['xdr63', 'Unsweetened Soy Milk (1 Glass)', 'Drinks', 85, 7, 4, 4.5, '1 glass (250ml)', 'Boiled', ['lait de soja sans sucre'], 1, 1, 80],
  ['xdr64', 'Chocolate Milk (250ml Pack)', 'Drinks', 190, 7, 29, 5, '1 pack (250ml)', 'Ready-to-drink', ['lait chocolat', 'choco milk'], 25, 0.5, 110],
  ['xdr65', 'Banana-Milk Smoothie (1 Glass)', 'Drinks', 220, 7.5, 36, 5.5, '1 glass (300ml)', 'Blended', ['smoothie banane lait'], 26, 2.5, 85],
  ['xdr66', 'Nescafé with Condensed Milk (1 Mug)', 'Drinks', 145, 2.5, 22, 5, '1 mug (250ml)', 'Brewed', ['nescafe lait', 'cafe lait sucre'], 20, 0, 45],
  ['xdr67', 'Cappuccino (1 Cup)', 'Drinks', 110, 5.5, 10, 5, '1 cup (240ml)', 'Brewed', ['cappuccino'], 8, 0, 75],
  ['xdr68', 'Unsweetened Green Tea (1 Mug)', 'Drinks', 2, 0, 0, 0, '1 mug (250ml)', 'Steeped', ['the vert', 'green tea'], 0, 0, 2],
  ['xdr69', 'Lemongrass / Citronnelle Tea (1 Mug)', 'Drinks', 5, 0, 1, 0, '1 mug (250ml)', 'Steeped', ['citronnelle', 'fever grass tea'], 0, 0, 3],
  ['xdr70', 'Kinkeliba Herbal Tea (1 Mug)', 'Drinks', 5, 0, 1, 0, '1 mug (250ml)', 'Steeped', ['kinkeliba', 'tisane'], 0, 0, 3],
  ['xdr71', 'Moroccan-Style Mint Tea (1 Glass)', 'Drinks', 55, 0, 14, 0, '1 glass (200ml)', 'Steeped', ['the a la menthe', 'ataya'], 13, 0, 5],
  ['xdr72', 'Sparkling Mineral Water (500ml)', 'Drinks', 0, 0, 0, 0, '1 bottle (500ml)', 'Ready-to-drink', ['eau gazeuse', 'sparkling water'], 0, 0, 15],
  ['xdr73', 'Supermont / Tangui Water (1.5L Bottle)', 'Drinks', 0, 0, 0, 0, '1 bottle (1500ml)', 'Ready-to-drink', ['supermont', 'tangui', 'grande eau minerale'], 0, 0, 12],
  ['xdr74', 'Supermont / Tangui Water (330ml)', 'Drinks', 0, 0, 0, 0, '1 bottle (330ml)', 'Ready-to-drink', ['petite eau', 'tangui 330'], 0, 0, 3],
  ['xdr75', 'Ginger Tea with Honey (1 Mug)', 'Drinks', 68, 0.2, 17, 0, '1 mug (250ml)', 'Steeped', ['the gingembre miel'], 16, 0, 4],

  // Cameroon Beers, Stouts & Alcoholic Beverages
  ['xalc1', 'Guinness Smooth (330ml Bottle/Can)', 'Drinks', 148, 1.5, 13, 0, '1 bottle (330ml)', 'Fermented', ['guinness smooth', 'smooth 330'], 1, 0, 15],
  ['xalc2', 'Guinness Smooth (650ml Bottle)', 'Drinks', 292, 3, 26, 0, '1 bottle (650ml)', 'Fermented', ['grand guinness smooth'], 2, 0, 30],
  ['xalc3', 'Guinness Foreign Extra Stout (500ml Can)', 'Drinks', 285, 2.8, 22, 0, '1 can (500ml)', 'Fermented', ['guinness can 500', 'fes 500'], 1.5, 0, 22],
  ['xalc4', '33 Export Lager (500ml Can)', 'Drinks', 215, 2, 16, 0, '1 can (500ml)', 'Fermented', ['33 export can', '33 500ml'], 0, 0, 18],
  ['xalc5', 'Castel Beer (500ml Can)', 'Drinks', 210, 2, 15, 0, '1 can (500ml)', 'Fermented', ['castel can', 'castel 500ml'], 0, 0, 18],
  ['xalc6', 'Mutzig Lager (500ml Can)', 'Drinks', 218, 2, 16, 0, '1 can (500ml)', 'Fermented', ['mutzig can', 'mutzig 500ml'], 0, 0, 18],
  ['xalc7', 'Mutzig Class (330ml Bottle)', 'Drinks', 139, 1.3, 10.5, 0, '1 bottle (330ml)', 'Fermented', ['mutzig class'], 0, 0, 12],
  ['xalc8', 'Mutzig Class (650ml Bottle)', 'Drinks', 274, 2.6, 21, 0, '1 bottle (650ml)', 'Fermented', ['grand mutzig class'], 0, 0, 24],
  ['xalc9', 'Beaufort Light (330ml Bottle)', 'Drinks', 118, 1.1, 9, 0, '1 bottle (330ml)', 'Fermented', ['beaufort light'], 0, 0, 10],
  ['xalc10', 'Beaufort Light (650ml Bottle)', 'Drinks', 232, 2.1, 18, 0, '1 bottle (650ml)', 'Fermented', ['grand beaufort light'], 0, 0, 20],
  ['xalc11', 'Manyan Beer (330ml Bottle)', 'Drinks', 142, 1.3, 11, 0, '1 bottle (330ml)', 'Fermented', ['manyan', 'manyan beer'], 0, 0, 12],
  ['xalc12', 'Manyan Beer (650ml Bottle)', 'Drinks', 280, 2.6, 21.5, 0, '1 bottle (650ml)', 'Fermented', ['grand manyan'], 0, 0, 24],
  ['xalc13', 'Doppel Munich Lager (330ml Bottle)', 'Drinks', 178, 1.8, 14, 0, '1 bottle (330ml)', 'Fermented', ['doppel munich', 'doppel'], 0, 0, 14],
  ['xalc14', 'Doppel Munich Lager (650ml Bottle)', 'Drinks', 350, 3.5, 27.5, 0, '1 bottle (650ml)', 'Fermented', ['grand doppel munich'], 0, 0, 28],
  ['xalc15', 'Tuborg Lager (330ml Bottle/Can)', 'Drinks', 136, 1.3, 10, 0, '1 bottle (330ml)', 'Fermented', ['tuborg', 'tuborg beer'], 0, 0, 12],
  ['xalc16', 'Tuborg Lager (650ml Bottle)', 'Drinks', 268, 2.5, 19.5, 0, '1 bottle (650ml)', 'Fermented', ['grand tuborg'], 0, 0, 22],
  ['xalc17', 'Heineken Lager (330ml Bottle/Can)', 'Drinks', 142, 1.4, 10.6, 0, '1 bottle (330ml)', 'Fermented', ['heineken'], 0, 0, 10],
  ['xalc18', 'Heineken Lager (650ml Bottle)', 'Drinks', 280, 2.7, 21, 0, '1 bottle (650ml)', 'Fermented', ['grand heineken'], 0, 0, 20],
  ['xalc19', 'Amstel Beer (330ml Bottle/Can)', 'Drinks', 136, 1.3, 10, 0, '1 bottle (330ml)', 'Fermented', ['amstel'], 0, 0, 10],
  ['xalc20', 'Amstel Beer (650ml Bottle)', 'Drinks', 268, 2.5, 19.5, 0, '1 bottle (650ml)', 'Fermented', ['grand amstel'], 0, 0, 20],
  ['xalc21', 'Harp Lager (330ml Bottle)', 'Drinks', 145, 1.4, 11.2, 0, '1 bottle (330ml)', 'Fermented', ['harp', 'harp beer'], 0, 0, 12],
  ['xalc22', 'Harp Lager (650ml Bottle)', 'Drinks', 286, 2.8, 22, 0, '1 bottle (650ml)', 'Fermented', ['grand harp'], 0, 0, 24],
  ['xalc23', 'Booster Cider (650ml Bottle)', 'Drinks', 358, 0.4, 52, 0, '1 bottle (650ml)', 'Fermented', ['grand booster cider', 'booster 650'], 44, 0, 20],
  ['xalc24', 'Booster Cola (330ml Bottle/Can)', 'Drinks', 195, 0, 31, 0, '1 bottle (330ml)', 'Mixed', ['booster cola'], 29, 0, 18],
  ['xalc25', 'Booster Cola (650ml Bottle)', 'Drinks', 384, 0, 61, 0, '1 bottle (650ml)', 'Mixed', ['grand booster cola'], 57, 0, 36],
  ['xalc26', 'Booster Whisky Cola (330ml Bottle)', 'Drinks', 210, 0, 32, 0, '1 bottle (330ml)', 'Mixed', ['booster whisky cola'], 30, 0, 18],
  ['xalc27', 'Orijin Bitters (330ml Bottle)', 'Drinks', 192, 0, 24, 0, '1 bottle (330ml)', 'Fermented', ['orijin', 'origin bitters'], 21, 0, 12],
  ['xalc28', 'Orijin Bitters (650ml Bottle)', 'Drinks', 378, 0, 47, 0, '1 bottle (650ml)', 'Fermented', ['grand orijin'], 41, 0, 24],
  ['xalc29', 'Panaché / Shandy Beer (330ml Bottle)', 'Drinks', 112, 0.6, 17, 0, '1 bottle (330ml)', 'Mixed', ['panache', 'shandy'], 13, 0, 12],
  ['xalc30', 'Bil-Bil Traditional Sorghum Beer (500ml)', 'Drinks', 185, 3, 28, 0, '1 calabash/bottle (500ml)', 'Fermented', ['bil bil', 'bilbil', 'biere de mil'], 8, 1, 15],
  ['xalc31', 'Raphia Wine (500ml Bottle)', 'Drinks', 195, 1, 24, 0, '1 bottle (500ml)', 'Fermented', ['vin de raphia', 'raphia palm wine'], 14, 0, 10],
  ['xalc32', 'Smirnoff Ice (650ml Bottle)', 'Drinks', 370, 0, 56, 0, '1 bottle (650ml)', 'Mixed', ['grand smirnoff ice'], 52, 0, 24],

  // =========================================================================
  // TRADITIONAL DISHES — 45+ unique Cameroonian specialties
  // =========================================================================
  ['xtr1', 'Kondre with Goat Meat', 'Traditional Dishes', 620, 32, 58, 28, '1 bowl (420g)', 'Stewed', ['kondre chevre', 'plantain goat stew'], 10, 6, 620],
  ['xtr2', 'Kondre with Beef', 'Traditional Dishes', 610, 30, 59, 27, '1 bowl (420g)', 'Stewed', ['kondre boeuf'], 10, 6, 610],
  ['xtr3', 'Mbongo Tchobi with Catfish', 'Traditional Dishes', 460, 28, 14, 32, '1 bowl (350g)', 'Stewed', ['mbongo silure', 'black soup catfish'], 2, 4, 680],
  ['xtr4', 'Mbongo Tchobi with Pork', 'Traditional Dishes', 540, 25, 12, 43, '1 bowl (350g)', 'Stewed', ['mbongo porc'], 2, 3, 690],
  ['xtr5', 'Mbongo Tchobi with Chicken', 'Traditional Dishes', 475, 29, 13, 33, '1 bowl (350g)', 'Stewed', ['mbongo poulet'], 2, 3, 670],
  ['xtr6', 'Okok Sucré (Sweetened)', 'Traditional Dishes', 520, 10, 36, 39, '1 bowl (300g)', 'Stewed', ['okok sucre', 'sweet okok'], 18, 8, 260],
  ['xtr7', 'Okok Salé (Savory)', 'Traditional Dishes', 440, 11, 20, 36, '1 bowl (300g)', 'Stewed', ['okok sale', 'savory okok'], 4, 8, 480],
  ['xtr8', 'Kwacoco Bible', 'Traditional Dishes', 485, 15, 48, 25, '1 wrap (350g)', 'Steamed', ['kwacoco', 'cocoyam wrap'], 3, 6, 520],
  ['xtr9', 'Ndomba de Poisson (Catfish Parcel)', 'Traditional Dishes', 430, 30, 14, 28, '1 leaf parcel (320g)', 'Steamed', ['ndomba poisson', 'ndomba silure'], 2, 3, 590],
  ['xtr10', 'Ndomba de Porc', 'Traditional Dishes', 560, 26, 12, 45, '1 leaf parcel (320g)', 'Steamed', ['ndomba porc', 'pork leaf parcel'], 2, 2, 620],
  ['xtr11', 'Ndomba de Poulet', 'Traditional Dishes', 445, 31, 12, 30, '1 leaf parcel (320g)', 'Steamed', ['ndomba poulet'], 2, 2, 580],
  ['xtr12', 'Metet (Egusi & Leaf Parcel)', 'Traditional Dishes', 470, 18, 16, 38, '1 wrap (280g)', 'Steamed', ['metet', 'pistache feuilles'], 2, 5, 490],
  ['xtr13', 'Pilé de Pommes de Terre (Beans & Potato Mash)', 'Traditional Dishes', 490, 14, 62, 21, '1 plate (400g)', 'Mashed', ['pile de pommes', 'pile haricot'], 3, 10, 480],
  ['xtr14', 'Pilé de Plantains (Ripe/Unripe Mash)', 'Traditional Dishes', 530, 11, 74, 22, '1 plate (400g)', 'Mashed', ['pile plantain'], 10, 8, 460],
  ['xtr15', 'Ndolé with Prawns (Crevettes)', 'Traditional Dishes', 515, 29, 16, 38, '1 bowl (350g)', 'Stewed', ['ndole crevettes', 'prawn ndole'], 3, 6, 720],
  ['xtr16', 'Ndolé with Smoked Fish', 'Traditional Dishes', 495, 28, 16, 36, '1 bowl (350g)', 'Stewed', ['ndole poisson fume'], 3, 6, 760],
  ['xtr17', 'Eru with Beef & Cow Skin', 'Traditional Dishes', 530, 27, 10, 42, '1 bowl (320g)', 'Stewed', ['eru kanda', 'eru beef'], 1, 7, 680],
  ['xtr18', 'Ekwang with Smoked Fish & Crayfish', 'Traditional Dishes', 560, 22, 49, 31, '1 bowl (400g)', 'Steamed', ['ekwang fish'], 2, 7, 740],
  ['xtr19', 'Koki Beans with Boiled Plantain', 'Traditional Dishes', 590, 18, 76, 24, '1 plate (420g)', 'Steamed', ['koki plantain'], 12, 11, 510],
  ['xtr20', 'Koki Beans with Boiled Cassava', 'Traditional Dishes', 565, 16, 75, 23, '1 plate (420g)', 'Steamed', ['koki manioc'], 3, 10, 490],
  ['xtr21', 'Poulet Yassa (Cameroon Style)', 'Traditional Dishes', 495, 34, 19, 31, '1 plate (380g)', 'Braised', ['poulet yassa', 'chicken yassa'], 5, 2, 650],
  ['xtr22', 'Poulet Braisé au Poivre de Penja', 'Traditional Dishes', 460, 36, 6, 32, '1 half chicken (300g)', 'Grilled', ['poulet braise', 'penja pepper chicken'], 1, 1, 610],
  ['xtr23', 'Porc Braisé (Seasoned Grilled Pork)', 'Traditional Dishes', 575, 31, 4, 48, '1 portion (260g)', 'Grilled', ['porc braise', 'braised pork'], 1, 0.5, 680],
  ['xtr24', 'Chèvre Braisée (Grilled Goat)', 'Traditional Dishes', 435, 35, 4, 31, '1 portion (260g)', 'Grilled', ['chevre braisee', 'grilled goat'], 1, 0.5, 620],
  ['xtr25', 'Poisson Braisé (Mackerel)', 'Traditional Dishes', 420, 32, 4, 30, '1 whole fish (300g)', 'Grilled', ['maquereau braise', 'grilled mackerel'], 1, 1, 580],
  ['xtr26', 'Poisson Braisé (Tilapia / Carpe)', 'Traditional Dishes', 370, 36, 4, 23, '1 whole fish (320g)', 'Grilled', ['tilapia braise', 'carpe braisee'], 1, 1, 560],
  ['xtr27', 'Bar Braisé (Sea Bass)', 'Traditional Dishes', 355, 38, 3, 21, '1 whole fish (320g)', 'Grilled', ['bar braise', 'grilled sea bass'], 1, 1, 540],
  ['xtr28', 'Bouillon de Pieds de Boeuf', 'Traditional Dishes', 470, 32, 8, 35, '1 bowl (400g)', 'Boiled', ['bouillon pieds de boeuf', 'cow foot soup'], 2, 1, 780],
  ['xtr29', 'Bouillon de Queue de Boeuf', 'Traditional Dishes', 520, 30, 10, 40, '1 bowl (400g)', 'Boiled', ['bouillon queue de boeuf', 'oxtail soup'], 2, 1, 790],
  ['xtr30', 'Bouillon de Poulet du Village', 'Traditional Dishes', 395, 34, 8, 25, '1 bowl (380g)', 'Boiled', ['bouillon poulet village', 'village chicken soup'], 1, 1.5, 660],
  ['xtr31', 'Bouillon de Silure (Catfish Broth)', 'Traditional Dishes', 360, 29, 10, 22, '1 bowl (380g)', 'Boiled', ['bouillon silure', 'fresh catfish broth'], 2, 2, 640],
  ['xtr32', 'Njama Njama & Fufu Corn', 'Traditional Dishes', 435, 11, 58, 18, '1 plate (420g)', 'Sautéed', ['njama njama fufu corn', 'huckleberry and fufu'], 2, 9, 460],
  ['xtr33', 'Folon Sauté (Amaranth Greens)', 'Traditional Dishes', 220, 7, 14, 15, '1 plate (220g)', 'Sautéed', ['folon', 'folong', 'amaranth'], 2, 6, 410],
  ['xtr34', 'Zom Sauté (Nightshade Greens)', 'Traditional Dishes', 235, 7.5, 13, 17, '1 plate (220g)', 'Sautéed', ['zom saute', 'legume zom'], 2, 6, 420],
  ['xtr35', 'Kelen-Kelen Sauté (Jute Leaves)', 'Traditional Dishes', 210, 6, 12, 15, '1 bowl (220g)', 'Stewed', ['kelen kelen', 'keleng'], 1, 5, 440],
  ['xtr36', 'Ragoût de Boeuf aux Pommes', 'Traditional Dishes', 515, 29, 42, 26, '1 plate (400g)', 'Stewed', ['ragout boeuf', 'beef potato stew'], 4, 4, 650],
  ['xtr37', 'Ragoût d’Ignames (Yam Stew)', 'Traditional Dishes', 445, 14, 58, 18, '1 plate (380g)', 'Stewed', ['ragout igname'], 3, 6, 520],
  ['xtr38', 'Taro & Sauce Noire (Black Soup)', 'Traditional Dishes', 540, 14, 72, 22, '1 plate (420g)', 'Boiled', ['taro sauce noire', 'achu black soup'], 2, 6, 610],
  ['xtr39', 'Nkui & Couscous Maïs', 'Traditional Dishes', 490, 10, 76, 16, '1 plate (440g)', 'Boiled', ['nkui couscous mais'], 2, 7, 520],
  ['xtr40', 'Haricot Rouge Sautés (Red Beans Stew)', 'Traditional Dishes', 355, 16, 46, 12, '1 bowl (300g)', 'Stewed', ['haricot rouge', 'red bean stew'], 3, 11, 470],
  ['xtr41', 'Haricot Blanc & Plantains Mûrs', 'Traditional Dishes', 525, 15, 78, 17, '1 plate (400g)', 'Stewed', ['haricot blanc plantain'], 14, 12, 480],
  ['xtr42', 'Achu with Beef & Cow Skin', 'Traditional Dishes', 680, 26, 70, 34, '1 plate (450g)', 'Pounded', ['achu kanda', 'achu beef'], 2, 5, 690],
  ['xtr43', 'Bongo Fish with Boiled Cassava', 'Traditional Dishes', 560, 26, 62, 23, '1 plate (430g)', 'Stewed', ['mbongo manioc'], 3, 6, 650],
  ['xtr44', 'Corn Chaff with Smoked Fish', 'Traditional Dishes', 495, 22, 62, 18, '1 plate (380g)', 'Boiled', ['corn chaff fish', 'corn chaff poisson fume'], 4, 9, 580],
  ['xtr45', 'Tripes Sautéées (Muleba Stew)', 'Traditional Dishes', 395, 27, 10, 28, '1 plate (280g)', 'Sautéed', ['tripes sautees', 'muleba sauce tomate'], 3, 2, 690],

  // =========================================================================
  // SOUPS & SAUCES — 35+ unique entries
  // =========================================================================
  ['xsp1', 'Sauce Arachide au Poulet', 'Soups', 455, 26, 16, 33, '1 bowl (320g)', 'Stewed', ['groundnut chicken stew', 'mafeg chicken'], 4, 4, 590],
  ['xsp2', 'Sauce Arachide au Boeuf', 'Soups', 475, 25, 16, 35, '1 bowl (320g)', 'Stewed', ['beef peanut soup'], 4, 4, 610],
  ['xsp3', 'Sauce Arachide au Poisson Fumé', 'Soups', 435, 24, 16, 31, '1 bowl (320g)', 'Stewed', ['smoked fish peanut soup'], 3, 4, 650],
  ['xsp4', 'Sauce Gombo au Poisson Fumé', 'Soups', 280, 21, 14, 16, '1 bowl (300g)', 'Stewed', ['okra smoked fish soup'], 3, 5, 620],
  ['xsp5', 'Sauce Gombo aux Crevettes', 'Soups', 265, 22, 13, 14, '1 bowl (300g)', 'Stewed', ['okra prawn soup'], 3, 5, 630],
  ['xsp6', 'Sauce Gombo au Boeuf', 'Soups', 320, 22, 13, 20, '1 bowl (300g)', 'Stewed', ['okra beef soup'], 3, 4, 610],
  ['xsp7', 'Sauce Graine (Palm Nut Soup)', 'Soups', 460, 14, 16, 39, '1 bowl (300g)', 'Stewed', ['sauce graine', 'palm fruit soup'], 3, 5, 580],
  ['xsp8', 'Sauce Feuille (Cassava Leaf Sauce)', 'Soups', 360, 13, 18, 27, '1 bowl (300g)', 'Stewed', ['sauce feuille manioc', 'kwem'], 3, 7, 560],
  ['xsp9', 'Sauce Aubergine (Garden Egg Stew)', 'Soups', 265, 10, 16, 19, '1 bowl (280g)', 'Stewed', ['sauce aubergine', 'ndjah'], 5, 6, 480],
  ['xsp10', 'Sauce Pistache aux Épinards', 'Soups', 420, 18, 13, 34, '1 bowl (300g)', 'Stewed', ['egusi spinach', 'pistache epinards'], 2, 5, 560],
  ['xsp11', 'Sauce Claire (Light Pepper Broth)', 'Soups', 195, 18, 8, 10, '1 bowl (320g)', 'Boiled', ['sauce claire'], 3, 2, 590],
  ['xsp12', 'Goat Meat Pepper Soup', 'Soups', 310, 29, 6, 19, '1 bowl (350g)', 'Boiled', ['pepper soup chevre'], 1, 1, 710],
  ['xsp13', 'Cow Foot Pepper Soup', 'Soups', 365, 28, 7, 25, '1 bowl (350g)', 'Boiled', ['pepper soup pied boeuf'], 1, 1, 720],
  ['xsp14', 'Chicken Pepper Soup', 'Soups', 285, 30, 6, 16, '1 bowl (350g)', 'Boiled', ['pepper soup poulet'], 1, 1, 680],
  ['xsp15', 'Fresh Fish Pepper Soup', 'Soups', 265, 28, 7, 14, '1 bowl (350g)', 'Boiled', ['pepper soup poisson'], 1, 1, 660],
  ['xsp16', 'Catfish Pepper Soup (Point-and-Kill)', 'Soups', 290, 27, 6, 18, '1 bowl (360g)', 'Boiled', ['point and kill', 'silure pepper soup'], 1, 1, 690],
  ['xsp17', 'Mafé Vegetable Peanut Stew', 'Soups', 320, 10, 26, 20, '1 bowl (300g)', 'Stewed', ['mafe legume', 'peanut veg stew'], 5, 6, 460],
  ['xsp18', 'Sauce Tomate au Maquereau', 'Soups', 315, 22, 12, 20, '1 bowl (280g)', 'Stewed', ['sauce tomate poisson', 'mackerel stew'], 5, 2, 590],
  ['xsp19', 'Sauce Tomate au Poulet', 'Soups', 340, 26, 11, 22, '1 bowl (280g)', 'Stewed', ['chicken tomato stew'], 5, 2, 580],
  ['xsp20', 'Sauce Tomate aux Sardines', 'Soups', 295, 19, 10, 20, '1 bowl (220g)', 'Stewed', ['sauce sardines'], 4, 2, 620],
  ['xsp21', 'Sauce Tomate aux Oeufs', 'Soups', 270, 13, 12, 19, '1 bowl (240g)', 'Stewed', ['egg tomato stew'], 5, 2, 490],
  ['xsp22', 'Sauce Jaune (Portion Only)', 'Soups', 310, 8, 8, 28, '1 ladle/bowl (180g)', 'Whipped', ['yellow soup portion'], 1, 1, 490],
  ['xsp23', 'Sauce Ndolé (Vegetarian, No Meat)', 'Soups', 340, 11, 18, 26, '1 bowl (260g)', 'Stewed', ['ndole sans viande', 'vegetarian ndole'], 3, 7, 460],
  ['xsp24', 'Sauce Eru (Light Oil, Small Bowl)', 'Soups', 290, 10, 10, 24, '1 bowl (240g)', 'Stewed', ['light eru'], 1, 7, 470],
  ['xsp25', 'Black Eyed Pea Soup', 'Soups', 245, 12, 34, 7, '1 bowl (300g)', 'Boiled', ['soupe niebe'], 4, 9, 430],
  ['xsp26', 'Lentil Vegetable Soup', 'Soups', 230, 13, 33, 5, '1 bowl (300g)', 'Boiled', ['soupe lentilles'], 4, 10, 420],
  ['xsp27', 'Cabbage & Carrot Stew', 'Soups', 175, 4, 16, 11, '1 bowl (250g)', 'Stewed', ['chou saute carotte'], 6, 5, 390],
  ['xsp28', 'Green Bean & Tomato Stew', 'Soups', 165, 4, 14, 10, '1 bowl (240g)', 'Stewed', ['haricot vert sauce tomate'], 5, 5, 380],
  ['xsp29', 'Spinach Tomato Sauce', 'Soups', 180, 6, 10, 13, '1 bowl (230g)', 'Stewed', ['epinards sauce tomate'], 4, 5, 400],
  ['xsp30', 'Basil & Ginger Chicken Broth', 'Soups', 195, 22, 6, 9, '1 bowl (300g)', 'Boiled', ['bouillon gingembre basilic'], 1, 1, 520],
  ['xsp31', 'Mushroom Onion Sauce', 'Soups', 160, 4, 12, 11, '1 bowl (200g)', 'Sautéed', ['sauce champignon'], 3, 2, 410],
  ['xsp32', 'Fresh Tomato & Onion Relish (Rougail)', 'Soups', 95, 1.5, 10, 5.5, '1 small bowl (120g)', 'Sautéed', ['rougail tomate', 'salsa'], 5, 2, 260],
  ['xsp33', 'Soya Peanut Dipping Sauce', 'Soups', 190, 8, 10, 14, '3 tbsp (60g)', 'Mixed', ['sauce arachide soya', 'yaji oil'], 3, 2, 340],
  ['xsp34', 'Pâte d’Arachide Sauce (Light)', 'Soups', 250, 9, 14, 18, '1 small bowl (180g)', 'Stewed', ['light peanut sauce'], 3, 3, 380],
  ['xsp35', 'Bouillon de Légumes (Clear Veg Broth)', 'Soups', 80, 2.5, 12, 2.5, '1 bowl (300ml)', 'Boiled', ['bouillon legumes'], 4, 3, 410],

  // =========================================================================
  // STARCHES — 35+ unique entries
  // =========================================================================
  ['xst1', 'Couscous Maïs (Yellow Corn Fufu)', 'Starches', 265, 5.5, 56, 1.8, '1 ball (260g)', 'Steamed', ['couscous mais jaune', 'yellow fufu'], 1, 4, 15],
  ['xst2', 'Couscous Manioc (Cassava Fufu)', 'Starches', 290, 2, 69, 0.5, '1 ball (260g)', 'Boiled', ['couscous manioc', 'fufu manioc'], 2, 3, 18],
  ['xst3', 'Couscous Mil / Millet Fufu', 'Starches', 255, 6.5, 52, 2, '1 ball (250g)', 'Boiled', ['couscous mil', 'millet fufu'], 1, 5, 12],
  ['xst4', 'Couscous Riz (Rice Fufu)', 'Starches', 270, 5, 60, 0.8, '1 ball (250g)', 'Boiled', ['fufu riz'], 0.5, 1, 10],
  ['xst5', 'Baton de Manioc (Standard Wrap)', 'Starches', 310, 2, 74, 0.5, '1 wrap (250g)', 'Steamed', ['baton de manioc', 'cassava stick'], 2, 4, 12],
  ['xst6', 'Kum-Kum (Sun-Dried Cassava Fufu)', 'Starches', 295, 2, 71, 0.5, '1 ball (260g)', 'Boiled', ['kum kum', 'nkum nkum'], 1.5, 3.5, 14],
  ['xst7', 'Attiéké (Fermented Cassava Couscous)', 'Starches', 300, 2.5, 66, 2.5, '1 plate (220g)', 'Steamed', ['attieke', 'cassava couscous'], 2, 4, 18],
  ['xst8', 'Boiled Cocoyam (Taro Roots)', 'Starches', 240, 3.5, 55, 0.4, '1 bowl (220g)', 'Boiled', ['taro bouilli', 'boiled taro'], 1, 5, 22],
  ['xst9', 'Fried Cocoyam Chips / Slices', 'Starches', 360, 3, 48, 17, '1 bowl (180g)', 'Fried', ['macabo frit', 'fried macabo'], 1, 4, 190],
  ['xst10', 'Roasted Cocoyam (Macabo Braisé)', 'Starches', 275, 3.5, 62, 0.6, '1 piece (220g)', 'Roasted', ['macabo braise'], 1, 5, 18],
  ['xst11', 'Boiled White Yam (Igname Blanche)', 'Starches', 250, 3.2, 58, 0.4, '2 slices (220g)', 'Boiled', ['igname bouillie blanche'], 1, 5, 18],
  ['xst12', 'Boiled Yellow Yam (Igname Jaune)', 'Starches', 260, 3.4, 60, 0.5, '2 slices (220g)', 'Boiled', ['igname jaune'], 1.5, 5, 20],
  ['xst13', 'Baked Sweet Potato', 'Starches', 205, 3.5, 47, 0.3, '1 medium (220g)', 'Baked', ['patate douce rotie'], 10, 6, 70],
  ['xst14', 'Fried Sweet Potato Fries', 'Starches', 355, 3, 45, 18, '1 bowl (180g)', 'Fried', ['frites patate douce'], 8, 5, 220],
  ['xst15', 'Roasted Sweet Potato (Patate Braisée)', 'Starches', 215, 3.5, 50, 0.3, '1 medium (220g)', 'Roasted', ['patate douce braisee'], 10, 6, 65],
  ['xst16', 'Brown Rice (Cooked)', 'Starches', 245, 5.5, 51, 2, '1 bowl (220g)', 'Boiled', ['riz complet', 'riz brun'], 0.5, 3.5, 10],
  ['xst17', 'Parboiled Rice (Cooked)', 'Starches', 255, 5.2, 56, 0.6, '1 bowl (220g)', 'Boiled', ['riz etuve'], 0.3, 1.5, 8],
  ['xst18', 'Coconut Rice (Riz au Coco)', 'Starches', 360, 5, 54, 14, '1 bowl (240g)', 'Boiled', ['riz coco', 'coconut rice'], 3, 2.5, 180],
  ['xst19', 'Vegetable Rice (Riz aux Légumes)', 'Starches', 305, 6, 52, 8, '1 bowl (240g)', 'Sautéed', ['riz aux legumes'], 3, 4, 340],
  ['xst20', 'Spaghetti (Plain Boiled)', 'Starches', 280, 10, 55, 1.6, '1 bowl (200g)', 'Boiled', ['spaghetti nature', 'pates nature'], 1, 2.5, 12],
  ['xst21', 'Macaroni (Plain Boiled)', 'Starches', 275, 9.5, 54, 1.5, '1 bowl (200g)', 'Boiled', ['macaroni nature'], 1, 2.2, 10],
  ['xst22', 'Wheat Couscous (Cooked)', 'Starches', 235, 8, 48, 0.5, '1 bowl (200g)', 'Steamed', ['semoule', 'couscous ble'], 0.3, 2.5, 12],
  ['xst23', 'Toasted Cassava / Tapioca Porridge Base', 'Starches', 260, 1.5, 63, 0.4, '1 bowl (200g)', 'Boiled', ['tapioca', 'perles manioc'], 1, 2, 15],
  ['xst24', 'Ripe Plantain (Grilled / Braisé)', 'Starches', 245, 2.2, 62, 0.7, '1 whole (200g)', 'Grilled', ['plantain mur braise', 'dodo braise'], 24, 4, 10],
  ['xst25', 'Unripe Plantain (Boiled)', 'Starches', 230, 2.4, 57, 0.6, '1 whole (200g)', 'Boiled', ['plantain vert bouilli'], 4, 5, 12],
  ['xst26', 'Unripe Plantain (Fried Chips / Slices)', 'Starches', 355, 2.2, 51, 16, '1 plate (180g)', 'Fried', ['plantain vert frit'], 3, 4, 180],
  ['xst27', 'Dodo / Ripe Fried Plantains (Large Plate)', 'Starches', 465, 2.6, 68, 22, '1 large plate (240g)', 'Fried', ['grand dodo', 'alloco large'], 26, 4.5, 210],
  ['xst28', 'Boiled Corn / Maize Cob', 'Starches', 175, 5, 36, 2, '1 large cob (160g)', 'Boiled', ['mais bouilli', 'boiled maize'], 5, 4, 15],
  ['xst29', 'Tô (Northern Millet/Sorghum Paste)', 'Starches', 265, 6, 56, 1.6, '1 bowl (260g)', 'Boiled', ['to mil', 'sorghum paste'], 1, 5, 18],
  ['xst30', 'Mashed Irish Potatoes (With Butter)', 'Starches', 295, 5, 42, 12, '1 bowl (240g)', 'Mashed', ['puree de pomme', 'mashed potato'], 2, 3.5, 340],
  ['xst31', 'Whole-Wheat Bread (2 Slices)', 'Starches', 165, 7, 29, 2.5, '2 slices (70g)', 'Baked', ['pain complet'], 3, 4.5, 260],
  ['xst32', 'White Sandwich Bread (2 Slices)', 'Starches', 160, 5.5, 30, 2, '2 slices (60g)', 'Baked', ['pain de mie'], 3, 1.5, 280],
  ['xst33', 'Semolina Eba (Garri Swallow, Large)', 'Starches', 410, 2.5, 96, 0.8, '1 large ball (320g)', 'Steamed', ['eba', 'large garri'], 2, 3.5, 25],
  ['xst34', 'Banku (Fermented Corn & Cassava)', 'Starches', 285, 5, 62, 1.2, '1 ball (260g)', 'Boiled', ['banku'], 1, 4, 20],
  ['xst35', 'Boiled Breadfruit (Arbre à Pain)', 'Starches', 225, 2.4, 54, 0.5, '1 bowl (220g)', 'Boiled', ['fruit a pain bouilli'], 12, 8, 12],

  // =========================================================================
  // STREET FOODS — 40+ unique Cameroonian street favorites
  // =========================================================================
  ['xsf1', 'Beef Soya Stick (1 Skewer)', 'Street Foods', 155, 18, 2, 8.5, '1 skewer (75g)', 'Grilled', ['brochette boeuf', 'beef stick'], 0.5, 0.5, 290],
  ['xsf2', 'Chicken Soya Stick (1 Skewer)', 'Street Foods', 135, 17, 2, 6.5, '1 skewer (75g)', 'Grilled', ['brochette poulet', 'chicken stick'], 0.5, 0.5, 260],
  ['xsf3', 'Gizzard Soya (1 Skewer)', 'Street Foods', 145, 19, 2, 7, '1 skewer (80g)', 'Grilled', ['brochette gesier', 'gizzard stick'], 0.5, 0, 280],
  ['xsf4', 'Beef Kidney / Liver Soya (1 Skewer)', 'Street Foods', 138, 18, 3, 6, '1 skewer (75g)', 'Grilled', ['brochette foie', 'liver soya'], 0.5, 0, 270],
  ['xsf5', 'Pork Soya Stick (1 Skewer)', 'Street Foods', 185, 15, 2, 13, '1 skewer (75g)', 'Grilled', ['brochette porc'], 0.5, 0, 310],
  ['xsf6', 'Alloco (Fried Plantain Street Pack)', 'Street Foods', 360, 2, 54, 16, '1 pack (190g)', 'Fried', ['alloco', 'street plantain'], 20, 3.5, 180],
  ['xsf7', 'Beignet Haricot Bouillie (Full Street Set)', 'Street Foods', 590, 15, 86, 20, '1 set (450g)', 'Fried', ['bhb', 'beignets haricot bouillie'], 18, 9, 520],
  ['xsf8', 'Beignet Maïs (Corn Fritter, 3 pcs)', 'Street Foods', 265, 5, 34, 12, '3 pieces (120g)', 'Fried', ['beignet mais', 'corn puff'], 6, 3, 240],
  ['xsf9', 'Beignet Banane (Banana Fritter, 3 pcs)', 'Street Foods', 285, 4, 39, 13, '3 pieces (130g)', 'Fried', ['beignet banane', 'banana fritter'], 16, 2.5, 180],
  ['xsf10', 'Beignet Soufflé / Gateau (2 pcs)', 'Street Foods', 240, 4, 32, 11, '2 pieces (100g)', 'Fried', ['beignet souffle'], 10, 1, 190],
  ['xsf11', 'Nems / Spring Rolls (2 pcs)', 'Street Foods', 270, 9, 28, 13.5, '2 rolls (130g)', 'Fried', ['nem', 'spring roll'], 3, 2, 420],
  ['xsf12', 'Samboussa / Samosa Beef (2 pcs)', 'Street Foods', 290, 11, 27, 15.5, '2 pieces (120g)', 'Fried', ['samosa', 'samboussa boeuf'], 2, 2, 440],
  ['xsf13', 'Samboussa Vegetable (2 pcs)', 'Street Foods', 245, 5, 29, 12, '2 pieces (120g)', 'Fried', ['samosa legume'], 3, 3, 360],
  ['xsf14', 'Croquette / Mini Buns (Small Pack)', 'Street Foods', 310, 6, 40, 14, '1 pack (80g)', 'Fried', ['croquettes', 'buns'], 9, 1.5, 260],
  ['xsf15', 'Fried Doughnuts (2 pcs)', 'Street Foods', 320, 5, 42, 15, '2 pieces (110g)', 'Fried', ['beignet sucre', 'doughnut'], 18, 1.2, 260],
  ['xsf16', 'Roasted Plantain (Single Finger)', 'Street Foods', 215, 1.8, 54, 0.5, '1 finger (170g)', 'Roasted', ['plantain braise seul'], 18, 3.5, 10],
  ['xsf17', 'Roasted African Plum / Safou (3 pcs)', 'Street Foods', 195, 3, 7, 18, '3 plums (105g)', 'Roasted', ['prune braisee', 'safou braise'], 2, 4, 25],
  ['xsf18', 'Roasted Yam Slices (Street Pack)', 'Street Foods', 265, 3, 60, 1, '2 slices (200g)', 'Roasted', ['igname braisee'], 1, 5, 80],
  ['xsf19', 'Grilled Corn with Pear/Safou', 'Street Foods', 310, 7, 39, 15, '1 cob + 2 plums (230g)', 'Roasted', ['mais prune', 'corn and plum'], 6, 7, 65],
  ['xsf20', 'Chicken Shawarma (With Fries Inside)', 'Street Foods', 640, 26, 62, 32, '1 large wrap (360g)', 'Grilled', ['shawarma frites', 'shawarma poulet'], 5, 3.5, 920],
  ['xsf21', 'Beef Shawarma Wrap', 'Street Foods', 580, 24, 52, 31, '1 wrap (320g)', 'Grilled', ['shawarma boeuf'], 4, 3, 860],
  ['xsf22', 'Grilled Sausage & Bread (Hot Dog)', 'Street Foods', 410, 14, 42, 20, '1 sandwich (190g)', 'Grilled', ['hot dog cameroun', 'saucisse pain'], 5, 2, 780],
  ['xsf23', 'Street Chicken & Chips (Poulet Frites)', 'Street Foods', 690, 32, 56, 37, '1 plate (380g)', 'Fried', ['poulet frites', 'chicken chips'], 2, 4, 760],
  ['xsf24', 'Poisson Braisé & Baton de Manioc', 'Street Foods', 650, 31, 64, 30, '1 plate (480g)', 'Grilled', ['poisson baton', 'grilled fish cassava stick'], 2, 5, 640],
  ['xsf25', 'Porc Braisé & Plantain Frit', 'Street Foods', 760, 32, 48, 49, '1 plate (420g)', 'Grilled', ['porc plantain frit'], 14, 4, 790],
  ['xsf26', 'Grilled Fish & Fried Yam', 'Street Foods', 625, 30, 50, 33, '1 plate (420g)', 'Grilled', ['poisson igname frite'], 2, 5, 650],
  ['xsf27', 'Street Omelette Baguette (Avocado)', 'Street Foods', 515, 16, 48, 28, '1 half baguette (250g)', 'Fried', ['pain omelette avocat'], 3, 5, 640],
  ['xsf28', 'Street Omelette Baguette (Sardine)', 'Street Foods', 535, 24, 46, 28, '1 half baguette (250g)', 'Fried', ['pain omelette sardine'], 3, 2, 790],
  ['xsf29', 'Roasted Beef Ribs (Côtes de Boeuf Braisées)', 'Street Foods', 480, 31, 3, 38, '1 portion (250g)', 'Grilled', ['cotes de boeuf'], 1, 0, 620],
  ['xsf30', 'Grilled Chicken Wings (4 pcs)', 'Street Foods', 380, 28, 3, 28, '4 wings (200g)', 'Grilled', ['ailes de poulet braisees'], 1, 0, 590],
  ['xsf31', 'Fried Chicken Drumstick (1 pc)', 'Street Foods', 265, 21, 8, 17, '1 piece (130g)', 'Fried', ['cuisse poulet frit'], 0.5, 0.5, 440],
  ['xsf32', 'Street Fried Fish (Mackerel Half)', 'Street Foods', 290, 23, 4, 20, '1 piece (140g)', 'Fried', ['poisson frit'], 0.5, 0, 460],
  ['xsf33', 'Suya Spicy Beef Bag (Small)', 'Street Foods', 295, 26, 6, 18, '1 wrap (140g)', 'Grilled', ['soya sachet', 'beef suya small'], 1, 1, 560],
  ['xsf34', 'Puff Puff (Single Piece)', 'Street Foods', 78, 1.4, 11, 3.2, '1 ball (32g)', 'Fried', ['beignet farine', 'single puff puff'], 3.5, 0.4, 65],
  ['xsf35', 'Akara (Single Piece)', 'Street Foods', 72, 2.8, 7.5, 3.4, '1 ball (30g)', 'Fried', ['beignet haricot seul', 'single akara'], 0.8, 1.4, 95],
  ['xsf36', 'Chou-Frites (Fried Plantain & Coleslaw)', 'Street Foods', 410, 4, 52, 21, '1 plate (260g)', 'Fried', ['plantain salade chou'], 16, 5, 320],
  ['xsf37', 'Street Pasta / Spaghetti (Small Cup)', 'Street Foods', 310, 9, 46, 10, '1 cup (220g)', 'Sautéed', ['spaghetti rue'], 4, 2.5, 480],
  ['xsf38', 'Meat Turnover / Chausson', 'Street Foods', 315, 11, 32, 16, '1 pastry (120g)', 'Baked', ['chausson viande'], 3, 1.5, 440],
  ['xsf39', 'Sausage Roll (1 pc)', 'Street Foods', 330, 10, 30, 19, '1 roll (120g)', 'Baked', ['friand saucisse'], 3, 1.2, 510],
  ['xsf40', 'Biscuit Salé / Plantain Crackers (Street)', 'Street Foods', 195, 3, 27, 8.5, '1 pack (45g)', 'Baked', ['crackers'], 2, 1.5, 290],

  // =========================================================================
  // BREAKFAST FOODS — 35+ unique entries
  // =========================================================================
  ['xbf1', 'Corn Pap with Condensed Milk', 'Breakfast Foods', 260, 5, 44, 7, '1 bowl (320ml)', 'Boiled', ['bouillie mais lait concentre'], 22, 2, 95],
  ['xbf2', 'Millet Pap (Bouillie de Mil)', 'Breakfast Foods', 195, 5, 39, 2, '1 bowl (320ml)', 'Boiled', ['bouillie mil'], 10, 3.5, 45],
  ['xbf3', 'Sorghum Pap (Bouillie de Sorgho)', 'Breakfast Foods', 190, 4.8, 38, 1.8, '1 bowl (320ml)', 'Boiled', ['bouillie sorgho'], 10, 3.5, 45],
  ['xbf4', 'Tapioca Pap with Milk & Sugar', 'Breakfast Foods', 275, 4.5, 52, 5.5, '1 bowl (320ml)', 'Boiled', ['bouillie tapioca'], 21, 1.2, 85],
  ['xbf5', 'Rice Porridge (Bouillie de Riz)', 'Breakfast Foods', 235, 5, 45, 3.8, '1 bowl (320ml)', 'Boiled', ['bouillie riz'], 12, 1, 65],
  ['xbf6', 'Oatmeal with Banana & Milk', 'Breakfast Foods', 310, 10, 52, 7, '1 bowl (330g)', 'Boiled', ['flocons avoine banane'], 16, 6, 95],
  ['xbf7', 'Oatmeal with Peanut Butter', 'Breakfast Foods', 345, 11, 41, 16, '1 bowl (300g)', 'Boiled', ['avoine beurre arachide'], 6, 7, 130],
  ['xbf8', 'Croissant (Plain Butter)', 'Breakfast Foods', 270, 5.5, 30, 14, '1 croissant (65g)', 'Baked', ['croissant nature'], 6, 1.5, 240],
  ['xbf9', 'Pain au Chocolat', 'Breakfast Foods', 310, 6, 35, 16, '1 pastry (75g)', 'Baked', ['chocolatine'], 11, 2, 260],
  ['xbf10', 'Pain aux Raisins', 'Breakfast Foods', 290, 5.5, 38, 12.5, '1 pastry (80g)', 'Baked', ['escargot raisin'], 15, 1.8, 250],
  ['xbf11', 'Brioche (2 Slices)', 'Breakfast Foods', 240, 6, 34, 9, '2 slices (70g)', 'Baked', ['brioche'], 8, 1.2, 230],
  ['xbf12', 'Sweet Milk Bun (Pain Sucré)', 'Breakfast Foods', 235, 5.5, 40, 6, '1 bun (80g)', 'Baked', ['pain sucre', 'pain au lait'], 11, 1.5, 210],
  ['xbf13', 'Bread & Avocado Mash (Toast)', 'Breakfast Foods', 295, 7, 35, 14, '2 slices (160g)', 'Toasted', ['tartine avocat'], 2, 5.5, 290],
  ['xbf14', 'Bread & Peanut Butter', 'Breakfast Foods', 320, 11, 34, 16, '2 slices (100g)', 'Toasted', ['pain beurre arachide'], 4, 3.5, 310],
  ['xbf15', 'Bread & Jam (Confiture)', 'Breakfast Foods', 235, 5, 48, 2.2, '2 slices (100g)', 'Toasted', ['pain confiture'], 21, 1.8, 250],
  ['xbf16', 'Bread & Laughing Cow Cheese', 'Breakfast Foods', 275, 10, 32, 12, '1/2 baguette + 2 wedges (140g)', 'Ready-to-eat', ['pain vache qui rit', 'cheese bread'], 3, 2, 520],
  ['xbf17', 'Bread & Fried Egg', 'Breakfast Foods', 295, 11, 31, 13.5, '1/2 baguette + 1 egg (155g)', 'Fried', ['pain oeuf frit'], 2, 1.8, 410],
  ['xbf18', 'Bread & Boiled Eggs (2)', 'Breakfast Foods', 330, 17, 32, 14, '1/2 baguette + 2 eggs (210g)', 'Boiled', ['pain oeufs bouillis'], 2, 1.8, 450],
  ['xbf19', 'Scrambled Eggs (2 Eggs)', 'Breakfast Foods', 200, 13, 2, 15.5, '2 eggs (120g)', 'Sautéed', ['oeufs brouilles'], 1, 0, 290],
  ['xbf20', 'Vegetable Omelette (2 Eggs)', 'Breakfast Foods', 225, 13.5, 5, 16.5, '1 omelette (160g)', 'Fried', ['omelette legumes'], 2, 1.5, 310],
  ['xbf21', 'Cheese Omelette (2 Eggs)', 'Breakfast Foods', 275, 18, 2.5, 21.5, '1 omelette (145g)', 'Fried', ['omelette fromage'], 1, 0, 440],
  ['xbf22', 'Sardine Omelette (2 Eggs)', 'Breakfast Foods', 295, 24, 2, 21, '1 omelette (170g)', 'Fried', ['omelette sardine'], 1, 0, 520],
  ['xbf23', 'Cornflakes with Milk & Sugar', 'Breakfast Foods', 270, 7, 48, 5, '1 bowl (260g)', 'Ready-to-eat', ['corn flakes lait'], 16, 1.5, 290],
  ['xbf24', 'Granola with Plain Yogurt', 'Breakfast Foods', 310, 10, 42, 11.5, '1 bowl (220g)', 'Ready-to-eat', ['granola yaourt'], 14, 4, 140],
  ['xbf25', 'French Toast (Pain Perdu, 2 Slices)', 'Breakfast Foods', 330, 10, 42, 13.5, '2 slices (150g)', 'Fried', ['pain perdu'], 15, 1.5, 320],
  ['xbf26', 'Crepe (Plain, 2 pcs)', 'Breakfast Foods', 225, 6.5, 32, 8, '2 crepes (120g)', 'Fried', ['crepe nature'], 7, 1, 210],
  ['xbf27', 'Crepe with Chocolate Spread', 'Breakfast Foods', 345, 7.5, 45, 15, '2 crepes (150g)', 'Fried', ['crepe chocolat'], 22, 1.8, 240],
  ['xbf28', 'Yam & Fried Egg (Breakfast Plate)', 'Breakfast Foods', 405, 12, 58, 13.5, '1 plate (300g)', 'Boiled', ['igname oeuf frit'], 2, 5, 310],
  ['xbf29', 'Plantain & Boiled Egg', 'Breakfast Foods', 355, 10, 58, 10, '1 plate (280g)', 'Boiled', ['plantain oeuf bouilli'], 14, 4, 240],
  ['xbf30', 'Koki Breakfast Bowl (Half Portion)', 'Breakfast Foods', 235, 7, 26, 11.5, '1 small wrap (160g)', 'Steamed', ['petit koki'], 1, 4.5, 240],
  ['xbf31', 'Beignets Haricots (Small Morning Plate)', 'Breakfast Foods', 445, 12, 62, 16, '3 puffs + beans (280g)', 'Fried', ['petit beignet haricot'], 10, 7, 390],
  ['xbf32', 'Banana Pancakes (2 pcs)', 'Breakfast Foods', 290, 7, 45, 9, '2 pancakes (150g)', 'Pan-fried', ['pancake banane'], 14, 3, 280],
  ['xbf33', 'Fruit Salad & Plain Yogurt Bowl', 'Breakfast Foods', 205, 7, 34, 4.5, '1 bowl (260g)', 'Fresh', ['salade de fruits yaourt'], 24, 3.5, 70],
  ['xbf34', 'Tea & Butter Bread (1/2 Baguette)', 'Breakfast Foods', 355, 8, 52, 12.5, '1 mug + 1/2 baguette', 'Baked', ['the pain beurre'], 13, 2, 340],
  ['xbf35', 'Cocoa & Peanut Butter Bread', 'Breakfast Foods', 395, 13, 52, 15, '1 mug + 1/2 baguette', 'Mixed', ['cacao pain arachide'], 16, 4, 330],

  // =========================================================================
  // CAMPUS MEALS & STUDENT FAVORITES — 40+ unique combos
  // =========================================================================
  ['xcp1', 'Spaghetti & Boiled Eggs (2)', 'Frequently Eaten by Students', 445, 22, 56, 14, '1 plate (340g)', 'Boiled', ['spaghetti oeufs'], 3, 3, 390],
  ['xcp2', 'Spaghetti & Sardines', 'Frequently Eaten by Students', 485, 26, 56, 17, '1 plate (340g)', 'Sautéed', ['spaghetti sardine'], 4, 3, 620],
  ['xcp3', 'Rice & Sardine Sauce', 'Frequently Eaten by Students', 495, 24, 62, 16, '1 plate (380g)', 'Stewed', ['riz sardine'], 4, 2.5, 640],
  ['xcp4', 'Rice & Boiled Eggs (2)', 'Frequently Eaten by Students', 465, 19, 64, 14, '1 plate (380g)', 'Boiled', ['riz oeufs'], 2, 2, 360],
  ['xcp5', 'Rice & Groundnut Sauce', 'Frequently Eaten by Students', 560, 18, 66, 24, '1 plate (400g)', 'Stewed', ['riz sauce arachide'], 4, 4, 520],
  ['xcp6', 'Rice & Fried Plantain', 'Frequently Eaten by Students', 530, 7.5, 92, 14, '1 plate (380g)', 'Fried', ['riz dodo', 'riz plantain'], 18, 4, 260],
  ['xcp7', 'Rice & Cabbage Stew', 'Frequently Eaten by Students', 435, 9, 68, 13.5, '1 plate (400g)', 'Stewed', ['riz sauce chou'], 6, 5, 420],
  ['xcp8', 'Rice & Okra Soup', 'Frequently Eaten by Students', 445, 11, 67, 14, '1 plate (420g)', 'Stewed', ['riz gombo'], 4, 5, 480],
  ['xcp9', 'Beans & Boiled Rice (Half-Half)', 'Frequently Eaten by Students', 425, 15, 76, 6, '1 bowl (350g)', 'Boiled', ['riz haricot simple'], 2, 9, 280],
  ['xcp10', 'Beans & Fried Yam', 'Frequently Eaten by Students', 515, 14, 72, 19, '1 plate (380g)', 'Fried', ['haricot igname frite'], 3, 10, 440],
  ['xcp11', 'Beans & Garri (Ewa-Style)', 'Frequently Eaten by Students', 465, 13, 82, 9, '1 bowl (360g)', 'Mixed', ['haricot garri'], 3, 9, 360],
  ['xcp12', 'Instant Noodles & Sardines', 'Frequently Eaten by Students', 525, 22, 54, 24, '1 bowl (310g)', 'Boiled', ['nouilles sardine'], 3, 2.5, 1120],
  ['xcp13', 'Instant Noodles & Stir-Fried Veg', 'Frequently Eaten by Students', 405, 10, 56, 15, '1 bowl (300g)', 'Sautéed', ['nouilles legumes'], 4, 4, 960],
  ['xcp14', 'Instant Noodles & Chicken Bits', 'Frequently Eaten by Students', 495, 24, 52, 20, '1 bowl (320g)', 'Sautéed', ['nouilles poulet'], 3, 2.5, 1050],
  ['xcp15', 'Macaroni & Boiled Eggs', 'Frequently Eaten by Students', 455, 21, 56, 15, '1 plate (340g)', 'Boiled', ['macaroni oeufs'], 3, 2.8, 390],
  ['xcp16', 'Macaroni & Sardines', 'Frequently Eaten by Students', 495, 25, 56, 18, '1 plate (340g)', 'Sautéed', ['macaroni sardine'], 4, 2.8, 630],
  ['xcp17', 'Garri, Sugar & Milk (Soaked)', 'Frequently Eaten by Students', 390, 7, 74, 7, '1 bowl (380ml)', 'Mixed', ['garri lait sucre', 'soaked garri'], 26, 2.5, 95],
  ['xcp18', 'Garri, Groundnuts & Milk', 'Frequently Eaten by Students', 475, 14, 62, 19, '1 bowl (380ml)', 'Mixed', ['garri arachide lait'], 14, 5, 120],
  ['xcp19', 'Fried Potatoes & Omelette', 'Frequently Eaten by Students', 530, 16, 48, 30, '1 plate (340g)', 'Fried', ['frites omelette'], 2, 4, 520],
  ['xcp20', 'Bread & Beans (Full Baguette)', 'Frequently Eaten by Students', 580, 21, 98, 10, '1 baguette + beans (400g)', 'Stewed', ['pain haricot grand'], 5, 11, 690],
  ['xcp21', 'Campus Plate: Rice, Beans & Boiled Egg', 'Campus Meals', 525, 22, 76, 13.5, '1 plate (430g)', 'Boiled', ['riz haricot oeuf'], 2, 9, 430],
  ['xcp22', 'Campus Plate: Jollof Rice & Chicken Leg', 'Campus Meals', 620, 30, 66, 25, '1 plate (440g)', 'Stewed', ['jollof poulet'], 5, 3, 740],
  ['xcp23', 'Campus Plate: Fried Rice & Grilled Fish', 'Campus Meals', 580, 30, 62, 23, '1 plate (440g)', 'Sautéed', ['riz saute poisson'], 4, 3.5, 680],
  ['xcp24', 'Campus Plate: Ndolé & Rice', 'Campus Meals', 645, 26, 68, 30, '1 plate (460g)', 'Stewed', ['ndole riz'], 3, 6, 620],
  ['xcp25', 'Campus Plate: Eru & Garri', 'Campus Meals', 630, 24, 64, 31, '1 plate (450g)', 'Stewed', ['eru garri'], 2, 8, 640],
  ['xcp26', 'Campus Plate: Egusi Soup & Water Fufu', 'Campus Meals', 610, 23, 64, 29, '1 plate (460g)', 'Stewed', ['egusi water fufu'], 2, 6, 590],
  ['xcp27', 'Campus Plate: Okra Soup & Fufu Corn', 'Campus Meals', 495, 21, 64, 17, '1 plate (460g)', 'Stewed', ['gombo couscous mais'], 3, 7, 560],
  ['xcp28', 'Campus Plate: Tomato Stew & Boiled Yam', 'Campus Meals', 485, 16, 68, 16, '1 plate (440g)', 'Stewed', ['sauce tomate igname'], 5, 6, 540],
  ['xcp29', 'Campus Plate: Pepper Soup & Boiled Plantain', 'Campus Meals', 520, 29, 62, 17, '1 plate (460g)', 'Boiled', ['pepper soup plantain'], 9, 4.5, 660],
  ['xcp30', 'Campus Plate: Fried Plantain & Eggs', 'Campus Meals', 530, 15, 61, 25, '1 plate (340g)', 'Fried', ['plantain oeufs'], 20, 4, 380],
  ['xcp31', 'Campus Plate: Boiled Potatoes & Fish Stew', 'Campus Meals', 495, 27, 48, 21, '1 plate (420g)', 'Stewed', ['pommes sauce poisson'], 4, 4.5, 580],
  ['xcp32', 'Campus Plate: Corn Chaff & Avocado', 'Campus Meals', 560, 15, 66, 26, '1 plate (430g)', 'Boiled', ['corn chaff avocat'], 4, 12, 460],
  ['xcp33', 'Campus Plate: Beans, Plantain & Fish', 'Campus Meals', 665, 31, 80, 24, '1 plate (490g)', 'Stewed', ['haricot plantain poisson'], 14, 11, 640],
  ['xcp34', 'Campus Plate: Couscous Maïs & Njama Njama', 'Campus Meals', 445, 11, 62, 17, '1 plate (440g)', 'Sautéed', ['couscous mais njama'], 2, 9, 450],
  ['xcp35', 'Campus Plate: Bobolo & Ndolé', 'Campus Meals', 640, 25, 72, 28, '1 plate (480g)', 'Stewed', ['bobolo ndole'], 3, 7, 630],
  ['xcp36', 'Campus Plate: Miondo & Grilled Mackerel', 'Campus Meals', 610, 32, 64, 24, '1 plate (460g)', 'Grilled', ['miondo maquereau'], 2, 4, 590],
  ['xcp37', 'Campus Plate: Spaghetti & Avocado', 'Campus Meals', 440, 11, 58, 18, '1 plate (330g)', 'Boiled', ['spaghetti avocat'], 2, 6, 320],
  ['xcp38', 'Campus Plate: Boiled Egg & Sweet Potato', 'Campus Meals', 370, 15, 50, 12, '1 plate (330g)', 'Boiled', ['patate douce oeuf'], 10, 6, 220],
  ['xcp39', 'Campus Plate: Roast Fish & Roasted Corn', 'Campus Meals', 485, 33, 40, 21, '1 plate (380g)', 'Roasted', ['poisson braise mais'], 5, 5, 560],
  ['xcp40', 'Campus Plate: Chicken Soya & Bobolo', 'Campus Meals', 520, 32, 66, 14, '1 plate (400g)', 'Grilled', ['soya poulet bobolo'], 2, 4, 580],

  // =========================================================================
  // PROTEIN SOURCES — 45+ unique entries
  // =========================================================================
  ['xpr1', 'Grilled Tilapia Fillet', 'Protein Sources', 190, 34, 0, 5.5, '1 fillet (160g)', 'Grilled', ['filet tilapia'], 0, 0, 95],
  ['xpr2', 'Steamed Sea Bass (Bar) Fillet', 'Protein Sources', 180, 33, 0, 4.8, '1 fillet (160g)', 'Steamed', ['filet bar'], 0, 0, 105],
  ['xpr3', 'Smoked Mackerel (Maquereau Fumé)', 'Protein Sources', 265, 24, 0, 18.5, '1 portion (120g)', 'Smoked', ['maquereau fume'], 0, 0, 680],
  ['xpr4', 'Smoked Catfish (Silure Fumé)', 'Protein Sources', 235, 28, 0, 13.5, '1 portion (110g)', 'Smoked', ['silure fume'], 0, 0, 520],
  ['xpr5', 'Dried Bonga Fish (Bonga Sec)', 'Protein Sources', 195, 31, 0, 7.5, '1 portion (70g)', 'Dried', ['bonga fish', 'poisson bonga'], 0, 0, 540],
  ['xpr6', 'Fresh Capitaine Fish', 'Protein Sources', 175, 32, 0, 4.8, '1 fillet (160g)', 'Grilled', ['capitaine', 'nile perch'], 0, 0, 90],
  ['xpr7', 'Fried Sole Fish', 'Protein Sources', 245, 27, 6, 12.5, '1 portion (150g)', 'Fried', ['sole frite'], 0, 0, 320],
  ['xpr8', 'Canned Tuna in Water (Drained)', 'Protein Sources', 135, 29, 0, 1.5, '1 tin (120g)', 'Ready-to-eat', ['thon naturel', 'tuna in water'], 0, 0, 340],
  ['xpr9', 'Canned Tuna in Oil (Drained)', 'Protein Sources', 235, 28, 0, 13, '1 tin (120g)', 'Ready-to-eat', ['thon huile'], 0, 0, 380],
  ['xpr10', 'Canned Mackerel in Tomato Sauce', 'Protein Sources', 225, 21, 5, 13, '1 small tin (150g)', 'Stewed', ['maquereau tomate boite'], 3, 1, 580],
  ['xpr11', 'Boiled Prawns / Shrimp (Crevettes)', 'Protein Sources', 130, 26, 0.5, 2.2, '1 bowl (130g)', 'Boiled', ['crevettes bouillies', 'gambas'], 0, 0, 290],
  ['xpr12', 'Grilled Gambas (King Prawns)', 'Protein Sources', 185, 28, 1, 7.5, '1 portion (140g)', 'Grilled', ['gambas grillees'], 0, 0, 340],
  ['xpr13', 'Dried Crayfish (Écrevisses Séchées)', 'Protein Sources', 105, 21, 0.5, 1.8, '1/2 cup (35g)', 'Dried', ['crayfish', 'ecrevisses'], 0, 0, 380],
  ['xpr14', 'Grilled Squid / Calamari', 'Protein Sources', 155, 24, 4, 4.5, '1 portion (140g)', 'Grilled', ['calamar grille', 'encornet'], 0, 0, 310],
  ['xpr15', 'Boiled Crab (Crabe)', 'Protein Sources', 135, 24, 0, 3.5, '1 medium crab meat (140g)', 'Boiled', ['crabe'], 0, 0, 420],
  ['xpr16', 'Grilled Beef Steak (Lean)', 'Protein Sources', 280, 34, 0, 15, '1 steak (160g)', 'Grilled', ['steak boeuf'], 0, 0, 160],
  ['xpr17', 'Minced Beef / Viande Hachée (Cooked)', 'Protein Sources', 265, 26, 0, 17, '1 cup (130g)', 'Sautéed', ['viande hachee'], 0, 0, 180],
  ['xpr18', 'Braised Beef Liver (Foie de Boeuf)', 'Protein Sources', 210, 30, 5, 7, '1 portion (130g)', 'Sautéed', ['foie de boeuf'], 0, 0, 190],
  ['xpr19', 'Grilled Beef Kidney (Rognons)', 'Protein Sources', 195, 28, 2, 8, '1 portion (130g)', 'Grilled', ['rognons'], 0, 0, 220],
  ['xpr20', 'Grilled Chicken Breast (No Skin)', 'Protein Sources', 215, 40, 0, 5, '1 breast (150g)', 'Grilled', ['blanc poulet grille'], 0, 0, 140],
  ['xpr21', 'Roast Chicken Thigh (With Skin)', 'Protein Sources', 285, 29, 0, 18, '1 thigh (150g)', 'Roasted', ['cuisse poulet roti'], 0, 0, 190],
  ['xpr22', 'Braised Chicken Gizzards (Gésiers)', 'Protein Sources', 215, 30, 1, 9.5, '1 bowl (140g)', 'Sautéed', ['gesiers poulet'], 0, 0, 310],
  ['xpr23', 'Grilled Turkey Cutlet (Dinde)', 'Protein Sources', 205, 36, 0, 5.5, '1 portion (150g)', 'Grilled', ['escalope dinde'], 0, 0, 130],
  ['xpr24', 'Roasted Rabbit (Lapin Braisé)', 'Protein Sources', 240, 33, 0, 11, '1 portion (150g)', 'Roasted', ['lapin braise'], 0, 0, 190],
  ['xpr25', 'Roasted Lamb / Mutton (Mouton)', 'Protein Sources', 310, 29, 0, 21, '1 portion (150g)', 'Roasted', ['mouton braise', 'agneau'], 0, 0, 210],
  ['xpr26', 'Lean Pork Chop (Grilled)', 'Protein Sources', 275, 31, 0, 16, '1 chop (150g)', 'Grilled', ['cotelette porc'], 0, 0, 220],
  ['xpr27', 'Grilled Merguez Sausage (2 links)', 'Protein Sources', 315, 19, 2, 25, '2 links (120g)', 'Grilled', ['merguez'], 1, 0, 680],
  ['xpr28', 'Boiled Chicken Egg Whites (3)', 'Protein Sources', 51, 11, 0.7, 0.2, '3 whites (100g)', 'Boiled', ['blancs oeuf'], 0.5, 0, 165],
  ['xpr29', 'Boiled Duck Egg (1 Egg)', 'Protein Sources', 130, 9, 1, 10, '1 egg (70g)', 'Boiled', ['oeuf canard'], 0.5, 0, 102],
  ['xpr30', 'Boiled Black-Eyed Peas (Niébé)', 'Protein Sources', 210, 14, 37, 1, '1 bowl (180g)', 'Boiled', ['niebe bouilli'], 5, 11, 15],
  ['xpr31', 'Boiled Red Kidney Beans', 'Protein Sources', 225, 15, 40, 0.9, '1 bowl (180g)', 'Boiled', ['haricot rouge bouilli'], 1, 12, 12],
  ['xpr32', 'Boiled White Beans', 'Protein Sources', 240, 16, 42, 1, '1 bowl (180g)', 'Boiled', ['haricot blanc bouilli'], 1, 11, 12],
  ['xpr33', 'Boiled Lentils (Lentilles)', 'Protein Sources', 230, 18, 39, 0.8, '1 bowl (200g)', 'Boiled', ['lentilles'], 3, 15, 10],
  ['xpr34', 'Boiled Chickpeas (Pois Chiches)', 'Protein Sources', 265, 14, 44, 4, '1 bowl (180g)', 'Boiled', ['pois chiches'], 8, 12, 15],
  ['xpr35', 'Grilled Tofu / Soja (Spiced)', 'Protein Sources', 195, 20, 5, 11, '1 portion (140g)', 'Grilled', ['soja grille', 'spiced tofu'], 1, 2, 220],
  ['xpr36', 'Egusi / Melon Seeds (Dry, 3 Tbsp)', 'Protein Sources', 180, 9, 4, 15, '3 tbsp (30g)', 'Ground', ['graines courge', 'pistache sec'], 0.5, 2, 8],
  ['xpr37', 'Peanuts / Arachides (Raw, 1 Handful)', 'Protein Sources', 170, 7.5, 5, 14.5, '1 handful (30g)', 'Raw', ['arachides crues'], 1.2, 2.5, 5],
  ['xpr38', 'Plain Unsweetened Greek Yogurt', 'Protein Sources', 110, 15, 6, 3, '1 cup (170g)', 'Fermented', ['yaourt grec nature'], 5, 0, 65],
  ['xpr39', 'Plain Unsweetened Regular Yogurt', 'Protein Sources', 95, 6, 7, 5, '1 cup (150g)', 'Fermented', ['yaourt nature'], 6, 0, 70],
  ['xpr40', 'Cheddar / Edam Cheese (2 Slices)', 'Protein Sources', 165, 10, 1, 13, '2 slices (40g)', 'Ready-to-eat', ['fromage edam', 'cheddar'], 0.3, 0, 270],
  ['xpr41', 'Whey Protein Shake (With Water)', 'Protein Sources', 120, 24, 3, 1.5, '1 scoop (30g)', 'Mixed', ['whey', 'proteine shake'], 1.5, 0, 95],
  ['xpr42', 'Cooked Soybeans (Soja Bouilli)', 'Protein Sources', 245, 24, 14, 12, '1 bowl (150g)', 'Boiled', ['soja bouilli'], 4, 9, 8],
  ['xpr43', 'Pigeon Peas (Cooked)', 'Protein Sources', 205, 11, 38, 0.8, '1 bowl (170g)', 'Boiled', ['pois cajan'], 4, 11, 10],
  ['xpr44', 'Grilled Beef Tongue (Langue de Boeuf)', 'Protein Sources', 275, 22, 0, 20, '1 portion (130g)', 'Grilled', ['langue de boeuf'], 0, 0, 190],
  ['xpr45', 'Boiled Bambara Groundnuts (Pois Voandzou)', 'Protein Sources', 260, 13, 38, 5.5, '1 bowl (160g)', 'Boiled', ['voandzou', 'bambara beans', 'okpa beans'], 4, 8, 12],

  // =========================================================================
  // FRUITS — 30+ unique Cameroonian fruits & fresh produce
  // =========================================================================
  ['xfr1', 'Soursop / Corossol (Fresh Pulp)', 'Fruits', 132, 2, 33, 0.6, '1 cup (200g)', 'Fresh', ['corossol', 'soursop'], 27, 6.5, 28],
  ['xfr2', 'Passion Fruit / Maracuja (2 fruits)', 'Fruits', 70, 1.5, 17, 0.5, '2 fruits (70g)', 'Fresh', ['maracuja', 'fruit passion'], 8, 7.5, 20],
  ['xfr3', 'Fresh Tamarind Pulp (50g)', 'Fruits', 120, 1.4, 31, 0.3, '1 small pack (50g)', 'Fresh', ['tamarin'], 20, 2.5, 14],
  ['xfr4', 'Jackfruit / Pomme de Jacquier (1 Cup)', 'Fruits', 155, 2.8, 38, 1, '1 cup (165g)', 'Fresh', ['jacquier'], 31, 2.5, 3],
  ['xfr5', 'Fresh Pear (Poire)', 'Fruits', 100, 0.6, 27, 0.2, '1 medium (178g)', 'Fresh', ['poire'], 17, 5.5, 2],
  ['xfr6', 'Green Grapes (1 Cup)', 'Fruits', 104, 1.1, 27, 0.2, '1 cup (150g)', 'Fresh', ['raisins'], 23, 1.4, 3],
  ['xfr7', 'Fresh Lemon (1 Fruit)', 'Fruits', 17, 0.6, 5.4, 0.2, '1 fruit (58g)', 'Fresh', ['citron'], 1.5, 1.6, 1],
  ['xfr8', 'Fresh Lime (1 Fruit)', 'Fruits', 20, 0.5, 7, 0.1, '1 fruit (67g)', 'Fresh', ['citron vert'], 1.1, 1.9, 1],
  ['xfr9', 'Mandarin / Tangerine (1 Fruit)', 'Fruits', 47, 0.7, 12, 0.3, '1 medium (88g)', 'Fresh', ['mandarine'], 9, 1.6, 2],
  ['xfr10', 'Fresh Grapefruit / Pamplemousse (Half)', 'Fruits', 52, 1, 13, 0.2, '1/2 fruit (123g)', 'Fresh', ['pamplemousse'], 9, 2, 0],
  ['xfr11', 'Honeydew Melon (1 Cup)', 'Fruits', 64, 1, 16, 0.2, '1 cup (170g)', 'Fresh', ['melon'], 14, 1.4, 32],
  ['xfr12', 'Starfruit / Carambole (2 Fruits)', 'Fruits', 56, 1.9, 12, 0.6, '2 fruits (180g)', 'Fresh', ['carambole'], 7, 5, 4],
  ['xfr13', 'Fresh Coconut Meat (Small Piece)', 'Fruits', 160, 1.5, 6.8, 15, '1 piece (45g)', 'Fresh', ['noix de coco', 'coconut flesh'], 2.8, 4, 9],
  ['xfr14', 'Dried Mango Slices (Unsweetened)', 'Fruits', 130, 1, 32, 0.5, '1 pack (40g)', 'Dried', ['mangue sechee'], 26, 2.5, 2],
  ['xfr15', 'Dried Banana Chips', 'Fruits', 205, 0.9, 23, 13, '1 pack (40g)', 'Fried', ['chips banane'], 14, 3, 2],
  ['xfr16', 'Raisins (Small Handful)', 'Fruits', 90, 0.9, 24, 0.1, '1 handful (30g)', 'Dried', ['raisins secs'], 18, 1.1, 3],
  ['xfr17', 'Fresh Cucumber (Whole)', 'Fruits', 45, 2, 11, 0.3, '1 medium (300g)', 'Fresh', ['concombre'], 5, 1.5, 6],
  ['xfr18', 'Fresh Tomato (1 Medium)', 'Fruits', 22, 1.1, 4.8, 0.2, '1 medium (123g)', 'Fresh', ['tomate'], 3.2, 1.5, 6],
  ['xfr19', 'Fresh Carrot (1 Medium)', 'Fruits', 25, 0.6, 6, 0.1, '1 medium (61g)', 'Fresh', ['carotte'], 3, 1.7, 42],
  ['xfr20', 'Mixed Green Salad (No Dressing)', 'Fruits', 35, 2, 6, 0.4, '1 bowl (150g)', 'Fresh', ['salade verte'], 3, 2.5, 25],
  ['xfr21', 'Coleslaw (Mayonnaise Dressing)', 'Fruits', 195, 1.8, 16, 14, '1 bowl (150g)', 'Fresh', ['salade chou mayo'], 9, 3, 280],
  ['xfr22', 'Mixed Fruit Salad (Fresh)', 'Fruits', 115, 1.4, 29, 0.4, '1 bowl (200g)', 'Fresh', ['salade de fruits'], 23, 3.5, 5],
  ['xfr23', 'Plantain Banana (Sweet Raw, 1 small)', 'Fruits', 105, 1.2, 27, 0.3, '1 small (100g)', 'Fresh', ['banane douce'], 14, 2.6, 1],
  ['xfr24', 'Strawberries (1 Cup)', 'Fruits', 49, 1, 12, 0.5, '1 cup (150g)', 'Fresh', ['fraises'], 7, 3, 2],
  ['xfr25', 'Fresh Kiwi (2 Fruits)', 'Fruits', 84, 1.6, 20, 0.7, '2 fruits (138g)', 'Fresh', ['kiwi'], 12, 4, 4],
  ['xfr26', 'Fresh Plum (Red/Purple, 2 Fruits)', 'Fruits', 60, 0.9, 15, 0.4, '2 fruits (132g)', 'Fresh', ['prune rouge'], 13, 1.8, 0],
  ['xfr27', 'Custard Apple / Pomme Cannelle', 'Fruits', 140, 2.6, 35, 0.4, '1 fruit (150g)', 'Fresh', ['pomme cannelle'], 28, 5, 14],
  ['xfr28', 'Boiled African Pear / Safou (1 Large)', 'Fruits', 120, 1.9, 4.5, 11, '1 large (60g)', 'Boiled', ['safou bouilli'], 1.2, 2.4, 12],
  ['xfr29', 'Avocado Half (Whole Half)', 'Fruits', 160, 2, 8.5, 14.5, '1/2 avocado (100g)', 'Fresh', ['demi avocat'], 0.7, 6.7, 7],
  ['xfr30', 'Sugarcane Stalk (Chewed Portion)', 'Fruits', 95, 0.3, 24, 0.1, '1 stick (120g)', 'Fresh', ['canne a sucre'], 22, 0, 4],

  // =========================================================================
  // SNACKS — 35+ unique entries
  // =========================================================================
  ['xsn1', 'Salted Roasted Peanuts (Cup)', 'Snacks', 330, 14.5, 10, 28, '1 small cup (56g)', 'Roasted', ['arachides grillees tasse'], 2.5, 4.8, 220],
  ['xsn2', 'Roasted Cashew Nuts (Small Pack)', 'Snacks', 175, 5.5, 9, 14, '1 pack (30g)', 'Roasted', ['noix de cajou'], 1.8, 1, 105],
  ['xsn3', 'Roasted Almonds (Small Handful)', 'Snacks', 170, 6, 6, 15, '1 handful (30g)', 'Roasted', ['amandes grillees'], 1.2, 3.5, 90],
  ['xsn4', 'Sesame Seed Candy (Nougat Sésame)', 'Snacks', 195, 4, 21, 11, '1 bar (40g)', 'Toasted', ['nougat sesame', 'djabi'], 16, 2, 15],
  ['xsn5', 'Peanut Brittle / Nougat Arachide', 'Snacks', 210, 5.5, 22, 11.5, '1 bar (40g)', 'Caramelized', ['nougat arachide'], 17, 2, 40],
  ['xsn6', 'Coconut Candy (Bonbon Coco)', 'Snacks', 180, 1.2, 24, 9, '2 pieces (40g)', 'Caramelized', ['bonbon coco'], 21, 2, 25],
  ['xsn7', 'Ginger Candy (Bonbon Gingembre)', 'Snacks', 130, 0.2, 32, 0.3, '4 pieces (35g)', 'Boiled', ['bonbon gingembre'], 26, 0.5, 10],
  ['xsn8', 'Sweetened Plantain Chips (Small Bag)', 'Snacks', 255, 1.2, 31, 14, '1 bag (50g)', 'Fried', ['chips plantain sucre'], 10, 2.5, 95],
  ['xsn9', 'Salted Plantain Chips (Small Bag)', 'Snacks', 250, 1.2, 29, 14.5, '1 bag (50g)', 'Fried', ['chips plantain sale'], 3, 2.5, 240],
  ['xsn10', 'Potato Crisps / Chips (Small Bag)', 'Snacks', 215, 2.5, 21, 13.5, '1 bag (40g)', 'Fried', ['chips pomme'], 1, 1.8, 220],
  ['xsn11', 'Shortbread Biscuits (3 pcs)', 'Snacks', 195, 2.5, 24, 10, '3 biscuits (38g)', 'Baked', ['sable', 'shortbread'], 8, 0.8, 120],
  ['xsn12', 'Digestive Biscuits (3 pcs)', 'Snacks', 215, 3, 29, 9.5, '3 biscuits (45g)', 'Baked', ['digestive'], 7, 1.8, 200],
  ['xsn13', 'Cream-Filled Sandwich Biscuits (4 pcs)', 'Snacks', 225, 2.4, 30, 10.5, '4 biscuits (46g)', 'Baked', ['biscuit creme', 'oreo style'], 16, 1, 180],
  ['xsn14', 'Milk Chocolate Bar (Small)', 'Snacks', 215, 3, 24, 12, '1 bar (40g)', 'Ready-to-eat', ['chocolat au lait'], 21, 1.2, 32],
  ['xsn15', 'Dark Chocolate 70% (30g)', 'Snacks', 175, 2.5, 14, 12.5, '3 squares (30g)', 'Ready-to-eat', ['chocolat noir'], 9, 3.2, 6],
  ['xsn16', 'Madeleine Cake (2 pcs)', 'Snacks', 220, 3.5, 27, 11, '2 cakes (55g)', 'Baked', ['madeleine'], 13, 0.6, 180],
  ['xsn17', 'Sponge Cake Slice (Gâteau Nature)', 'Snacks', 245, 4.5, 34, 10, '1 slice (75g)', 'Baked', ['gateau nature', 'cake'], 18, 0.8, 210],
  ['xsn18', 'Chocolate Cake Slice', 'Snacks', 310, 4.5, 40, 15, '1 slice (85g)', 'Baked', ['gateau chocolat'], 24, 2, 230],
  ['xsn19', 'Banana Bread Slice', 'Snacks', 235, 3.5, 36, 9, '1 slice (75g)', 'Baked', ['cake banane'], 16, 2, 210],
  ['xsn20', 'Popsicle / Ice Lolly (Water-based)', 'Snacks', 65, 0, 16, 0, '1 pop (70ml)', 'Frozen', ['glace eau', 'sucre glace'], 15, 0, 10],
  ['xsn21', 'Sweetened Drinking Milk Pop (Polo)', 'Snacks', 110, 2, 20, 2.5, '1 sachet (100ml)', 'Frozen', ['polo', 'glace lait'], 18, 0, 40],
  ['xsn22', 'Pumpkin Seeds / Graines (Small Pack)', 'Snacks', 170, 9, 4, 14, '1 pack (30g)', 'Roasted', ['graines courge grillees'], 0.4, 2, 8],
  ['xsn23', 'Roasted Sunflower Seeds (Small Pack)', 'Snacks', 175, 6, 6, 15, '1 pack (30g)', 'Roasted', ['graines tournesol'], 0.8, 3, 12],
  ['xsn24', 'Salted Popcorn (Movie Bag)', 'Snacks', 240, 4.5, 32, 10.5, '1 bag (55g)', 'Popped', ['popcorn sale'], 0.5, 6, 380],
  ['xsn25', 'Sweet Caramel Popcorn (Bag)', 'Snacks', 280, 2.5, 46, 9.5, '1 bag (60g)', 'Caramelized', ['popcorn sucre'], 28, 2.5, 190],
  ['xsn26', 'Wafer Biscuits (Pack)', 'Snacks', 210, 2.5, 25, 11, '1 pack (40g)', 'Baked', ['gaufrette'], 14, 0.8, 80],
  ['xsn27', 'Margarine Butter Cookies (4 pcs)', 'Snacks', 190, 2, 24, 9.5, '4 cookies (36g)', 'Baked', ['petit beurre'], 8, 0.6, 115],
  ['xsn28', 'Roasted Soybeans (Soja Grillé)', 'Snacks', 145, 13, 9, 7, '1 pack (35g)', 'Roasted', ['soja grille snack'], 2, 5.5, 65],
  ['xsn29', 'Boiled Corn Snack Cup (Salt)', 'Snacks', 155, 4.5, 32, 2, '1 cup (150g)', 'Boiled', ['mais doux'], 4, 3.8, 190],
  ['xsn30', 'Savory Cheese Puffs (Small Bag)', 'Snacks', 185, 2.5, 20, 10.5, '1 bag (35g)', 'Baked', ['souffles fromage'], 2, 0.8, 320],
  ['xsn31', 'Peanut Chin-Chin Mix (Small Pack)', 'Snacks', 265, 7, 27, 14.5, '1 pack (55g)', 'Fried', ['chin chin arachide'], 7, 2.5, 140],
  ['xsn32', 'Fresh Fruit & Peanut Cup', 'Snacks', 215, 6, 26, 11, '1 cup (180g)', 'Fresh', ['fruits arachides'], 16, 4.5, 30],
  ['xsn33', 'Rice Cakes (Plain, 2 pcs)', 'Snacks', 70, 1.5, 15, 0.6, '2 cakes (18g)', 'Puffed', ['galette riz'], 0.2, 0.6, 35],
  ['xsn34', 'Roasted Plantain Strips (Dry)', 'Snacks', 175, 1.4, 42, 0.5, '1 pack (50g)', 'Roasted', ['lanieres plantain'], 9, 3, 15],
  ['xsn35', 'Honey Roasted Peanuts (Small Pack)', 'Snacks', 195, 7.5, 11, 14, '1 pack (35g)', 'Roasted', ['arachides miel'], 7, 2.6, 110],

  // =========================================================================
  // INTERNATIONAL & PAN-AFRICAN — 45+ unique entries
  // =========================================================================
  ['xint1', 'Thieboudienne (Senegalese Fish & Rice)', 'International', 640, 29, 72, 26, '1 plate (480g)', 'Stewed', ['thieboudienne', 'chep'], 5, 5, 820],
  ['xint2', 'Garba (Attiéké & Fried Tuna)', 'International', 680, 32, 68, 31, '1 plate (460g)', 'Fried', ['garba', 'attieke thon'], 3, 5, 740],
  ['xint3', 'Mafé Beef & White Rice', 'International', 660, 28, 70, 30, '1 plate (460g)', 'Stewed', ['mafe riz'], 4, 4.5, 620],
  ['xint4', 'Chicken Mafé & Rice', 'International', 625, 31, 68, 25, '1 plate (450g)', 'Stewed', ['mafe poulet'], 4, 4, 610],
  ['xint5', 'Poulet Yassa & Rice', 'International', 645, 34, 70, 25, '1 plate (460g)', 'Braised', ['yassa poulet riz'], 5, 3, 680],
  ['xint6', 'Waakye (Ghanaian Rice & Beans)', 'International', 460, 14, 82, 8, '1 plate (380g)', 'Boiled', ['waakye'], 2, 9, 410],
  ['xint7', 'Saka-Saka (Congolese Cassava Leaves)', 'International', 395, 13, 20, 30, '1 bowl (320g)', 'Stewed', ['saka saka', 'pondu'], 3, 7, 560],
  ['xint8', 'Beef Burger (Single Patty)', 'International', 495, 25, 42, 25, '1 burger (220g)', 'Grilled', ['cheeseburger', 'beef burger'], 7, 2.5, 820],
  ['xint9', 'Chicken Burger', 'International', 465, 26, 44, 20, '1 burger (210g)', 'Grilled', ['chicken burger'], 6, 2.5, 790],
  ['xint10', 'French Fries (Medium Side)', 'International', 320, 3.8, 41, 15.5, '1 serving (120g)', 'Fried', ['frites', 'chips side'], 0.4, 3.8, 260],
  ['xint11', 'Pizza Pepperoni (1 Slice)', 'International', 310, 13, 34, 14, '1 slice (115g)', 'Baked', ['pepperoni pizza'], 3.5, 2, 680],
  ['xint12', 'Pizza Margherita (1 Slice)', 'International', 255, 11, 33, 9, '1 slice (110g)', 'Baked', ['margherita pizza'], 3.5, 2, 540],
  ['xint13', 'Spaghetti Bolognese', 'International', 490, 23, 58, 18, '1 plate (360g)', 'Stewed', ['bolognese', 'pates bolognaise'], 7, 4, 620],
  ['xint14', 'Spaghetti Carbonara', 'International', 560, 21, 56, 28, '1 plate (340g)', 'Sautéed', ['carbonara'], 2, 2.5, 780],
  ['xint15', 'Beef Lasagne', 'International', 525, 26, 42, 28, '1 portion (300g)', 'Baked', ['lasagne', 'lasagna'], 6, 3, 760],
  ['xint16', 'Club Sandwich (Chicken)', 'International', 520, 27, 44, 26, '1 sandwich (260g)', 'Toasted', ['club sandwich'], 5, 3, 860],
  ['xint17', 'Tuna Sandwich', 'International', 410, 23, 38, 18, '1 sandwich (210g)', 'Ready-to-eat', ['sandwich thon'], 4, 2.5, 690],
  ['xint18', 'Egg Mayonnaise Sandwich', 'International', 420, 14, 37, 24, '1 sandwich (200g)', 'Ready-to-eat', ['sandwich oeuf mayo'], 4, 2, 620],
  ['xint19', 'Grilled Chicken Salad', 'International', 295, 32, 10, 14, '1 bowl (300g)', 'Grilled', ['salade poulet'], 4, 3.5, 480],
  ['xint20', 'Caesar Salad with Chicken', 'International', 395, 29, 14, 25, '1 bowl (300g)', 'Fresh', ['salade cesar'], 3, 3, 690],
  ['xint21', 'Tuna Niçoise Salad', 'International', 340, 26, 18, 18, '1 bowl (320g)', 'Fresh', ['salade nicoise'], 4, 4, 620],
  ['xint22', 'Greek Salad with Feta', 'International', 245, 7, 11, 19, '1 bowl (250g)', 'Fresh', ['salade grecque'], 5, 3, 640],
  ['xint23', 'Tabbouleh (Parsley & Bulgur)', 'International', 195, 5, 24, 9, '1 bowl (180g)', 'Fresh', ['taboule'], 3, 4.5, 310],
  ['xint24', 'Hummus (3 Tbsp)', 'International', 120, 4.5, 9, 7.5, '3 tbsp (60g)', 'Blended', ['houmous', 'hummus'], 0.5, 3, 210],
  ['xint25', 'Falafel Wrap', 'International', 485, 14, 60, 21, '1 wrap (280g)', 'Fried', ['falafel wrap'], 4, 7, 680],
  ['xint26', 'Vegetable Stir-Fry with Rice', 'International', 395, 9, 62, 12.5, '1 plate (380g)', 'Sautéed', ['legumes sautes riz'], 6, 5, 520],
  ['xint27', 'Chicken Fried Noodles (Chow Mein)', 'International', 515, 24, 58, 21, '1 bowl (360g)', 'Sautéed', ['nouilles sautees poulet'], 6, 4, 920],
  ['xint28', 'Beef Fried Noodles', 'International', 535, 23, 56, 24, '1 bowl (360g)', 'Sautéed', ['nouilles sautees boeuf'], 5, 3.5, 940],
  ['xint29', 'Vegetable Fried Noodles', 'International', 430, 10, 62, 16, '1 bowl (340g)', 'Sautéed', ['nouilles sautees legumes'], 6, 5, 840],
  ['xint30', 'Chicken Curry & White Rice', 'International', 540, 28, 62, 20, '1 plate (420g)', 'Stewed', ['curry poulet riz'], 5, 3, 640],
  ['xint31', 'Beef Kebab Plate & Rice', 'International', 590, 32, 58, 25, '1 plate (420g)', 'Grilled', ['assiette kebab'], 4, 3, 740],
  ['xint32', 'Grilled Chicken Wrap', 'International', 440, 29, 39, 18, '1 wrap (250g)', 'Grilled', ['wrap poulet'], 3, 3, 690],
  ['xint33', 'Tuna Wrap', 'International', 395, 24, 38, 16, '1 wrap (230g)', 'Ready-to-eat', ['wrap thon'], 3, 2.5, 650],
  ['xint34', 'Olive Oil (1 Tbsp)', 'International', 119, 0, 0, 13.5, '1 tbsp (14g)', 'Cold-pressed', ['huile olive'], 0, 0, 0],
  ['xint35', 'Honey (1 Tbsp)', 'International', 64, 0.1, 17, 0, '1 tbsp (21g)', 'Raw', ['miel'], 17, 0, 1],
  ['xint36', 'Peanut Butter (1 Tbsp)', 'International', 94, 4, 3.2, 8, '1 tbsp (16g)', 'Blended', ['beurre arachide'], 1.5, 1, 75],
  ['xint37', 'Chocolate Spread (1 Tbsp)', 'International', 100, 1.2, 11, 5.8, '1 tbsp (19g)', 'Ready-to-eat', ['pate a tartiner', 'tartina', 'nutella'], 10.5, 0.6, 8],
  ['xint38', 'Strawberry Jam (1 Tbsp)', 'International', 52, 0.1, 13, 0, '1 tbsp (20g)', 'Preserved', ['confiture fraise'], 10, 0.2, 4],
  ['xint39', 'Sweetened Condensed Milk (1 Tbsp)', 'International', 62, 1.5, 10.5, 1.7, '1 tbsp (19g)', 'Ready-to-eat', ['lait concentre sucre'], 10.5, 0, 24],
  ['xint40', 'Soy Sauce (1 Tbsp)', 'International', 9, 1.3, 0.8, 0.1, '1 tbsp (15ml)', 'Fermented', ['sauce soja'], 0.1, 0, 879],
  ['xint41', 'Barbecue Sauce (1 Tbsp)', 'International', 29, 0.1, 7, 0.1, '1 tbsp (17g)', 'Mixed', ['sauce barbecue'], 6, 0.1, 175],
  ['xint42', 'Mustard (1 Tbsp)', 'International', 10, 0.6, 0.8, 0.5, '1 tbsp (15g)', 'Blended', ['moutarde'], 0.2, 0.5, 170],
  ['xint43', 'Vinegar (1 Tbsp)', 'International', 3, 0, 0.1, 0, '1 tbsp (15ml)', 'Fermented', ['vinaigre'], 0, 0, 0],
  ['xint44', 'Maggi / Seasoning Cube (1 Cube)', 'International', 10, 0.5, 0.8, 0.5, '1 cube (4g)', 'Dried', ['cube maggi', 'bouillon cube'], 0.2, 0, 960],
  ['xint45', 'Avocado Oil / Cooking Spray (1 Tbsp)', 'International', 120, 0, 0, 14, '1 tbsp (14g)', 'Cold-pressed', ['huile avocat'], 0, 0, 0],

  // =========================================================================
  // BLACK BEANS & EVERYDAY BEAN STAPLES — 12 unique entries
  // =========================================================================
  ['xpr46', 'Black Beans (Boiled / Plain)', 'Protein Sources', 227, 15.2, 40.8, 0.9, '1 cup (172g)', 'Boiled', ['black beans', 'cooked black beans', 'haricots noirs', 'haricot noir', 'frijoles negros'], 0.6, 15, 2],
  ['xtr46', 'Black Bean Stew (Haricot Noir Sauté)', 'Traditional Dishes', 310, 14.5, 42, 9.5, '1 bowl (260g)', 'Stewed', ['black bean stew', 'haricot noir saute', 'stewed black beans', 'black beans stew'], 3, 13, 460],
  ['xtr47', 'Black Beans & Boiled Plantain', 'Traditional Dishes', 465, 16.5, 86, 6.5, '1 plate (400g)', 'Boiled', ['black beans and plantain', 'haricot noir plantain'], 12, 16, 280],
  ['xcp41', 'Black Beans & White Rice', 'Campus Meals', 445, 17, 84, 3.8, '1 plate (380g)', 'Boiled', ['black beans and rice', 'riz haricot noir'], 1, 12, 240],
  ['xpr47', 'Plain Cooked Beans (Haricots Nature)', 'Protein Sources', 225, 15, 40, 0.9, '1 cup (175g)', 'Boiled', ['beans', 'cooked beans', 'boiled beans', 'haricot', 'haricots'], 1, 12, 15],
  ['xtr48', 'Stewed Beans (Haricot Sauté)', 'Traditional Dishes', 315, 14, 42, 10, '1 bowl (260g)', 'Stewed', ['stewed beans', 'bean stew', 'haricot saute'], 3.5, 11, 470],
  ['xpr48', 'Brown Beans (Honey Beans / Oloyin)', 'Protein Sources', 240, 15.5, 42, 1.2, '1 cup (175g)', 'Boiled', ['brown beans', 'oloyin', 'haricot marron', 'ewa oloyin'], 4, 12, 18],
  ['xpr49', 'Pinto Beans (Boiled)', 'Protein Sources', 245, 15.4, 44.8, 1.1, '1 cup (171g)', 'Boiled', ['pinto beans', 'haricot pinto'], 0.6, 15.4, 2],
  ['xfr31', 'Green Peas (Boiled / Petits Pois)', 'Fruits', 134, 8.6, 25, 0.4, '1 cup (160g)', 'Boiled', ['petits pois', 'green peas', 'peas'], 9, 8.8, 5],
  ['xpr50', 'Canned Baked Beans in Tomato Sauce', 'Protein Sources', 210, 10, 38, 1.2, '1 bowl (220g)', 'Stewed', ['baked beans', 'haricots sauce tomate boite'], 14, 9.5, 680],
  ['xtr49', 'Refried Black Beans', 'Traditional Dishes', 235, 12, 34, 5.5, '1 cup (220g)', 'Mashed', ['refried black beans', 'refried beans', 'puree haricot noir'], 1.5, 12, 540],
  ['xtr50', 'Black Beans & Fried Plantain', 'Traditional Dishes', 555, 16.5, 89, 15.5, '1 plate (400g)', 'Fried', ['black beans and fried plantain', 'black beans and dodo', 'haricot noir plantain frit'], 19, 15, 380]
];

export const expandedCameroonFoods: FoodItemTemplate[] = RAW_EXPANDED_FOODS.map(buildFood);
