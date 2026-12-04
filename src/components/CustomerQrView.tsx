import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  QrCode,
  Receipt,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { CUISINE_CATEGORIES, MENU_ITEMS } from '../data/menu';
import {
  calculateTableBill,
  formatInr,
  getCartUpsellSuggestions,
  getTfidfRecommendations,
} from '../ml/engines';
import { AprioriRule, CartItem, MenuItem, RestaurantTable } from '../types/restaurant';
import { DishVisual, VegMark } from './DishVisual';
import { TableQrModal } from './TableQrModal';

interface CustomerQrViewProps {
  tables: RestaurantTable[];
  selectedTableNumber: number;
  onSelectTable: (tableNumber: number) => void;
  aprioriRules: AprioriRule[];
  onDispatchOrder: (tableNumber: number, cartItems: CartItem[], note?: string) => void;
  onRequestBill: (tableNumber: number) => void;
  compactFrame?: boolean;
}

export const CustomerQrView: React.FC<CustomerQrViewProps> = ({
  tables,
  selectedTableNumber,
  onSelectTable,
  aprioriRules,
  onDispatchOrder,
  onRequestBill,
  compactFrame = true,
}) => {
  const [selectedCuisine, setSelectedCuisine] = useState<string>('All');
  const [vegOnly, setVegOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<CartItem[]>([
    { menuItemId: 'paneer-butter-masala', quantity: 1 },
  ]);
  const [kitchenNote, setKitchenNote] = useState<string>('');
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState<boolean>(false);
  const [inspectedDish, setInspectedDish] = useState<MenuItem | null>(null);
  const [dispatchConfirmation, setDispatchConfirmation] = useState<string | null>(null);

  const activeTable = useMemo(
    () => tables.find((t) => t.tableNumber === selectedTableNumber) ?? tables[0],
    [tables, selectedTableNumber]
  );

  const activeTableBill = useMemo(() => calculateTableBill(activeTable), [activeTable]);

  const itemById = useMemo(() => new Map(MENU_ITEMS.map((m) => [m.id, m])), []);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MENU_ITEMS.filter((item) => {
      if (vegOnly && !item.isVeg) return false;
      if (selectedCuisine !== 'All' && item.cuisine !== selectedCuisine) return false;
      if (q) {
        const haystack = `${item.name} ${item.cuisine} ${item.description} ${item.tags.join(' ')}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [vegOnly, selectedCuisine, searchQuery]);

  const cartItemCount = useMemo(() => cart.reduce((sum, c) => sum + c.quantity, 0), [cart]);

  const cartSummary = useMemo(() => {
    const lines = cart
      .map((c) => {
        const item = itemById.get(c.menuItemId);
        if (!item) return null;
        return { item, quantity: c.quantity, lineTotal: item.priceInr * c.quantity };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);

    const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
    const gst = Number((subtotal * 0.05).toFixed(2));
    const total = Number((subtotal + gst).toFixed(2));
    return { lines, subtotal, gst, total };
  }, [cart, itemById]);

  const upsellSuggestions = useMemo(
    () =>
      getCartUpsellSuggestions(
        cart.map((c) => c.menuItemId),
        aprioriRules,
        2
      ),
    [cart, aprioriRules]
  );

  const tfidfMatches = useMemo(() => {
    if (!inspectedDish) return [];
    return getTfidfRecommendations(inspectedDish.id, 3);
  }, [inspectedDish]);

  const getQuantity = (menuItemId: string) =>
    cart.find((c) => c.menuItemId === menuItemId)?.quantity ?? 0;

  const updateCartQuantity = (menuItemId: string, delta: number) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItemId === menuItemId);
      if (!existing) {
        if (delta > 0) return [...prev, { menuItemId, quantity: delta }];
        return prev;
      }
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        return prev.filter((c) => c.menuItemId !== menuItemId);
      }
      return prev.map((c) => (c.menuItemId === menuItemId ? { ...c, quantity: nextQty } : c));
    });
  };

  const handlePlaceOrder = () => {
    if (cart.length === 0) return;
    onDispatchOrder(selectedTableNumber, cart, kitchenNote.trim() || undefined);
    setCart([]);
    setKitchenNote('');
    setIsCartOpen(false);
    setDispatchConfirmation(`Order sent to kitchen for ${activeTable.label}`);
    window.setTimeout(() => setDispatchConfirmation(null), 4000);
  };

  const containerClass = compactFrame
    ? 'mx-auto flex h-[780px] w-full max-w-[420px] flex-col overflow-hidden rounded-[28px] border border-slate-300 bg-white shadow-sm'
    : 'mx-auto flex min-h-[720px] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm';

  return (
    <div className={containerClass}>
      {/* Mobile QR Header */}
      <div className="border-b border-slate-200 bg-white px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display truncate text-lg font-bold tracking-tight text-slate-900">
              Saffron &amp; Stone
            </p>
            <p className="text-xs text-slate-500">
              {activeTable.label} · {activeTable.zone} · {activeTable.status}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Select dining table"
              value={selectedTableNumber}
              onChange={(e) => onSelectTable(Number(e.target.value))}
              className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-slate-900 focus:outline-none"
            >
              {tables.map((t) => (
                <option key={t.tableNumber} value={t.tableNumber}>
                  Table {t.tableNumber}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setIsQrModalOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50"
              title="Preview Table QR Code"
              aria-label="Preview Table QR Code"
            >
              <QrCode className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search + Pure Veg Filter */}
        <div className="mt-3 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dosa, paneer, burger..."
              aria-label="Search menu items"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setVegOnly((prev) => !prev)}
            aria-pressed={vegOnly}
            className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              vegOnly
                ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <VegMark isVeg={true} />
            <span>Pure Veg</span>
          </button>
        </div>

        {/* Cuisine Segmented Tabs */}
        <div className="thin-scroll mt-3 flex items-center gap-1.5 overflow-x-auto pb-1">
          {CUISINE_CATEGORIES.map((cuisine) => {
            const active = selectedCuisine === cuisine;
            return (
              <button
                key={cuisine}
                type="button"
                onClick={() => setSelectedCuisine(cuisine)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {cuisine}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Menu Feed */}
      <div className="thin-scroll relative flex-1 overflow-y-auto px-4 py-3">
        {dispatchConfirmation && (
          <div
            role="status"
            className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>{dispatchConfirmation}</span>
            </div>
            <button
              type="button"
              onClick={() => setDispatchConfirmation(null)}
              className="text-emerald-700 hover:text-emerald-950"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Active Table Running Order Summary Strip */}
        {activeTableBill.items.length > 0 && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900">
                Active on {activeTable.label} · {activeTableBill.items.reduce((s, i) => s + i.quantity, 0)} items
              </p>
              <p className="font-mono-nums text-xs text-slate-500">
                Running Bill: {formatInr(activeTableBill.totalInr, true)} (incl. 5% GST)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRequestBill(selectedTableNumber)}
              disabled={activeTable.status === 'Bill Requested'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTable.status === 'Bill Requested'
                  ? 'border border-amber-300 bg-amber-50 text-amber-900'
                  : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Receipt className="h-3.5 w-3.5" />
              <span>{activeTable.status === 'Bill Requested' ? 'Bill Requested' : 'Request Bill'}</span>
            </button>
          </div>
        )}

        {/* Live Apriori AI Upsell Inline Strip */}
        {upsellSuggestions.length > 0 && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <Sparkles className="h-3.5 w-3.5 text-amber-700" />
                <span>Recommended Pairing (Apriori AI)</span>
              </div>
              <span className="font-mono-nums text-[11px] font-medium text-amber-800">
                {Math.round(upsellSuggestions[0].rule.confidence * 100)}% match
              </span>
            </div>
            <div className="mt-2.5 space-y-2">
              {upsellSuggestions.map(({ rule, item }) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-amber-200/80 bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <VegMark isVeg={item.isVeg} />
                      <p className="truncate text-xs font-semibold text-slate-900">{item.name}</p>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      Pairs with {rule.antecedentName} · {formatInr(item.priceInr)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateCartQuantity(item.id, 1)}
                    className="h-9 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    + Add {formatInr(item.priceInr)}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Menu Items List */}
        {filteredMenu.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-12 text-center">
            <p className="text-sm font-semibold text-slate-800">No dishes match your filter</p>
            <p className="mt-1 text-xs text-slate-500">Try clearing the search query or Veg Only toggle.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedCuisine('All');
                setVegOnly(false);
                setSearchQuery('');
              }}
              className="mt-3 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className={compactFrame ? 'divide-y divide-slate-100' : 'grid grid-cols-1 gap-4 md:grid-cols-2'}>
            {filteredMenu.map((item) => {
              const qty = getQuantity(item.id);
              return (
                <article
                  key={item.id}
                  className={
                    compactFrame
                      ? 'flex items-start justify-between gap-3 py-3.5 first:pt-1'
                      : 'flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-4'
                  }
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <VegMark isVeg={item.isVeg} />
                      <button
                        type="button"
                        onClick={() => setInspectedDish(item)}
                        className="truncate text-left text-sm font-semibold text-slate-900 hover:underline focus:outline-none"
                      >
                        {item.name}
                      </button>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.cuisine} · {item.spiceLevel} · {item.prepMinutes} min
                      {item.isBestseller ? ' · Bestseller' : ''}
                    </p>
                    <p className="font-mono-nums mt-1.5 text-sm font-semibold text-slate-900">
                      {formatInr(item.priceInr)}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex flex-col items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInspectedDish(item)}
                      className="focus:outline-none"
                      aria-label={`Inspect ${item.name}`}
                    >
                      <DishVisual item={item} className="h-20 w-24" />
                    </button>

                    {qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.id, 1)}
                        className="h-9 w-24 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 transition-colors hover:border-slate-900 hover:bg-slate-900 hover:text-white"
                      >
                        + Add
                      </button>
                    ) : (
                      <div className="flex h-9 w-24 items-center justify-between rounded-lg bg-slate-900 px-1 text-white">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, -1)}
                          className="flex h-8 w-7 items-center justify-center rounded hover:bg-slate-800"
                          aria-label={`Remove one ${item.name}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="font-mono-nums text-xs font-semibold">{qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, 1)}
                          className="flex h-8 w-7 items-center justify-center rounded hover:bg-slate-800"
                          aria-label={`Add one ${item.name}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Sticky Cart Trigger Bar (respecting <=15% mobile height budget) */}
      <div className="border-t border-slate-200 bg-white px-4 py-3">
        {cartItemCount > 0 ? (
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="flex h-12 w-full items-center justify-between rounded-xl bg-slate-900 px-4 text-white transition-colors hover:bg-slate-800"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="h-4 w-4 text-amber-400" />
              <span className="text-sm font-semibold">
                {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} · {activeTable.label}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono-nums text-sm font-semibold">
                {formatInr(cartSummary.total, true)}
              </span>
              <span className="text-xs font-medium text-amber-300">Review Order →</span>
            </div>
          </button>
        ) : (
          <div className="flex h-10 items-center justify-between text-xs text-slate-500">
            <span>Tap + Add on any dish to build your table order</span>
            <span className="font-mono-nums font-medium text-slate-700">{activeTable.label}</span>
          </div>
        )}
      </div>

      {/* Cart & Kitchen Dispatch Modal/Sheet */}
      {isCartOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-sheet-title"
        >
          <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 id="cart-sheet-title" className="font-display text-lg font-bold text-slate-900">
                  Your Order · {activeTable.label}
                </h3>
                <p className="text-xs text-slate-500">Direct kitchen dispatch · No login required</p>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                aria-label="Close order review"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="thin-scroll flex-1 overflow-y-auto px-5 py-4">
              <div className="divide-y divide-slate-100">
                {cartSummary.lines.map(({ item, quantity, lineTotal }) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <VegMark isVeg={item.isVeg} />
                        <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
                      </div>
                      <p className="font-mono-nums mt-0.5 text-xs text-slate-500">
                        {formatInr(item.priceInr)} × {quantity}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex h-8 items-center rounded-lg border border-slate-200 bg-slate-50 px-1">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, -1)}
                          className="flex h-7 w-7 items-center justify-center text-slate-700 hover:text-slate-950"
                          aria-label={`Decrease ${item.name}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="font-mono-nums w-5 text-center text-xs font-semibold text-slate-900">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, 1)}
                          className="flex h-7 w-7 items-center justify-center text-slate-700 hover:text-slate-950"
                          aria-label={`Increase ${item.name}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="font-mono-nums w-16 text-right text-sm font-semibold text-slate-900">
                        {formatInr(lineTotal)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Apriori Upsell Inside Cart */}
              {upsellSuggestions.length > 0 && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <p className="text-xs font-semibold text-amber-900">
                    Complete Your Meal · Apriori Pairing
                  </p>
                  <div className="mt-2 space-y-2">
                    {upsellSuggestions.map(({ rule, item }) => (
                      <div
                        key={rule.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900">{item.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {Math.round(rule.confidence * 100)}% diners add this · {formatInr(item.priceInr)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, 1)}
                          className="h-8 rounded-md bg-slate-900 px-2.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          + Add
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-4">
                <label htmlFor="kitchen-note" className="block text-xs font-medium text-slate-700">
                  Kitchen Instructions (optional)
                </label>
                <input
                  id="kitchen-note"
                  type="text"
                  value={kitchenNote}
                  onChange={(e) => setKitchenNote(e.target.value)}
                  placeholder="e.g., Less spicy, extra chutney, serve hot"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Item Subtotal</span>
                  <span className="font-mono-nums">{formatInr(cartSummary.subtotal, true)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST (5% · CGST 2.5% + SGST 2.5%)</span>
                  <span className="font-mono-nums">{formatInr(cartSummary.gst, true)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>Order Total</span>
                  <span className="font-mono-nums">{formatInr(cartSummary.total, true)}</span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-5 py-4">
              <button
                type="button"
                onClick={handlePlaceOrder}
                className="flex h-12 w-full items-center justify-center rounded-xl bg-slate-900 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
              >
                Send Order to Kitchen · {formatInr(cartSummary.total, true)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dish Detail & TF-IDF Similar Dishes Modal */}
      {inspectedDish && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dish-detail-title"
        >
          <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2 min-w-0">
                <VegMark isVeg={inspectedDish.isVeg} />
                <h3 id="dish-detail-title" className="font-display truncate text-lg font-bold text-slate-900">
                  {inspectedDish.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedDish(null)}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                aria-label="Close dish details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="thin-scroll flex-1 overflow-y-auto px-5 py-4">
              <DishVisual item={inspectedDish} className="h-44 w-full" />
              <div className="mt-4 flex items-center justify-between">
                <p className="text-xs text-slate-500">
                  {inspectedDish.cuisine} · {inspectedDish.spiceLevel} · {inspectedDish.prepMinutes} min prep
                </p>
                <p className="font-mono-nums text-lg font-bold text-slate-900">
                  {formatInr(inspectedDish.priceInr)}
                </p>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{inspectedDish.description}</p>

              {/* TF-IDF Content-Based Recommendations */}
              <div className="mt-5 border-t border-slate-200 pt-4">
                <p className="text-xs font-semibold text-slate-900">
                  Similar Flavor Profiles (TF-IDF Cosine Match)
                </p>
                <div className="mt-2.5 space-y-2">
                  {tfidfMatches.map(({ item, similarity, sharedTerms }) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <VegMark isVeg={item.isVeg} />
                          <p className="truncate text-xs font-semibold text-slate-900">{item.name}</p>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          Match {Math.round(similarity * 100)}% · {sharedTerms.join(', ') || item.cuisine}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.id, 1)}
                        className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-900 hover:text-white whitespace-nowrap shrink-0"
                      >
                        + {formatInr(item.priceInr)}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 bg-white px-5 py-4">
              <button
                type="button"
                onClick={() => {
                  updateCartQuantity(inspectedDish.id, 1);
                  setInspectedDish(null);
                }}
                className="flex h-11 w-full items-center justify-center rounded-xl bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Add {inspectedDish.name} · {formatInr(inspectedDish.priceInr)}
              </button>
            </div>
          </div>
        </div>
      )}

      <TableQrModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        tables={tables}
        selectedTableNumber={selectedTableNumber}
        onSelectTable={onSelectTable}
      />
    </div>
  );
};
