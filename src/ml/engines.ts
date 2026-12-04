import { BASE_HOURLY_FORECAST, HISTORICAL_BASKETS, MENU_ITEMS } from '../data/menu';
import {
  AprioriRule,
  DayProfile,
  HourlyDemandPoint,
  MenuItem,
  OrderLineItem,
  RestaurantTable,
  TfidfMatch,
} from '../types/restaurant';

/**
 * Computes aggregated line items, subtotal, 5% GST (2.5% CGST + 2.5% SGST), and net total for a table.
 */
export function calculateTableBill(table: RestaurantTable) {
  const aggregated = new Map<string, OrderLineItem>();

  for (const batch of table.batches) {
    for (const line of batch.items) {
      const existing = aggregated.get(line.menuItemId);
      if (existing) {
        existing.quantity += line.quantity;
      } else {
        aggregated.set(line.menuItemId, { ...line });
      }
    }
  }

  const items = Array.from(aggregated.values());
  const subtotalInr = items.reduce((sum, item) => sum + item.unitPriceInr * item.quantity, 0);
  const cgstInr = Number((subtotalInr * 0.025).toFixed(2));
  const sgstInr = Number((subtotalInr * 0.025).toFixed(2));
  const totalInr = Number((subtotalInr + cgstInr + sgstInr).toFixed(2));

  return {
    items,
    subtotalInr,
    cgstInr,
    sgstInr,
    totalInr,
  };
}

/**
 * Formats currency cleanly in INR (₹)
 */
export function formatInr(amount: number, showDecimals = false): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(amount);
}

/**
 * Real Apriori Association Rule Mining Engine (1-item -> 1-item frequent itemsets)
 * Computes Support, Confidence, and Lift across historical transaction baskets + active tables.
 */
export function mineAprioriRules(
  extraBaskets: string[][] = [],
  minSupport = 0.08,
  minConfidence = 0.55
): AprioriRule[] {
  const transactions = [...HISTORICAL_BASKETS, ...extraBaskets].filter((b) => b.length >= 2);
  const totalTx = transactions.length;
  if (totalTx === 0) return [];

  const itemById = new Map(MENU_ITEMS.map((item) => [item.id, item]));
  const itemCounts = new Map<string, number>();
  const pairCounts = new Map<string, number>();

  for (const tx of transactions) {
    const unique = Array.from(new Set(tx));
    for (const id of unique) {
      itemCounts.set(id, (itemCounts.get(id) ?? 0) + 1);
    }
    for (let i = 0; i < unique.length; i++) {
      for (let j = 0; j < unique.length; j++) {
        if (i === j) continue;
        const key = `${unique[i]}__${unique[j]}`;
        pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
      }
    }
  }

  const rationales: Record<string, string> = {
    'paneer-butter-masala__butter-garlic-naan':
      'Rich makhani gravy pairs directly with blistered garlic naan in dine-in baskets.',
    'gourmet-smash-burger__peri-peri-loaded-fries':
      'Café burger combos convert highest when paired with spiced shareable fries.',
    'mysore-masala-dosa__authentic-filter-coffee':
      'Classic South Indian pairing with high morning and evening attachment rate.',
    'dal-makhani__butter-garlic-naan':
      'Slow-simmered black lentils drive tandoori bread add-ons at dinner.',
    'chilli-garlic-hakka-noodles__honey-chilli-potatoes':
      'Pan-Asian tables frequently add crispy honey chilli starter alongside noodles.',
    'murgh-tikka__butter-garlic-naan':
      'Charcoal-roasted starters convert into full mains with garlic naan.',
    'wood-fired-margherita__virgin-mint-mojito':
      'Wood-fired pizzas show strong refreshment pairing with lime-mint coolers.',
  };

  const rules: AprioriRule[] = [];

  for (const [key, pairCount] of pairCounts.entries()) {
    const [antecedentId, consequentId] = key.split('__');
    const antecedent = itemById.get(antecedentId);
    const consequent = itemById.get(consequentId);
    if (!antecedent || !consequent) continue;

    const support = pairCount / totalTx;
    const antecedentCount = itemCounts.get(antecedentId) ?? 1;
    const consequentCount = itemCounts.get(consequentId) ?? 1;
    const confidence = pairCount / antecedentCount;
    const lift = confidence / (consequentCount / totalTx);

    if (support >= minSupport && confidence >= minConfidence && lift > 1.05) {
      rules.push({
        id: key,
        antecedentId,
        antecedentName: antecedent.name,
        consequentId,
        consequentName: consequent.name,
        support: Number(support.toFixed(3)),
        confidence: Number(confidence.toFixed(3)),
        lift: Number(lift.toFixed(2)),
        rationale:
          rationales[key] ??
          `Ordered together in ${Math.round(confidence * 100)}% of ${antecedent.name} baskets.`,
      });
    }
  }

  return rules.sort((a, b) => b.confidence - a.confidence || b.lift - a.lift);
}

/**
 * Returns live Apriori upsell suggestions for the customer's current cart.
 */
export function getCartUpsellSuggestions(
  cartItemIds: string[],
  rules: AprioriRule[],
  limit = 2
): { rule: AprioriRule; item: MenuItem }[] {
  if (cartItemIds.length === 0) return [];
  const inCart = new Set(cartItemIds);
  const itemById = new Map(MENU_ITEMS.map((item) => [item.id, item]));
  const seenConsequents = new Set<string>();
  const suggestions: { rule: AprioriRule; item: MenuItem }[] = [];

  for (const rule of rules) {
    if (inCart.has(rule.antecedentId) && !inCart.has(rule.consequentId) && !seenConsequents.has(rule.consequentId)) {
      const item = itemById.get(rule.consequentId);
      if (item) {
        seenConsequents.add(rule.consequentId);
        suggestions.push({ rule, item });
      }
    }
    if (suggestions.length >= limit) break;
  }

  return suggestions;
}

/**
 * Real TF-IDF + Cosine Similarity Content Recommender across the dish catalog.
 */
function tokenizeMenuItem(item: MenuItem): string[] {
  const stopWords = new Set(['with', 'over', 'into', 'from', 'and', 'the', 'a', 'an', 'in', 'of', 'to', 'served']);
  const rawText = `${item.name} ${item.cuisine} ${item.spiceLevel} ${item.tags.join(' ')} ${item.description}`;
  return rawText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2 && !stopWords.has(token));
}

export function getTfidfRecommendations(targetItemId: string, topN = 4): TfidfMatch[] {
  const docs = MENU_ITEMS.map((item) => ({
    item,
    tokens: tokenizeMenuItem(item),
  }));

  const docCount = docs.length;
  const df = new Map<string, number>();

  for (const doc of docs) {
    const uniqueTokens = new Set(doc.tokens);
    for (const token of uniqueTokens) {
      df.set(token, (df.get(token) ?? 0) + 1);
    }
  }

  const vectors = docs.map((doc) => {
    const tf = new Map<string, number>();
    for (const token of doc.tokens) {
      tf.set(token, (tf.get(token) ?? 0) + 1);
    }
    const vec = new Map<string, number>();
    let normSq = 0;
    for (const [token, count] of tf.entries()) {
      const idf = Math.log((docCount + 1) / ((df.get(token) ?? 0) + 1)) + 1;
      const weight = (count / doc.tokens.length) * idf;
      vec.set(token, weight);
      normSq += weight * weight;
    }
    return {
      item: doc.item,
      tokens: new Set(doc.tokens),
      vec,
      norm: Math.sqrt(normSq) || 1,
    };
  });

  const targetVec = vectors.find((v) => v.item.id === targetItemId);
  if (!targetVec) return [];

  const matches: TfidfMatch[] = [];

  for (const candidate of vectors) {
    if (candidate.item.id === targetItemId) continue;

    let dot = 0;
    const shared: { term: string; score: number }[] = [];

    for (const [term, targetWeight] of targetVec.vec.entries()) {
      const candWeight = candidate.vec.get(term);
      if (candWeight) {
        const contribution = targetWeight * candWeight;
        dot += contribution;
        shared.push({ term, score: contribution });
      }
    }

    const cosine = dot / (targetVec.norm * candidate.norm);
    shared.sort((a, b) => b.score - a.score);

    matches.push({
      item: candidate.item,
      similarity: Number(cosine.toFixed(3)),
      sharedTerms: shared.slice(0, 4).map((s) => s.term),
    });
  }

  return matches.sort((a, b) => b.similarity - a.similarity).slice(0, topN);
}

/**
 * Generates hour-by-hour peak dining demand forecast (11 AM – 11 PM) with staffing & kitchen prep advisories.
 */
export function buildDemandForecast(profile: DayProfile): {
  points: HourlyDemandPoint[];
  lunchRushRange: string;
  dinnerPeakRange: string;
  totalPredictedCovers: number;
  peakCovers: number;
  advisories: { window: string; title: string; detail: string }[];
} {
  const multiplier = profile === 'Weekday' ? 1 : profile === 'Friday' ? 1.15 : 1.28;

  const points: HourlyDemandPoint[] = BASE_HOURLY_FORECAST.map((slot) => {
    const predictedCovers = Math.round(slot.predictedCovers * multiplier);
    const expectedOrders = Math.round(slot.expectedOrders * multiplier);

    let regime: HourlyDemandPoint['regime'] = 'Quiet';
    if (slot.hour24 >= 13 && slot.hour24 <= 14) {
      regime = 'Lunch Rush';
    } else if (slot.hour24 >= 20 && slot.hour24 <= 21) {
      regime = 'Dinner Super Peak';
    } else if (predictedCovers >= 30) {
      regime = 'Steady';
    }

    const recommendedCooks = predictedCovers >= 60 ? 5 : predictedCovers >= 42 ? 4 : predictedCovers >= 26 ? 3 : 2;
    const recommendedServers = predictedCovers >= 60 ? 4 : predictedCovers >= 42 ? 3 : 2;

    return {
      ...slot,
      predictedCovers,
      expectedOrders,
      regime,
      recommendedCooks,
      recommendedServers,
    };
  });

  const lunch1 = points.find((p) => p.hour24 === 13)?.predictedCovers ?? 48;
  const lunch2 = points.find((p) => p.hour24 === 14)?.predictedCovers ?? 52;
  const dinner1 = points.find((p) => p.hour24 === 20)?.predictedCovers ?? 68;
  const dinner2 = points.find((p) => p.hour24 === 21)?.predictedCovers ?? 74;

  const totalPredictedCovers = points.reduce((sum, p) => sum + p.predictedCovers, 0);
  const peakCovers = Math.max(...points.map((p) => p.predictedCovers));

  const advisories = [
    {
      window: '1:00 PM – 3:00 PM · Lunch Rush',
      title: `${lunch1}–${lunch2} expected covers`,
      detail:
        'Pre-batch makhani base, ferment extra dosa batter, and assign 4 line cooks + 3 floor servers by 12:30 PM.',
    },
    {
      window: '8:00 PM – 10:00 PM · Dinner Super Peak',
      title: `${dinner1}–${dinner2} expected covers`,
      detail:
        'Scale to 5 kitchen line cooks + 4 floor servers. Stage par-baked tandoori naan dough balls & pre-portioned paneer.',
    },
    {
      window: '3:30 PM – 5:30 PM · Off-Peak Prep Reset',
      title: '19–24 expected covers',
      detail:
        'Rotate staff break window and restock high-velocity Apriori pairings (Butter Garlic Naan, Fries, Filter Coffee).',
    },
  ];

  return {
    points,
    lunchRushRange: `${lunch1}–${lunch2} covers`,
    dinnerPeakRange: `${dinner1}–${dinner2} covers`,
    totalPredictedCovers,
    peakCovers,
    advisories,
  };
}
