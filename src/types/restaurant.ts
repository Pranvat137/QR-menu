export type CuisineCategory =
  | 'North Indian'
  | 'South Indian'
  | 'Café & Fast Food'
  | 'Pan-Asian'
  | 'Desserts & Coolers';

export type SpiceLevel = 'Mild' | 'Medium' | 'Spicy' | 'Sweet' | 'Refreshing';

export interface MenuItem {
  id: string;
  name: string;
  cuisine: CuisineCategory;
  priceInr: number;
  isVeg: boolean;
  prepMinutes: number;
  spiceLevel: SpiceLevel;
  description: string;
  tags: string[];
  imageUrl?: string;
  accentTone: 'amber' | 'emerald' | 'rose' | 'stone' | 'sky';
  isBestseller?: boolean;
}

export interface CartItem {
  menuItemId: string;
  quantity: number;
}

export interface OrderLineItem {
  menuItemId: string;
  name: string;
  unitPriceInr: number;
  quantity: number;
  isVeg: boolean;
}

export interface KitchenBatch {
  batchId: string;
  placedAt: string;
  note?: string;
  items: OrderLineItem[];
  status: 'Preparing' | 'Served';
}

export type TableStatus = 'Available' | 'Occupied' | 'Bill Requested';

export interface RestaurantTable {
  tableNumber: number;
  label: string;
  seats: number;
  zone: 'Main Hall' | 'Window Booth' | 'Patio';
  status: TableStatus;
  guestCount: number;
  seatedAt?: string;
  batches: KitchenBatch[];
}

export type PaymentMethod = 'UPI' | 'Cash' | 'Card';

export interface SettledReceipt {
  receiptNumber: string;
  tableNumber: number;
  settledAt: string;
  paymentMethod: PaymentMethod;
  items: OrderLineItem[];
  subtotalInr: number;
  cgstInr: number;
  sgstInr: number;
  totalInr: number;
}

export interface AprioriRule {
  id: string;
  antecedentId: string;
  antecedentName: string;
  consequentId: string;
  consequentName: string;
  support: number;
  confidence: number;
  lift: number;
  rationale: string;
}

export interface TfidfMatch {
  item: MenuItem;
  similarity: number;
  sharedTerms: string[];
}

export type DayProfile = 'Weekday' | 'Friday' | 'Weekend';

export interface HourlyDemandPoint {
  hourLabel: string;
  hour24: number;
  predictedCovers: number;
  expectedOrders: number;
  regime: 'Quiet' | 'Steady' | 'Lunch Rush' | 'Dinner Super Peak';
  recommendedCooks: number;
  recommendedServers: number;
}
