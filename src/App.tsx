import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { CustomerQrView } from './components/CustomerQrView';
import { DashboardTab, OwnerDashboard } from './components/OwnerDashboard';
import { INITIAL_SETTLED_RECEIPTS, INITIAL_TABLES, MENU_ITEMS } from './data/menu';
import { calculateTableBill, mineAprioriRules } from './ml/engines';
import {
  CartItem,
  OrderLineItem,
  PaymentMethod,
  RestaurantTable,
  SettledReceipt,
} from './types/restaurant';

type WorkspaceMode = 'split' | 'customer' | 'owner';

const STORAGE_KEY_TABLES = 'forced_qr_menus_tables_v1';
const STORAGE_KEY_RECEIPTS = 'forced_qr_menus_receipts_v1';

function loadSavedTables(): RestaurantTable[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_TABLES);
    if (!raw) return INITIAL_TABLES;
    const parsed = JSON.parse(raw) as RestaurantTable[];
    if (Array.isArray(parsed) && parsed.length === INITIAL_TABLES.length) {
      return parsed;
    }
  } catch {
    // Fallback to initial seeded state
  }
  return INITIAL_TABLES;
}

function loadSavedReceipts(): SettledReceipt[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_RECEIPTS);
    if (!raw) return INITIAL_SETTLED_RECEIPTS;
    const parsed = JSON.parse(raw) as SettledReceipt[];
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Fallback to initial seeded state
  }
  return INITIAL_SETTLED_RECEIPTS;
}

function getInitialTableFromUrl(): { tableNumber: number; fromQrLink: boolean } {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawTable = params.get('table');
    if (rawTable) {
      const parsed = parseInt(rawTable, 10);
      if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= INITIAL_TABLES.length) {
        return { tableNumber: parsed, fromQrLink: true };
      }
    }
  } catch {
    // Ignore URL parsing errors
  }
  return { tableNumber: 3, fromQrLink: false };
}

export default function App() {
  const initialUrlState = useMemo(() => getInitialTableFromUrl(), []);
  const [tables, setTables] = useState<RestaurantTable[]>(loadSavedTables);
  const [settledReceipts, setSettledReceipts] = useState<SettledReceipt[]>(loadSavedReceipts);
  const [selectedTableNumber, setSelectedTableNumber] = useState<number>(initialUrlState.tableNumber);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(
    initialUrlState.fromQrLink ? 'customer' : 'split'
  );
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>('billing');

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_TABLES, JSON.stringify(tables));
    } catch {
      // Ignore storage quota errors
    }
  }, [tables]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_RECEIPTS, JSON.stringify(settledReceipts));
    } catch {
      // Ignore storage quota errors
    }
  }, [settledReceipts]);

  const itemById = useMemo(() => new Map(MENU_ITEMS.map((m) => [m.id, m])), []);

  // Re-mine Apriori rules combining historical data with active/settled dining baskets
  const aprioriRules = useMemo(() => {
    const liveBaskets: string[][] = [];
    for (const t of tables) {
      const ids = t.batches.flatMap((b) => b.items.map((i) => i.menuItemId));
      if (ids.length >= 2) liveBaskets.push(ids);
    }
    for (const r of settledReceipts) {
      const ids = r.items.map((i) => i.menuItemId);
      if (ids.length >= 2) liveBaskets.push(ids);
    }
    return mineAprioriRules(liveBaskets, 0.07, 0.55);
  }, [tables, settledReceipts]);

  const handleDispatchOrder = (tableNumber: number, cartItems: CartItem[], note?: string) => {
    const nowTime = new Date().toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
    });

    const orderLines: OrderLineItem[] = cartItems
      .map((ci) => {
        const item = itemById.get(ci.menuItemId);
        if (!item) return null;
        return {
          menuItemId: item.id,
          name: item.name,
          unitPriceInr: item.priceInr,
          quantity: ci.quantity,
          isVeg: item.isVeg,
        };
      })
      .filter((v): v is OrderLineItem => v !== null);

    if (orderLines.length === 0) return;

    setTables((prev) =>
      prev.map((table) => {
        if (table.tableNumber !== tableNumber) return table;
        const nextBatchNumber = 100 + table.batches.length * 7 + tableNumber * 10;
        return {
          ...table,
          status: table.status === 'Available' ? 'Occupied' : table.status,
          guestCount: table.guestCount > 0 ? table.guestCount : Math.min(table.seats, 2),
          seatedAt: table.seatedAt ?? nowTime,
          batches: [
            ...table.batches,
            {
              batchId: `KOT-${nextBatchNumber}`,
              placedAt: nowTime,
              note,
              status: 'Preparing',
              items: orderLines,
            },
          ],
        };
      })
    );

    setSelectedTableNumber(tableNumber);
  };

  const handleRequestBill = (tableNumber: number) => {
    setTables((prev) =>
      prev.map((table) =>
        table.tableNumber === tableNumber && table.batches.length > 0
          ? { ...table, status: 'Bill Requested' }
          : table
      )
    );
  };

  const handleMarkBatchServed = (tableNumber: number, batchId: string) => {
    setTables((prev) =>
      prev.map((table) => {
        if (table.tableNumber !== tableNumber) return table;
        return {
          ...table,
          batches: table.batches.map((b) =>
            b.batchId === batchId ? { ...b, status: 'Served' } : b
          ),
        };
      })
    );
  };

  const handleSettleTable = (
    tableNumber: number,
    paymentMethod: PaymentMethod
  ): SettledReceipt | null => {
    const target = tables.find((t) => t.tableNumber === tableNumber);
    if (!target) return null;
    const bill = calculateTableBill(target);
    if (bill.items.length === 0) return null;

    const nowTime = new Date().toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
    });

    const receipt: SettledReceipt = {
      receiptNumber: `INV-2026-${1042 + settledReceipts.length}`,
      tableNumber,
      settledAt: nowTime,
      paymentMethod,
      items: bill.items,
      subtotalInr: bill.subtotalInr,
      cgstInr: bill.cgstInr,
      sgstInr: bill.sgstInr,
      totalInr: bill.totalInr,
    };

    setSettledReceipts((prev) => [receipt, ...prev]);
    setTables((prev) =>
      prev.map((table) =>
        table.tableNumber === tableNumber
          ? {
              ...table,
              status: 'Available',
              guestCount: 0,
              seatedAt: undefined,
              batches: [],
            }
          : table
      )
    );

    return receipt;
  };

  const handleResetDemo = () => {
    setTables(INITIAL_TABLES);
    setSettledReceipts(INITIAL_SETTLED_RECEIPTS);
    setSelectedTableNumber(3);
    window.localStorage.removeItem(STORAGE_KEY_TABLES);
    window.localStorage.removeItem(STORAGE_KEY_RECEIPTS);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setWorkspaceMode('split');
              setDashboardTab('billing');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Forced QR Menus
          </a>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setWorkspaceMode('customer')}
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Customer QR
            </button>
            <button
              type="button"
              onClick={() => {
                if (workspaceMode === 'customer') setWorkspaceMode('split');
                setDashboardTab('billing');
              }}
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Floor &amp; Billing
            </button>
            <button
              type="button"
              onClick={() => {
                if (workspaceMode === 'customer') setWorkspaceMode('split');
                setDashboardTab('forecast');
              }}
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Demand Forecast
            </button>
            <button
              type="button"
              onClick={() => {
                if (workspaceMode === 'customer') setWorkspaceMode('split');
                setDashboardTab('ml');
              }}
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              ML Engines
            </button>
          </nav>

          {/* Zone 3: Single Primary Header Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Demo Data</span>
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Mode Toolbar */}
      <div className="border-b border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-3">
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-900">
              Synchronized QR Ordering &amp; Counter POS
            </h1>
            <p className="text-xs text-slate-500">
              Orders placed on the Customer QR phone sync instantly with the Owner Floor Map &amp; Table Bill Lookup.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-200/75 p-1">
            <button
              type="button"
              onClick={() => setWorkspaceMode('split')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'split'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dual Split View
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('customer')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'customer'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Customer QR App
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('owner')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'owner'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Owner &amp; Cashier POS
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace Canvas */}
      <main className="mx-auto max-w-[1440px] px-6 py-6">
        {workspaceMode === 'split' && (
          <div className="flex flex-col gap-8 xl:flex-row xl:items-start">
            <aside className="w-full xl:w-[420px] xl:shrink-0">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">
                  Customer Mobile QR App
                </p>
                <span className="font-mono-nums text-xs text-slate-500">
                  Active: Table {selectedTableNumber}
                </span>
              </div>
              <CustomerQrView
                tables={tables}
                selectedTableNumber={selectedTableNumber}
                onSelectTable={setSelectedTableNumber}
                aprioriRules={aprioriRules}
                onDispatchOrder={handleDispatchOrder}
                onRequestBill={handleRequestBill}
                compactFrame={true}
              />
            </aside>

            <section className="min-w-0 flex-1">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">
                  Owner &amp; Cashier Terminal
                </p>
                <span className="font-mono-nums text-xs text-slate-500">
                  GST 5% · INR (₹)
                </span>
              </div>
              <OwnerDashboard
                tables={tables}
                selectedTableNumber={selectedTableNumber}
                onSelectTable={setSelectedTableNumber}
                onMarkBatchServed={handleMarkBatchServed}
                onSettleTable={handleSettleTable}
                settledReceipts={settledReceipts}
                aprioriRules={aprioriRules}
                activeTab={dashboardTab}
                onChangeTab={setDashboardTab}
              />
            </section>
          </div>
        )}

        {workspaceMode === 'customer' && (
          <CustomerQrView
            tables={tables}
            selectedTableNumber={selectedTableNumber}
            onSelectTable={setSelectedTableNumber}
            aprioriRules={aprioriRules}
            onDispatchOrder={handleDispatchOrder}
            onRequestBill={handleRequestBill}
            compactFrame={false}
          />
        )}

        {workspaceMode === 'owner' && (
          <OwnerDashboard
            tables={tables}
            selectedTableNumber={selectedTableNumber}
            onSelectTable={setSelectedTableNumber}
            onMarkBatchServed={handleMarkBatchServed}
            onSettleTable={handleSettleTable}
            settledReceipts={settledReceipts}
            aprioriRules={aprioriRules}
            activeTab={dashboardTab}
            onChangeTab={setDashboardTab}
          />
        )}
      </main>
    </div>
  );
}
