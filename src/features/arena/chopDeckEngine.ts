import { ConsumptionRecord, FoodItemTemplate } from '../../types';
import { commonFoods } from '../../data/foodDatabase';

export type ChopCardSuit = 'strike' | 'surge' | 'armor' | 'restore';

export interface ChopCard {
  uid: string;
  dishId: string;
  dishName: string;
  suit: ChopCardSuit;
  cost: number;
  damage: number;
  shield: number;
  heal: number;
  energyGain: number;
  drawCount: number;
  spiceBoost: boolean;
  fromUserLog: boolean;
  calories: number;
  servingBasis: string;
}

export type BossIntentType = 'attack' | 'heavy' | 'guard' | 'drain';

export interface BossIntent {
  type: BossIntentType;
  value: number;
  labelEn: string;
  labelFr: string;
}

export interface ArenaBoss {
  floor: number;
  id: string;
  nameEn: string;
  nameFr: string;
  titleEn: string;
  titleFr: string;
  maxHp: number;
  accentColor: string;
  pattern: BossIntent[];
}

export type BattleStatus = 'TITLE_MENU' | 'PLAYING' | 'VICTORY' | 'DEFEAT';

export interface CombatFloatingEvent {
  id: number;
  target: 'boss' | 'player' | 'banner';
  text: string;
  tone: 'damage' | 'crit' | 'shield' | 'heal' | 'combo' | 'boss_hit';
}

export interface BattleState {
  status: BattleStatus;
  floor: number;
  boss: ArenaBoss;
  bossHp: number;
  bossShield: number;
  bossPatternIndex: number;
  playerHp: number;
  playerMaxHp: number;
  playerShield: number;
  energy: number;
  maxEnergy: number;
  turn: number;
  cardsPlayedThisTurn: number;
  lastSuitPlayed: ChopCardSuit | null;
  spiceChargeActive: boolean;
  critRelicActive: boolean;
  deck: ChopCard[];
  hand: ChopCard[];
  discard: ChopCard[];
  totalDamageDealt: number;
  combosTriggered: number;
  lastLogEn: string;
  lastLogFr: string;
  events: CombatFloatingEvent[];
}

export interface ArenaProgress {
  highestFloor: number;
  bossesDefeated: number;
  totalBattlesWon: number;
  bestSniperStreak: number;
  sniperHighScore: number;
  critRelics: number;
  soundEnabled: boolean;
}

export type SniperTier = 'bullseye' | 'hit' | 'miss';

export interface SniperRound {
  dish: FoodItemTemplate;
  actualCalories: number;
  servingBasis: string;
  minGuess: number;
  maxGuess: number;
  initialGuess: number;
}

export interface SniperEvaluation {
  tier: SniperTier;
  guess: number;
  actualCalories: number;
  diffCalories: number;
  percentError: number;
  points: number;
  earnedCritRelic: boolean;
}

export const ARENA_BOSSES: ArenaBoss[] = [
  {
    floor: 1,
    id: 'slump-3pm',
    nameEn: 'The 3 PM Slump',
    nameFr: 'Le Coup de Barre de 15h',
    titleEn: 'Floor 1 · Energy Thief',
    titleFr: 'Étage 1 · Voleur d’Énergie',
    maxHp: 46,
    accentColor: '#D97706',
    pattern: [
      { type: 'attack', value: 8, labelEn: 'Drowsy Strike', labelFr: 'Coup Somnolent' },
      { type: 'guard', value: 7, labelEn: 'Heavy Eyelids', labelFr: 'Bouclier Lourd' },
      { type: 'heavy', value: 13, labelEn: 'Afternoon Crash', labelFr: 'Chute d’Après-Midi' }
    ]
  },
  {
    floor: 2,
    id: 'sugar-rush-imp',
    nameEn: 'Sugar Rush Imp',
    nameFr: 'Diablotin du Pic Sucré',
    titleEn: 'Floor 2 · Chaotic Sprinter',
    titleFr: 'Étage 2 · Sprinteur Chaotique',
    maxHp: 62,
    accentColor: '#E11D48',
    pattern: [
      { type: 'attack', value: 10, labelEn: 'Rapid Spike', labelFr: 'Pic Rapide' },
      { type: 'heavy', value: 15, labelEn: 'Crash Wave', labelFr: 'Vague de Chute' },
      { type: 'guard', value: 9, labelEn: 'Caramel Shell', labelFr: 'Carapace Sucrée' }
    ]
  },
  {
    floor: 3,
    id: 'skip-breakfast-phantom',
    nameEn: 'Skip-Breakfast Phantom',
    nameFr: 'Spectre du Jeûne Matinal',
    titleEn: 'Floor 3 · Hollow Shadow',
    titleFr: 'Étage 3 · Ombre Creuse',
    maxHp: 78,
    accentColor: '#7C3AED',
    pattern: [
      { type: 'drain', value: 11, labelEn: 'Hollow Swipe', labelFr: 'Griffe Creuse' },
      { type: 'guard', value: 11, labelEn: 'Morning Mist', labelFr: 'Brume Matinale' },
      { type: 'heavy', value: 18, labelEn: 'Starvation Surge', labelFr: 'Assaut de Faim' }
    ]
  },
  {
    floor: 4,
    id: 'midnight-craving-golem',
    nameEn: 'Midnight Craving Golem',
    nameFr: 'Golem des Fringales de Minuit',
    titleEn: 'Floor 4 · Night Market Heavy',
    titleFr: 'Étage 4 · Colosse Nocturne',
    maxHp: 96,
    accentColor: '#0284C7',
    pattern: [
      { type: 'guard', value: 13, labelEn: 'Iron Craving', labelFr: 'Armure Nocturne' },
      { type: 'attack', value: 13, labelEn: 'Late-Night Raid', labelFr: 'Raid de Minuit' },
      { type: 'heavy', value: 21, labelEn: 'Kitchen Stomp', labelFr: 'Piétinement' }
    ]
  },
  {
    floor: 5,
    id: 'sunday-feast-titan',
    nameEn: 'Sunday Feast Titan',
    nameFr: 'Titan du Festin Dominical',
    titleEn: 'Floor 5 · Final Boss',
    titleFr: 'Étage 5 · Boss Final',
    maxHp: 118,
    accentColor: '#059669',
    pattern: [
      { type: 'attack', value: 14, labelEn: 'Buffet Sweep', labelFr: 'Balayage Festif' },
      { type: 'guard', value: 14, labelEn: 'Double Portion Wall', labelFr: 'Mur Double Portion' },
      { type: 'heavy', value: 24, labelEn: 'Grand Feast Slam', labelFr: 'Choc du Grand Festin' }
    ]
  }
];

const LEAFY_OR_VEG_KEYWORDS = [
  'ndole',
  'ndolé',
  'eru',
  'folong',
  'okok',
  'vegetable',
  'légume',
  'salad',
  'salade',
  'spinach',
  'épinard',
  'okra',
  'gombo',
  'kati',
  'njama',
  'huckleberry',
  'zoum',
  'keleng'
];

export function classifyMealSuit(
  name: string,
  protein: number,
  carbs: number,
  fat: number
): ChopCardSuit {
  const lower = name.toLowerCase();
  if (LEAFY_OR_VEG_KEYWORDS.some(k => lower.includes(k))) {
    return 'restore';
  }
  const pScore = Math.max(0, protein) * 1.4;
  const fScore = Math.max(0, fat) * 1.35;
  const cScore = Math.max(0, carbs) * 0.65;

  if (pScore >= cScore && pScore >= fScore && protein >= 12) {
    return 'strike';
  }
  if (fScore >= cScore && fScore > pScore && fat >= 14) {
    return 'armor';
  }
  return 'surge';
}

function buildCardFromNutrition(params: {
  uid: string;
  dishId: string;
  dishName: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingBasis: string;
  fromUserLog: boolean;
}): ChopCard {
  const suit = classifyMealSuit(params.dishName, params.protein, params.carbs, params.fat);
  const homeBonus = params.fromUserLog ? 1.25 : 1;

  if (suit === 'strike') {
    const rawDmg = Math.min(18, Math.max(9, Math.round(7 + params.protein * 0.28)));
    return {
      uid: params.uid,
      dishId: params.dishId,
      dishName: params.dishName,
      suit,
      cost: 1,
      damage: Math.round(rawDmg * homeBonus),
      shield: 0,
      heal: 0,
      energyGain: 0,
      drawCount: 0,
      spiceBoost: false,
      fromUserLog: params.fromUserLog,
      calories: Math.round(params.calories),
      servingBasis: params.servingBasis
    };
  }

  if (suit === 'surge') {
    const rawDmg = Math.min(11, Math.max(5, Math.round(4 + params.carbs * 0.08)));
    return {
      uid: params.uid,
      dishId: params.dishId,
      dishName: params.dishName,
      suit,
      cost: 1,
      damage: Math.round(rawDmg * homeBonus),
      shield: 0,
      heal: 0,
      energyGain: 1,
      drawCount: 1,
      spiceBoost: false,
      fromUserLog: params.fromUserLog,
      calories: Math.round(params.calories),
      servingBasis: params.servingBasis
    };
  }

  if (suit === 'armor') {
    const rawShield = Math.min(16, Math.max(8, Math.round(6 + params.fat * 0.32)));
    return {
      uid: params.uid,
      dishId: params.dishId,
      dishName: params.dishName,
      suit,
      cost: 1,
      damage: Math.round(3 * homeBonus),
      shield: Math.round(rawShield * homeBonus),
      heal: 0,
      energyGain: 0,
      drawCount: 0,
      spiceBoost: false,
      fromUserLog: params.fromUserLog,
      calories: Math.round(params.calories),
      servingBasis: params.servingBasis
    };
  }

  // restore (leafy greens / heritage stews)
  const rawHeal = Math.min(15, Math.max(8, Math.round(7 + params.protein * 0.18)));
  return {
    uid: params.uid,
    dishId: params.dishId,
    dishName: params.dishName,
    suit: 'restore',
    cost: 1,
    damage: 0,
    shield: Math.round(4 * homeBonus),
    heal: Math.round(rawHeal * homeBonus),
    energyGain: 0,
    drawCount: 0,
    spiceBoost: true,
    fromUserLog: params.fromUserLog,
    calories: Math.round(params.calories),
    servingBasis: params.servingBasis
  };
}

const STARTER_DISH_NAMES = [
  'Ndole',
  'Soya',
  'Rice and Stew',
  'Eru',
  'Puff Puff and Beans',
  'Poulet DG',
  'Koki',
  'Roasted Plantain'
];

export function forgeDeckFromMeals(
  todayMeals: ConsumptionRecord[],
  recentMeals: ConsumptionRecord[],
  catalogue: FoodItemTemplate[] = commonFoods
): { deck: ChopCard[]; userForgedCount: number } {
  const cards: ChopCard[] = [];
  const seenKeys = new Set<string>();

  // Prioritize today's confirmed meals, then recent meals (up to 6 real-meal cards)
  const orderedMeals = [
    ...todayMeals,
    ...recentMeals.filter(m => !todayMeals.some(t => t.id === m.id))
  ]
    .filter(m => m && typeof m.name === 'string' && m.name.trim().length > 0)
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

  let userForgedCount = 0;

  for (const meal of orderedMeals) {
    if (cards.length >= 6) break;
    const norm = meal.name.trim().toLowerCase();
    // Allow at most 2 copies of the same meal so decks stay varied
    const copyKey = seenKeys.has(norm) ? `${norm}#2` : norm;
    if (seenKeys.has(copyKey)) continue;
    seenKeys.add(copyKey);

    cards.push(
      buildCardFromNutrition({
        uid: `log-${meal.id}-${cards.length}`,
        dishId: meal.foodId || meal.id,
        dishName: meal.name.trim(),
        calories: Number(meal.calories) || 250,
        protein: Number(meal.protein) || 10,
        carbs: Number(meal.carbs) || 30,
        fat: Number(meal.fat) || 8,
        servingBasis: meal.servings === 1 ? '1 serving' : `${meal.servings} servings`,
        fromUserLog: true
      })
    );
    userForgedCount += 1;
  }

  // Fill remaining slots up to 8 cards with balanced Cameroonian training cards
  const starterPool: FoodItemTemplate[] = [];
  for (const hint of STARTER_DISH_NAMES) {
    const match = catalogue.find(f => f.name.toLowerCase().includes(hint.toLowerCase()));
    if (match && !starterPool.some(s => s.id === match.id)) {
      starterPool.push(match);
    }
  }
  for (const fallback of catalogue) {
    if (starterPool.length >= 10) break;
    if (!starterPool.some(s => s.id === fallback.id)) {
      starterPool.push(fallback);
    }
  }

  let poolIdx = 0;
  while (cards.length < 8 && poolIdx < starterPool.length) {
    const food = starterPool[poolIdx++];
    cards.push(
      buildCardFromNutrition({
        uid: `train-${food.id}-${cards.length}`,
        dishId: food.id,
        dishName: food.name,
        calories: food.calories,
        protein: food.protein,
        carbs: food.carbs,
        fat: food.fat,
        servingBasis: food.servingSizeText || '1 serving',
        fromUserLog: false
      })
    );
  }

  return { deck: cards, userForgedCount };
}

export function shuffleCards<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function drawCardsFromPile(
  deck: ChopCard[],
  discard: ChopCard[],
  count: number,
  rng: () => number
): { drawn: ChopCard[]; nextDeck: ChopCard[]; nextDiscard: ChopCard[] } {
  let workingDeck = [...deck];
  let workingDiscard = [...discard];
  const drawn: ChopCard[] = [];

  for (let i = 0; i < count; i++) {
    if (workingDeck.length === 0) {
      if (workingDiscard.length === 0) break;
      workingDeck = shuffleCards(workingDiscard, rng);
      workingDiscard = [];
    }
    const next = workingDeck.shift();
    if (next) drawn.push(next);
  }

  return { drawn, nextDeck: workingDeck, nextDiscard: workingDiscard };
}

export function getBossForFloor(floor: number): ArenaBoss {
  const clamped = Math.max(1, Math.min(ARENA_BOSSES.length, floor));
  return ARENA_BOSSES[clamped - 1];
}

export function getCurrentBossIntent(state: BattleState): BossIntent {
  const pattern = state.boss.pattern;
  return pattern[state.bossPatternIndex % pattern.length];
}

let eventCounter = 1;
function nextEventId(): number {
  eventCounter += 1;
  return eventCounter;
}

export function createBattleState(params: {
  floor: number;
  deck: ChopCard[];
  useCritRelic?: boolean;
  rng?: () => number;
}): BattleState {
  const rng = params.rng || Math.random;
  const boss = getBossForFloor(params.floor);
  const shuffled = shuffleCards(params.deck, rng);
  const { drawn, nextDeck, nextDiscard } = drawCardsFromPile(shuffled, [], 4, rng);

  return {
    status: 'PLAYING',
    floor: boss.floor,
    boss,
    bossHp: boss.maxHp,
    bossShield: 0,
    bossPatternIndex: 0,
    playerHp: 50,
    playerMaxHp: 50,
    playerShield: 0,
    energy: 3,
    maxEnergy: 3,
    turn: 1,
    cardsPlayedThisTurn: 0,
    lastSuitPlayed: null,
    spiceChargeActive: false,
    critRelicActive: Boolean(params.useCritRelic),
    deck: nextDeck,
    hand: drawn,
    discard: nextDiscard,
    totalDamageDealt: 0,
    combosTriggered: 0,
    lastLogEn: `Floor ${boss.floor}: ${boss.nameEn} enters the arena!`,
    lastLogFr: `Étage ${boss.floor} : ${boss.nameFr} entre dans l’arène !`,
    events: []
  };
}

export function resolveCardPlay(
  state: BattleState,
  cardUid: string,
  rng: () => number = Math.random
): BattleState {
  if (state.status !== 'PLAYING') return state;
  const cardIndex = state.hand.findIndex(c => c.uid === cardUid);
  if (cardIndex === -1) return state;

  const card = state.hand[cardIndex];
  if (state.energy < card.cost) return state;

  const nextHand = state.hand.filter((_, idx) => idx !== cardIndex);
  let nextDeck = [...state.deck];
  let nextDiscard = [...state.discard, card];

  let energy = state.energy - card.cost + card.energyGain;
  let playerHp = state.playerHp;
  let playerShield = state.playerShield;
  let bossHp = state.bossHp;
  let bossShield = state.bossShield;
  let spiceChargeActive = state.spiceChargeActive;
  let critRelicActive = state.critRelicActive;
  let combosTriggered = state.combosTriggered;
  let totalDamageDealt = state.totalDamageDealt;
  const cardsPlayedThisTurn = state.cardsPlayedThisTurn + 1;
  const events: CombatFloatingEvent[] = [];
  const logEnParts: string[] = [];
  const logFrParts: string[] = [];

  // Calculate damage with Spice Chain, Spice Charge, and Crit Relic
  let damage = card.damage;
  let isCrit = false;

  if (card.suit === 'strike') {
    if (state.lastSuitPlayed === 'surge') {
      damage = Math.round(damage * 1.4);
      combosTriggered += 1;
      isCrit = true;
      events.push({
        id: nextEventId(),
        target: 'banner',
        text: 'SPICE CHAIN +40%',
        tone: 'combo'
      });
      logEnParts.push('Spice Chain +40%!');
      logFrParts.push('Chaîne Épicée +40% !');
    }
    if (spiceChargeActive) {
      damage = Math.round(damage * 1.5);
      spiceChargeActive = false;
      isCrit = true;
      events.push({
        id: nextEventId(),
        target: 'banner',
        text: 'HERB BOOST ×1.5',
        tone: 'combo'
      });
    }
    if (critRelicActive) {
      damage = Math.round(damage * 2);
      critRelicActive = false;
      isCrit = true;
      events.push({
        id: nextEventId(),
        target: 'banner',
        text: 'SNIPER CRIT ×2!',
        tone: 'crit'
      });
      logEnParts.push('Sniper Crit ×2!');
      logFrParts.push('Critique Sniper ×2 !');
    }
  }

  // Shield & Heritage Guard combo
  let shieldGain = card.shield;
  if (card.suit === 'armor' && state.lastSuitPlayed === 'restore') {
    shieldGain += 6;
    combosTriggered += 1;
    events.push({
      id: nextEventId(),
      target: 'banner',
      text: 'HERITAGE GUARD +6',
      tone: 'combo'
    });
    logEnParts.push('Heritage Guard +6 shield!');
    logFrParts.push('Garde Héritage +6 bouclier !');
  }

  // Apply damage to boss (shield absorbs first)
  if (damage > 0) {
    const absorbed = Math.min(bossShield, damage);
    bossShield -= absorbed;
    const hpDmg = damage - absorbed;
    bossHp = Math.max(0, bossHp - hpDmg);
    totalDamageDealt += damage;
    events.push({
      id: nextEventId(),
      target: 'boss',
      text: isCrit ? `-${damage} CRIT!` : `-${damage}`,
      tone: isCrit ? 'crit' : 'damage'
    });
    logEnParts.push(`${card.dishName} dealt ${damage} DMG.`);
    logFrParts.push(`${card.dishName} a infligé ${damage} DGT.`);
  }

  // Apply shield
  if (shieldGain > 0) {
    playerShield += shieldGain;
    events.push({
      id: nextEventId(),
      target: 'player',
      text: `+${shieldGain} SHD`,
      tone: 'shield'
    });
    logEnParts.push(`+${shieldGain} Shield.`);
    logFrParts.push(`+${shieldGain} Bouclier.`);
  }

  // Apply heal & Spice Charge
  if (card.heal > 0) {
    const actualHeal = Math.min(state.playerMaxHp - playerHp, card.heal);
    playerHp += actualHeal;
    events.push({
      id: nextEventId(),
      target: 'player',
      text: `+${card.heal} HP`,
      tone: 'heal'
    });
    logEnParts.push(`Restored ${actualHeal} HP.`);
    logFrParts.push(`+${actualHeal} PV restaurés.`);
  }
  if (card.spiceBoost) {
    spiceChargeActive = true;
  }

  // Draw cards on Surge
  let finalHand = [...nextHand];
  if (card.drawCount > 0 && finalHand.length < 6) {
    const drawRes = drawCardsFromPile(nextDeck, nextDiscard, card.drawCount, rng);
    finalHand = [...finalHand, ...drawRes.drawn];
    nextDeck = drawRes.nextDeck;
    nextDiscard = drawRes.nextDiscard;
  }

  // Mboa Overdrive on 3rd card played in a single turn!
  if (cardsPlayedThisTurn === 3 && bossHp > 0) {
    const overdriveDmg = 8;
    const absorbed = Math.min(bossShield, overdriveDmg);
    bossShield -= absorbed;
    bossHp = Math.max(0, bossHp - (overdriveDmg - absorbed));
    playerShield += 4;
    totalDamageDealt += overdriveDmg;
    combosTriggered += 1;
    events.push({
      id: nextEventId(),
      target: 'banner',
      text: 'MBOA OVERDRIVE! +8 DMG',
      tone: 'crit'
    });
    logEnParts.push('MBOA OVERDRIVE: +8 DMG & +4 Shield!');
    logFrParts.push('SURCHARGE MBOA : +8 DGT & +4 Bouclier !');
  }

  const isVictory = bossHp <= 0;

  return {
    ...state,
    status: isVictory ? 'VICTORY' : 'PLAYING',
    bossHp,
    bossShield,
    playerHp,
    playerShield,
    energy: Math.min(6, energy),
    cardsPlayedThisTurn,
    lastSuitPlayed: card.suit,
    spiceChargeActive,
    critRelicActive,
    deck: nextDeck,
    hand: finalHand,
    discard: nextDiscard,
    totalDamageDealt,
    combosTriggered,
    lastLogEn: isVictory
      ? `Victory! ${state.boss.nameEn} defeated!`
      : logEnParts.join(' '),
    lastLogFr: isVictory
      ? `Victoire ! ${state.boss.nameFr} vaincu !`
      : logFrParts.join(' '),
    events
  };
}

export function executeBossTurn(
  state: BattleState,
  rng: () => number = Math.random
): BattleState {
  if (state.status !== 'PLAYING') return state;

  const intent = getCurrentBossIntent(state);
  let playerHp = state.playerHp;
  let playerShield = state.playerShield;
  let bossShield = state.bossShield;
  let bossHp = state.bossHp;
  const events: CombatFloatingEvent[] = [];
  let lastLogEn = '';
  let lastLogFr = '';

  // Rage bonus for Sunday Feast Titan below 40% HP
  const rageBonus =
    state.boss.floor === 5 && bossHp <= Math.round(state.boss.maxHp * 0.4) ? 4 : 0;

  if (intent.type === 'guard') {
    bossShield += intent.value;
    events.push({
      id: nextEventId(),
      target: 'boss',
      text: `+${intent.value} SHD`,
      tone: 'shield'
    });
    lastLogEn = `${state.boss.nameEn} used ${intent.labelEn} (+${intent.value} Shield).`;
    lastLogFr = `${state.boss.nameFr} utilise ${intent.labelFr} (+${intent.value} Bouclier).`;
  } else {
    const incoming = intent.value + rageBonus;
    const blocked = Math.min(playerShield, incoming);
    playerShield -= blocked;
    const unblocked = incoming - blocked;
    playerHp = Math.max(0, playerHp - unblocked);

    if (intent.type === 'drain' && unblocked > 0) {
      const siphon = Math.min(state.boss.maxHp - bossHp, Math.ceil(unblocked * 0.5));
      bossHp += siphon;
    }

    events.push({
      id: nextEventId(),
      target: 'player',
      text: unblocked > 0 ? `-${unblocked} HP` : 'BLOCKED!',
      tone: unblocked > 0 ? 'boss_hit' : 'shield'
    });
    lastLogEn =
      unblocked > 0
        ? `${state.boss.nameEn} hit with ${intent.labelEn} for ${unblocked} DMG (${blocked} blocked).`
        : `Fully blocked ${state.boss.nameEn}’s ${intent.labelEn}!`;
    lastLogFr =
      unblocked > 0
        ? `${state.boss.nameFr} frappe avec ${intent.labelFr} : -${unblocked} PV (${blocked} bloqués).`
        : `${intent.labelFr} totalement bloqué !`;
  }

  if (playerHp <= 0) {
    return {
      ...state,
      status: 'DEFEAT',
      playerHp: 0,
      playerShield: 0,
      bossHp,
      bossShield,
      lastLogEn,
      lastLogFr,
      events
    };
  }

  // Discard remaining hand and draw 4 fresh cards for the next player turn
  const discardPool = [...state.discard, ...state.hand];
  const { drawn, nextDeck, nextDiscard } = drawCardsFromPile(state.deck, discardPool, 4, rng);

  // Decay player shield partially (keep 50% carryover up to 8 so defensive play feels rewarding)
  const carryShield = Math.min(8, Math.floor(playerShield * 0.5));

  return {
    ...state,
    bossHp,
    bossShield,
    bossPatternIndex: (state.bossPatternIndex + 1) % state.boss.pattern.length,
    playerHp,
    playerShield: carryShield,
    energy: state.maxEnergy,
    turn: state.turn + 1,
    cardsPlayedThisTurn: 0,
    lastSuitPlayed: null,
    deck: nextDeck,
    hand: drawn,
    discard: nextDiscard,
    lastLogEn,
    lastLogFr,
    events
  };
}

// --- ESTIMATE SNIPER ENGINE ---

export function getSniperRoundPool(catalogue: FoodItemTemplate[] = commonFoods): FoodItemTemplate[] {
  return catalogue.filter(
    f =>
      f &&
      typeof f.name === 'string' &&
      f.name.trim().length > 0 &&
      Number.isFinite(f.calories) &&
      f.calories >= 60 &&
      f.calories <= 1150
  );
}

export function createSniperRound(
  catalogue: FoodItemTemplate[] = commonFoods,
  excludeDishId?: string,
  rng: () => number = Math.random
): SniperRound {
  const pool = getSniperRoundPool(catalogue);
  const filtered = excludeDishId && pool.length > 1 ? pool.filter(f => f.id !== excludeDishId) : pool;
  const dish = filtered[Math.floor(rng() * filtered.length)] || pool[0];
  const actualCalories = Math.round(dish.calories);
  const minGuess = 50;
  const maxGuess = Math.max(900, Math.ceil((actualCalories + 250) / 50) * 50);
  const initialGuess = Math.round(((minGuess + maxGuess) / 2) / 10) * 10;

  return {
    dish,
    actualCalories,
    servingBasis: dish.servingSizeText || '1 serving',
    minGuess,
    maxGuess,
    initialGuess
  };
}

export function evaluateSniperShot(guess: number, actualCalories: number): SniperEvaluation {
  const safeGuess = Math.max(0, Math.round(guess));
  const safeActual = Math.max(1, Math.round(actualCalories));
  const diffCalories = safeGuess - safeActual;
  const percentError = Math.round((Math.abs(diffCalories) / safeActual) * 100);

  if (percentError <= 6 || Math.abs(diffCalories) <= 25) {
    return {
      tier: 'bullseye',
      guess: safeGuess,
      actualCalories: safeActual,
      diffCalories,
      percentError,
      points: 100,
      earnedCritRelic: true
    };
  }
  if (percentError <= 16 || Math.abs(diffCalories) <= 65) {
    return {
      tier: 'hit',
      guess: safeGuess,
      actualCalories: safeActual,
      diffCalories,
      percentError,
      points: 50,
      earnedCritRelic: false
    };
  }
  return {
    tier: 'miss',
    guess: safeGuess,
    actualCalories: safeActual,
    diffCalories,
    percentError,
    points: 10,
    earnedCritRelic: false
  };
}

// --- OWNER-SCOPED PROGRESS STORAGE ---

export const DEFAULT_ARENA_PROGRESS: ArenaProgress = {
  highestFloor: 1,
  bossesDefeated: 0,
  totalBattlesWon: 0,
  bestSniperStreak: 0,
  sniperHighScore: 0,
  critRelics: 0,
  soundEnabled: true
};

export function getArenaStorageKey(ownerId?: string | null): string {
  const safeOwner = ownerId && ownerId.trim().length > 0 ? ownerId.trim() : 'guest';
  return `mboafit_arena_v1_${safeOwner}`;
}

export function loadArenaProgress(ownerId?: string | null): ArenaProgress {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_ARENA_PROGRESS };
  }
  try {
    const raw = window.localStorage.getItem(getArenaStorageKey(ownerId));
    if (!raw) return { ...DEFAULT_ARENA_PROGRESS };
    const parsed = JSON.parse(raw);
    return {
      highestFloor: Math.max(1, Math.min(ARENA_BOSSES.length, Number(parsed.highestFloor) || 1)),
      bossesDefeated: Math.max(0, Number(parsed.bossesDefeated) || 0),
      totalBattlesWon: Math.max(0, Number(parsed.totalBattlesWon) || 0),
      bestSniperStreak: Math.max(0, Number(parsed.bestSniperStreak) || 0),
      sniperHighScore: Math.max(0, Number(parsed.sniperHighScore) || 0),
      critRelics: Math.max(0, Math.min(9, Number(parsed.critRelics) || 0)),
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true
    };
  } catch {
    return { ...DEFAULT_ARENA_PROGRESS };
  }
}

export function saveArenaProgress(ownerId: string | null | undefined, progress: ArenaProgress): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getArenaStorageKey(ownerId), JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
