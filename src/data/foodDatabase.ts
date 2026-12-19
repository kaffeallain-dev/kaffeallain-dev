import { FoodItemTemplate } from "../types";
import { expandedCameroonFoods } from "./expandedCameroonFoods";

const baseCommonFoods: FoodItemTemplate[] = [
  {
    "id": "sp1",
    "name": "Ndolé",
    "aliases": [
      "ndole",
      "bitterleaf soup",
      "ndole with meat"
    ],
    "category": "Soups",
    "calories": 420,
    "protein": 28,
    "carbs": 15,
    "fat": 30,
    "servingSizeText": "1 bowl (300g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Calories vary based on oil and meat/fish added.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Filling and protein-rich, though energy-dense from peanuts and oil; watch portions."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp2",
    "name": "Eru",
    "aliases": [
      "eru soup",
      "waterleaf and okok"
    ],
    "category": "Soups",
    "calories": 450,
    "protein": 25,
    "carbs": 10,
    "fat": 35,
    "servingSizeText": "1 bowl (300g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Typically prepared with palm oil and assorted meats.",
    "popularity": "Very Common",
    "fiber": 5,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Fish",
      "Beef"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 100,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp3",
    "name": "Yellow Soup",
    "aliases": [
      "achu soup",
      "nah poh"
    ],
    "category": "Soups",
    "calories": 250,
    "protein": 10,
    "carbs": 8,
    "fat": 20,
    "servingSizeText": "1 bowl (250g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Palm oil base with limestone and spices.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp4",
    "name": "Egusi Soup",
    "aliases": [
      "melon seed soup",
      "pistachio soup"
    ],
    "category": "Soups",
    "calories": 480,
    "protein": 25,
    "carbs": 15,
    "fat": 35,
    "servingSizeText": "1 bowl (300g)",
    "confidenceLevel": "High",
    "preparationNotes": "Rich in healthy fats from melon seeds.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp5",
    "name": "Okra Soup",
    "aliases": [
      "okro",
      "sauce gombo"
    ],
    "category": "Soups",
    "calories": 200,
    "protein": 12,
    "carbs": 10,
    "fat": 14,
    "servingSizeText": "1 bowl (250g)",
    "confidenceLevel": "High",
    "preparationNotes": "Often served with fish or meat. Low calorie without heavy oil.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp6",
    "name": "Pepper Soup",
    "aliases": [
      "light soup",
      "peppersoup",
      "goat meat pepper soup"
    ],
    "category": "Soups",
    "calories": 180,
    "protein": 25,
    "carbs": 8,
    "fat": 6,
    "servingSizeText": "1 bowl (350g)",
    "confidenceLevel": "High",
    "preparationNotes": "Light broth, mostly calories from the protein source.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp7",
    "name": "Groundnut Soup",
    "aliases": [
      "peanut soup"
    ],
    "category": "Soups",
    "calories": 410,
    "protein": 18,
    "carbs": 15,
    "fat": 32,
    "servingSizeText": "1 bowl (300g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "High calorie density due to peanuts.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp8",
    "name": "Mbongo Tchobi",
    "aliases": [
      "mbongo",
      "black soup"
    ],
    "category": "Soups",
    "calories": 310,
    "protein": 22,
    "carbs": 12,
    "fat": 20,
    "servingSizeText": "1 bowl (250g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Tomato and burnt spice base, usually with fish.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp9",
    "name": "Okok",
    "aliases": [
      "okok sweet",
      "okok salted"
    ],
    "category": "Soups",
    "calories": 500,
    "protein": 15,
    "carbs": 45,
    "fat": 30,
    "servingSizeText": "1 bowl (300g)",
    "confidenceLevel": "Low",
    "preparationNotes": "Contains palm nut extract and peanut paste, very calorie dense.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp10",
    "name": "Nkui",
    "aliases": [
      "bamiléké soup",
      "sticky soup"
    ],
    "category": "Soups",
    "calories": 150,
    "protein": 5,
    "carbs": 10,
    "fat": 8,
    "servingSizeText": "1 bowl (250g)",
    "confidenceLevel": "Low",
    "preparationNotes": "Traditional sticky soup, low in calories.",
    "popularity": "Rare",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp11",
    "name": "Tomato Stew",
    "aliases": [
      "stew",
      "sauce tomate"
    ],
    "category": "Soups",
    "calories": 250,
    "protein": 8,
    "carbs": 15,
    "fat": 18,
    "servingSizeText": "1 ladle (150g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Oil content varies greatly.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp12",
    "name": "Banga Soup",
    "aliases": [
      "palm nut soup",
      "sauce graine"
    ],
    "category": "Soups",
    "calories": 450,
    "protein": 15,
    "carbs": 12,
    "fat": 40,
    "servingSizeText": "1 bowl (300g)",
    "confidenceLevel": "High",
    "preparationNotes": "Made from palm nut extract.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp13",
    "name": "Waterleaf Soup",
    "aliases": [
      "spinach soup"
    ],
    "category": "Soups",
    "calories": 180,
    "protein": 10,
    "carbs": 8,
    "fat": 12,
    "servingSizeText": "1 bowl (250g)",
    "confidenceLevel": "High",
    "preparationNotes": "Leafy greens, very healthy if oil is limited.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp14",
    "name": "Kwem",
    "aliases": [
      "kpem",
      "cassava leaves"
    ],
    "category": "Soups",
    "calories": 300,
    "protein": 15,
    "carbs": 20,
    "fat": 20,
    "servingSizeText": "1 bowl (250g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Cassava leaves cooked with palm nut juice.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sp15",
    "name": "Ogbono Soup",
    "aliases": [
      "draw soup"
    ],
    "category": "Soups",
    "calories": 380,
    "protein": 18,
    "carbs": 10,
    "fat": 30,
    "servingSizeText": "1 bowl (300g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Thickened with wild mango seeds.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "st1",
    "name": "Water Fufu",
    "aliases": [
      "cassava fufu",
      "couscous manioc"
    ],
    "category": "Starches",
    "calories": 330,
    "protein": 2,
    "carbs": 80,
    "fat": 0.5,
    "servingSizeText": "1 wrap (300g)",
    "confidenceLevel": "High",
    "preparationNotes": "High carbohydrate staple.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "st2",
    "name": "Achu",
    "aliases": [
      "taro fufu",
      "pounded taro"
    ],
    "category": "Starches",
    "calories": 400,
    "protein": 5,
    "carbs": 90,
    "fat": 1,
    "servingSizeText": "1 portion (400g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Starchy tuber paste.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "st3",
    "name": "Fufu Corn",
    "aliases": [
      "corn fufu",
      "ugali",
      "couscous mais"
    ],
    "category": "Starches",
    "calories": 340,
    "protein": 8,
    "carbs": 75,
    "fat": 2,
    "servingSizeText": "1 wrap (300g)",
    "confidenceLevel": "High",
    "preparationNotes": "Cornmeal based.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "st4",
    "name": "Garri",
    "aliases": [
      "eba",
      "tapioca"
    ],
    "category": "Starches",
    "calories": 360,
    "protein": 3,
    "carbs": 85,
    "fat": 1,
    "servingSizeText": "1 wrap (250g)",
    "confidenceLevel": "High",
    "preparationNotes": "Made from dried, grated cassava.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "st5",
    "name": "Boiled Yam",
    "aliases": [
      "yam"
    ],
    "category": "Starches",
    "calories": 240,
    "protein": 3,
    "carbs": 55,
    "fat": 0.5,
    "servingSizeText": "1 plate (200g)",
    "confidenceLevel": "High",
    "preparationNotes": "Plain boiled white yam.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "st6",
    "name": "Boiled Cassava",
    "aliases": [
      "manioc",
      "yuca"
    ],
    "category": "Starches",
    "calories": 320,
    "protein": 3,
    "carbs": 75,
    "fat": 1,
    "servingSizeText": "1 plate (200g)",
    "confidenceLevel": "High",
    "preparationNotes": "Dense starchy root.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "st7",
    "name": "Pounded Yam",
    "aliases": [
      "igname pilé"
    ],
    "category": "Starches",
    "calories": 350,
    "protein": 4,
    "carbs": 80,
    "fat": 1,
    "servingSizeText": "1 wrap (250g)",
    "confidenceLevel": "High",
    "preparationNotes": "Smooth dough from pounded yam.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "st8",
    "name": "Bobolo",
    "aliases": [
      "cassava stick"
    ],
    "category": "Starches",
    "calories": 500,
    "protein": 4,
    "carbs": 120,
    "fat": 2,
    "servingSizeText": "1 loaf (300g)",
    "confidenceLevel": "High",
    "preparationNotes": "Fermented cassava wrapped in leaves.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "Very calorie dense"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Occasional",
    "satietyScore": 50,
    "healthScore": 70,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "st9",
    "name": "Miondo",
    "aliases": [
      "thin cassava stick"
    ],
    "category": "Starches",
    "calories": 250,
    "protein": 2,
    "carbs": 60,
    "fat": 1,
    "servingSizeText": "1 stick (150g)",
    "confidenceLevel": "High",
    "preparationNotes": "Thinner version of bobolo.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "st10",
    "name": "Plantains (Boiled)",
    "aliases": [
      "plantain",
      "boiled plantain"
    ],
    "category": "Starches",
    "calories": 220,
    "protein": 2,
    "carbs": 55,
    "fat": 0.5,
    "servingSizeText": "1 plate (200g)",
    "confidenceLevel": "High",
    "preparationNotes": "Ripe or unripe plantain.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "st11",
    "name": "Fried Plantains",
    "aliases": [
      "dodo",
      "alloco",
      "fried plantain"
    ],
    "category": "Starches",
    "calories": 300,
    "protein": 2,
    "carbs": 45,
    "fat": 14,
    "servingSizeText": "1 plate (150g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Calories vary based on oil absorption.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High oil/fat content",
      "Calorie dense"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "Boiled or grilled plantains"
    ],
    "frequency": "Rarely",
    "satietyScore": 50,
    "healthScore": 50,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High in calories and may slow down weight loss."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "st12",
    "name": "Macabo",
    "aliases": [
      "cocoyam",
      "taro"
    ],
    "category": "Starches",
    "calories": 220,
    "protein": 3,
    "carbs": 50,
    "fat": 0.5,
    "servingSizeText": "1 plate (200g)",
    "confidenceLevel": "High",
    "preparationNotes": "Boiled macabo roots.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "st13",
    "name": "Sweet Potatoes (Boiled)",
    "aliases": [
      "potatoes",
      "patate douce"
    ],
    "category": "Starches",
    "calories": 180,
    "protein": 3,
    "carbs": 42,
    "fat": 0.5,
    "servingSizeText": "1 plate (200g)",
    "confidenceLevel": "High",
    "preparationNotes": "Good source of complex carbs.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "st14",
    "name": "Irish Potatoes (Boiled)",
    "aliases": [
      "pomme de terre",
      "potatoes"
    ],
    "category": "Starches",
    "calories": 150,
    "protein": 4,
    "carbs": 35,
    "fat": 0.2,
    "servingSizeText": "1 plate (200g)",
    "confidenceLevel": "High",
    "preparationNotes": "Standard white potatoes.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "st15",
    "name": "Rice (White, Boiled)",
    "aliases": [
      "rice",
      "riz blanc"
    ],
    "category": "Starches",
    "calories": 250,
    "protein": 5,
    "carbs": 55,
    "fat": 0.5,
    "servingSizeText": "1 plate (200g)",
    "confidenceLevel": "High",
    "preparationNotes": "Plain parboiled or white rice.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "bf1",
    "name": "Bread and Omelette",
    "aliases": [
      "egg sandwich",
      "pain omelette"
    ],
    "category": "Breakfast Foods",
    "calories": 380,
    "protein": 18,
    "carbs": 40,
    "fat": 16,
    "servingSizeText": "1 sandwich (1/2 baguette + 2 eggs)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Popular street food breakfast.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "bf2",
    "name": "Pap (Akamu/Ogi)",
    "aliases": [
      "pap",
      "corn porridge",
      "bouillie"
    ],
    "category": "Breakfast Foods",
    "calories": 150,
    "protein": 3,
    "carbs": 32,
    "fat": 1,
    "servingSizeText": "1 bowl (250g)",
    "confidenceLevel": "High",
    "preparationNotes": "Fermented corn porridge, calories increase if sugar/milk added.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "bf3",
    "name": "Akara",
    "aliases": [
      "bean cake",
      "kosai",
      "beignet de haricot"
    ],
    "category": "Breakfast Foods",
    "calories": 280,
    "protein": 10,
    "carbs": 25,
    "fat": 15,
    "servingSizeText": "5 balls (100g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Deep-fried bean batter.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "bf4",
    "name": "Puff Puff and Beans",
    "aliases": [
      "beignets haricot",
      "bhajia"
    ],
    "category": "Breakfast Foods",
    "calories": 550,
    "protein": 18,
    "carbs": 80,
    "fat": 18,
    "servingSizeText": "1 plate (150g puff puff + 100g beans)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Classic Cameroonian breakfast combo.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High oil/fat content",
      "Calorie dense"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "Boiled or grilled puff puff and beans"
    ],
    "frequency": "Rarely",
    "satietyScore": 80,
    "healthScore": 65,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "bf5",
    "name": "Tea and Bread",
    "aliases": [
      "lipton and bread",
      "tea bread"
    ],
    "category": "Breakfast Foods",
    "calories": 250,
    "protein": 8,
    "carbs": 45,
    "fat": 5,
    "servingSizeText": "1 cup tea + 2 slices bread",
    "confidenceLevel": "High",
    "preparationNotes": "Assumes milk and sugar in tea.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "bf6",
    "name": "Oatmeal",
    "aliases": [
      "quaker oats",
      "porridge"
    ],
    "category": "Breakfast Foods",
    "calories": 200,
    "protein": 6,
    "carbs": 35,
    "fat": 4,
    "servingSizeText": "1 bowl (cooked with water, 250g)",
    "confidenceLevel": "High",
    "preparationNotes": "Additions like condensed milk increase calories significantly.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "bf7",
    "name": "Fried Eggs",
    "aliases": [
      "oeuf frit"
    ],
    "category": "Breakfast Foods",
    "calories": 180,
    "protein": 12,
    "carbs": 1,
    "fat": 14,
    "servingSizeText": "2 eggs",
    "confidenceLevel": "High",
    "preparationNotes": "Fried in vegetable oil.",
    "popularity": "Occasional",
    "fiber": 0,
    "sugar": 0,
    "sodium": 140,
    "bestFor": [
      "Muscle Building",
      "Satiety"
    ],
    "concerns": [
      "High oil/fat content",
      "Calorie dense"
    ],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "Boiled or grilled eggs"
    ],
    "frequency": "Rarely",
    "satietyScore": 80,
    "healthScore": 65,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "bf8",
    "name": "Boiled Eggs",
    "aliases": [
      "oeuf bouilli"
    ],
    "category": "Breakfast Foods",
    "calories": 140,
    "protein": 12,
    "carbs": 1,
    "fat": 10,
    "servingSizeText": "2 eggs",
    "confidenceLevel": "High",
    "preparationNotes": "Healthy protein option.",
    "popularity": "Occasional",
    "fiber": 0,
    "sugar": 0,
    "sodium": 124,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "bf9",
    "name": "Hot Chocolate and Bread",
    "aliases": [
      "milo and bread",
      "ovaltine"
    ],
    "category": "Breakfast Foods",
    "calories": 350,
    "protein": 10,
    "carbs": 60,
    "fat": 8,
    "servingSizeText": "1 mug + 1/3 baguette",
    "confidenceLevel": "Medium",
    "preparationNotes": "Milo or Ovaltine with Peak milk.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "bf10",
    "name": "Baguette (Plain)",
    "aliases": [
      "french bread",
      "pain"
    ],
    "category": "Breakfast Foods",
    "calories": 260,
    "protein": 9,
    "carbs": 52,
    "fat": 1,
    "servingSizeText": "1/2 baguette (100g)",
    "confidenceLevel": "High",
    "preparationNotes": "Staple bread.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "bf11",
    "name": "Butter Bread",
    "aliases": [
      "pain beurre"
    ],
    "category": "Breakfast Foods",
    "calories": 360,
    "protein": 9,
    "carbs": 52,
    "fat": 12,
    "servingSizeText": "1/2 baguette with butter",
    "confidenceLevel": "Medium",
    "preparationNotes": "Butter or margarine added.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "bf12",
    "name": "Choco Bread",
    "aliases": [
      "pain choco",
      "bread and chocolate"
    ],
    "category": "Breakfast Foods",
    "calories": 400,
    "protein": 10,
    "carbs": 65,
    "fat": 12,
    "servingSizeText": "1/2 baguette with chocolate spread",
    "confidenceLevel": "Medium",
    "preparationNotes": "Usually made with Chococam Tartina or Nutella.",
    "popularity": "Very Common",
    "fiber": 1,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "bf13",
    "name": "Sardine and Bread",
    "aliases": [
      "pain sardine"
    ],
    "category": "Breakfast Foods",
    "calories": 420,
    "protein": 20,
    "carbs": 53,
    "fat": 15,
    "servingSizeText": "1/2 baguette + 1/2 tin sardine",
    "confidenceLevel": "High",
    "preparationNotes": "Canned sardines in oil.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "bf14",
    "name": "Plantain Porridge",
    "aliases": [
      "sese plantain",
      "turning plantain"
    ],
    "category": "Breakfast Foods",
    "calories": 450,
    "protein": 10,
    "carbs": 65,
    "fat": 18,
    "servingSizeText": "1 plate (300g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Plantain mashed with palm oil.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "Very calorie dense"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Occasional",
    "satietyScore": 50,
    "healthScore": 70,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "bf15",
    "name": "Pancakes",
    "aliases": [
      "crepes",
      "drop scone"
    ],
    "category": "Breakfast Foods",
    "calories": 300,
    "protein": 8,
    "carbs": 45,
    "fat": 10,
    "servingSizeText": "3 medium pancakes (150g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Cameroonian style pancakes (crepes).",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "cp1",
    "name": "Indomie and Egg",
    "aliases": [
      "noodles and egg",
      "maggi",
      "instant noodles"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 480,
    "protein": 18,
    "carbs": 55,
    "fat": 22,
    "servingSizeText": "1 pack noodles + 1 fried egg",
    "confidenceLevel": "High",
    "preparationNotes": "Very common student meal. (Combo Meal - do not log components separately format)",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "cp2",
    "name": "Rice and Stew",
    "aliases": [
      "tomato stew",
      "rice"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 550,
    "protein": 15,
    "carbs": 80,
    "fat": 18,
    "servingSizeText": "1 plate (400g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Standard campus cafeteria food. (Combo Meal - do not log components separately format)",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "cp3",
    "name": "Jollof Rice",
    "aliases": [
      "jollof",
      "jollof and chicken"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 450,
    "protein": 12,
    "carbs": 70,
    "fat": 14,
    "servingSizeText": "1 plate (300g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Cooked in tomato broth.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "cp4",
    "name": "Fried Rice",
    "aliases": [
      "fried rice"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 480,
    "protein": 14,
    "carbs": 68,
    "fat": 16,
    "servingSizeText": "1 plate (300g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Contains mixed veggies and oil.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High oil/fat content",
      "Calorie dense"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "Boiled or grilled rice"
    ],
    "frequency": "Rarely",
    "satietyScore": 80,
    "healthScore": 65,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "cp5",
    "name": "Spaghetti and Stew",
    "aliases": [
      "spag",
      "pasta"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 520,
    "protein": 16,
    "carbs": 85,
    "fat": 12,
    "servingSizeText": "1 plate (350g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Boiled pasta with tomato stew. (Combo Meal - do not log components separately format)",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "cp6",
    "name": "Beans and Plantain",
    "aliases": [
      "beans and dodo"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 550,
    "protein": 20,
    "carbs": 85,
    "fat": 15,
    "servingSizeText": "1 plate (350g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Fried plantain with stewed beans. (Combo Meal - do not log components separately format)",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "cp7",
    "name": "Corn Chaff",
    "aliases": [
      "corn and beans"
    ],
    "category": "Campus Meals",
    "calories": 380,
    "protein": 16,
    "carbs": 65,
    "fat": 8,
    "servingSizeText": "1 bowl (350g)",
    "confidenceLevel": "High",
    "preparationNotes": "Boiled corn and beans, healthy and filling.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Moderate to energy-dense; portion size determines how it fits your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "cp8",
    "name": "Mashed Potatoes and Eggs",
    "aliases": [
      "pomme pille"
    ],
    "category": "Campus Meals",
    "calories": 450,
    "protein": 18,
    "carbs": 55,
    "fat": 18,
    "servingSizeText": "1 plate (300g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Potatoes mashed with oil/butter and eggs. (Combo Meal - do not log components separately format)",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "cp9",
    "name": "Rice and Beans",
    "aliases": [
      "wake",
      "rice & beans"
    ],
    "category": "Campus Meals",
    "calories": 450,
    "protein": 18,
    "carbs": 85,
    "fat": 5,
    "servingSizeText": "1 plate (300g)",
    "confidenceLevel": "High",
    "preparationNotes": "Mixed rice and beans. (Combo Meal - do not log components separately format)",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "cp10",
    "name": "Garri and Groundnut",
    "aliases": [
      "drinking garri",
      "garri soaking"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 350,
    "protein": 12,
    "carbs": 60,
    "fat": 10,
    "servingSizeText": "1 bowl (100g garri + 30g peanuts)",
    "confidenceLevel": "High",
    "preparationNotes": "Student survival food. Sugar adds more calories. (Combo Meal - do not log components separately format)",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "cp11",
    "name": "Eru and Water Fufu",
    "aliases": [
      "eru and fufu"
    ],
    "category": "Campus Meals",
    "calories": 780,
    "protein": 27,
    "carbs": 90,
    "fat": 35,
    "servingSizeText": "1 standard meal portion",
    "confidenceLevel": "Medium",
    "preparationNotes": "Combined meal. (Combo Meal - do not log components separately format)",
    "popularity": "Occasional",
    "fiber": 5,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Fish",
      "Beef"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 100,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "cp12",
    "name": "Ndole and Plantain",
    "aliases": [
      "ndole plantain"
    ],
    "category": "Campus Meals",
    "calories": 640,
    "protein": 30,
    "carbs": 70,
    "fat": 30,
    "servingSizeText": "1 standard meal portion",
    "confidenceLevel": "Medium",
    "preparationNotes": "Combined meal. (Combo Meal - do not log components separately format)",
    "popularity": "Common",
    "fiber": 5,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Fish",
      "Beef"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 100,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "cp13",
    "name": "Koki and Boxed Juice",
    "aliases": [
      "koki"
    ],
    "category": "Campus Meals",
    "calories": 500,
    "protein": 18,
    "carbs": 65,
    "fat": 15,
    "servingSizeText": "1 slice Koki + 1 juice box",
    "confidenceLevel": "Medium",
    "preparationNotes": "Quick campus lunch. (Combo Meal - do not log components separately format)",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 25,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High added sugar",
      "Low satiety"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "Water",
      "Unsweetened Tea"
    ],
    "frequency": "Rarely",
    "satietyScore": 60,
    "healthScore": 65,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "cp14",
    "name": "Shawarma",
    "aliases": [
      "chawarma",
      "wrap"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 600,
    "protein": 25,
    "carbs": 45,
    "fat": 35,
    "servingSizeText": "1 large wrap",
    "confidenceLevel": "Low",
    "preparationNotes": "Contains mayo, meat, and fries inside.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "cp15",
    "name": "Burger",
    "aliases": [
      "hamburger",
      "beef burger"
    ],
    "category": "Campus Meals",
    "calories": 500,
    "protein": 20,
    "carbs": 40,
    "fat": 25,
    "servingSizeText": "1 burger",
    "confidenceLevel": "Medium",
    "preparationNotes": "Cafeteria burger.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "sf1",
    "name": "Suya",
    "aliases": [
      "soya",
      "meat skewers",
      "beef kebab"
    ],
    "category": "Street Foods",
    "calories": 320,
    "protein": 35,
    "carbs": 5,
    "fat": 18,
    "servingSizeText": "2 sticks (150g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Spicy grilled beef.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Grilled"
  },
  {
    "id": "sf2",
    "name": "Roasted Fish",
    "aliases": [
      "poisson braisé",
      "grilled fish"
    ],
    "category": "Street Foods",
    "calories": 320,
    "protein": 45,
    "carbs": 2,
    "fat": 15,
    "servingSizeText": "1 medium fish (250g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Often served with miondo or plantain.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Roasted"
  },
  {
    "id": "sf3",
    "name": "Roasted Pork",
    "aliases": [
      "porc braisé",
      "pork"
    ],
    "category": "Street Foods",
    "calories": 450,
    "protein": 30,
    "carbs": 0,
    "fat": 35,
    "servingSizeText": "1 portion (200g)",
    "confidenceLevel": "Low",
    "preparationNotes": "Very high fat content.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0,
    "sodium": 180,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Roasted"
  },
  {
    "id": "sf4",
    "name": "Roasted Plantain with Plum",
    "aliases": [
      "plantain grille",
      "safou"
    ],
    "category": "Street Foods",
    "calories": 350,
    "protein": 4,
    "carbs": 55,
    "fat": 15,
    "servingSizeText": "1 plantain + 2 plums (safou)",
    "confidenceLevel": "High",
    "preparationNotes": "Safou (African plum) is rich in healthy fats.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Roasted"
  },
  {
    "id": "sf5",
    "name": "Puff Puff",
    "aliases": [
      "beignets",
      "puff-puff",
      "makala"
    ],
    "category": "Street Foods",
    "calories": 320,
    "protein": 5,
    "carbs": 50,
    "fat": 12,
    "servingSizeText": "5 medium pieces (100g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Deep-fried dough.",
    "popularity": "Very Common",
    "fiber": 1,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High oil/fat content",
      "Calorie dense"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "Boiled or grilled puff puff"
    ],
    "frequency": "Rarely",
    "satietyScore": 50,
    "healthScore": 50,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High in calories and may slow down weight loss."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "sf6",
    "name": "Kati Kati",
    "aliases": [
      "chicken kati kati"
    ],
    "category": "Street Foods",
    "calories": 380,
    "protein": 35,
    "carbs": 5,
    "fat": 25,
    "servingSizeText": "1 portion (250g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Traditional smoked/roasted chicken with oil.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Roasted"
  },
  {
    "id": "sf7",
    "name": "Soya Soya",
    "aliases": [
      "soya chunks",
      "tvp"
    ],
    "category": "Street Foods",
    "calories": 150,
    "protein": 25,
    "carbs": 10,
    "fat": 2,
    "servingSizeText": "1 stick/portion",
    "confidenceLevel": "High",
    "preparationNotes": "Grilled textured vegetable protein.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Grilled"
  },
  {
    "id": "sf9",
    "name": "Boiled Groundnuts",
    "aliases": [
      "fresh peanuts",
      "boiled peanuts"
    ],
    "category": "Street Foods",
    "calories": 250,
    "protein": 10,
    "carbs": 12,
    "fat": 18,
    "servingSizeText": "1 cup/handful (80g)",
    "confidenceLevel": "High",
    "preparationNotes": "Healthy street snack.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "sf10",
    "name": "Roasted Corn",
    "aliases": [
      "maïs braisé",
      "grilled corn"
    ],
    "category": "Street Foods",
    "calories": 150,
    "protein": 5,
    "carbs": 32,
    "fat": 2,
    "servingSizeText": "1 ear of corn",
    "confidenceLevel": "High",
    "preparationNotes": "Common rainy season snack.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Roasted"
  },
  {
    "id": "sf11",
    "name": "Fried Yam",
    "aliases": [
      "igname frite",
      "yam chips"
    ],
    "category": "Street Foods",
    "calories": 350,
    "protein": 4,
    "carbs": 50,
    "fat": 15,
    "servingSizeText": "1 portion (150g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Deep fried yam.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High oil/fat content",
      "Calorie dense"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "Boiled or grilled yam"
    ],
    "frequency": "Rarely",
    "satietyScore": 50,
    "healthScore": 50,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High in calories and may slow down weight loss."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "sf12",
    "name": "Fried Potatoes",
    "aliases": [
      "french fries",
      "chips"
    ],
    "category": "Street Foods",
    "calories": 380,
    "protein": 4,
    "carbs": 45,
    "fat": 20,
    "servingSizeText": "1 portion (150g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Standard deep-fried potatoes.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High oil/fat content",
      "Calorie dense"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "Boiled or grilled potatoes"
    ],
    "frequency": "Rarely",
    "satietyScore": 50,
    "healthScore": 50,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High in calories and may slow down weight loss."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "sf13",
    "name": "Fish Roll",
    "aliases": [
      "fish pie"
    ],
    "category": "Street Foods",
    "calories": 300,
    "protein": 8,
    "carbs": 35,
    "fat": 14,
    "servingSizeText": "1 pastry",
    "confidenceLevel": "Low",
    "preparationNotes": "Fried pastry filled with spiced fish.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "sf14",
    "name": "Egg Roll",
    "aliases": [
      "scotch egg"
    ],
    "category": "Street Foods",
    "calories": 280,
    "protein": 10,
    "carbs": 25,
    "fat": 15,
    "servingSizeText": "1 roll",
    "confidenceLevel": "Medium",
    "preparationNotes": "Boiled egg wrapped in dough and fried.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "sf15",
    "name": "Meat Pie",
    "aliases": [
      "pate viande"
    ],
    "category": "Street Foods",
    "calories": 350,
    "protein": 12,
    "carbs": 40,
    "fat": 18,
    "servingSizeText": "1 pie",
    "confidenceLevel": "Low",
    "preparationNotes": "Baked pastry with minced meat.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "td1",
    "name": "Koki",
    "aliases": [
      "koki beans",
      "gateau de haricot"
    ],
    "category": "Traditional Dishes",
    "calories": 350,
    "protein": 18,
    "carbs": 40,
    "fat": 15,
    "servingSizeText": "1 slice/wrap (200g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Mashed black-eyed peas steamed in palm oil.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Moderate to energy-dense; portion size determines how it fits your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "td2",
    "name": "Ekwang",
    "aliases": [
      "ekwang",
      "cocoyam"
    ],
    "category": "Traditional Dishes",
    "calories": 420,
    "protein": 20,
    "carbs": 45,
    "fat": 20,
    "servingSizeText": "1 bowl (350g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Grated cocoyam wrapped in leaves.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "td3",
    "name": "Sangah",
    "aliases": [
      "sanga"
    ],
    "category": "Traditional Dishes",
    "calories": 350,
    "protein": 12,
    "carbs": 45,
    "fat": 15,
    "servingSizeText": "1 bowl (350g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Corn, cassava leaves, and palm nut juice.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Moderate to energy-dense; portion size determines how it fits your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "td4",
    "name": "Poulet DG",
    "aliases": [
      "chicken dg"
    ],
    "category": "Traditional Dishes",
    "calories": 550,
    "protein": 35,
    "carbs": 45,
    "fat": 25,
    "servingSizeText": "1 plate (350g)",
    "confidenceLevel": "Low",
    "preparationNotes": "Chicken, plantains, and veggies mixed. Calories highly variable.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "td5",
    "name": "Ndole with Meat",
    "aliases": [
      "ndole viande"
    ],
    "category": "Traditional Dishes",
    "calories": 500,
    "protein": 35,
    "carbs": 15,
    "fat": 35,
    "servingSizeText": "1 bowl (300g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Ndole made with beef.",
    "popularity": "Very Common",
    "fiber": 5,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Fish",
      "Beef"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 100,
    "healthScore": 95,
    "foodType": "Duplicate",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "td6",
    "name": "Achu and Yellow Soup",
    "aliases": [
      "achu combo"
    ],
    "category": "Traditional Dishes",
    "calories": 650,
    "protein": 15,
    "carbs": 98,
    "fat": 21,
    "servingSizeText": "1 plate full meal",
    "confidenceLevel": "Medium",
    "preparationNotes": "Achu meal combo.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "td7",
    "name": "Koki Corn",
    "aliases": [
      "corn pudding"
    ],
    "category": "Traditional Dishes",
    "calories": 300,
    "protein": 8,
    "carbs": 55,
    "fat": 8,
    "servingSizeText": "1 wrap (200g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Mashed fresh corn steamed.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "td10",
    "name": "Mintumba",
    "aliases": [
      "mintoumba"
    ],
    "category": "Traditional Dishes",
    "calories": 380,
    "protein": 5,
    "carbs": 70,
    "fat": 10,
    "servingSizeText": "1 wrap (150g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Cassava and palm oil cake.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "td11",
    "name": "Mitumba",
    "aliases": [
      "mitoumba"
    ],
    "category": "Traditional Dishes",
    "calories": 380,
    "protein": 5,
    "carbs": 70,
    "fat": 10,
    "servingSizeText": "1 wrap",
    "confidenceLevel": "Medium",
    "preparationNotes": "Bassa traditional dish.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "td19",
    "name": "Ero",
    "aliases": [
      "ero sauce"
    ],
    "category": "Traditional Dishes",
    "calories": 450,
    "protein": 25,
    "carbs": 10,
    "fat": 35,
    "servingSizeText": "1 bowl",
    "confidenceLevel": "Medium",
    "preparationNotes": "Eru variant.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "td20",
    "name": "Domba",
    "aliases": [
      "domba"
    ],
    "category": "Traditional Dishes",
    "calories": 250,
    "protein": 30,
    "carbs": 2,
    "fat": 10,
    "servingSizeText": "1 wrap",
    "confidenceLevel": "Medium",
    "preparationNotes": "Fish steamed in leaves.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "sn1",
    "name": "Plantain Chips",
    "aliases": [
      "chips",
      "crisps"
    ],
    "category": "Snacks",
    "calories": 250,
    "protein": 1,
    "carbs": 30,
    "fat": 14,
    "servingSizeText": "1 small pack (50g)",
    "confidenceLevel": "High",
    "preparationNotes": "Deep dried plantains.",
    "popularity": "Very Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "sn2",
    "name": "Roasted Groundnuts",
    "aliases": [
      "peanuts",
      "arachide"
    ],
    "category": "Snacks",
    "calories": 280,
    "protein": 12,
    "carbs": 8,
    "fat": 24,
    "servingSizeText": "1 handful/bottle cap (50g)",
    "confidenceLevel": "High",
    "preparationNotes": "Dry roasted peanuts.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Roasted"
  },
  {
    "id": "sn3",
    "name": "Caramelized Peanuts",
    "aliases": [
      "groundnut sweet",
      "arachide au sucre"
    ],
    "category": "Snacks",
    "calories": 350,
    "protein": 10,
    "carbs": 35,
    "fat": 20,
    "servingSizeText": "1 pack (70g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Sugar coated peanuts.",
    "popularity": "Common",
    "fiber": 1,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "sn4",
    "name": "Chin Chin",
    "aliases": [
      "croquettes"
    ],
    "category": "Snacks",
    "calories": 480,
    "protein": 8,
    "carbs": 65,
    "fat": 22,
    "servingSizeText": "1 cup (100g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Fried crunchy dough.",
    "popularity": "Common",
    "fiber": 1,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "Very calorie dense"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Occasional",
    "satietyScore": 50,
    "healthScore": 70,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "sn5",
    "name": "Kuli Kuli",
    "aliases": [
      "groundnut cake"
    ],
    "category": "Snacks",
    "calories": 200,
    "protein": 15,
    "carbs": 10,
    "fat": 12,
    "servingSizeText": "5 pieces (50g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Made from peanut paste after oil extraction.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "sn6",
    "name": "Caravelle / Biscuit",
    "aliases": [
      "cookies",
      "biscuit"
    ],
    "category": "Snacks",
    "calories": 220,
    "protein": 3,
    "carbs": 35,
    "fat": 8,
    "servingSizeText": "1 small pack (50g)",
    "confidenceLevel": "High",
    "preparationNotes": "Store-bought sweet biscuits.",
    "popularity": "Occasional",
    "fiber": 1,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "sn7",
    "name": "Gongoli",
    "aliases": [
      "gongoli"
    ],
    "category": "Snacks",
    "calories": 150,
    "protein": 2,
    "carbs": 35,
    "fat": 0,
    "servingSizeText": "1 piece",
    "confidenceLevel": "Low",
    "preparationNotes": "Traditional hard candy.",
    "popularity": "Rare",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "sn8",
    "name": "Popcorn",
    "aliases": [
      "maïs soufflé",
      "pop corn"
    ],
    "category": "Snacks",
    "calories": 150,
    "protein": 3,
    "carbs": 25,
    "fat": 5,
    "servingSizeText": "1 small bag (35g)",
    "confidenceLevel": "High",
    "preparationNotes": "Street popcorn.",
    "popularity": "Common",
    "fiber": 3,
    "sugar": 1,
    "sodium": 120,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "sn9",
    "name": "Coconut Chunks",
    "aliases": [
      "coconut",
      "noix de coco"
    ],
    "category": "Snacks",
    "calories": 180,
    "protein": 1,
    "carbs": 7,
    "fat": 16,
    "servingSizeText": "1 piece (50g)",
    "confidenceLevel": "High",
    "preparationNotes": "Fresh raw coconut meat.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "sn10",
    "name": "Dates",
    "aliases": [
      "dattes"
    ],
    "category": "Snacks",
    "calories": 140,
    "protein": 1,
    "carbs": 38,
    "fat": 0,
    "servingSizeText": "5 dates (50g)",
    "confidenceLevel": "High",
    "preparationNotes": "Dried dates.",
    "popularity": "Occasional",
    "fiber": 1,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "sn11",
    "name": "Tiger Nuts",
    "aliases": [
      "pois sucrés",
      "tiger nut"
    ],
    "category": "Snacks",
    "calories": 200,
    "protein": 3,
    "carbs": 25,
    "fat": 10,
    "servingSizeText": "1 handful (50g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Chewy tubers.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "sn12",
    "name": "African Walnut",
    "aliases": [
      "ndoo",
      "kasoa"
    ],
    "category": "Snacks",
    "calories": 180,
    "protein": 6,
    "carbs": 8,
    "fat": 15,
    "servingSizeText": "10 nuts",
    "confidenceLevel": "Low",
    "preparationNotes": "Boiled walnuts.",
    "popularity": "Rare",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "sn13",
    "name": "Fresh Milk Candies",
    "aliases": [
      "bonbon lait"
    ],
    "category": "Snacks",
    "calories": 120,
    "protein": 2,
    "carbs": 20,
    "fat": 4,
    "servingSizeText": "3 candies",
    "confidenceLevel": "Medium",
    "preparationNotes": "Condensed milk sweets.",
    "popularity": "Common",
    "fiber": 1,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [
      "High Sugar"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Rarely",
    "satietyScore": 50,
    "healthScore": 25,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Sweet treat; enjoy occasionally in small portions."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Sweet treat; enjoy occasionally in small portions."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "sn14",
    "name": "Baton de Manioc (Small)",
    "aliases": [
      "miondo"
    ],
    "category": "Snacks",
    "calories": 120,
    "protein": 1,
    "carbs": 30,
    "fat": 0,
    "servingSizeText": "1 small stick",
    "confidenceLevel": "High",
    "preparationNotes": "As a snack.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "sn15",
    "name": "Ice Cream",
    "aliases": [
      "glace"
    ],
    "category": "Snacks",
    "calories": 250,
    "protein": 4,
    "carbs": 30,
    "fat": 12,
    "servingSizeText": "1 scoop/cup (100g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Supermarket or street ice cream.",
    "popularity": "Occasional",
    "fiber": 1,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [
      "High Sugar"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Rarely",
    "satietyScore": 50,
    "healthScore": 25,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Sweet treat; enjoy occasionally in small portions."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Sweet treat; enjoy occasionally in small portions."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "dr1",
    "name": "Folere",
    "aliases": [
      "foléré",
      "bissap",
      "zobo",
      "hibiscus juice"
    ],
    "category": "Drinks",
    "calories": 120,
    "protein": 0,
    "carbs": 30,
    "fat": 0,
    "servingSizeText": "1 bottle/glass (330ml)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Calories depend entirely on added sugar.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 26,
    "sodium": 15,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [
      "High Sugar"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Occasional",
    "satietyScore": 50,
    "healthScore": 35,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Contains significant added sugar without lasting fullness."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Contains significant added sugar; keep portions modest."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr2",
    "name": "Ginger Juice",
    "aliases": [
      "jus de gingembre",
      "djindja"
    ],
    "category": "Drinks",
    "calories": 150,
    "protein": 0,
    "carbs": 38,
    "fat": 0,
    "servingSizeText": "1 bottle (330ml)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Sweetened ginger drink.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 25,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High added sugar",
      "Low satiety"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "Water",
      "Unsweetened Tea"
    ],
    "frequency": "Rarely",
    "satietyScore": 30,
    "healthScore": 50,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High in calories and may slow down weight loss."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr3",
    "name": "Baobab Juice",
    "aliases": [
      "jus de bouye",
      "baobab"
    ],
    "category": "Drinks",
    "calories": 180,
    "protein": 2,
    "carbs": 42,
    "fat": 1,
    "servingSizeText": "1 bottle (330ml)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Rich and sweet.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 25,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High added sugar",
      "Low satiety"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "Water",
      "Unsweetened Tea"
    ],
    "frequency": "Rarely",
    "satietyScore": 30,
    "healthScore": 50,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High in calories and may slow down weight loss."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr4",
    "name": "Soda / Soft Drink",
    "aliases": [
      "coca cola",
      "fanta",
      "sprite",
      "top",
      "d'jino"
    ],
    "category": "Drinks",
    "calories": 140,
    "protein": 0,
    "carbs": 35,
    "fat": 0,
    "servingSizeText": "1 bottle/can (330ml)",
    "confidenceLevel": "High",
    "preparationNotes": "Standard sugary soda.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 25,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High added sugar",
      "Low satiety"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "Water",
      "Unsweetened Tea"
    ],
    "frequency": "Rarely",
    "satietyScore": 30,
    "healthScore": 50,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High in calories and may slow down weight loss."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr5",
    "name": "Malt Drink",
    "aliases": [
      "malta",
      "maltina",
      "malta guinness"
    ],
    "category": "Drinks",
    "calories": 180,
    "protein": 1,
    "carbs": 40,
    "fat": 0,
    "servingSizeText": "1 bottle (330ml)",
    "confidenceLevel": "High",
    "preparationNotes": "Non-alcoholic malt beverage.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 36,
    "sodium": 20,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [
      "High Sugar"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Occasional",
    "satietyScore": 50,
    "healthScore": 35,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Contains significant added sugar without lasting fullness."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Contains significant added sugar; keep portions modest."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr6",
    "name": "Beer",
    "aliases": [
      "bière",
      "33 export",
      "mutzig",
      "kadji"
    ],
    "category": "Drinks",
    "calories": 220,
    "protein": 2,
    "carbs": 15,
    "fat": 0,
    "servingSizeText": "1 large bottle (650ml)",
    "confidenceLevel": "High",
    "preparationNotes": "Standard Cameroonian large beer format.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [
      "Alcohol",
      "Empty Calories"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Rarely",
    "satietyScore": 50,
    "healthScore": 20,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Adds alcohol calories without satiety."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Alcohol adds liquid calories quickly; enjoy rarely."
      },
      "Gain Weight": {
        "level": "Poor",
        "reason": "Not a nutritious source of calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol can impair recovery and adds empty calories."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage; limit intake or avoid."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr7",
    "name": "Fresh Pineapple Juice",
    "aliases": [
      "jus d'ananas"
    ],
    "category": "Drinks",
    "calories": 130,
    "protein": 1,
    "carbs": 32,
    "fat": 0,
    "servingSizeText": "1 glass (250ml)",
    "confidenceLevel": "High",
    "preparationNotes": "No added sugar.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 25,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High added sugar",
      "Low satiety"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "Water",
      "Unsweetened Tea"
    ],
    "frequency": "Rarely",
    "satietyScore": 30,
    "healthScore": 50,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High in calories and may slow down weight loss."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr8",
    "name": "Soya Milk",
    "aliases": [
      "lait de soja",
      "soy milk"
    ],
    "category": "Drinks",
    "calories": 100,
    "protein": 7,
    "carbs": 12,
    "fat": 4,
    "servingSizeText": "1 glass (250ml)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Home-made or street bought, slightly sweetened.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr9",
    "name": "Palm Wine",
    "aliases": [
      "matango",
      "vin de palme"
    ],
    "category": "Drinks",
    "calories": 150,
    "protein": 1,
    "carbs": 20,
    "fat": 0,
    "servingSizeText": "1 glass (300ml)",
    "confidenceLevel": "Low",
    "preparationNotes": "Naturally fermented.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [
      "Alcohol",
      "Empty Calories"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Rarely",
    "satietyScore": 50,
    "healthScore": 20,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Adds alcohol calories without satiety."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Alcohol adds liquid calories quickly; enjoy rarely."
      },
      "Gain Weight": {
        "level": "Poor",
        "reason": "Not a nutritious source of calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol can impair recovery and adds empty calories."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage; limit intake or avoid."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr10",
    "name": "Lemonade",
    "aliases": [
      "jus de citron"
    ],
    "category": "Drinks",
    "calories": 110,
    "protein": 0,
    "carbs": 28,
    "fat": 0,
    "servingSizeText": "1 glass (250ml)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Water, lemon, sugar.",
    "popularity": "Occasional",
    "fiber": 0,
    "sugar": 26,
    "sodium": 10,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [
      "High Sugar"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Occasional",
    "satietyScore": 50,
    "healthScore": 35,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Contains significant added sugar without lasting fullness."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Contains significant added sugar; keep portions modest."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr11",
    "name": "Kossam",
    "aliases": [
      "lait caillé",
      "yogurt",
      "yoghurt"
    ],
    "category": "Drinks",
    "calories": 180,
    "protein": 8,
    "carbs": 25,
    "fat": 6,
    "servingSizeText": "1 cup (250ml)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Local sweetened fermented milk.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr12",
    "name": "Water",
    "aliases": [
      "tangui",
      "supermont",
      "eau"
    ],
    "category": "Drinks",
    "calories": 0,
    "protein": 0,
    "carbs": 0,
    "fat": 0,
    "servingSizeText": "1 bottle (1.5L)",
    "confidenceLevel": "High",
    "preparationNotes": "Zero calories.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0,
    "sodium": 0,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Calorie-free hydration."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Essential hydration, though it adds no calories."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr13",
    "name": "Energy Drink",
    "aliases": [
      "xxl",
      "red bull"
    ],
    "category": "Drinks",
    "calories": 160,
    "protein": 0,
    "carbs": 40,
    "fat": 0,
    "servingSizeText": "1 can (330ml)",
    "confidenceLevel": "High",
    "preparationNotes": "High sugar and caffeine.",
    "popularity": "Occasional",
    "fiber": 0,
    "sugar": 38,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [
      "High Sugar",
      "Caffeine"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Rarely",
    "satietyScore": 50,
    "healthScore": 20,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High in added sugar and stimulants; enjoy rarely."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "High in added sugar and stimulants; enjoy rarely."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr14",
    "name": "Boxed Fruit Juice",
    "aliases": [
      "ceres",
      "pressea"
    ],
    "category": "Drinks",
    "calories": 120,
    "protein": 0,
    "carbs": 30,
    "fat": 0,
    "servingSizeText": "1 glass (250ml)",
    "confidenceLevel": "High",
    "preparationNotes": "Commercial fruit juice.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 25,
    "sodium": 100,
    "bestFor": [
      "General Energy"
    ],
    "concerns": [
      "High added sugar",
      "Low satiety"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "Water",
      "Unsweetened Tea"
    ],
    "frequency": "Rarely",
    "satietyScore": 30,
    "healthScore": 50,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High in calories and may slow down weight loss."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr15",
    "name": "Black Coffee",
    "aliases": [
      "café",
      "nescafe"
    ],
    "category": "Drinks",
    "calories": 5,
    "protein": 0,
    "carbs": 1,
    "fat": 0,
    "servingSizeText": "1 cup",
    "confidenceLevel": "High",
    "preparationNotes": "No sugar or milk.",
    "popularity": "Occasional",
    "fiber": 0,
    "sugar": 0,
    "sodium": 5,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "fr1",
    "name": "Banana",
    "aliases": [
      "banane douce"
    ],
    "category": "Fruits",
    "calories": 105,
    "protein": 1.3,
    "carbs": 27,
    "fat": 0.3,
    "servingSizeText": "1 medium banana (118g)",
    "confidenceLevel": "High",
    "preparationNotes": "Common campus snack.",
    "popularity": "Common",
    "fiber": 1,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "fr2",
    "name": "Mango",
    "aliases": [
      "mangue"
    ],
    "category": "Fruits",
    "calories": 135,
    "protein": 1,
    "carbs": 35,
    "fat": 0.5,
    "servingSizeText": "1 medium fruit (200g)",
    "confidenceLevel": "High",
    "preparationNotes": "Seasonal favorite.",
    "popularity": "Common",
    "fiber": 1,
    "sodium": 100,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "fr3",
    "name": "Pineapple",
    "aliases": [
      "ananas"
    ],
    "category": "Fruits",
    "calories": 80,
    "protein": 1,
    "carbs": 21,
    "fat": 0.2,
    "servingSizeText": "1 cup chunks (165g)",
    "confidenceLevel": "High",
    "preparationNotes": "Fresh cut.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "fr4",
    "name": "Papaya",
    "aliases": [
      "pawpaw",
      "papaye"
    ],
    "category": "Fruits",
    "calories": 60,
    "protein": 0.8,
    "carbs": 15,
    "fat": 0.2,
    "servingSizeText": "1 cup chunks (145g)",
    "confidenceLevel": "High",
    "preparationNotes": "Low calorie fruit.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "fr5",
    "name": "Watermelon",
    "aliases": [
      "pastèque"
    ],
    "category": "Fruits",
    "calories": 45,
    "protein": 1,
    "carbs": 11,
    "fat": 0.2,
    "servingSizeText": "1 slice/cup (150g)",
    "confidenceLevel": "High",
    "preparationNotes": "Very hydrating.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "fr6",
    "name": "Avocado",
    "aliases": [
      "avocat",
      "pear"
    ],
    "category": "Fruits",
    "calories": 240,
    "protein": 3,
    "carbs": 12,
    "fat": 22,
    "servingSizeText": "1/2 medium avocado (150g)",
    "confidenceLevel": "High",
    "preparationNotes": "Very common in Cameroon, high healthy fat.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "fr7",
    "name": "Orange",
    "aliases": [
      "orange"
    ],
    "category": "Fruits",
    "calories": 60,
    "protein": 1.2,
    "carbs": 15,
    "fat": 0.2,
    "servingSizeText": "1 medium (130g)",
    "confidenceLevel": "High",
    "preparationNotes": "Peeled or sucked for juice.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "fr8",
    "name": "Guava",
    "aliases": [
      "goyave"
    ],
    "category": "Fruits",
    "calories": 40,
    "protein": 1.4,
    "carbs": 8,
    "fat": 0.5,
    "servingSizeText": "1 medium (55g)",
    "confidenceLevel": "High",
    "preparationNotes": "Rich in Vitamin C.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "fr9",
    "name": "African Plum (Safou)",
    "aliases": [
      "safou",
      "prune"
    ],
    "category": "Fruits",
    "calories": 150,
    "protein": 2,
    "carbs": 5,
    "fat": 14,
    "servingSizeText": "2 boiled/roasted plums",
    "confidenceLevel": "Medium",
    "preparationNotes": "High fat content, very filing.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "fr10",
    "name": "Coconut Water",
    "aliases": [
      "eau de coco"
    ],
    "category": "Fruits",
    "calories": 45,
    "protein": 1,
    "carbs": 9,
    "fat": 0.5,
    "servingSizeText": "1 cup (240ml)",
    "confidenceLevel": "High",
    "preparationNotes": "Natural hydrator.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "pr1",
    "name": "Chicken Breast",
    "aliases": [
      "blanc de poulet"
    ],
    "category": "Protein Sources",
    "calories": 165,
    "protein": 31,
    "carbs": 0,
    "fat": 3.6,
    "servingSizeText": "100g cooked",
    "confidenceLevel": "High",
    "preparationNotes": "Lean protein.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0,
    "sodium": 74,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "pr2",
    "name": "Chicken Leg / Thigh",
    "aliases": [
      "cuisse de poulet"
    ],
    "category": "Protein Sources",
    "calories": 210,
    "protein": 24,
    "carbs": 0,
    "fat": 12,
    "servingSizeText": "100g cooked",
    "confidenceLevel": "High",
    "preparationNotes": "Contains more fat than breast.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0,
    "sodium": 84,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "pr3",
    "name": "Beef (Lean)",
    "aliases": [
      "viande de boeuf"
    ],
    "category": "Protein Sources",
    "calories": 250,
    "protein": 26,
    "carbs": 0,
    "fat": 15,
    "servingSizeText": "100g cooked",
    "confidenceLevel": "Medium",
    "preparationNotes": "Typical stewing beef.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0,
    "sodium": 72,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "pr4",
    "name": "Goat Meat",
    "aliases": [
      "viande de chèvre"
    ],
    "category": "Protein Sources",
    "calories": 143,
    "protein": 27,
    "carbs": 0,
    "fat": 3,
    "servingSizeText": "100g cooked",
    "confidenceLevel": "High",
    "preparationNotes": "Lean red meat.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0,
    "sodium": 86,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "pr5",
    "name": "Pork (Fatty)",
    "aliases": [
      "viande de porc"
    ],
    "category": "Protein Sources",
    "calories": 300,
    "protein": 20,
    "carbs": 0,
    "fat": 24,
    "servingSizeText": "100g cooked",
    "confidenceLevel": "Low",
    "preparationNotes": "Commonly roasted or stewed.",
    "popularity": "Occasional",
    "fiber": 0,
    "sugar": 0,
    "sodium": 65,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Roasted"
  },
  {
    "id": "pr6",
    "name": "Fresh Fish (Tilapia/Mackerel)",
    "aliases": [
      "poisson frais"
    ],
    "category": "Protein Sources",
    "calories": 130,
    "protein": 26,
    "carbs": 0,
    "fat": 3,
    "servingSizeText": "100g cooked",
    "confidenceLevel": "High",
    "preparationNotes": "Lean protein.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0,
    "sodium": 60,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "pr7",
    "name": "Smoked Fish",
    "aliases": [
      "poisson fumé",
      "bonga fish"
    ],
    "category": "Protein Sources",
    "calories": 200,
    "protein": 40,
    "carbs": 0,
    "fat": 4,
    "servingSizeText": "100g dried",
    "confidenceLevel": "High",
    "preparationNotes": "Concentrated protein.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0,
    "sodium": 180,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Smoked / Dried"
  },
  {
    "id": "pr8",
    "name": "Dried Meat / Kilishi",
    "aliases": [
      "kilichi",
      "beef jerky"
    ],
    "category": "Protein Sources",
    "calories": 350,
    "protein": 50,
    "carbs": 10,
    "fat": 12,
    "servingSizeText": "100g",
    "confidenceLevel": "Medium",
    "preparationNotes": "Spiced dried beef.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Smoked / Dried"
  },
  {
    "id": "pr9",
    "name": "Tofu / Soya Cake",
    "aliases": [
      "tofu",
      "soya"
    ],
    "category": "Protein Sources",
    "calories": 140,
    "protein": 15,
    "carbs": 4,
    "fat": 8,
    "servingSizeText": "100g",
    "confidenceLevel": "High",
    "preparationNotes": "Plant based protein.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "pr10",
    "name": "Eggs (Raw/Boiled)",
    "aliases": [
      "oeufs"
    ],
    "category": "Protein Sources",
    "calories": 72,
    "protein": 6,
    "carbs": 0.4,
    "fat": 4.8,
    "servingSizeText": "1 large egg (50g)",
    "confidenceLevel": "High",
    "preparationNotes": "Standard egg.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0.2,
    "sodium": 62,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "pr11",
    "name": "Canned Sardines (in Oil)",
    "aliases": [
      "sardines"
    ],
    "category": "Protein Sources",
    "calories": 200,
    "protein": 24,
    "carbs": 0,
    "fat": 11,
    "servingSizeText": "1 tin (120g drained)",
    "confidenceLevel": "High",
    "preparationNotes": "Common campus food.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0,
    "sodium": 320,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Protein-rich; drain excess oil to keep calories moderate."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "pr12",
    "name": "Cow Skin (Kanda)",
    "aliases": [
      "kanda",
      "pomo",
      "peau de boeuf"
    ],
    "category": "Protein Sources",
    "calories": 100,
    "protein": 10,
    "carbs": 0,
    "fat": 5,
    "servingSizeText": "100g cooked",
    "confidenceLevel": "Medium",
    "preparationNotes": "Slightly lower protein quality.",
    "popularity": "Occasional",
    "fiber": 0,
    "sugar": 0,
    "sodium": 80,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "pr13",
    "name": "Snails",
    "aliases": [
      "escargots",
      "congo meat"
    ],
    "category": "Protein Sources",
    "calories": 90,
    "protein": 16,
    "carbs": 2,
    "fat": 1,
    "servingSizeText": "100g cooked",
    "confidenceLevel": "High",
    "preparationNotes": "Lean protein.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "pr14",
    "name": "Stockfish",
    "aliases": [
      "morue"
    ],
    "category": "Protein Sources",
    "calories": 210,
    "protein": 45,
    "carbs": 0,
    "fat": 2,
    "servingSizeText": "100g dried",
    "confidenceLevel": "Medium",
    "preparationNotes": "Used for soup flavoring.",
    "popularity": "Occasional",
    "fiber": 0,
    "sugar": 0,
    "sodium": 250,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "pr15",
    "name": "Cow Tripes (Muleba)",
    "aliases": [
      "towel",
      "tripes"
    ],
    "category": "Protein Sources",
    "calories": 100,
    "protein": 12,
    "carbs": 0,
    "fat": 4,
    "servingSizeText": "100g cooked",
    "confidenceLevel": "High",
    "preparationNotes": "Offal, common in soups.",
    "popularity": "Occasional",
    "fiber": 0,
    "sugar": 0,
    "sodium": 95,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Vegetables",
      "Salad"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low in calorie density and keeps you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "int1",
    "name": "Pizza (Slice)",
    "aliases": [
      "pizza"
    ],
    "category": "International",
    "calories": 285,
    "protein": 10,
    "carbs": 36,
    "fat": 10,
    "servingSizeText": "1 slice (100g)",
    "confidenceLevel": "Medium",
    "preparationNotes": "Restaurant food.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy",
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [
      "High Calorie Density",
      "Refined Carbs",
      "Saturated Fat"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Occasional",
    "satietyScore": 50,
    "healthScore": 40,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy occasionally with a vegetable side."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "int2",
    "name": "Apple",
    "aliases": [
      "pomme france"
    ],
    "category": "International",
    "calories": 95,
    "protein": 0.5,
    "carbs": 25,
    "fat": 0.3,
    "servingSizeText": "1 medium (182g)",
    "confidenceLevel": "High",
    "preparationNotes": "Imported fruit.",
    "popularity": "Occasional",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "int3",
    "name": "Mayonnaise",
    "aliases": [
      "mayo",
      "bama"
    ],
    "category": "International",
    "calories": 100,
    "protein": 0,
    "carbs": 0,
    "fat": 11,
    "servingSizeText": "1 tbsp (15g)",
    "confidenceLevel": "High",
    "preparationNotes": "Commonly added to bread and salads.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0,
    "sodium": 90,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [
      "High Fat",
      "High Calorie Density"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Occasional",
    "satietyScore": 50,
    "healthScore": 35,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High fat and calorie density; measure portions carefully."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Very energy-dense condiment; use sparingly."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "int4",
    "name": "Ketchup",
    "aliases": [
      "sauce tomate",
      "heinz"
    ],
    "category": "International",
    "calories": 20,
    "protein": 0,
    "carbs": 5,
    "fat": 0,
    "servingSizeText": "1 tbsp (15g)",
    "confidenceLevel": "High",
    "preparationNotes": "Condiment.",
    "popularity": "Common",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 50,
    "healthScore": 80,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "int5",
    "name": "Butter/Margarine",
    "aliases": [
      "beurre",
      "jadida",
      "blue band"
    ],
    "category": "International",
    "calories": 100,
    "protein": 0,
    "carbs": 0,
    "fat": 11,
    "servingSizeText": "1 tbsp (14g)",
    "confidenceLevel": "High",
    "preparationNotes": "Used for spreading.",
    "popularity": "Common",
    "fiber": 0,
    "sugar": 0,
    "sodium": 95,
    "bestFor": [
      "Weight Loss",
      "Healthy Eating"
    ],
    "concerns": [
      "High Fat",
      "High Calorie Density"
    ],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Occasional",
    "satietyScore": 50,
    "healthScore": 35,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High fat and calorie density; measure portions carefully."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Good for nutrients, but low in total energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Very energy-dense condiment; use sparingly."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "cp16",
    "name": "Beans and Bread (Haricot-Pain)",
    "aliases": [
      "haricot pain",
      "madame h"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 600,
    "protein": 22,
    "carbs": 90,
    "fat": 18,
    "servingSizeText": "1 portion (1/2 bread + beans)",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Student combo meal.",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "cp17",
    "name": "Spaghetti Omelette",
    "aliases": [
      "spag omelette",
      "spaghetti egg"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 550,
    "protein": 22,
    "carbs": 65,
    "fat": 20,
    "servingSizeText": "1 plate",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Street corner combo meal.",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Provides essential amino acids for muscle repair."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "cp18",
    "name": "Pap and Puff Puff",
    "aliases": [
      "bouillie makala",
      "pap and beignets"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 500,
    "protein": 10,
    "carbs": 80,
    "fat": 15,
    "servingSizeText": "1 bowl pap + 4 puff puff",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Classic student breakfast combo.",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "High oil/fat content",
      "Calorie dense",
      "Very calorie dense"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "Boiled or grilled pap and puff puff"
    ],
    "frequency": "Rarely",
    "satietyScore": 50,
    "healthScore": 40,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High in calories and may slow down weight loss."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy occasionally, but focus on whole foods."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "cp19",
    "name": "Macaroni Sauté",
    "aliases": [
      "macaroni",
      "fried mac"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 450,
    "protein": 12,
    "carbs": 70,
    "fat": 14,
    "servingSizeText": "1 plate",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Simple pan-fried pasta.",
    "fiber": 1,
    "sugar": 2,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "cp20",
    "name": "Director's Meal",
    "aliases": [
      "director's meal",
      "garri soaking"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 450,
    "protein": 15,
    "carbs": 75,
    "fat": 12,
    "servingSizeText": "1 bowl garri + peanuts + sugar + milk",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "\"Deluxe\" garri soaking with added milk.",
    "fiber": 1,
    "sodium": 100,
    "bestFor": [
      "Muscle Building",
      "Satiety",
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [],
    "pairings": [
      "Water",
      "Fresh Fruit"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 95,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Energy-dense dish; enjoy in moderate portions to fit your goal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in nutrients and supports overall health."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "cp21",
    "name": "Avocado and Bread",
    "aliases": [
      "pain avocat",
      "pear and bread"
    ],
    "category": "Frequently Eaten by Students",
    "calories": 420,
    "protein": 10,
    "carbs": 55,
    "fat": 20,
    "servingSizeText": "1/2 baguette + 1/2 avocado",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Simple, heavy breakfast.",
    "fiber": 1,
    "sugar": 2,
    "sodium": 600,
    "bestFor": [
      "Weight Gain",
      "Pre-workout Energy"
    ],
    "concerns": [
      "Very calorie dense"
    ],
    "pairings": [
      "Grilled Fish",
      "Boiled Eggs"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Occasional",
    "satietyScore": 50,
    "healthScore": 70,
    "foodType": "Combo",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Can be enjoyed in moderation."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Helps you easily reach your calorie surplus."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides necessary energy for workouts."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Provides good energy for daily activities."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "dr16",
    "name": "Coca-Cola (330ml Can)",
    "aliases": [
      "coke",
      "coca",
      "coca cola",
      "coca-cola",
      "coke can",
      "canette coca",
      "coca 330ml"
    ],
    "category": "Drinks",
    "calories": 139,
    "protein": 0,
    "carbs": 35,
    "fat": 0,
    "fiber": 0,
    "sugar": 35,
    "sodium": 15,
    "servingSizeText": "1 can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard chilled 330ml can of regular Coca-Cola.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink",
      "Low satiety"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Coca-Cola Zero / Diet Soda (330ml Can)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 15,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Liquid calories from added sugar without fullness."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Best kept occasional alongside water."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds quick carbs, though nutrient-poor."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein; mostly added sugar."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "High added sugar content."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr17",
    "name": "Coca-Cola (500ml Bottle)",
    "aliases": [
      "coke 500ml",
      "coca 500ml",
      "coca-cola bottle",
      "coca cola bottle",
      "bouteille coca",
      "coke bottle",
      "petit coca plastique"
    ],
    "category": "Drinks",
    "calories": 210,
    "protein": 0,
    "carbs": 53,
    "fat": 0,
    "fiber": 0,
    "sugar": 53,
    "sodium": 20,
    "servingSizeText": "1 PET bottle (500ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard 500ml plastic PET bottle sold across Cameroon.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink",
      "Low satiety"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Coca-Cola Zero / Diet Soda (500ml Bottle)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 12,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High liquid sugar adds calories quickly."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Consider sharing or switching to water."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Easy calories, low micronutrients."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein and very high sugar."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Over 50g of added sugar per bottle."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr18",
    "name": "Coca-Cola (1 Glass)",
    "aliases": [
      "glass of coke",
      "verre de coca",
      "coca glass",
      "coke glass",
      "coca 250ml"
    ],
    "category": "Drinks",
    "calories": 105,
    "protein": 0,
    "carbs": 26.5,
    "fat": 0,
    "fiber": 0,
    "sugar": 26.5,
    "sodium": 10,
    "servingSizeText": "1 glass (250ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard 250ml glass poured from a shared bottle.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink",
      "Low satiety"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Bottled Water (500ml)",
      "Foléré / Hibiscus Juice (Lightly Sweetened, 1 Cup)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 18,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Added sugar in liquid form."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Smaller pour helps moderate sugar intake."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Modest carb boost."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Provides no protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "High added sugar."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr19",
    "name": "Coca-Cola Zero / Diet Soda (330ml Can)",
    "aliases": [
      "coke zero",
      "coca zero",
      "diet coke",
      "diet soda",
      "coca sans sucre",
      "soda light",
      "coca zero 330ml"
    ],
    "category": "Drinks",
    "calories": 1,
    "protein": 0,
    "carbs": 0,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 35,
    "servingSizeText": "1 can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Common",
    "preparationNotes": "Zero-sugar carbonated cola or diet soft drink (330ml can).",
    "bestFor": [
      "Weight Loss",
      "Zero Calorie Swap"
    ],
    "concerns": [
      "Artificial sweeteners"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Occasional",
    "satietyScore": 20,
    "healthScore": 55,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Satisfies soda cravings with virtually zero calories."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "No added sugar or calories."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Provides no calories."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Zero-calorie beverage option."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Better than sugary soda; water remains ideal."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr20",
    "name": "Coca-Cola Zero / Diet Soda (500ml Bottle)",
    "aliases": [
      "coke zero 500ml",
      "coca zero 500ml",
      "diet soda 500ml",
      "bouteille coca zero",
      "diet coke bottle"
    ],
    "category": "Drinks",
    "calories": 2,
    "protein": 0,
    "carbs": 0,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 50,
    "servingSizeText": "1 bottle (500ml)",
    "confidenceLevel": "High",
    "popularity": "Common",
    "preparationNotes": "Zero-sugar 500ml PET bottle of Coca-Cola Zero or diet soda.",
    "bestFor": [
      "Weight Loss",
      "Zero Calorie Swap"
    ],
    "concerns": [
      "Artificial sweeteners"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Occasional",
    "satietyScore": 20,
    "healthScore": 55,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Avoids 200+ kcal of liquid sugar."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Zero added sugar."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "No energy contribution."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Calorie-free drink choice."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Lower sugar alternative to regular soda."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr21",
    "name": "Top Grenadine / Ananas / Orange / Pamplemousse (500ml Bottle)",
    "aliases": [
      "top",
      "top grenadine",
      "top ananas",
      "top orange",
      "top pamplemousse",
      "top 500ml",
      "jus top",
      "top soda",
      "top citron"
    ],
    "category": "Drinks",
    "calories": 220,
    "protein": 0,
    "carbs": 55,
    "fat": 0,
    "fiber": 0,
    "sugar": 54,
    "sodium": 25,
    "servingSizeText": "1 PET bottle (500ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Cameroonian SABC Top flavored soda (Grenadine, Ananas, Orange, or Pamplemousse) in 500ml PET bottle.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink",
      "Low satiety"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Bottled Water (500ml)",
      "Foléré / Hibiscus Juice (Lightly Sweetened, 500ml Bottle)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 12,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High liquid sugar adds ~220 kcal quickly."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally and balance with water."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Provides extra calories from sugar."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein; mostly sugar."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "High added sugar content."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr22",
    "name": "Top Grenadine / Ananas / Orange / Pamplemousse (650ml Glass Bottle)",
    "aliases": [
      "grand top",
      "top 650ml",
      "top bouteille verre",
      "big top",
      "top grenadine 650ml",
      "top pamplemousse 650ml",
      "top ananas 650ml"
    ],
    "category": "Drinks",
    "calories": 285,
    "protein": 0,
    "carbs": 71,
    "fat": 0,
    "fiber": 0,
    "sugar": 70,
    "sodium": 30,
    "servingSizeText": "1 glass bottle (650ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Classic Cameroonian 650ml returnable glass bottle of Top soda.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "Very high added sugar",
      "Sugary drink",
      "Low satiety"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Top Soda (1 Glass)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 10,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Large bottle carries nearly 300 kcal of added sugar."
      },
      "Maintain Weight": {
        "level": "Poor",
        "reason": "Best shared rather than finished solo."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Calorie dense, though pure sugar."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Very high sugar per bottle."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr23",
    "name": "Top Soda (1 Glass)",
    "aliases": [
      "verre de top",
      "glass of top",
      "top glass",
      "top 250ml"
    ],
    "category": "Drinks",
    "calories": 110,
    "protein": 0,
    "carbs": 27.5,
    "fat": 0,
    "fiber": 0,
    "sugar": 27,
    "sodium": 12,
    "servingSizeText": "1 glass (250ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "1 standard glass (250ml) of Top soda poured from a bottle.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 18,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Liquid added sugar."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Reasonable occasional serving."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds light carb energy."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Sweetened soda."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr24",
    "name": "Fanta / Orange Soda (330ml Can)",
    "aliases": [
      "fanta",
      "fanta orange",
      "fanta can",
      "canette fanta",
      "orange soda",
      "fanta 330ml"
    ],
    "category": "Drinks",
    "calories": 145,
    "protein": 0,
    "carbs": 36,
    "fat": 0,
    "fiber": 0,
    "sugar": 36,
    "sodium": 15,
    "servingSizeText": "1 can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Chilled 330ml can of Fanta or orange soda.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink",
      "Low satiety"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Bottled Water (500ml)",
      "Coca-Cola Zero / Diet Soda (330ml Can)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 15,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Added sugar in liquid form."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Keep occasional."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds quick carbs."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "High added sugar."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr25",
    "name": "Fanta / Orange Soda (500ml Bottle)",
    "aliases": [
      "fanta 500ml",
      "fanta bottle",
      "bouteille fanta",
      "fanta orange 500ml"
    ],
    "category": "Drinks",
    "calories": 220,
    "protein": 0,
    "carbs": 55,
    "fat": 0,
    "fiber": 0,
    "sugar": 55,
    "sodium": 25,
    "servingSizeText": "1 bottle (500ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard 500ml PET bottle of Fanta orange soda.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink",
      "Low satiety"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 12,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High liquid sugar content."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Best kept occasional."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds quick carb calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "High added sugar."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr26",
    "name": "Sprite / Lemon-Lime Soda (330ml Can)",
    "aliases": [
      "sprite",
      "sprite can",
      "canette sprite",
      "lemon lime soda",
      "sprite 330ml",
      "7up"
    ],
    "category": "Drinks",
    "calories": 132,
    "protein": 0,
    "carbs": 33,
    "fat": 0,
    "fiber": 0,
    "sugar": 33,
    "sodium": 30,
    "servingSizeText": "1 can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard 330ml can of Sprite or lemon-lime soda.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink",
      "Low satiety"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 16,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Liquid calories from added sugar."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Occasional refreshment."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Simple carbs."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Sweetened soft drink."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr27",
    "name": "Sprite / Lemon-Lime Soda (500ml Bottle)",
    "aliases": [
      "sprite 500ml",
      "sprite bottle",
      "bouteille sprite",
      "7up 500ml"
    ],
    "category": "Drinks",
    "calories": 200,
    "protein": 0,
    "carbs": 50,
    "fat": 0,
    "fiber": 0,
    "sugar": 50,
    "sodium": 45,
    "servingSizeText": "1 bottle (500ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard 500ml PET bottle of Sprite or lemon-lime soda.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink",
      "Low satiety"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 14,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High liquid sugar."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Best enjoyed occasionally."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Extra simple carbs."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "High added sugar."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr28",
    "name": "Planet / Djino / Vimto Soda (330ml Can)",
    "aliases": [
      "planet",
      "djino",
      "d'jino",
      "vimto",
      "planet cocktail",
      "djino cocktail",
      "vimto can",
      "planet 330ml",
      "djino 330ml"
    ],
    "category": "Drinks",
    "calories": 150,
    "protein": 0,
    "carbs": 37,
    "fat": 0,
    "fiber": 0,
    "sugar": 36,
    "sodium": 20,
    "servingSizeText": "1 can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Popular fruit-flavored soft drinks in Cameroon (Planet, D'jino, Vimto) in 330ml can.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink",
      "Low satiety"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Bottled Water (500ml)",
      "Foléré / Hibiscus Juice (Lightly Sweetened, 1 Cup)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 14,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High liquid sugar content."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Keep occasional."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds simple carb energy."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Sweetened soft drink."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr29",
    "name": "Planet / Djino / Vimto Soda (500ml Bottle)",
    "aliases": [
      "planet 500ml",
      "djino 500ml",
      "d'jino 500ml",
      "vimto 500ml",
      "bouteille djino",
      "bouteille planet",
      "bouteille vimto"
    ],
    "category": "Drinks",
    "calories": 225,
    "protein": 0,
    "carbs": 56,
    "fat": 0,
    "fiber": 0,
    "sugar": 55,
    "sodium": 30,
    "servingSizeText": "1 bottle (500ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard 500ml PET bottle of Planet, D'jino, or Vimto soft drink.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink",
      "Low satiety"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 12,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "High liquid sugar per bottle."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Best kept occasional."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds fast calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "High added sugar."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr30",
    "name": "Malta Guinness / Maltina (330ml Bottle/Can)",
    "aliases": [
      "malta guinness",
      "maltina",
      "malta",
      "boisson malt",
      "non alcoholic malt",
      "malta 330ml"
    ],
    "category": "Drinks",
    "calories": 185,
    "protein": 1.5,
    "carbs": 44,
    "fat": 0,
    "fiber": 0,
    "sugar": 36,
    "sodium": 35,
    "servingSizeText": "1 bottle/can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Non-alcoholic sweet dark malt beverage (330ml glass bottle or can), B-vitamin fortified.",
    "bestFor": [
      "Quick Energy",
      "Weight Gain"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink"
    ],
    "pairings": [
      "Roasted Peanuts / Groundnuts (Small Sachet)",
      "Water"
    ],
    "alternatives": [
      "Foléré / Hibiscus Juice (Lightly Sweetened, 1 Cup)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Occasional",
    "satietyScore": 25,
    "healthScore": 35,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Calorie and sugar dense for a 330ml bottle."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally as a treat."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Easy extra calories with B vitamins."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides carbs around workouts, low protein."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Fortified with B vitamins, but high in sugar."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr31",
    "name": "Foléré / Hibiscus Juice (Sweetened, 1 Cup)",
    "aliases": [
      "folere sweetened",
      "foléré sucré",
      "bissap sucré",
      "sweetened hibiscus juice",
      "zobo cup",
      "jus de foléré"
    ],
    "category": "Drinks",
    "calories": 115,
    "protein": 0.5,
    "carbs": 28,
    "fat": 0,
    "fiber": 0.5,
    "sugar": 25,
    "sodium": 10,
    "servingSizeText": "1 cup (250ml)",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Homemade or street-sold hibiscus flower drink sweetened with sugar and spices.",
    "bestFor": [
      "Refreshment",
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink"
    ],
    "pairings": [
      "Water",
      "Roasted Peanuts / Groundnuts (Small Sachet)"
    ],
    "alternatives": [
      "Foléré / Hibiscus Juice (Lightly Sweetened, 1 Cup)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Occasional",
    "satietyScore": 20,
    "healthScore": 45,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Watch sugar added during preparation."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Fine in single-cup servings."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds refreshing carbohydrate energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Antioxidant-rich carb drink."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Rich in hibiscus antioxidants; lightly sweetened is better."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr32",
    "name": "Foléré / Hibiscus Juice (Sweetened, 500ml Bottle)",
    "aliases": [
      "folere 500ml",
      "foléré 500ml",
      "bissap 500ml",
      "bouteille folere",
      "jus de bissap 500ml"
    ],
    "category": "Drinks",
    "calories": 230,
    "protein": 1,
    "carbs": 56,
    "fat": 0,
    "fiber": 1,
    "sugar": 50,
    "sodium": 20,
    "servingSizeText": "1 bottle (500ml)",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Standard 500ml street-vendor bottle of sweetened Foléré / Bissap.",
    "bestFor": [
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Foléré / Hibiscus Juice (Lightly Sweetened, 500ml Bottle)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Occasional",
    "satietyScore": 20,
    "healthScore": 35,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "A 500ml sweetened bottle packs ~50g sugar."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Better split into two servings."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds easy liquid calories."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Carbs only; pair with protein."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Choose lightly sweetened when possible."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr33",
    "name": "Foléré / Hibiscus Juice (Lightly Sweetened, 1 Cup)",
    "aliases": [
      "light folere",
      "folere peu sucré",
      "foléré peu sucré",
      "lightly sweetened hibiscus",
      "low sugar bissap",
      "unsweetened folere"
    ],
    "category": "Drinks",
    "calories": 55,
    "protein": 0.5,
    "carbs": 13,
    "fat": 0,
    "fiber": 0.5,
    "sugar": 10,
    "sodium": 10,
    "servingSizeText": "1 cup (250ml)",
    "confidenceLevel": "Medium",
    "popularity": "Common",
    "preparationNotes": "Hibiscus infusion brewed with minimal sugar, mint, or pineapple peel.",
    "bestFor": [
      "Hydration",
      "Weight Loss",
      "Antioxidants"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Boiled Plantain"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Daily",
    "satietyScore": 25,
    "healthScore": 78,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Low calorie, refreshing, and rich in antioxidants."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Light everyday drink option."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Low calorie refreshment."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Supports hydration with light carbs."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Natural hibiscus drink with modest sugar."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr34",
    "name": "Foléré / Hibiscus Juice (Lightly Sweetened, 500ml Bottle)",
    "aliases": [
      "light folere 500ml",
      "foléré peu sucré 500ml",
      "low sugar folere bottle",
      "bissap léger 500ml"
    ],
    "category": "Drinks",
    "calories": 110,
    "protein": 1,
    "carbs": 26,
    "fat": 0,
    "fiber": 1,
    "sugar": 20,
    "sodium": 20,
    "servingSizeText": "1 bottle (500ml)",
    "confidenceLevel": "Medium",
    "popularity": "Common",
    "preparationNotes": "500ml bottle of lightly sweetened homemade hibiscus juice.",
    "bestFor": [
      "Hydration",
      "Refreshment"
    ],
    "concerns": [],
    "pairings": [
      "Grilled Fish",
      "Water"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Occasional",
    "satietyScore": 25,
    "healthScore": 72,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Half the sugar of regular sodas or sweet foléré."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Balanced refreshing beverage."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Light carbohydrate energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Good hydration alongside meals."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Natural antioxidants with controlled sugar."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr35",
    "name": "Ginger Juice / Gnamakoudji (500ml Bottle)",
    "aliases": [
      "gnamakoudji",
      "jus de gingembre",
      "tangawisi",
      "ginger drink",
      "ginger juice 500ml",
      "djindja"
    ],
    "category": "Drinks",
    "calories": 210,
    "protein": 0.5,
    "carbs": 51,
    "fat": 0,
    "fiber": 1,
    "sugar": 46,
    "sodium": 15,
    "servingSizeText": "1 bottle (500ml)",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Freshly pressed spicy ginger drink (Gnamakoudji / Jus de Gingembre), typically sweetened.",
    "bestFor": [
      "Digestion",
      "Quick Energy"
    ],
    "concerns": [
      "High added sugar",
      "Sugary drink"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Foléré / Hibiscus Juice (Lightly Sweetened, 1 Cup)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Occasional",
    "satietyScore": 20,
    "healthScore": 45,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Street ginger juice is often heavily sweetened."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy a smaller glass for flavor."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Easy carb calories."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Refreshing post-meal drink."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Ginger aids digestion; watch added sugar."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr36",
    "name": "Packaged Fruit Juice (500ml Pack/Bottle)",
    "aliases": [
      "fruit juice",
      "packaged juice",
      "jus de fruit",
      "jus en brique",
      "mango juice",
      "orange juice",
      "pineapple juice pack",
      "ceres",
      "tampico",
      "don simon"
    ],
    "category": "Drinks",
    "calories": 230,
    "protein": 1,
    "carbs": 56,
    "fat": 0,
    "fiber": 0.5,
    "sugar": 50,
    "sodium": 20,
    "servingSizeText": "1 bottle/pack (500ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Store-bought boxed or bottled fruit juice/nectar (500ml).",
    "bestFor": [
      "Quick Energy",
      "Vitamin C"
    ],
    "concerns": [
      "High sugar",
      "Sugary drink",
      "Low fiber"
    ],
    "pairings": [
      "Water"
    ],
    "alternatives": [
      "Whole Fresh Fruit",
      "Bottled Water (500ml)"
    ],
    "frequency": "Occasional",
    "satietyScore": 15,
    "healthScore": 35,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Concentrated fruit/added sugars without fiber."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Pour a single glass rather than the whole pack."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Easy calories."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Quick carbs after training."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Whole fruit gives more fiber and fullness."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr37",
    "name": "Bottled Water (500ml)",
    "aliases": [
      "supermont",
      "tangui",
      "source du pays",
      "eau minérale",
      "mineral water",
      "bottled water",
      "eau en bouteille",
      "water 500ml",
      "semme"
    ],
    "category": "Drinks",
    "calories": 0,
    "protein": 0,
    "carbs": 0,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 5,
    "servingSizeText": "1 bottle (500ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Plain still mineral or purified bottled water (e.g. Tangui, Supermont, Source du Pays).",
    "bestFor": [
      "Hydration",
      "Weight Loss",
      "Digestion"
    ],
    "concerns": [],
    "pairings": [
      "Any Meal"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 35,
    "healthScore": 100,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Zero calories and supports fullness and hydration."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Essential daily hydration."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Essential hydration; adds no calories."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Crucial for muscle performance."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Best everyday drink choice."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr38",
    "name": "Tea / Coffee with Milk & Sugar",
    "aliases": [
      "café au lait",
      "thé au lait",
      "tea with milk and sugar",
      "coffee with milk and sugar",
      "nescafe au lait",
      "lipton au lait",
      "sweet tea",
      "sweet coffee",
      "milk tea"
    ],
    "category": "Drinks",
    "calories": 110,
    "protein": 3,
    "carbs": 18,
    "fat": 3,
    "fiber": 0,
    "sugar": 15,
    "sodium": 45,
    "servingSizeText": "1 cup (250ml)",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Hot tea or instant coffee prepared with evaporated/powdered milk (e.g. Peak, Nido) and 2–3 tsp sugar.",
    "bestFor": [
      "Morning Energy"
    ],
    "concerns": [
      "Added sugar",
      "Sugary drink"
    ],
    "pairings": [
      "Boiled Egg (1 Egg)",
      "Baguette Bread (Quarter)"
    ],
    "alternatives": [
      "Black Coffee",
      "Unsweetened Tea"
    ],
    "frequency": "Daily",
    "satietyScore": 30,
    "healthScore": 55,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Reducing sugar spoons trims calories easily."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Fits comfortably into a morning routine."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Milk adds useful calories and protein."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Pair with eggs for higher protein."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Go lighter on condensed milk and sugar."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "dr39",
    "name": "Milo / Chocolat Drink",
    "aliases": [
      "milo",
      "ovaltine",
      "matinal",
      "chocolat chaud",
      "hot chocolate",
      "cocoa drink",
      "boisson chocolatée",
      "milo with milk"
    ],
    "category": "Drinks",
    "calories": 175,
    "protein": 5,
    "carbs": 28,
    "fat": 4.5,
    "fiber": 1,
    "sugar": 20,
    "sodium": 75,
    "servingSizeText": "1 mug (250ml)",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Chocolate malt beverage (Milo, Ovaltine, Matinal) prepared with milk and sugar.",
    "bestFor": [
      "Morning Energy",
      "Weight Gain"
    ],
    "concerns": [
      "Added sugar",
      "Sugary drink"
    ],
    "pairings": [
      "Boiled Egg (1 Egg)",
      "Baguette Bread (Quarter)"
    ],
    "alternatives": [
      "Tea / Coffee with Milk & Sugar",
      "Black Coffee"
    ],
    "frequency": "Occasional",
    "satietyScore": 40,
    "healthScore": 50,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Skip extra sugar when milk and Milo are already sweet."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Nice breakfast warm drink."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Easy extra breakfast energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides some milk protein and carbs."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Enjoy with less added sugar."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc1",
    "name": "Guinness Foreign Extra Stout (330ml Small Guinness)",
    "aliases": [
      "small guinness",
      "petite guinness",
      "guinness 330ml",
      "guinness",
      "guinness stout",
      "stout",
      "guinness foreign extra stout"
    ],
    "category": "Drinks",
    "calories": 215,
    "protein": 2.5,
    "carbs": 18,
    "fat": 0,
    "fiber": 0,
    "sugar": 2,
    "sodium": 20,
    "servingSizeText": "1 small bottle (330ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Cameroon 7.5% ABV Guinness Foreign Extra Stout, standard 330ml small bottle.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "High liquid calories",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish",
      "Soya"
    ],
    "alternatives": [
      "Bottled Water (500ml)",
      "Coca-Cola Zero / Diet Soda (330ml Can)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 20,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Strong stout packs ~215 kcal per small bottle."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Alternate with water and enjoy in moderation."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds liquid calories from alcohol and carbs."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol can slow recovery and hydration."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage; drink plenty of water."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc2",
    "name": "Guinness Foreign Extra Stout (650ml Big Guinness)",
    "aliases": [
      "big guinness",
      "grande guinness",
      "guinness 650ml",
      "guinness foreign extra stout 650ml",
      "large guinness",
      "guinness grande bouteille"
    ],
    "category": "Drinks",
    "calories": 425,
    "protein": 5,
    "carbs": 35,
    "fat": 0,
    "fiber": 0,
    "sugar": 4,
    "sodium": 40,
    "servingSizeText": "1 big bottle (650ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Cameroon 7.5% ABV Guinness Foreign Extra Stout, large 650ml bottle.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "Very calorie dense",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Guinness Foreign Extra Stout (330ml Small Guinness)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 15,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "One big bottle carries ~425 kcal—similar to a full meal."
      },
      "Maintain Weight": {
        "level": "Poor",
        "reason": "High alcohol and calorie load; hydrate well."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "High calories, though mostly alcohol."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol impairs sleep and muscle recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Best kept occasional with water alongside."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc3",
    "name": "33 Export Lager (330ml Bottle/Can)",
    "aliases": [
      "33 export",
      "33",
      "trente trois",
      "33 export 330ml",
      "bière 33",
      "petite 33"
    ],
    "category": "Drinks",
    "calories": 142,
    "protein": 1.5,
    "carbs": 11,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 14,
    "servingSizeText": "1 bottle/can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Popular Cameroonian 5% ABV pale lager (330ml bottle or can).",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish",
      "Soya"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 25,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Alcohol adds empty calories and lowers fullness awareness."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Small bottle is easier to moderate."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds liquid calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol slows recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage; hydrate with water."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc4",
    "name": "33 Export Lager (650ml Bottle)",
    "aliases": [
      "33 export 650ml",
      "grande 33",
      "33 bouteille",
      "big 33 export",
      "33 export grande"
    ],
    "category": "Drinks",
    "calories": 280,
    "protein": 3,
    "carbs": 22,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 28,
    "servingSizeText": "1 big bottle (650ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Classic Cameroonian 650ml returnable bottle of 33 Export lager.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "High liquid calories",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "33 Export Lager (330ml Bottle/Can)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 20,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Large 650ml beer adds ~280 kcal."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Pair with water and protein-rich food."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Calorie dense liquid."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol hampers muscle repair."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Moderate intake and drink water."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc5",
    "name": "Castel Beer (330ml Bottle/Can)",
    "aliases": [
      "castel",
      "castel beer",
      "castel 330ml",
      "bière castel",
      "petite castel"
    ],
    "category": "Drinks",
    "calories": 145,
    "protein": 1.5,
    "carbs": 11.5,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 14,
    "servingSizeText": "1 bottle/can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard 330ml bottle or can of Castel pale lager.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 25,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Liquid alcohol calories."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy occasionally with water."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol reduces recovery quality."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc6",
    "name": "Castel Beer (650ml Bottle)",
    "aliases": [
      "castel 650ml",
      "grande castel",
      "big castel",
      "castel grande bouteille"
    ],
    "category": "Drinks",
    "calories": 285,
    "protein": 3,
    "carbs": 22.5,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 28,
    "servingSizeText": "1 big bottle (650ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard 650ml bottle of Castel Beer.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "High liquid calories",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Castel Beer (330ml Bottle/Can)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 20,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Nearly 285 kcal per large bottle."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Pace slowly with water."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Extra liquid calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol affects recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc7",
    "name": "Mutzig Lager (330ml Bottle/Can)",
    "aliases": [
      "mutzig",
      "mutzig beer",
      "mutzig 330ml",
      "bière mutzig",
      "petite mutzig"
    ],
    "category": "Drinks",
    "calories": 148,
    "protein": 1.5,
    "carbs": 12,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 15,
    "servingSizeText": "1 bottle/can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Cameroon 5.5% ABV Mutzig lager, 330ml bottle or can.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 25,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Liquid alcohol calories."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Small format helps moderate intake."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol slows recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc8",
    "name": "Mutzig Lager (650ml Bottle)",
    "aliases": [
      "mutzig 650ml",
      "grande mutzig",
      "big mutzig",
      "mutzig grande bouteille"
    ],
    "category": "Drinks",
    "calories": 290,
    "protein": 3,
    "carbs": 23.5,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 28,
    "servingSizeText": "1 big bottle (650ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard 650ml bottle of Mutzig lager.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "High liquid calories",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Mutzig Lager (330ml Bottle/Can)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 20,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Almost 300 kcal per bottle."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Drink water alongside."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Calorie dense beverage."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol hampers recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc9",
    "name": "Beaufort Lager (330ml Bottle/Can)",
    "aliases": [
      "beaufort",
      "beaufort lager",
      "beaufort 330ml",
      "bière beaufort",
      "petite beaufort"
    ],
    "category": "Drinks",
    "calories": 138,
    "protein": 1.3,
    "carbs": 10.5,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 12,
    "servingSizeText": "1 bottle/can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Light crisp Beaufort Lager, 330ml bottle or can.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 26,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Alcohol adds calories without satiety."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Slightly lighter than stronger beers."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds liquid calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol affects muscle recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc10",
    "name": "Beaufort Lager (650ml Bottle)",
    "aliases": [
      "beaufort 650ml",
      "grande beaufort",
      "big beaufort",
      "beaufort grande bouteille"
    ],
    "category": "Drinks",
    "calories": 270,
    "protein": 2.6,
    "carbs": 21,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 25,
    "servingSizeText": "1 big bottle (650ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard 650ml bottle of Beaufort Lager.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "High liquid calories",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Beaufort Lager (330ml Bottle/Can)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 20,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "270 kcal per large bottle."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Pair with water."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol impacts recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc11",
    "name": "Kadji Beer (330ml Bottle/Can)",
    "aliases": [
      "kadji",
      "kadji beer",
      "kadji 330ml",
      "bière kadji",
      "petite kadji"
    ],
    "category": "Drinks",
    "calories": 145,
    "protein": 1.5,
    "carbs": 11.5,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 14,
    "servingSizeText": "1 bottle/can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Common",
    "preparationNotes": "Cameroonian UCB Kadji Beer, 330ml bottle or can.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 25,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Liquid alcohol calories."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy moderately with water."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds liquid calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol impairs recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc12",
    "name": "Kadji Beer (650ml Bottle)",
    "aliases": [
      "kadji 650ml",
      "grande kadji",
      "big kadji",
      "kadji grande bouteille"
    ],
    "category": "Drinks",
    "calories": 285,
    "protein": 3,
    "carbs": 22.5,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 28,
    "servingSizeText": "1 big bottle (650ml)",
    "confidenceLevel": "High",
    "popularity": "Common",
    "preparationNotes": "Standard 650ml bottle of Kadji Beer.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "High liquid calories",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Kadji Beer (330ml Bottle/Can)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 20,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "285 kcal per large bottle."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Drink water alongside."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Calorie dense liquid."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol reduces recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc13",
    "name": "Isenbeck Beer (330ml Bottle/Can)",
    "aliases": [
      "isenbeck",
      "isenbeck beer",
      "isenbeck 330ml",
      "bière isenbeck",
      "petite isenbeck"
    ],
    "category": "Drinks",
    "calories": 146,
    "protein": 1.5,
    "carbs": 11.5,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 14,
    "servingSizeText": "1 bottle/can (330ml)",
    "confidenceLevel": "High",
    "popularity": "Common",
    "preparationNotes": "German-style Pilsner brewed in Cameroon (Isenbeck), 330ml bottle or can.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 25,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Alcohol adds calories without fullness."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Enjoy moderately with water."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol slows recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc14",
    "name": "Isenbeck Beer (650ml Bottle)",
    "aliases": [
      "isenbeck 650ml",
      "grande isenbeck",
      "big isenbeck",
      "isenbeck grande bouteille"
    ],
    "category": "Drinks",
    "calories": 288,
    "protein": 3,
    "carbs": 22.5,
    "fat": 0,
    "fiber": 0,
    "sugar": 0,
    "sodium": 28,
    "servingSizeText": "1 big bottle (650ml)",
    "confidenceLevel": "High",
    "popularity": "Common",
    "preparationNotes": "Standard 650ml bottle of Isenbeck Beer.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "High liquid calories",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Isenbeck Beer (330ml Bottle/Can)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 20,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Nearly 290 kcal per bottle."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Hydrate with water between drinks."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds liquid calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol impairs recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Alcoholic beverage."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc15",
    "name": "Palm Wine / Matango (1 Cup)",
    "aliases": [
      "matango",
      "vin de palme",
      "mimbo",
      "white mimbo",
      "palm wine cup",
      "matango 250ml"
    ],
    "category": "Drinks",
    "calories": 125,
    "protein": 0.5,
    "carbs": 14,
    "fat": 0,
    "fiber": 0,
    "sugar": 10,
    "sodium": 10,
    "servingSizeText": "1 cup (250ml)",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Freshly tapped naturally fermented palm sap (Matango / Mimbo); sugar & alcohol vary by fermentation time.",
    "bestFor": [
      "Traditional Gatherings"
    ],
    "concerns": [
      "Alcohol",
      "Natural sugars",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Roasted Peanuts / Groundnuts (Small Sachet)",
      "Grilled Fish"
    ],
    "alternatives": [
      "Bottled Water (500ml)",
      "Coconut Water"
    ],
    "frequency": "Rarely",
    "satietyScore": 20,
    "healthScore": 35,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Contains both alcohol and sugars."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "A single cup is easy to budget."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds quick liquid calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Fermented alcohol beverage."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Contains natural yeasts; enjoy modestly."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc16",
    "name": "Palm Wine / Matango (500ml Bottle)",
    "aliases": [
      "matango 500ml",
      "vin de palme 500ml",
      "palm wine bottle",
      "mimbo 500ml",
      "bouteille matango"
    ],
    "category": "Drinks",
    "calories": 250,
    "protein": 1,
    "carbs": 28,
    "fat": 0,
    "fiber": 0,
    "sugar": 20,
    "sodium": 20,
    "servingSizeText": "1 bottle (500ml)",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "500ml bottle of traditional fermented palm wine (Matango / Mimbo).",
    "bestFor": [
      "Traditional Gatherings"
    ],
    "concerns": [
      "Alcohol",
      "Natural sugars",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Palm Wine / Matango (1 Cup)",
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 20,
    "healthScore": 30,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "250 kcal of sugar and alcohol."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Best shared or balanced with water."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Calorie dense drink."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol reduces recovery."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Moderate intake and hydrate."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc17",
    "name": "Red / White Wine (1 Glass)",
    "aliases": [
      "red wine",
      "white wine",
      "vin rouge",
      "vin blanc",
      "wine",
      "verre de vin",
      "wine glass"
    ],
    "category": "Drinks",
    "calories": 125,
    "protein": 0.1,
    "carbs": 4,
    "fat": 0,
    "fiber": 0,
    "sugar": 1.5,
    "sodium": 7,
    "servingSizeText": "1 glass (150ml)",
    "confidenceLevel": "High",
    "popularity": "Common",
    "preparationNotes": "Standard 150ml table pour of dry red or white wine (~12% ABV).",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Bottled Water (500ml)"
    ],
    "frequency": "Rarely",
    "satietyScore": 15,
    "healthScore": 35,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Lower carb than sweet drinks, still ~125 kcal."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Easy to fit occasionally with water."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Adds light liquid calories."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol can interfere with recovery."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Keep servings modest and hydrate."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "alc18",
    "name": "Sweet Cider / Smirnoff Ice / Booster (330ml Bottle)",
    "aliases": [
      "smirnoff ice",
      "booster",
      "booster cider",
      "booster whisky cola",
      "sweet cider",
      "cidre",
      "radler",
      "booster 330ml",
      "smirnoff 330ml"
    ],
    "category": "Drinks",
    "calories": 225,
    "protein": 0,
    "carbs": 32,
    "fat": 0,
    "fiber": 0,
    "sugar": 30,
    "sodium": 25,
    "servingSizeText": "1 bottle (330ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Sweetened ready-to-drink alcoholic beverage (Booster, Smirnoff Ice, Sweet Cider) in 330ml bottle.",
    "bestFor": [
      "Social Occasions"
    ],
    "concerns": [
      "Alcohol",
      "High added sugar",
      "Sugary drink",
      "Dehydrating"
    ],
    "pairings": [
      "Water",
      "Grilled Fish"
    ],
    "alternatives": [
      "Bottled Water (500ml)",
      "Coca-Cola Zero / Diet Soda (330ml Can)"
    ],
    "frequency": "Rarely",
    "satietyScore": 10,
    "healthScore": 14,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Combines both alcohol and heavy added sugar."
      },
      "Maintain Weight": {
        "level": "Poor",
        "reason": "High sugar + alcohol calories."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Calorie dense, low nutrition."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Alcohol + sugar with zero protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "High added sugar and alcohol."
      }
    },
    "preparationMethod": "Beverage"
  },
  {
    "id": "add1",
    "name": "Palm Oil (1 Tbsp)",
    "aliases": [
      "red oil",
      "huile rouge",
      "huile de palme",
      "palm oil",
      "red palm oil",
      "1 tbsp palm oil"
    ],
    "category": "International",
    "calories": 120,
    "protein": 0,
    "carbs": 0,
    "fat": 13.6,
    "fiber": 0,
    "sugar": 0,
    "sodium": 0,
    "servingSizeText": "1 tbsp (14g)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Unrefined red palm oil commonly added to eru, achu, koki, or stews.",
    "bestFor": [
      "Vitamin A",
      "Cooking"
    ],
    "concerns": [
      "High oil",
      "Very calorie dense",
      "High saturated fat"
    ],
    "pairings": [
      "Leafy Vegetables",
      "Boiled Plantain"
    ],
    "alternatives": [
      "Use half tablespoon",
      "Steamed Vegetables"
    ],
    "frequency": "Occasional",
    "satietyScore": 25,
    "healthScore": 45,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Very calorie dense—each tablespoon adds ~120 kcal."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Measure spoons carefully when cooking."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Easy way to boost dish energy."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Provides dietary fat and beta-carotene."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Rich in vitamin A; keep portions small."
      }
    },
    "preparationMethod": "Steamed"
  },
  {
    "id": "add2",
    "name": "Palm Oil (1 Ladle)",
    "aliases": [
      "ladle palm oil",
      "louche huile rouge",
      "red oil ladle",
      "huile de palme louche",
      "extra palm oil"
    ],
    "category": "International",
    "calories": 395,
    "protein": 0,
    "carbs": 0,
    "fat": 44.5,
    "fiber": 0,
    "sugar": 0,
    "sodium": 0,
    "servingSizeText": "1 small ladle (45g)",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "One small cooking ladle (~3 tbsp) of red palm oil poured into soups or plates.",
    "bestFor": [
      "Cooking",
      "Weight Gain"
    ],
    "concerns": [
      "High oil",
      "Very calorie dense",
      "High saturated fat"
    ],
    "pairings": [
      "Leafy Vegetables"
    ],
    "alternatives": [
      "Palm Oil (1 Tbsp)"
    ],
    "frequency": "Rarely",
    "satietyScore": 25,
    "healthScore": 25,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "A single ladle adds nearly 400 kcal of pure oil."
      },
      "Maintain Weight": {
        "level": "Poor",
        "reason": "Consider scooping from under the oil layer."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Very energy dense."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "High fat load without protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Very high saturated fat per ladle."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "add3",
    "name": "Vegetable / Groundnut Oil (1 Tbsp)",
    "aliases": [
      "vegetable oil",
      "groundnut oil",
      "cooking oil",
      "huile végétale",
      "huile d'arachide",
      "mayor oil",
      "diamaor",
      "azur oil"
    ],
    "category": "International",
    "calories": 120,
    "protein": 0,
    "carbs": 0,
    "fat": 13.6,
    "fiber": 0,
    "sugar": 0,
    "sodium": 0,
    "servingSizeText": "1 tbsp (14g)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Refined vegetable, soya, or groundnut cooking oil used for frying or sauces.",
    "bestFor": [
      "Cooking"
    ],
    "concerns": [
      "High oil",
      "Very calorie dense"
    ],
    "pairings": [
      "Grilled Fish",
      "Vegetables"
    ],
    "alternatives": [
      "Grilling or boiling"
    ],
    "frequency": "Occasional",
    "satietyScore": 20,
    "healthScore": 50,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "120 kcal per tablespoon adds up fast when frying."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Use measured spoons."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Dense energy addition."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Healthy cooking fat in small amounts."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Use sparingly."
      }
    },
    "preparationMethod": "Grilled"
  },
  {
    "id": "add4",
    "name": "Pepper Sauce / Piment (1 Tbsp)",
    "aliases": [
      "piment",
      "pepper sauce",
      "piment écrasé",
      "hot sauce",
      "chili sauce",
      "sauce piment",
      "pepper",
      "scotch bonnet sauce"
    ],
    "category": "International",
    "calories": 25,
    "protein": 0.4,
    "carbs": 2,
    "fat": 1.8,
    "fiber": 0.5,
    "sugar": 0.8,
    "sodium": 140,
    "servingSizeText": "1 tbsp (15g)",
    "confidenceLevel": "Medium",
    "popularity": "Very Common",
    "preparationNotes": "Cameroonian blended chili pepper sauce (piment) with aromatics and a light touch of oil.",
    "bestFor": [
      "Flavor Boost",
      "Low Calorie Condiment"
    ],
    "concerns": [
      "Spicy",
      "Watch oil content in oily piment"
    ],
    "pairings": [
      "Grilled Fish",
      "Soya",
      "Boiled Plantain"
    ],
    "alternatives": [
      "Fresh chopped chili"
    ],
    "frequency": "Daily",
    "satietyScore": 25,
    "healthScore": 75,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Big flavor for very few calories."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Light everyday condiment."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Low calorie flavor boost."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Makes lean proteins tastier."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Low calorie, rich in capsaicin."
      }
    },
    "preparationMethod": "Stewed"
  },
  {
    "id": "add5",
    "name": "Boiled Egg (1 Egg)",
    "aliases": [
      "boiled egg",
      "hard boiled egg",
      "oeuf dur",
      "oeuf bouilli",
      "1 egg",
      "egg"
    ],
    "category": "Protein Sources",
    "calories": 75,
    "protein": 6.3,
    "carbs": 0.6,
    "fat": 5.3,
    "fiber": 0,
    "sugar": 0.5,
    "sodium": 65,
    "servingSizeText": "1 egg (50g)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "One whole hard-boiled egg — zero added cooking oil.",
    "bestFor": [
      "Protein Boost",
      "Weight Loss",
      "Muscle Building"
    ],
    "concerns": [],
    "pairings": [
      "Baguette Bread (Quarter)",
      "Sliced Avocado (Quarter)",
      "Boiled Plantain"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 85,
    "healthScore": 92,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "High protein and high fullness for only 75 kcal."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Nutrient-dense everyday protein."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Light in calories; pair with more energy-dense foods if trying to gain weight."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Complete bioavailable protein."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Whole food with no frying oil."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "add6",
    "name": "Fried Egg / Omelette (1 Egg)",
    "aliases": [
      "fried egg",
      "omelette",
      "1 fried egg",
      "oeuf au plat",
      "omelette simple",
      "plain omelette"
    ],
    "category": "Protein Sources",
    "calories": 115,
    "protein": 6.3,
    "carbs": 0.6,
    "fat": 9.5,
    "fiber": 0,
    "sugar": 0.5,
    "sodium": 120,
    "servingSizeText": "1 fried egg (60g)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Single egg fried in ~1 tsp cooking oil or simple street omelette.",
    "bestFor": [
      "Protein Boost",
      "Quick Breakfast"
    ],
    "concerns": [
      "Added cooking oil"
    ],
    "pairings": [
      "Baguette Bread (Quarter)",
      "Tomatoes"
    ],
    "alternatives": [
      "Boiled Egg (1 Egg)"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 78,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Filling protein; using minimal oil keeps calories low."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Balanced protein addition."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Light in calories; pair with more energy-dense foods if trying to gain weight."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Complete protein source."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Nutritious; pair with veggies or boiled egg swap."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "add7",
    "name": "Sliced Avocado (Quarter)",
    "aliases": [
      "quarter avocado",
      "avocado slice",
      "sliced avocado",
      "quart d'avocat",
      "pear slice",
      "avocat tranche"
    ],
    "category": "Fruits",
    "calories": 120,
    "protein": 1.5,
    "carbs": 6.4,
    "fat": 11,
    "fiber": 5,
    "sugar": 0.5,
    "sodium": 5,
    "servingSizeText": "1/4 medium avocado (75g)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Quarter of a Cameroonian creamy avocado (pear), great as a side or bread topping.",
    "bestFor": [
      "Healthy Fats",
      "Fiber",
      "Satiety"
    ],
    "concerns": [
      "Calorie dense"
    ],
    "pairings": [
      "Boiled Egg (1 Egg)",
      "Baguette Bread (Quarter)",
      "Beans"
    ],
    "alternatives": [
      "None"
    ],
    "frequency": "Daily",
    "satietyScore": 85,
    "healthScore": 94,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "Portion-controlled healthy fats and fiber keep you full."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Heart-healthy monounsaturated fats."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Light in calories; pair with more energy-dense foods if trying to gain weight."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "Great whole-food fat source."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Rich in potassium, fiber, and healthy fats."
      }
    },
    "preparationMethod": "Raw / Fresh"
  },
  {
    "id": "add8",
    "name": "Roasted Peanuts / Groundnuts (Small Sachet)",
    "aliases": [
      "roasted peanuts",
      "sachet peanuts",
      "arachides grillées",
      "small groundnuts",
      "100 fcfa groundnuts",
      "peanuts sachet",
      "groundnuts handful"
    ],
    "category": "Snacks",
    "calories": 205,
    "protein": 9,
    "carbs": 6,
    "fat": 17.5,
    "fiber": 3,
    "sugar": 1.5,
    "sodium": 80,
    "servingSizeText": "1 small sachet (35g)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard roadside 100 FCFA small sachet or small handful of roasted groundnuts.",
    "bestFor": [
      "Portable Protein",
      "Satiety",
      "Weight Gain"
    ],
    "concerns": [
      "Calorie dense"
    ],
    "pairings": [
      "Banana",
      "Water",
      "Corn"
    ],
    "alternatives": [
      "Boiled Groundnuts"
    ],
    "frequency": "Daily",
    "satietyScore": 80,
    "healthScore": 82,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Very filling, but watch multiple sachets."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Great portable protein & healthy fat snack."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Dense energy and plant protein."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "9g protein in a compact snack."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Minimally processed whole nut."
      }
    },
    "preparationMethod": "Roasted"
  },
  {
    "id": "add9",
    "name": "Baguette Bread (Quarter)",
    "aliases": [
      "quarter baguette",
      "quart de pain",
      "pain baguette",
      "small bread",
      "bread quarter",
      "baguette 1/4"
    ],
    "category": "Breakfast Foods",
    "calories": 135,
    "protein": 4.5,
    "carbs": 27,
    "fat": 0.8,
    "fiber": 1.3,
    "sugar": 1.5,
    "sodium": 290,
    "servingSizeText": "1/4 baguette (50g)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Quarter of a standard Cameroonian bakery baguette (pain).",
    "bestFor": [
      "Quick Carbs",
      "Portion Control"
    ],
    "concerns": [
      "Refined carbs"
    ],
    "pairings": [
      "Boiled Egg (1 Egg)",
      "Sliced Avocado (Quarter)",
      "Sardines in Oil (Half Tin)"
    ],
    "alternatives": [
      "Boiled Plantain"
    ],
    "frequency": "Daily",
    "satietyScore": 45,
    "healthScore": 62,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Smaller quarter piece keeps breakfast lighter."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Easy carb side for eggs or beans."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Easy to pair with dense toppings."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Good quick carb alongside protein."
      },
      "Eat Healthier": {
        "level": "Moderate",
        "reason": "Pair with protein and avocado for steady energy."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "add10",
    "name": "Sugar (1 Tsp)",
    "aliases": [
      "white sugar",
      "sucre",
      "cube sugar",
      "carreau de sucre",
      "sugar spoon",
      "1 tsp sugar",
      "sugar"
    ],
    "category": "International",
    "calories": 20,
    "protein": 0,
    "carbs": 5,
    "fat": 0,
    "fiber": 0,
    "sugar": 5,
    "sodium": 0,
    "servingSizeText": "1 tsp / 1 cube (5g)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "One level teaspoon or one standard sugar cube added to tea, coffee, pap, or garri.",
    "bestFor": [
      "Quick Sweetener"
    ],
    "concerns": [
      "Added sugar"
    ],
    "pairings": [
      "Tea / Coffee with Milk & Sugar",
      "Pap"
    ],
    "alternatives": [
      "Cinnamon",
      "Fresh Fruit"
    ],
    "frequency": "Occasional",
    "satietyScore": 5,
    "healthScore": 20,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Small per spoon, but multiple spoons add up."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Keep to 1–2 teaspoons."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Pure quick carbs."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "No protein or micronutrients."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Pure added sugar."
      }
    },
    "preparationMethod": "Boiled"
  },
  {
    "id": "add11",
    "name": "Sardines in Oil (Half Tin)",
    "aliases": [
      "half tin sardine",
      "demi boite sardine",
      "sardine add-on",
      "tinned sardines half",
      "sardines 1/2 tin"
    ],
    "category": "Protein Sources",
    "calories": 125,
    "protein": 13,
    "carbs": 0,
    "fat": 8,
    "fiber": 0,
    "sugar": 0,
    "sodium": 240,
    "servingSizeText": "1/2 tin (60g drained)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Half a standard tin of oil-packed sardines, drained of excess oil.",
    "bestFor": [
      "Protein Boost",
      "Omega-3",
      "Calcium"
    ],
    "concerns": [
      "Sodium",
      "Oil if undrained"
    ],
    "pairings": [
      "Baguette Bread (Quarter)",
      "Boiled Plantain",
      "Tomatoes"
    ],
    "alternatives": [
      "Grilled Fish"
    ],
    "frequency": "Daily",
    "satietyScore": 85,
    "healthScore": 84,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Excellent",
        "reason": "13g protein for 125 kcal when drained."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Rich in omega-3 and calcium."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Light in calories; pair with more energy-dense foods if trying to gain weight."
      },
      "Build Muscle": {
        "level": "Excellent",
        "reason": "High protein density."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Drain excess oil for best balance."
      }
    },
    "preparationMethod": "Mixed / Prepared"
  },
  {
    "id": "add12",
    "name": "Packaged Biscuits / Crackers (Small Pack)",
    "aliases": [
      "crackers",
      "biscuits",
      "parle g",
      "cream crackers",
      "gâteaux secs",
      "petit beurre",
      "packaged biscuits"
    ],
    "category": "Snacks",
    "calories": 190,
    "protein": 2.5,
    "carbs": 27,
    "fat": 8,
    "fiber": 1,
    "sugar": 9,
    "sodium": 160,
    "servingSizeText": "1 small pack (40g)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Individual small shop pack of sweet biscuits or savory crackers.",
    "bestFor": [
      "Quick Snack"
    ],
    "concerns": [
      "Refined flour",
      "Added sugar",
      "Low satiety"
    ],
    "pairings": [
      "Tea / Coffee with Milk & Sugar",
      "Yogurt (Small Cup / Sachet)"
    ],
    "alternatives": [
      "Roasted Peanuts / Groundnuts (Small Sachet)",
      "Banana"
    ],
    "frequency": "Occasional",
    "satietyScore": 30,
    "healthScore": 38,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Easy to overeat with low fullness."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Fine as a quick occasional snack."
      },
      "Gain Weight": {
        "level": "Moderate",
        "reason": "Convenient extra carbs."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Very low protein."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Processed snack; pair with fruit or nuts."
      }
    },
    "preparationMethod": "Baked"
  },
  {
    "id": "add13",
    "name": "Chin-Chin (Small Pouch)",
    "aliases": [
      "chin-chin",
      "small chin chin",
      "sachet croquettes",
      "100 fcfa chin chin",
      "pouch chin chin",
      "croquettes sachet"
    ],
    "category": "Snacks",
    "calories": 240,
    "protein": 3.5,
    "carbs": 31,
    "fat": 11.5,
    "fiber": 1,
    "sugar": 9,
    "sodium": 110,
    "servingSizeText": "1 small pouch (50g)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard roadside small plastic pouch of fried crunchy chin-chin (croquettes).",
    "bestFor": [
      "Quick Energy",
      "Weight Gain"
    ],
    "concerns": [
      "Deep-fried",
      "High oil",
      "Calorie dense"
    ],
    "pairings": [
      "Water",
      "Roasted Peanuts / Groundnuts (Small Sachet)"
    ],
    "alternatives": [
      "Roasted Peanuts / Groundnuts (Small Sachet)",
      "Popcorn"
    ],
    "frequency": "Occasional",
    "satietyScore": 35,
    "healthScore": 32,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Poor",
        "reason": "Fried flour snack packs 240 kcal in a small pouch."
      },
      "Maintain Weight": {
        "level": "Moderate",
        "reason": "Stick to one small pouch."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Easy calorie-dense snack."
      },
      "Build Muscle": {
        "level": "Poor",
        "reason": "Low protein, high frying fat."
      },
      "Eat Healthier": {
        "level": "Poor",
        "reason": "Deep-fried refined dough."
      }
    },
    "preparationMethod": "Fried"
  },
  {
    "id": "add14",
    "name": "Yogurt (Small Cup / Sachet)",
    "aliases": [
      "yogurt",
      "yaourt",
      "dolait",
      "camlait",
      "sachet yaourt",
      "pot de yaourt",
      "drinking yogurt",
      "yoghurt"
    ],
    "category": "Snacks",
    "calories": 115,
    "protein": 4,
    "carbs": 17,
    "fat": 3.2,
    "fiber": 0,
    "sugar": 14,
    "sodium": 65,
    "servingSizeText": "1 small cup/sachet (125ml)",
    "confidenceLevel": "High",
    "popularity": "Very Common",
    "preparationNotes": "Standard Cameroonian small cup or sachet of sweetened drinking yogurt (e.g. Camlait, Dolait).",
    "bestFor": [
      "Probiotics",
      "Calcium",
      "Light Snack"
    ],
    "concerns": [
      "Added sugar"
    ],
    "pairings": [
      "Banana",
      "Roasted Peanuts / Groundnuts (Small Sachet)"
    ],
    "alternatives": [
      "Plain Unsweetened Yogurt"
    ],
    "frequency": "Daily",
    "satietyScore": 55,
    "healthScore": 72,
    "foodType": "Individual",
    "goalCompatibility": {
      "Lose Weight": {
        "level": "Moderate",
        "reason": "Light snack with calcium and protein; watch sweetened varieties."
      },
      "Maintain Weight": {
        "level": "Excellent",
        "reason": "Refreshing digestion-friendly snack."
      },
      "Gain Weight": {
        "level": "Excellent",
        "reason": "Easy nutrient-rich snack."
      },
      "Build Muscle": {
        "level": "Moderate",
        "reason": "Adds dairy protein and calcium."
      },
      "Eat Healthier": {
        "level": "Excellent",
        "reason": "Good source of probiotics and calcium."
      }
    },
    "preparationMethod": "Fermented"
  }
];

function normalizeCatalogueKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function mergeUniqueFoods(
  base: FoodItemTemplate[],
  extra: FoodItemTemplate[]
): FoodItemTemplate[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const merged: FoodItemTemplate[] = [];
  for (const item of [...base, ...extra]) {
    const idKey = String(item.id || "").trim();
    const nameKey = normalizeCatalogueKey(item.name || "");
    if (!idKey || !nameKey) continue;
    if (seenIds.has(idKey) || seenNames.has(nameKey)) continue;
    seenIds.add(idKey);
    seenNames.add(nameKey);
    merged.push(item);
  }
  return merged;
}

export const commonFoods: FoodItemTemplate[] = mergeUniqueFoods(
  baseCommonFoods,
  expandedCameroonFoods
);
