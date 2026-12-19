import { format } from 'date-fns';
import { ConsumptionRecord, FoodItemTemplate, UserProfile } from '../../types';
import { commonFoods } from '../../data/foodDatabase';
import { NutritionKnowledgeRepository } from '../../nutrition/knowledge/repository/NutritionKnowledgeRepository';

export type ChopLabGoal = NonNullable<UserProfile['primaryGoal']>;
export type ChopLabFormat = 'smart_plate_swap' | 'two_plate_showdown' | 'after_meal_digestion';

export interface BilingualText {
  en: string;
  fr: string;
}

export interface ChopLabOption {
  id: string;
  label: BilingualText;
  sublabel?: BilingualText;
  isBest: boolean;
  feedback: BilingualText;
}

export interface PlaybookTip {
  id: string;
  format: ChopLabFormat;
  dishTitle: BilingualText;
  takeaway: BilingualText;
  whyItWorks: BilingualText;
  savedAt?: number;
}

export interface ChopLabCard {
  id: string;
  dishKey: string;
  format: ChopLabFormat;
  dishName: BilingualText;
  contextLine: BilingualText;
  prompt: BilingualText;
  options: ChopLabOption[];
  tip: PlaybookTip;
  matchesRecentMeal?: boolean;
}

export interface ChopLabEvaluation {
  cardId: string;
  selectedOptionId: string;
  bestOptionId: string;
  isBest: boolean;
  feedback: BilingualText;
  whyItWorks: BilingualText;
  tip: PlaybookTip;
}

export interface ChopLabDailyProgress {
  dateStr: string;
  sessionsCompletedToday: number;
  totalSessionsCompleted: number;
  recentCardIds: string[];
  recentDishKeys: string[];
  savedTips: PlaybookTip[];
  soundEnabled: boolean;
}

export const MAX_DAILY_SESSIONS = 2;
export const CARDS_PER_SESSION = 3;

export const DEFAULT_CHOP_LAB_PROGRESS: ChopLabDailyProgress = {
  dateStr: '',
  sessionsCompletedToday: 0,
  totalSessionsCompleted: 0,
  recentCardIds: [],
  recentDishKeys: [],
  savedTips: [],
  soundEnabled: true
};

function isGainOrMuscle(goal?: ChopLabGoal): boolean {
  return goal === 'Build Muscle' || goal === 'Gain Weight';
}

function getGoalTagText(goal?: ChopLabGoal): BilingualText {
  switch (goal) {
    case 'Lose Weight':
      return { en: 'Lose Weight', fr: 'Perdre du poids' };
    case 'Build Muscle':
      return { en: 'Build Muscle', fr: 'Prendre du muscle' };
    case 'Gain Weight':
      return { en: 'Gain Weight', fr: 'Prendre du poids' };
    case 'Maintain Weight':
      return { en: 'Maintain Weight', fr: 'Maintenir mon poids' };
    case 'Eat Healthier':
      return { en: 'Eat Healthier', fr: 'Manger plus équilibré' };
    default:
      return { en: 'Daily Balance', fr: 'Équilibre au quotidien' };
  }
}

export function getGoalDisplayLabel(goal: ChopLabGoal | undefined, lang: 'en' | 'fr'): string {
  return getGoalTagText(goal)[lang];
}

function buildSmartPlateSwapPool(
  goal: ChopLabGoal | undefined,
  catalogue: FoodItemTemplate[]
): ChopLabCard[] {
  const wantsMuscleOrGain = isGainOrMuscle(goal);
  const eruKnowledge = NutritionKnowledgeRepository.getFood('eru');
  const ndoleKnowledge = NutritionKnowledgeRepository.getFood('ndole');
  const puffKnowledge = NutritionKnowledgeRepository.getFood('puffPuff');

  const baseSwaps: ChopLabCard[] = [
    {
      id: 'swap-eru-water-fufu',
      dishKey: 'eru',
      format: 'smart_plate_swap',
      dishName: { en: 'Eru & Water Fufu', fr: 'Eru & Water Fufu' },
      contextLine: {
        en: eruKnowledge
          ? `${eruKnowledge.name} · leafy stew with red palm oil & water fufu`
          : 'Classic leafy stew with red palm oil & water fufu',
        fr: 'Sauce feuilles d’eru à l’huile de palme rouge & water fufu'
      },
      prompt: wantsMuscleOrGain
        ? {
            en: 'Which 1 adjustment boosts fullness and recovery strength from this Eru plate?',
            fr: 'Quel ajustement renforce le mieux la satiété et l’apport protéiné de ce plat d’Eru ?'
          }
        : {
            en: 'Which 1 practical swap lightens this Eru plate without losing fullness?',
            fr: 'Quel ajustement simple allège ce plat d’Eru sans perdre la satiété ?'
          },
      options: wantsMuscleOrGain
        ? [
            {
              id: 'eru-extra-fish',
              label: {
                en: 'Keep generous smoked fish, beef & crayfish while skimming excess floating oil',
                fr: 'Garder une belle part de poisson fumé, bœuf et écrevisses en retirant l’huile en excès'
              },
              isBest: true,
              feedback: {
                en: 'Great call: extra protein supports muscle repair while skimming excess oil keeps digestion comfortable.',
                fr: 'Excellent choix : les protéines soutiennent la récupération tout en évitant la lourdeur de l’huile en excès.'
              }
            },
            {
              id: 'eru-extra-oil',
              label: {
                en: 'Add 2 extra ladles of palm oil and skip the meat',
                fr: 'Ajouter 2 louches d’huile de palme et retirer la viande'
              },
              isBest: false,
              feedback: {
                en: 'Pure oil adds heaviness without supplying the amino acids your body needs for steady strength.',
                fr: 'L’huile seule alourdit la digestion sans apporter les protéines nécessaires.'
              }
            },
            {
              id: 'eru-skip-leaves',
              label: {
                en: 'Leave out the eru and waterleaf greens completely',
                fr: 'Retirer complètement les feuilles d’eru et de waterleaf'
              },
              isBest: false,
              feedback: {
                en: 'Leafy greens supply fiber and micronutrients that help digest heavier meals smoothly.',
                fr: 'Les feuilles apportent fibres et micronutriments essentiels pour bien digérer.'
              }
            }
          ]
        : [
            {
              id: 'eru-skim-oil',
              label: {
                en: 'Scoop from the leafy center and leave 1–2 spoons of floating palm oil behind',
                fr: 'Servir au cœur des feuilles en laissant 1 à 2 cuillères d’huile en surface'
              },
              isBest: true,
              feedback: {
                en: 'Smart swap: leaving excess floating oil trims ~120–180 kcal while keeping all the filling leaves and protein.',
                fr: 'Très malin : laisser l’excès d’huile économise ~120–180 kcal tout en gardant toutes les feuilles et protéines.'
              }
            },
            {
              id: 'eru-drop-protein',
              label: {
                en: 'Remove the beef and smoked fish, keep all the oil',
                fr: 'Retirer la viande et le poisson fumé, garder toute l’huile'
              },
              isBest: false,
              feedback: {
                en: 'Protein keeps hunger calm for hours—removing it while keeping liquid oil leaves you hungry sooner.',
                fr: 'Les protéines prolongent la satiété : les retirer en gardant l’huile fait revenir la faim plus vite.'
              }
            },
            {
              id: 'eru-skip-greens',
              label: {
                en: 'Take half the greens and double the fufu wrap',
                fr: 'Prendre moitié moins de légumes et doubler le fufu'
              },
              isBest: false,
              feedback: {
                en: 'Eru leaves add satisfying fiber and volume for very few calories, so keeping generous greens helps.',
                fr: 'Les feuilles d’eru apportent beaucoup de volume et de fibres pour très peu de calories.'
              }
            }
          ],
      tip: {
        id: 'tip-eru-leafy-center',
        format: 'smart_plate_swap',
        dishTitle: { en: 'Eru & Water Fufu', fr: 'Eru & Water Fufu' },
        takeaway: {
          en: 'Scoop Eru from the leafy middle with full fish/meat and 1 moderate wrap of water fufu.',
          fr: 'Servez l’Eru au cœur des feuilles avec poisson/viande et 1 boule modérée de water fufu.'
        },
        whyItWorks: {
          en: 'Liquid oil packs dense energy with almost zero stomach volume, whereas fibrous leaves and lean meat slow digestion and keep you comfortably full.',
          fr: 'L’huile concentre beaucoup d’énergie sans volume dans l’estomac, tandis que les feuilles fibreuses et les protéines ralentissent la digestion.'
        }
      }
    },
    {
      id: 'swap-rice-and-stew',
      dishKey: 'rice-stew',
      format: 'smart_plate_swap',
      dishName: { en: 'Rice & Tomato Stew', fr: 'Riz & Sauce Tomate' },
      contextLine: {
        en: 'Everyday staple plate · white rice + tomato stew + protein',
        fr: 'Plat du quotidien · riz blanc + sauce tomate + protéine'
      },
      prompt: {
        en: 'How can you make a daily Rice & Stew plate keep you full longer?',
        fr: 'Comment rendre une assiette de Riz & Sauce Tomate plus rassasiante au quotidien ?'
      },
      options: [
        {
          id: 'rice-greens-protein',
          label: {
            en: 'Use 1 ladle of rice, skim top stew oil, and add steamed cabbage/greens + egg or fish',
            fr: 'Prendre 1 louche de riz, égoutter l’huile de la sauce et ajouter chou/légumes + œuf ou poisson'
          },
          isBest: true,
          feedback: {
            en: 'Spot on: pairing moderate rice with fiber-rich greens and protein slows digestion so energy stays steady.',
            fr: 'Exact : associer une portion modérée de riz à des légumes fibreux et des protéines stabilise l’énergie.'
          }
        },
        {
          id: 'rice-plain-extra',
          label: {
            en: 'Double the white rice and skip the fish or beans',
            fr: 'Doubler le riz blanc et retirer le poisson ou les haricots'
          },
          isBest: false,
          feedback: {
            en: 'Plain white rice digests fast—without protein or greens, afternoon hunger returns quickly.',
            fr: 'Le riz blanc seul se digère vite : sans protéines ni légumes, la faim revient rapidement.'
          }
        },
        {
          id: 'rice-extra-stew-oil',
          label: {
            en: 'Pour extra stew oil over the rice for flavor',
            fr: 'Verser un surplus d’huile de sauce sur le riz'
          },
          isBest: false,
          feedback: {
            en: 'Tomatoes, onions, garlic, and ginger give rich stew flavor without needing extra floating oil.',
            fr: 'Tomates, oignons, ail et gingembre donnent tout le goût sans avoir besoin d’ajouter de l’huile.'
          }
        }
      ],
      tip: {
        id: 'tip-rice-stew-balance',
        format: 'smart_plate_swap',
        dishTitle: { en: 'Rice & Tomato Stew', fr: 'Riz & Sauce Tomate' },
        takeaway: {
          en: 'Pair 1 ladle of rice with skimmed tomato stew, fish/egg, and 2 spoons of steamed cabbage or waterleaf.',
          fr: 'Associez 1 louche de riz à une sauce tomate égouttée, poisson/œuf et 2 cuillères de chou ou waterleaf.'
        },
        whyItWorks: {
          en: 'Combining starch with protein and crunchy greens supports steadier energy and keeps your plate generous on fewer calories.',
          fr: 'Associer féculents, protéines et légumes croquants favorise une énergie plus régulière et garde une assiette généreuse.'
        }
      }
    },
    {
      id: 'swap-ndole-plantain',
      dishKey: 'ndole',
      format: 'smart_plate_swap',
      dishName: { en: 'Ndolé & Plantain', fr: 'Ndolé & Plantain' },
      contextLine: {
        en: ndoleKnowledge
          ? `${ndoleKnowledge.name} · bitterleaf & peanut stew + side`
          : 'Bitterleaf & peanut stew + plantain side',
        fr: 'Sauce ndolé aux arachides + accompagnement plantain'
      },
      prompt: {
        en: 'Ndolé already contains rich peanuts and finishing oil. Which side balances the plate best?',
        fr: 'Le Ndolé est déjà riche en arachides et en huile. Quel accompagnement équilibre le mieux l’assiette ?'
      },
      options: [
        {
          id: 'ndole-boiled-miondo',
          label: {
            en: 'Boiled plantain or 1 stick of miondo/bobolo instead of deep-fried plantain',
            fr: 'Plantain bouilli ou 1 bâton de miondo/bobolo au lieu du plantain frit'
          },
          isBest: true,
          feedback: {
            en: 'Great choice: boiled plantain or miondo skips absorbed frying oil while preserving all the flavor of Ndolé.',
            fr: 'Bon choix : le plantain bouilli ou le miondo évite l’huile de friture tout en gardant tout le plaisir du Ndolé.'
          }
        },
        {
          id: 'ndole-remove-beef',
          label: {
            en: 'Keep double fried plantain and skip the beef and shrimp',
            fr: 'Garder double plantain frit et retirer le bœuf et les crevettes'
          },
          isBest: false,
          feedback: {
            en: 'Beef and shrimp provide high satiety protein; swapping the fried side is much easier and more filling.',
            fr: 'Le bœuf et les crevettes calent durablement : changer la cuisson du plantain est plus efficace.'
          }
        },
        {
          id: 'ndole-skip-bitterleaf',
          label: {
            en: 'Take half the bitterleaf and add sweet soda',
            fr: 'Prendre moitié moins de feuilles et ajouter un soda sucré'
          },
          isBest: false,
          feedback: {
            en: 'Bitterleaf is rich in fiber, while sweet soda adds liquid sugar with no fullness.',
            fr: 'Les feuilles de ndolé apportent de bonnes fibres, alors qu’un soda ajoute du sucre liquide sans satiété.'
          }
        }
      ],
      tip: {
        id: 'tip-ndole-boiled-side',
        format: 'smart_plate_swap',
        dishTitle: { en: 'Ndolé & Plantain', fr: 'Ndolé & Plantain' },
        takeaway: {
          en: 'Pair rich peanut-based Ndolé with boiled plantain, bobolo, or miondo instead of fried plantain.',
          fr: 'Accompagnez le Ndolé de plantain bouilli, bobolo ou miondo plutôt que de plantain frit.'
        },
        whyItWorks: {
          en: 'Avoiding two oil-heavy layers in the same plate keeps digestion lighter and trims ~150 kcal without shrinking your meal.',
          fr: 'Éviter deux couches très riches en huile dans la même assiette allège la digestion et économise ~150 kcal.'
        }
      }
    },
    {
      id: 'swap-indomie-egg',
      dishKey: 'indomie',
      format: 'smart_plate_swap',
      dishName: { en: 'Instant Noodles & Egg', fr: 'Nouilles instantanées & Œuf' },
      contextLine: {
        en: 'Quick meal · flash-fried noodles + seasoning + egg',
        fr: 'Repas rapide · nouilles pré-frites + assaisonnement + œuf'
      },
      prompt: {
        en: 'You want quick instant noodles without getting hungry 2 hours later. What is the smartest tweak?',
        fr: 'Vous voulez des nouilles instantanées rapides sans avoir faim 2 heures après. Quel est le meilleur ajustement ?'
      },
      options: [
        {
          id: 'indomie-one-pack-two-eggs',
          label: {
            en: 'Cook 1 pack with half the oil sachet, 2 eggs, and shredded cabbage/carrots',
            fr: 'Préparer 1 paquet avec moitié d’huile, 2 œufs et du chou/carottes râpés'
          },
          isBest: true,
          feedback: {
            en: 'Smart upgrade: 2 eggs and crisp veggies add real protein and fiber so 1 pack satisfies like 2.',
            fr: 'Très malin : 2 œufs et des légumes croquants apportent protéines et fibres pour bien caler avec 1 paquet.'
          }
        },
        {
          id: 'indomie-two-packs-plain',
          label: {
            en: 'Cook 2 packs plain with all oil sachets and skip the egg',
            fr: 'Faire 2 paquets nature avec toute l’huile et sans œuf'
          },
          isBest: false,
          feedback: {
            en: 'Refined pre-fried noodles digest quickly when eaten without protein or vegetables.',
            fr: 'Les nouilles raffinées se digèrent très vite sans protéines ni légumes.'
          }
        },
        {
          id: 'indomie-add-soda',
          label: {
            en: 'Pair 2 packs with a sweet bottled soda',
            fr: 'Accompagner 2 paquets d’un soda sucré'
          },
          isBest: false,
          feedback: {
            en: 'Adding a sugary drink increases quick-digesting carbs without adding lasting fullness.',
            fr: 'Une boisson sucrée ajoute des sucres rapides sans prolonger la satiété.'
          }
        }
      ],
      tip: {
        id: 'tip-indomie-protein-veg',
        format: 'smart_plate_swap',
        dishTitle: { en: 'Instant Noodles & Egg', fr: 'Nouilles instantanées & Œuf' },
        takeaway: {
          en: 'Stick to 1 pack of instant noodles + 2 eggs + a handful of cabbage/carrots + half the oil packet.',
          fr: 'Restez sur 1 paquet de nouilles instantanées + 2 œufs + une poignée de chou/carottes + moitié du sachet d’huile.'
        },
        whyItWorks: {
          en: 'Eggs and fibrous vegetables add protein and bulk, helping you stay satisfied longer than plain instant noodles.',
          fr: 'Les œufs et les légumes fibreux apportent protéines et volume pour tenir plus longtemps qu’avec des nouilles seules.'
        }
      }
    },
    {
      id: 'swap-corn-chaff',
      dishKey: 'corn-chaff',
      format: 'smart_plate_swap',
      dishName: { en: 'Corn Chaff', fr: 'Corn Chaff (Maïs & Haricots)' },
      contextLine: {
        en: 'Hearty whole maize & red beans cooked with spices & palm oil',
        fr: 'Maïs entier et haricots rouges mijotés aux épices et huile de palme'
      },
      prompt: {
        en: 'Corn Chaff is naturally high in fiber. Which small tweak keeps it comfortable and goal-friendly?',
        fr: 'Le Corn Chaff est naturellement riche en fibres. Quel petit geste le rend encore plus équilibré ?'
      },
      options: [
        {
          id: 'corn-light-oil-fish',
          label: {
            en: 'Use modest palm oil and include crayfish or smoked fish + a glass of water',
            fr: 'Modérer l’huile de palme, ajouter écrevisses ou poisson fumé + un verre d’eau'
          },
          isBest: true,
          feedback: {
            en: 'Balanced and filling: whole maize + beans + fish give slow-release energy, and water helps fiber digest comfortably.',
            fr: 'Très équilibré : maïs entier + haricots + poisson offrent une énergie durable, et l’eau facilite la digestion des fibres.'
          }
        },
        {
          id: 'corn-remove-beans',
          label: {
            en: 'Skip the beans and add extra palm oil',
            fr: 'Retirer les haricots et ajouter plus d’huile de palme'
          },
          isBest: false,
          feedback: {
            en: 'Beans provide the soluble fiber and plant protein that make Corn Chaff so steady and satisfying.',
            fr: 'Les haricots apportent fibres solubles et protéines végétales qui font toute la force du Corn Chaff.'
          }
        },
        {
          id: 'corn-sweet-drink',
          label: {
            en: 'Pair with a sweetened juice bottle instead of water',
            fr: 'Accompagner d’un jus sucré au lieu de l’eau'
          },
          isBest: false,
          feedback: {
            en: 'Plain water helps high-fiber meals settle smoothly without extra liquid sugar.',
            fr: 'L’eau aide les repas riches en fibres à bien passer sans ajouter de sucre liquide.'
          }
        }
      ],
      tip: {
        id: 'tip-corn-chaff-water',
        format: 'smart_plate_swap',
        dishTitle: { en: 'Corn Chaff', fr: 'Corn Chaff' },
        takeaway: {
          en: 'Cook Corn Chaff with modest palm oil, keep generous beans + fish/crayfish, and drink water alongside.',
          fr: 'Préparez le Corn Chaff avec peu d’huile, gardez haricots + poisson/écrevisses et buvez de l’eau.'
        },
        whyItWorks: {
          en: 'Whole maize and beans combine intact fiber with complete amino acids; drinking water helps fiber move smoothly through digestion.',
          fr: 'Le maïs entier et les haricots unissent fibres et protéines ; l’eau aide ces fibres à assurer une digestion fluide.'
        }
      }
    },
    {
      id: 'swap-achu-yellow-soup',
      dishKey: 'achu',
      format: 'smart_plate_swap',
      dishName: { en: 'Achu & Yellow Soup', fr: 'Taro (Achu) & Sauce Jaune' },
      contextLine: {
        en: 'Pounded cocoyam + kanwa-emulsified palm oil soup + meats',
        fr: 'Taro pilé + sauce jaune émulsionnée au kanwa + viandes'
      },
      prompt: {
        en: 'Yellow soup feels silky even though it holds emulsified palm oil. What is the smartest portion habit?',
        fr: 'La sauce jaune paraît légère malgré l’huile émulsionnée. Quelle est la meilleure habitude de portion ?'
      },
      options: [
        {
          id: 'achu-one-ladle-greens',
          label: {
            en: 'Enjoy 1 measured ladle of yellow soup + garden egg/greens instead of refilling the soup pool',
            fr: 'Savourer 1 louche mesurée de sauce jaune + légumes/aubergine locale sans resservir la sauce'
          },
          isBest: true,
          feedback: {
            en: 'Well judged: 1 measured ladle gives the full spiced aroma while keeping oil intake comfortable.',
            fr: 'Bien vu : 1 louche mesurée garde tout l’arôme des épices tout en évitant un excès d’huile.'
          }
        },
        {
          id: 'achu-double-soup',
          label: {
            en: 'Skip the smoked fish and double the yellow soup',
            fr: 'Retirer le poisson fumé et doubler la sauce jaune'
          },
          isBest: false,
          feedback: {
            en: 'A second ladle of emulsified palm oil adds ~170–220 kcal quickly, while smoked fish provides key protein.',
            fr: 'Une deuxième louche ajoute vite ~170–220 kcal d’huile, alors que le poisson fumé apporte les protéines.'
          }
        },
        {
          id: 'achu-skip-spices',
          label: {
            en: 'Leave out the traditional spices and greens',
            fr: 'Retirer les épices traditionnelles et les légumes'
          },
          isBest: false,
          feedback: {
            en: 'Achu spices add aroma and warmth for almost zero calories—keep them!',
            fr: 'Les épices d’achu parfument le plat pour quasiment zéro calorie : gardez-les !'
          }
        }
      ],
      tip: {
        id: 'tip-achu-measured-ladle',
        format: 'smart_plate_swap',
        dishTitle: { en: 'Achu & Yellow Soup', fr: 'Taro & Sauce Jaune' },
        takeaway: {
          en: 'Measure 1 ladle of yellow soup, keep smoked fish/meat and garden egg, and sip warm water after.',
          fr: 'Prenez 1 louche mesurée de sauce jaune, gardez poisson/viande et légumes, puis buvez de l’eau tiède.'
        },
        whyItWorks: {
          en: 'Kanwa emulsifies palm oil with water so it tastes silky rather than oily—measuring 1 ladle keeps enjoyment high and digestion comfortable.',
          fr: 'Le kanwa rend l’huile soyeuse en bouche : mesurer 1 louche préserve le plaisir tout en facilitant la digestion.'
        }
      }
    },
    {
      id: 'swap-puff-puff-beans',
      dishKey: 'puff-puff',
      format: 'smart_plate_swap',
      dishName: { en: 'Beignets (Puff-Puff) & Beans', fr: 'Beignets Haricots (BH)' },
      contextLine: {
        en: puffKnowledge
          ? `${puffKnowledge.name} · fried dough balls + seasoned beans`
          : 'Popular street breakfast · fried puff-puff + seasoned beans',
        fr: 'Classique du matin · beignets frits + haricots assaisonnés'
      },
      prompt: {
        en: 'You are ordering BH on a busy morning. Which order keeps you steady until lunch?',
        fr: 'Vous commandez un BH un matin chargé. Quelle commande vous tient le mieux jusqu’à midi ?'
      },
      options: [
        {
          id: 'bh-3-puff-extra-beans',
          label: {
            en: '3 puff-puff + generous beans ladle + cold water',
            fr: '3 beignets + une généreuse louche de haricots + eau fraîche'
          },
          isBest: true,
          feedback: {
            en: 'Great balance: shifting the ratio toward beans boosts fiber and plant protein while skipping liquid sugar.',
            fr: 'Très bon équilibre : plus de haricots booste fibres et protéines végétales tout en évitant le sucre liquide.'
          }
        },
        {
          id: 'bh-6-puff-no-beans',
          label: {
            en: '6 puff-puff with no beans and a sweetened juice bottle',
            fr: '6 beignets sans haricots avec un jus sucré'
          },
          isBest: false,
          feedback: {
            en: 'Fried dough plus sweet juice spikes energy fast and leaves you hungry again mid-morning.',
            fr: 'Beignets frits et jus sucré provoquent un pic rapide suivi d’un creux en milieu de matinée.'
          }
        },
        {
          id: 'bh-skip-water',
          label: {
            en: 'Keep 5 puff-puff and swap water for soda',
            fr: 'Garder 5 beignets et remplacer l’eau par un soda'
          },
          isBest: false,
          feedback: {
            en: 'Sweet soda adds ~150+ kcal with zero fullness—water keeps the meal lighter and cleaner.',
            fr: 'Un soda ajoute ~150+ kcal sans aucune satiété : l’eau reste le meilleur allié.'
          }
        }
      ],
      tip: {
        id: 'tip-bh-extra-beans',
        format: 'smart_plate_swap',
        dishTitle: { en: 'Beignets Haricots (BH)', fr: 'Beignets Haricots (BH)' },
        takeaway: {
          en: 'Order 3 puff-puff with generous beans and water instead of 5–6 puff-puff with sweet juice.',
          fr: 'Commandez 3 beignets avec de généreux haricots et de l’eau au lieu de 5–6 beignets + jus sucré.'
        },
        whyItWorks: {
          en: 'Beans pair soluble fiber with plant protein to slow digestion and keep morning energy steady.',
          fr: 'Les haricots unissent fibres solubles et protéines végétales pour une énergie matinale stable.'
        }
      }
    }
  ];

  // Dynamically enrich from foodDatabase.ts for other popular Cameroonian dishes (e.g. Poulet DG, Koki, Soya)
  const dynamicExtra = catalogue.find(f => f.name.toLowerCase().includes('soya'));
  if (dynamicExtra) {
    baseSwaps.push({
      id: `swap-catalogue-${dynamicExtra.id}`,
      dishKey: 'soya',
      format: 'smart_plate_swap',
      dishName: { en: `${dynamicExtra.name} & Bread`, fr: `${dynamicExtra.name} & Pain` },
      contextLine: {
        en: `Evening grill · ~${Math.round(dynamicExtra.calories)} kcal (${dynamicExtra.servingSizeText || '1 serving'})`,
        fr: `Grillade du soir · ~${Math.round(dynamicExtra.calories)} kcal (${dynamicExtra.servingSizeText || '1 portion'})`
      },
      prompt: {
        en: 'You are enjoying evening Soya with friends. Which tweak supports your goal best?',
        fr: 'Vous savourez du Soya le soir. Quel ajustement soutient le mieux votre objectif ?'
      },
      options: [
        {
          id: 'soya-water-onions',
          label: {
            en: 'Keep the grilled Soya + extra raw onions/tomatoes, take half bread + cold water',
            fr: 'Garder le soya grillé + oignons/tomates, prendre un demi-pain + eau fraîche'
          },
          isBest: true,
          feedback: {
            en: 'Smart move: you keep all the high-protein grilled beef while trimming refined bread and liquid sugar.',
            fr: 'Excellent : vous gardez toutes les protéines du bœuf grillé tout en réduisant pain blanc et sucre liquide.'
          }
        },
        {
          id: 'soya-cut-meat-keep-soda',
          label: {
            en: 'Eat half the Soya meat, keep full baguette and sweet soda',
            fr: 'Manger moitié moins de soya, garder baguette entière et soda sucré'
          },
          isBest: false,
          feedback: {
            en: 'Grilled Soya is the most filling part of the plate—swapping the sugary drink works much better.',
            fr: 'Le soya grillé est la partie la plus rassasiante : mieux vaut remplacer la boisson sucrée.'
          }
        },
        {
          id: 'soya-no-onions',
          label: {
            en: 'Remove the onions and tomatoes completely',
            fr: 'Retirer complètement les oignons et tomates'
          },
          isBest: false,
          feedback: {
            en: 'Fresh onions and tomatoes add crunch and prebiotic fiber for very few calories.',
            fr: 'Oignons et tomates crus apportent croquant et fibres pour très peu de calories.'
          }
        }
      ],
      tip: {
        id: 'tip-soya-half-bread',
        format: 'smart_plate_swap',
        dishTitle: { en: 'Soya & Bread', fr: 'Soya & Pain' },
        takeaway: {
          en: 'Keep full grilled Soya + onions/tomatoes, split the white bread, and drink water or unsweetened bissap.',
          fr: 'Gardez le soya + oignons/tomates, partagez le pain blanc et buvez de l’eau ou du bissap non sucré.'
        },
        whyItWorks: {
          en: 'Lean grilled beef delivers high satiety protein, while sugary bottles add liquid calories without triggering fullness signals.',
          fr: 'Le bœuf grillé cale durablement grâce aux protéines, tandis que les sodas ajoutent des calories liquides sans satiété.'
        }
      }
    });
  }

  return baseSwaps;
}

function buildTwoPlateShowdownPool(goal: ChopLabGoal | undefined): ChopLabCard[] {
  const goalLabel = getGoalTagText(goal);
  return [
    {
      id: 'showdown-plantain-morning',
      dishKey: 'fried-plantain-beans',
      format: 'two_plate_showdown',
      dishName: { en: 'Morning Plantain Showdown', fr: 'Duel Plantain du Matin' },
      contextLine: {
        en: `Compare two everyday breakfasts · Goal: ${goalLabel.en}`,
        fr: `Comparez deux petits-déjeuners · Objectif : ${goalLabel.fr}`
      },
      prompt: {
        en: 'Which breakfast keeps you comfortably full longer with steadier energy?',
        fr: 'Quel petit-déjeuner vous cale plus longtemps avec une énergie plus stable ?'
      },
      options: [
        {
          id: 'plate-boiled-beans-egg',
          label: { en: 'Boiled Plantain, Beans & Boiled Egg', fr: 'Plantain Bouilli, Haricots & Œuf Dur' },
          sublabel: {
            en: '1 boiled plantain + 1 ladle beans + 1 boiled egg (~495 kcal · high fiber)',
            fr: '1 plantain bouilli + 1 louche haricots + 1 œuf dur (~495 kcal · riche en fibres)'
          },
          isBest: true,
          feedback: {
            en: 'Winner: ~145 fewer kcal than the fried plate, higher protein, and more fiber from beans.',
            fr: 'Gagnant : ~145 kcal en moins que l’assiette frite, plus de protéines et davantage de fibres.'
          }
        },
        {
          id: 'plate-fried-omelette',
          label: { en: 'Fried Plantain & Oily Omelette', fr: 'Plantain Frit & Omelette Huilée' },
          sublabel: {
            en: '1 fried ripe plantain + oil-fried omelette (~640 kcal · low fiber)',
            fr: '1 plantain mûr frit + omelette à l’huile (~640 kcal · peu de fibres)'
          },
          isBest: false,
          feedback: {
            en: 'Ripe plantain absorbs frying oil like a sponge, pushing energy up without adding fiber.',
            fr: 'Le plantain mûr absorbe l’huile comme une éponge, augmentant les calories sans ajouter de fibres.'
          }
        }
      ],
      tip: {
        id: 'tip-showdown-boiled-plantain',
        format: 'two_plate_showdown',
        dishTitle: { en: 'Boiled vs. Fried Plantain', fr: 'Plantain Bouilli vs Frit' },
        takeaway: {
          en: 'Choose boiled or roasted plantain paired with beans and boiled egg for longer morning fullness.',
          fr: 'Choisissez le plantain bouilli ou braisé avec haricots et œuf dur pour tenir sereinement jusqu’à midi.'
        },
        whyItWorks: {
          en: 'Boiling avoids absorbed frying oil, while beans + egg pair soluble fiber and protein to slow gastric emptying.',
          fr: 'La cuisson à l’eau évite l’huile absorbée, et le duo haricots + œuf ralentit la digestion.'
        }
      }
    },
    {
      id: 'showdown-pastry-vs-egg-bread',
      dishKey: 'bread-egg',
      format: 'two_plate_showdown',
      dishName: { en: 'Street Breakfast Combo', fr: 'Duo Petit-Déjeuner de Rue' },
      contextLine: {
        en: `Compare two quick grab-and-go combos · Goal: ${goalLabel.en}`,
        fr: `Comparez deux formules rapides · Objectif : ${goalLabel.fr}`
      },
      prompt: {
        en: 'Between these two quick morning combos, which one supports steadier energy and fullness?',
        fr: 'Entre ces deux formules rapides du matin, laquelle soutient le mieux votre satiété ?'
      },
      options: [
        {
          id: 'combo-egg-bread-water',
          label: { en: 'Half Baguette, 2 Boiled/Light-Pan Eggs & Water', fr: 'Demi-Pain, 2 Œufs & Eau Fraîche' },
          sublabel: {
            en: 'Protein-anchored combo with zero liquid sugar (~390 kcal)',
            fr: 'Duo riche en protéines sans sucre liquide (~390 kcal)'
          },
          isBest: true,
          feedback: {
            en: 'Smart pick: eggs deliver ~14g protein and water hydrates without adding hidden sugar calories.',
            fr: 'Bon choix : les œufs apportent ~14 g de protéines et l’eau hydrate sans sucre caché.'
          }
        },
        {
          id: 'combo-pastry-sweet-drink',
          label: { en: 'Sweet Pastry / Cake & Bottled Soda', fr: 'Viennoiserie / Gâteau & Soda Sucré' },
          sublabel: {
            en: 'Refined flour + oil + sugary drink (~610 kcal)',
            fr: 'Farine raffinée + huile + boisson sucrée (~610 kcal)'
          },
          isBest: false,
          feedback: {
            en: 'Pastry plus sweet soda packs quick sugars and oil with almost no protein, which may leave you hungry sooner.',
            fr: 'Gâteau et soda cumulent sucres rapides et huile avec peu de protéines, ce qui peut vous redonner faim plus vite.'
          }
        }
      ],
      tip: {
        id: 'tip-showdown-egg-water',
        format: 'two_plate_showdown',
        dishTitle: { en: 'Egg & Bread vs. Pastry + Soda', fr: 'Pain-Œuf vs Gâteau + Soda' },
        takeaway: {
          en: 'Pick bread + egg + water over sweet pastries + bottled soda to save ~200 kcal and stay satisfied.',
          fr: 'Préférez pain + œuf + eau plutôt que gâteau + soda pour économiser ~200 kcal et rester calé.'
        },
        whyItWorks: {
          en: 'Protein from eggs triggers fullness hormones (PYY/CCK), whereas liquid sugar bypasses satiety cues completely.',
          fr: 'Les protéines des œufs activent les signaux de satiété, alors que les sucres liquides ne calent pas.'
        }
      }
    },
    {
      id: 'showdown-indomie-vs-corn-chaff',
      dishKey: 'corn-chaff',
      format: 'two_plate_showdown',
      dishName: { en: 'Busy Afternoon Lunch', fr: 'Déjeuner d’Après-Midi Chargé' },
      contextLine: {
        en: `Compare two everyday lunches · Goal: ${goalLabel.en}`,
        fr: `Comparez deux déjeuners courants · Objectif : ${goalLabel.fr}`
      },
      prompt: {
        en: 'Which lunch holds hunger away longer through a busy afternoon?',
        fr: 'Quel déjeuner tient la faim à distance plus longtemps tout l’après-midi ?'
      },
      options: [
        {
          id: 'plate-corn-chaff-light',
          label: { en: 'Corn Chaff (Whole Maize & Beans, Light Oil)', fr: 'Corn Chaff (Maïs Entier & Haricots, Peu d’Huile)' },
          sublabel: {
            en: '~560 kcal · ~21g protein · ~14g fiber',
            fr: '~560 kcal · ~21 g protéines · ~14 g fibres'
          },
          isBest: true,
          feedback: {
            en: 'Exact match: whole maize kernels and beans digest slowly and deliver noticeably more fiber than instant noodles.',
            fr: 'Exact : maïs entier et haricots se digèrent lentement et apportent nettement plus de fibres que les nouilles.'
          }
        },
        {
          id: 'plate-double-indomie',
          label: { en: '2 Packs Instant Noodles & Fried Egg', fr: '2 Paquets de Nouilles Instantanées & Œuf Frit' },
          sublabel: {
            en: '~780 kcal · flash-fried noodles · low fiber (~3g)',
            fr: '~780 kcal · nouilles pré-frites · peu de fibres (~3 g)'
          },
          isBest: false,
          feedback: {
            en: 'Two pre-fried noodle packs carry ~220 more calories yet leave you hungry much earlier due to low fiber.',
            fr: 'Deux paquets pré-frits apportent ~220 kcal de plus mais calent moins longtemps faute de fibres.'
          }
        }
      ],
      tip: {
        id: 'tip-showdown-corn-chaff',
        format: 'two_plate_showdown',
        dishTitle: { en: 'Corn Chaff vs. Double Instant Noodles', fr: 'Corn Chaff vs Double Nouilles' },
        takeaway: {
          en: 'Choose Corn Chaff (or 1-pack noodles + 2 eggs + greens) over 2 plain packs of instant noodles.',
          fr: 'Choisissez le Corn Chaff (ou 1 paquet de nouilles + 2 œufs + légumes) plutôt que 2 paquets nature.'
        },
        whyItWorks: {
          en: 'Intact maize and legume fibers release glucose gradually instead of creating a sharp mid-afternoon dip.',
          fr: 'Les fibres du maïs entier et des haricots libèrent l’énergie progressivement sans coup de barre.'
        }
      }
    },
    {
      id: 'showdown-roasted-fish-vs-fried-combo',
      dishKey: 'roasted-fish',
      format: 'two_plate_showdown',
      dishName: { en: 'Evening Dinner Showdown', fr: 'Duel Dîner du Soir' },
      contextLine: {
        en: `Compare two popular evening plates · Goal: ${goalLabel.en}`,
        fr: `Comparez deux dîners populaires · Objectif : ${goalLabel.fr}`
      },
      prompt: {
        en: 'Which evening plate gives high protein and easier digestion before sleep?',
        fr: 'Quelle assiette du soir offre de bonnes protéines et une digestion plus légère avant de dormir ?'
      },
      options: [
        {
          id: 'plate-poisson-braise-bobolo',
          label: { en: 'Grilled Fish (Poisson Braisé), 1 Bobolo & Steamed Greens', fr: 'Poisson Braisé, 1 Bobolo & Légumes Vapeur' },
          sublabel: {
            en: 'Lean grilled protein + fermented cassava + fiber (~520 kcal)',
            fr: 'Protéines grillées + manioc + fibres (~520 kcal)'
          },
          isBest: true,
          feedback: {
            en: 'Great evening balance: grilled fish supplies lean protein without deep-frying oil, making sleep more comfortable.',
            fr: 'Excellent équilibre du soir : le poisson braisé apporte des protéines maigres sans huile de friture.'
          }
        },
        {
          id: 'plate-fried-chicken-fries-soda',
          label: { en: 'Deep-Fried Chicken, Fried Plantain & Sweet Soda', fr: 'Poulet Frit, Plantain Frit & Soda Sucré' },
          sublabel: {
            en: 'Double fried items + sugary drink (~920 kcal)',
            fr: 'Double friture + boisson sucrée (~920 kcal)'
          },
          isBest: false,
          feedback: {
            en: 'Stacking two deep-fried foods plus a sugary drink late at night slows digestion and feels heavy.',
            fr: 'Cumuler deux fritures et un soda tard le soir ralentit la digestion et alourdit la nuit.'
          }
        }
      ],
      tip: {
        id: 'tip-showdown-poisson-braise',
        format: 'two_plate_showdown',
        dishTitle: { en: 'Poisson Braisé Dinner', fr: 'Dîner Poisson Braisé' },
        takeaway: {
          en: 'Pick Poisson Braisé with 1 bobolo or roasted plantain and greens for a light, high-protein dinner.',
          fr: 'Choisissez le Poisson Braisé avec 1 bobolo ou plantain braisé et des légumes pour un dîner léger et protéiné.'
        },
        whyItWorks: {
          en: 'Grilling instead of deep-frying keeps protein high while avoiding heavy oil right before rest.',
          fr: 'La cuisson braisée préserve les protéines tout en évitant les graisses lourdes avant le coucher.'
        }
      }
    }
  ];
}

function buildAfterMealDigestionPool(goal: ChopLabGoal | undefined): ChopLabCard[] {
  const goalLabel = getGoalTagText(goal);
  return [
    {
      id: 'digestion-heavy-oily-lunch',
      dishKey: 'oily-meal-recovery',
      format: 'after_meal_digestion',
      dishName: { en: 'After a Rich Oily Meal', fr: 'Après un Repas Riche en Huile' },
      contextLine: {
        en: `Digestion & balance recovery · Goal: ${goalLabel.en}`,
        fr: `Confort digestif & équilibre · Objectif : ${goalLabel.fr}`
      },
      prompt: {
        en: 'You just enjoyed a rich palm-oil stew or fried lunch and feel a bit heavy. What is the smartest next step?',
        fr: 'Vous venez de manger une sauce riche en huile ou un plat frit et vous vous sentez un peu lourd. Meilleur réflexe ?'
      },
      options: [
        {
          id: 'recover-water-walk-greens',
          label: {
            en: 'Sip warm ginger-lemon water, take a relaxed 15-min walk, and include steamed greens at dinner',
            fr: 'Boire de l’eau tiède gingembre-citron, marcher 15 min calmement et mettre des légumes vapeur au dîner'
          },
          isBest: true,
          feedback: {
            en: 'Calm and effective: hydration and light movement ease gastric heaviness, and greens keep dinner naturally balanced.',
            fr: 'Calme et efficace : hydratation et marche douce facilitent la digestion, et les légumes équilibrent le repas suivant.'
          }
        },
        {
          id: 'recover-skip-food-tomorrow',
          label: {
            en: 'Skip dinner and fast harshly until tomorrow afternoon',
            fr: 'Sauter le dîner et jeûner strictement jusqu’au lendemain après-midi'
          },
          isBest: false,
          feedback: {
            en: 'Skipping meals harshly often backfires with late-night cravings—a lighter balanced dinner works far better.',
            fr: 'Sauter brutalement les repas provoque souvent des fringales tardives : un dîner plus léger fonctionne bien mieux.'
          }
        },
        {
          id: 'recover-lie-down-soda',
          label: {
            en: 'Drink a cold sugary soda and lie down immediately',
            fr: 'Boire un soda sucré bien frais et s’allonger tout de suite'
          },
          isBest: false,
          feedback: {
            en: 'Lying flat right after a rich meal can trigger reflux, and sweet soda adds unnecessary liquid sugar.',
            fr: 'S’allonger juste après un repas riche favorise les remontées, et le soda ajoute du sucre inutile.'
          }
        }
      ],
      tip: {
        id: 'tip-digestion-oily-meal',
        format: 'after_meal_digestion',
        dishTitle: { en: 'Rich Meal Recovery', fr: 'Récupération après Repas Riche' },
        takeaway: {
          en: 'After a rich meal: sip water or warm ginger-lemon infusion, walk 15 minutes, and add greens (waterleaf/cabbage) at your next meal.',
          fr: 'Après un repas riche : buvez de l’eau ou une infusion gingembre-citron, marchez 15 min et ajoutez des légumes au repas suivant.'
        },
        whyItWorks: {
          en: 'Gentle walking stimulates gut motility and warm hydration eases stomach comfort—never about "burning fat", strictly supporting smooth digestion and balance.',
          fr: 'La marche douce stimule le transit et l’eau tiède apaise l’estomac — pour le confort digestif et l’équilibre, sans privation.'
        }
      }
    },
    {
      id: 'digestion-late-dinner',
      dishKey: 'late-dinner-recovery',
      format: 'after_meal_digestion',
      dishName: { en: 'Late Evening Dinner', fr: 'Dîner Tardif le Soir' },
      contextLine: {
        en: `Evening rhythm & comfort · Goal: ${goalLabel.en}`,
        fr: `Rythme du soir & confort · Objectif : ${goalLabel.fr}`
      },
      prompt: {
        en: 'Traffic kept you out late and you ate dinner at 9:30 PM. What helps your body settle smoothly tonight?',
        fr: 'Les embouteillages vous ont retardé et vous avez dîné à 21h30. Qu’est-ce qui aide votre corps ce soir ?'
      },
      options: [
        {
          id: 'late-upright-warm-water',
          label: {
            en: 'Stay upright for 45–60 min with a gentle stroll indoors & sip plain or warm herbal water',
            fr: 'Rester debout ou assis 45–60 min, faire quelques pas et boire un peu d’eau tiède ou tisane'
          },
          isBest: true,
          feedback: {
            en: 'Supportive habit: staying upright and lightly hydrated supports smooth digestion and better sleep quality.',
            fr: 'Bon réflexe : rester vertical et bien hydraté facilite la digestion et améliore la qualité du sommeil.'
          }
        },
        {
          id: 'late-intense-workout',
          label: {
            en: 'Do intense sprints right after eating to burn off dinner',
            fr: 'Faire un entraînement intense juste après manger'
          },
          isBest: false,
          feedback: {
            en: 'Intense exercise right after eating diverts blood away from digestion and can cause stomach cramps.',
            fr: 'Un effort intense juste après manger perturbe la digestion et peut causer des crampes.'
          }
        },
        {
          id: 'late-sweet-snack',
          label: {
            en: 'Follow up with sweet biscuits to feel sleepy',
            fr: 'Prendre des biscuits sucrés pour trouver le sommeil'
          },
          isBest: false,
          feedback: {
            en: 'Extra late sugar adds quick calories late in the evening and may feel heavy before bed.',
            fr: 'Le sucre tardif ajoute des calories rapides en soirée et peut peser avant le coucher.'
          }
        }
      ],
      tip: {
        id: 'tip-digestion-late-dinner',
        format: 'after_meal_digestion',
        dishTitle: { en: 'Late Dinner Comfort', fr: 'Confort après Dîner Tardif' },
        takeaway: {
          en: 'Wait 45–60 minutes before lying down after a late meal, take a short easy walk, and sip warm water.',
          fr: 'Attendez 45–60 minutes avant de vous allonger après un dîner tardif, marchez doucement et buvez un peu d’eau tiède.'
        },
        whyItWorks: {
          en: 'Gravity and gentle movement help food leave the stomach comfortably before sleep, reducing heaviness and reflux.',
          fr: 'La gravité et un mouvement doux aident l’estomac à se vider confortablement avant de dormir.'
        }
      }
    },
    {
      id: 'digestion-sweet-drink-recovery',
      dishKey: 'sweet-drink-recovery',
      format: 'after_meal_digestion',
      dishName: { en: 'After a Sweet Drink or Snack', fr: 'Après une Boisson ou Collation Sucrée' },
      contextLine: {
        en: `Steady energy balance · Goal: ${goalLabel.en}`,
        fr: `Équilibre d’énergie · Objectif : ${goalLabel.fr}`
      },
      prompt: {
        en: 'You had a sweet bottled drink or pastry at an event. What is the calmest way to rebalance the rest of your day?',
        fr: 'Vous avez pris une boisson sucrée ou un gâteau lors d’une sortie. Quelle est la façon la plus sereine de rééquilibrer la suite ?'
      },
      options: [
        {
          id: 'sweet-water-fruit-protein',
          label: {
            en: 'Switch to plain water now and anchor your next meal with protein + hydrating fruit or greens (pawpaw/cabbage)',
            fr: 'Passer à l’eau fraîche maintenant et baser le prochain repas sur protéines + fruit hydratant ou légumes (papaye/chou)'
          },
          isBest: true,
          feedback: {
            en: 'Steady and zero-guilt: water resets hydration and pairing protein + fiber at the next meal prevents energy swings.',
            fr: 'Serein et sans culpabilité : l’eau réhydrate et le duo protéines + fibres stabilise le repas suivant.'
          }
        },
        {
          id: 'sweet-guilt-skip',
          label: {
            en: 'Feel frustrated and stop logging your meals for the rest of the week',
            fr: 'Se décourager et arrêter d’enregistrer ses repas toute la semaine'
          },
          isBest: false,
          feedback: {
            en: 'One sweet drink never ruins your progress—continuing calmly with hydration and balanced meals is what counts.',
            fr: 'Une boisson sucrée ne gâche jamais vos progrès : poursuivre calmement avec de l’eau et un repas équilibré suffit.'
          }
        },
        {
          id: 'sweet-second-juice',
          label: {
            en: 'Drink another sweetened fruit juice to stay hydrated',
            fr: 'Boire un autre jus de fruit sucré pour s’hydrater'
          },
          isBest: false,
          feedback: {
            en: 'Plain water or fresh whole fruit like pawpaw or watermelon hydrates without stacking more liquid sugar.',
            fr: 'L’eau ou un fruit entier (papaye, pastèque) hydrate bien mieux sans rajouter de sucre liquide.'
          }
        }
      ],
      tip: {
        id: 'tip-digestion-sweet-drink',
        format: 'after_meal_digestion',
        dishTitle: { en: 'Rebalancing After Sweets', fr: 'Rééquilibrer après du Sucré' },
        takeaway: {
          en: 'Follow any sweet drink with a full glass of water, and pair your next meal with protein + pawpaw, watermelon, or steamed greens.',
          fr: 'Suivez une boisson sucrée d’un grand verre d’eau et misez sur protéines + papaye, pastèque ou légumes vapeur au repas suivant.'
        },
        whyItWorks: {
          en: 'Water restores hydration while protein and fiber at the next meal smooth out glucose dips—keeping cravings calm without restriction.',
          fr: 'L’eau rétablit l’hydratation et les protéines + fibres lissent l’énergie au repas suivant sans privation.'
        }
      }
    }
  ];
}

function matchDishKeyFromMeals(recentMeals: ConsumptionRecord[]): Set<string> {
  const keys = new Set<string>();
  const combined = recentMeals
    .slice(0, 12)
    .map(m => (m?.name || '').toLowerCase())
    .join(' | ');

  if (combined.includes('eru')) keys.add('eru');
  if (combined.includes('rice') || combined.includes('stew') || combined.includes('spaghetti')) keys.add('rice-stew');
  if (combined.includes('ndol')) keys.add('ndole');
  if (combined.includes('indomie') || combined.includes('noodle')) keys.add('indomie');
  if (combined.includes('corn chaff') || combined.includes('maize')) keys.add('corn-chaff');
  if (combined.includes('achu') || combined.includes('taro')) keys.add('achu');
  if (combined.includes('puff') || combined.includes('beignet')) keys.add('puff-puff');
  if (combined.includes('soya') || combined.includes('suya')) keys.add('soya');
  if (combined.includes('plantain') || combined.includes('beans') || combined.includes('haricot')) {
    keys.add('fried-plantain-beans');
  }
  if (combined.includes('fish') || combined.includes('poisson')) keys.add('roasted-fish');
  if (combined.includes('bread') || combined.includes('egg') || combined.includes('omelette')) keys.add('bread-egg');
  if (combined.includes('soda') || combined.includes('juice') || combined.includes('drink') || combined.includes('coca')) {
    keys.add('sweet-drink-recovery');
  }
  if (combined.includes('fried') || combined.includes('stew') || combined.includes('eru') || combined.includes('ndol')) {
    keys.add('oily-meal-recovery');
  }
  return keys;
}

function pickBestCandidate(
  pool: ChopLabCard[],
  loggedDishKeys: Set<string>,
  recentCardIds: string[],
  recentDishKeys: string[],
  usedDishKeysInSession: Set<string>,
  seedOffset: number
): ChopLabCard {
  const recentCardSet = new Set(recentCardIds);
  const recentDishSet = new Set(recentDishKeys);

  const scored = pool.map((card, idx) => {
    const matchesRecentMeal = loggedDishKeys.has(card.dishKey);
    const seenCardRecently = recentCardSet.has(card.id);
    const seenDishRecently = recentDishSet.has(card.dishKey);
    const usedInCurrentSession = usedDishKeysInSession.has(card.dishKey);

    let score = 0;
    if (usedInCurrentSession) score -= 1000;
    if (!seenCardRecently) score += 100;
    if (!seenDishRecently) score += 60;
    if (matchesRecentMeal) score += 45;
    // Deterministic rotation tie-breaker so sessions vary naturally even with identical logs
    const rotationTieBreaker = ((idx + seedOffset) % pool.length) * 0.1;
    return {
      card: { ...card, matchesRecentMeal },
      score: score - rotationTieBreaker
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0].card;
}

/**
 * Dynamically generates a 3-card Chop Lab session rotating across all 3 formats:
 * 1) Smart Plate Swap
 * 2) Two-Plate Showdown
 * 3) After-Meal Balance & Digestion
 * Prioritizes dishes similar to the user's recently logged meals and avoids repeating
 * recently seen cards/dishes across sessions.
 */
export function generateChopLabSession(params: {
  goal?: ChopLabGoal;
  recentMeals?: ConsumptionRecord[];
  recentCardIds?: string[];
  recentDishKeys?: string[];
  sessionSeed?: number;
  catalogue?: FoodItemTemplate[];
}): ChopLabCard[] {
  const {
    goal,
    recentMeals = [],
    recentCardIds = [],
    recentDishKeys = [],
    sessionSeed = 0,
    catalogue = commonFoods
  } = params;

  const loggedDishKeys = matchDishKeyFromMeals(recentMeals);
  const usedDishKeysInSession = new Set<string>();

  const swapPool = buildSmartPlateSwapPool(goal, catalogue);
  const showdownPool = buildTwoPlateShowdownPool(goal);
  const digestionPool = buildAfterMealDigestionPool(goal);

  const swapCard = pickBestCandidate(
    swapPool,
    loggedDishKeys,
    recentCardIds,
    recentDishKeys,
    usedDishKeysInSession,
    sessionSeed
  );
  usedDishKeysInSession.add(swapCard.dishKey);

  const showdownCard = pickBestCandidate(
    showdownPool,
    loggedDishKeys,
    recentCardIds,
    recentDishKeys,
    usedDishKeysInSession,
    sessionSeed
  );
  usedDishKeysInSession.add(showdownCard.dishKey);

  const digestionCard = pickBestCandidate(
    digestionPool,
    loggedDishKeys,
    recentCardIds,
    recentDishKeys,
    usedDishKeysInSession,
    sessionSeed
  );

  return [swapCard, showdownCard, digestionCard];
}

export function evaluateChopLabAnswer(card: ChopLabCard, selectedOptionId: string): ChopLabEvaluation {
  const chosen = card.options.find(o => o.id === selectedOptionId) || card.options[0];
  const best = card.options.find(o => o.isBest) || card.options[0];
  return {
    cardId: card.id,
    selectedOptionId: chosen.id,
    bestOptionId: best.id,
    isBest: chosen.isBest,
    feedback: chosen.feedback,
    whyItWorks: card.tip.whyItWorks,
    tip: card.tip
  };
}

// --- STRICTLY OWNER-SCOPED STORAGE (Guest vs Firebase UID) ---

export function getChopLabStorageKey(ownerId?: string | null): string {
  const safeOwner = ownerId && ownerId.trim().length > 0 ? ownerId.trim() : 'guest';
  return `mboafit_choplab_v1_${safeOwner}`;
}

export function loadChopLabProgress(
  ownerId?: string | null,
  referenceDate: Date = new Date()
): ChopLabDailyProgress {
  const todayStr = format(referenceDate, 'yyyy-MM-dd');
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_CHOP_LAB_PROGRESS, dateStr: todayStr, recentCardIds: [], recentDishKeys: [], savedTips: [] };
    }
    const raw = window.localStorage.getItem(getChopLabStorageKey(ownerId));
    if (!raw) {
      return { ...DEFAULT_CHOP_LAB_PROGRESS, dateStr: todayStr, recentCardIds: [], recentDishKeys: [], savedTips: [] };
    }
    const parsed = JSON.parse(raw);
    const sameDay = parsed.dateStr === todayStr;
    const savedTips: PlaybookTip[] = Array.isArray(parsed.savedTips)
      ? parsed.savedTips.filter(
          (item: any) =>
            item &&
            typeof item.id === 'string' &&
            item.dishTitle &&
            typeof item.dishTitle.en === 'string' &&
            item.takeaway &&
            typeof item.takeaway.en === 'string'
        )
      : [];

    return {
      dateStr: todayStr,
      sessionsCompletedToday: sameDay
        ? Math.max(0, Math.min(MAX_DAILY_SESSIONS, Number(parsed.sessionsCompletedToday) || 0))
        : 0,
      totalSessionsCompleted: Math.max(0, Number(parsed.totalSessionsCompleted) || 0),
      recentCardIds: Array.isArray(parsed.recentCardIds)
        ? parsed.recentCardIds.filter((x: any) => typeof x === 'string').slice(0, 12)
        : [],
      recentDishKeys: Array.isArray(parsed.recentDishKeys)
        ? parsed.recentDishKeys.filter((x: any) => typeof x === 'string').slice(0, 12)
        : [],
      savedTips,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true
    };
  } catch {
    return { ...DEFAULT_CHOP_LAB_PROGRESS, dateStr: todayStr, recentCardIds: [], recentDishKeys: [], savedTips: [] };
  }
}

export function saveChopLabProgress(
  ownerId: string | null | undefined,
  progress: ChopLabDailyProgress
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(getChopLabStorageKey(ownerId), JSON.stringify(progress));
  } catch {
    // Ignore storage quota or restricted iframe errors gracefully
  }
}

export function recordCompletedChopLabSession(
  progress: ChopLabDailyProgress,
  sessionCards: ChopLabCard[],
  referenceDate: Date = new Date()
): ChopLabDailyProgress {
  const todayStr = format(referenceDate, 'yyyy-MM-dd');
  const currentTodayCount = progress.dateStr === todayStr ? progress.sessionsCompletedToday : 0;
  const newCardIds = sessionCards.map(c => c.id);
  const newDishKeys = sessionCards.map(c => c.dishKey);

  const mergedCardIds = [
    ...newCardIds,
    ...progress.recentCardIds.filter(id => !newCardIds.includes(id))
  ].slice(0, 9);

  const mergedDishKeys = [
    ...newDishKeys,
    ...progress.recentDishKeys.filter(k => !newDishKeys.includes(k))
  ].slice(0, 9);

  return {
    ...progress,
    dateStr: todayStr,
    sessionsCompletedToday: Math.min(MAX_DAILY_SESSIONS, currentTodayCount + 1),
    totalSessionsCompleted: progress.totalSessionsCompleted + 1,
    recentCardIds: mergedCardIds,
    recentDishKeys: mergedDishKeys
  };
}

export function togglePlaybookTip(
  progress: ChopLabDailyProgress,
  tip: PlaybookTip,
  nowMs: number = Date.now()
): { next: ChopLabDailyProgress; saved: boolean } {
  const exists = progress.savedTips.some(t => t.id === tip.id);
  if (exists) {
    return {
      saved: false,
      next: {
        ...progress,
        savedTips: progress.savedTips.filter(t => t.id !== tip.id)
      }
    };
  }
  return {
    saved: true,
    next: {
      ...progress,
      savedTips: [{ ...tip, savedAt: nowMs }, ...progress.savedTips]
    }
  };
}
