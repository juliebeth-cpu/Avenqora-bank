import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownLeft, ArrowDownToLine, ArrowLeftRight, ArrowUpRight, Bell,
  ChevronRight, CreditCard,
  Eye, EyeOff, FileText, History, MessageSquare, RefreshCw, Send, Wallet, Copy, Check,
  type LucideIcon,
} from "lucide-react";
import { useBankingAuth } from "@/lib/banking-auth";
import { useCustomerLocalization } from "@/lib/customer-localization";
import { useWebsiteTheme } from "@/lib/website-theme";
import CustomerBankingLayout from "@/components/layout/customer-banking-layout";
import { bankingDashboard, bankingListTransfers, estimateBankingServerNow } from "@/lib/banking-api";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  formatBankingAmount, formatBankingTransactionDateTime, getBankingRegionalConfig, maskBankingAccount,
} from "@/lib/banking-region";
import { transactionStatusLabel } from "@/lib/transaction-status";

interface Props { params: { websiteUid: string } }
interface AccountRecord {
  id: number;
  accountNumber?: string | null;
  accountType?: string | null;
  balance: number | string;
  currency?: string | null;
}
interface TransactionRecord {
  id: number;
  transactionType?: string | null;
  direction?: string | null;
  amount: number | string;
  grossAmount?: number | string | null;
  fee?: number | string | null;
  totalDebit?: number | string | null;
  currency?: string | null;
  description?: string | null;
  status?: string | null;
  createdAt?: string | null;
  completedAt?: string | null;
  sender?: { name?: string | null } | null;
  receiver?: { name?: string | null } | null;
  senderName?: string | null;
  receiverName?: string | null;
  beneficiaryDetails?: Record<string, any> | null;
  metadata?: Record<string, any> | null;
  sourceId?: string | number | null;
  reference?: string | null;
}
interface ResumableDepositRecord {
  id: number;
  amount: number | string;
  currency: string;
  method: string;
  reference: string;
  sessionExpiresAt?: string | null;
}

const QUERY_OPTS = { staleTime: 5_000, refetchInterval: 30_000, refetchIntervalInBackground: false };

const DISPLAY_CURRENCIES = [
  { code: "USD", name: "US Dollar", flag: "🇺🇸" },
  { code: "EUR", name: "Euro", flag: "🇪🇺" },
  { code: "GBP", name: "British Pound", flag: "🇬🇧" },
  { code: "NGN", name: "Nigerian Naira", flag: "🇳🇬" },
  { code: "MXN", name: "Mexican Peso", flag: "🇲🇽" },
  { code: "CAD", name: "Canadian Dollar", flag: "🇨🇦" },
  { code: "AUD", name: "Australian Dollar", flag: "🇦🇺" },
  { code: "ZAR", name: "South African Rand", flag: "🇿🇦" },
  { code: "JPY", name: "Japanese Yen", flag: "🇯🇵" },
  { code: "COP", name: "Colombian Peso", flag: "🇨🇴" },
] as const;

type DisplayCurrency = typeof DISPLAY_CURRENCIES[number]["code"];

function transactionIcon(type?: string | null) {
  if (type === "credit" || type === "deposit") return ArrowDownLeft;
  if (type === "debit" || type === "withdrawal") return ArrowUpRight;
  return ArrowLeftRight;
}
function displayType(value?: string | null) {
  return String(value || "Account").replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function transactionTone(type?: string | null, direction?: string | null) {
  if (direction === "incoming" || type === "credit" || type === "deposit") return { color: "#187452", background: "#e5f3ec", prefix: "+" };
  if (direction === "outgoing" || type === "debit" || type === "withdrawal") return { color: "#a54a43", background: "#faeeeb", prefix: "−" };
  return { color: "#546b7a", background: "#eaf0f3", prefix: "" };
}

function transactionTitle(transaction: TransactionRecord) {
  if (transaction.transactionType === "transfer") {
    const counterparty = transaction.direction === "incoming"
      ? transaction.sender?.name ?? transaction.senderName
      : transaction.receiver?.name ?? transaction.receiverName
        ?? transaction.beneficiaryDetails?.recipientAccountName ?? transaction.beneficiaryDetails?.recipientName ?? transaction.beneficiaryDetails?.recipientFullName
        ?? transaction.beneficiaryDetails?.beneficiaryName ?? transaction.beneficiaryDetails?.beneficiaryFullName ?? transaction.beneficiaryDetails?.accountName ?? transaction.beneficiaryDetails?.accountHolderName
        ?? transaction.metadata?.beneficiaryDetails?.recipientAccountName ?? transaction.metadata?.beneficiaryDetails?.recipientName
        ?? transaction.metadata?.beneficiaryDetails?.recipientFullName ?? transaction.metadata?.recipientAccountName ?? transaction.metadata?.recipientName;
    if (counterparty?.trim()) {
      return `Transfer ${transaction.direction === "incoming" ? "from" : "to"} ${counterparty.trim()}`;
    }
  }
  if (transaction.transactionType === "transfer") return "Transfer";
  return transaction.description || displayType(transaction.transactionType);
}

function isSuccessful(status?: string | null) {
  return ["approved", "completed", "paid", "successful"].includes(String(status ?? "").toLowerCase());
}

function displayAmount(transaction: TransactionRecord) {
  if (transaction.transactionType === "transfer" && transaction.direction !== "incoming") {
    return Number(transaction.totalDebit ?? (Number(transaction.grossAmount ?? transaction.amount) + Number(transaction.fee ?? 0)));
  }
  return Number(transaction.amount) || 0;
}

function depositCountdown(expiresAt: string, now: number) {
  const remainingSeconds = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1000));
  if (remainingSeconds === 0) return "Expired";
  const hours = Math.floor(remainingSeconds / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;
  return `${hours}h ${minutes}m ${seconds}s`;
}

export default function BankingDashboardPage({ params }: Props) {
  const { websiteUid } = params;
  const { customer } = useBankingAuth();
  const { t } = useCustomerLocalization();
  const { mode } = useWebsiteTheme();
  const isDark = mode === "dark";
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [accountCopied, setAccountCopied] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [clockNow, setClockNow] = useState(0);
  const [displayCurrency, setDisplayCurrency] = useState<string>(() => {
    try {
      return customer?.id ? localStorage.getItem("avenqora_display_currency:" + customer.id) || "" : "";
    } catch {
      return "";
    }
  });
  const [currencyPreferenceLoaded, setCurrencyPreferenceLoaded] = useState(false);
  const [exchangeRate, setExchangeRate] = useState<number | null>(null);
  const [rateUpdatedAt, setRateUpdatedAt] = useState<string | null>(null);
  const regional = useMemo(
    () => getBankingRegionalConfig(customer),
    [customer?.bankingRegion, customer?.banking_region, customer?.country],
  );
  const base = `/banking/${websiteUid}`;
  const dashboardQuery = useQuery({
    queryKey: ["banking-dashboard"],
    queryFn: bankingDashboard,
    ...QUERY_OPTS,
  });
  const dashboard = dashboardQuery.data;
  const { data: transfers = [] } = useQuery({
    queryKey: ["banking-transfers"],
    queryFn: bankingListTransfers,
    ...QUERY_OPTS,
  });
  const transferNameByReference = useMemo(() => {
    const lookup = new Map<string, string>();
    (transfers as any[]).forEach((transfer) => {
      const details = transfer.beneficiaryDetails ?? transfer.beneficiary_details ?? transfer.metadata?.beneficiaryDetails ?? transfer.metadata ?? {};
      const name = transfer.receiver?.name ?? transfer.receiverName ?? transfer.receiver_name
        ?? details.recipientAccountName ?? details.recipientName ?? details.recipientFullName
        ?? details.beneficiaryName ?? details.beneficiaryFullName ?? details.accountName
        ?? details.accountHolderName ?? details.receiverName ?? details.name;
      if (typeof name === "string" && name.trim()) {
        if (transfer.reference) lookup.set(String(transfer.reference), name.trim());
        if (transfer.id !== undefined && transfer.id !== null) lookup.set(String(transfer.id), name.trim());
      }
    });
    return lookup;
  }, [transfers]);
  useEffect(() => {
    const updateClock = () => setClockNow(estimateBankingServerNow(dashboard));
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, [dashboard?.serverTime, dashboard?.serverTimeMonotonicAnchorMs]);
  const serverNow = clockNow || estimateBankingServerNow(dashboard);
  const accounts: AccountRecord[] = dashboard?.accounts ?? [];
  const primaryAccount = accounts[0];
  const otherAccounts = accounts.slice(1);
  const primaryCurrency = primaryAccount?.currency || regional.fallbackCurrency;
  const activeDisplayCurrency = DISPLAY_CURRENCIES.some((item) => item.code === displayCurrency)
    ? displayCurrency
    : primaryCurrency;

  useEffect(() => {
    if (!customer?.id || !primaryAccount) return;
    try {
      const saved = localStorage.getItem("avenqora_display_currency:" + customer.id);
      if (saved && DISPLAY_CURRENCIES.some((item) => item.code === saved)) setDisplayCurrency(saved);
      else setDisplayCurrency(primaryCurrency);
    } catch {
      setDisplayCurrency(primaryCurrency);
    }
    setCurrencyPreferenceLoaded(true);
  }, [customer?.id, primaryAccount?.id, primaryCurrency]);

  useEffect(() => {
    if (!currencyPreferenceLoaded || !customer?.id || !DISPLAY_CURRENCIES.some((item) => item.code === activeDisplayCurrency)) return;
    try {
      localStorage.setItem("avenqora_display_currency:" + customer.id, activeDisplayCurrency);
    } catch {
      // Keep the selection for the current session if browser storage is unavailable.
    }
  }, [customer?.id, activeDisplayCurrency]);

  useEffect(() => {
    if (!primaryCurrency || activeDisplayCurrency === primaryCurrency) {
      setExchangeRate(1);
      setRateUpdatedAt(null);
      return;
    }
    const cacheKey = "avenqora_exchange_rate:" + primaryCurrency + ":" + activeDisplayCurrency;
    const controller = new AbortController();
    setExchangeRate(null);
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
      const cachedRate = Number(cached?.rate);
      if (Number.isFinite(cachedRate) && cachedRate > 0) {
        setExchangeRate(cachedRate);
        setRateUpdatedAt(cached.updatedAt || null);
      }
    } catch {
      // Fetch a fresh rate if no usable cached rate exists.
    }
    fetch(
      "https://api.frankfurter.dev/v2/rate/" + encodeURIComponent(primaryCurrency) + "/" + encodeURIComponent(activeDisplayCurrency),
      { signal: controller.signal },
    )
      .then((response) => {
        if (!response.ok) throw new Error("Exchange rate request failed");
        return response.json();
      })
      .then((data) => {
        const rate = Number(data?.rate);
        if (!Number.isFinite(rate) || rate <= 0) throw new Error("Exchange rate unavailable");
        const updatedAt = data.date || new Date().toISOString();
        setExchangeRate(rate);
        setRateUpdatedAt(updatedAt);
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ rate, updatedAt }));
        } catch {
          // The latest rate remains usable without local caching.
        }
      })
      .catch(() => {
        // Keep the last cached rate if the rate service is unavailable.
      });
    return () => controller.abort();
  }, [primaryCurrency, activeDisplayCurrency]);

  const transactions: TransactionRecord[] = (dashboard?.recentTransactions ?? []).slice(0, 10);
  const resumableDeposits: ResumableDepositRecord[] = (dashboard?.resumableDeposits ?? []).filter((deposit: ResumableDepositRecord) =>
    !deposit.sessionExpiresAt || new Date(deposit.sessionExpiresAt).getTime() > serverNow,
  );

  return (
    <CustomerBankingLayout websiteUid={websiteUid} appearance="banking">
      <div className="banking-dashboard mx-auto w-full max-w-[620px] space-y-4 sm:space-y-5" data-testid="banking-dashboard">
        <h1 className={`text-lg font-bold ${isDark ? "text-white" : "text-slate-900"}`} data-testid="text-customer-greeting">Hi, {customer?.firstName || customer?.username || "there"}</h1>

        {dashboardQuery.isError && (
          <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between" role="alert" data-testid="status-dashboard-error">
            <div>
              <p className="text-sm font-semibold text-rose-900">We couldn’t refresh your banking information.</p>
              <p className="mt-1 text-xs text-rose-800/75">Your connection may be interrupted. Try again shortly.</p>
            </div>
            <button type="button" onClick={() => void dashboardQuery.refetch()} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 text-xs font-semibold text-rose-900 hover:bg-rose-50" data-testid="button-retry-dashboard">
              <RefreshCw className="h-4 w-4" /> Retry
            </button>
          </div>
        )}

        <section aria-label="Total balance" data-testid="section-customer-accounts" className={`relative rounded-[22px] border p-5 shadow-[0_14px_34px_rgba(2,8,23,0.20)] sm:p-6 ${isDark ? "border-[#263c59] bg-gradient-to-br from-[#172c48] to-[#102039] text-white" : "border-slate-200 bg-white text-slate-900"}`}>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className={"text-sm font-semibold " + (isDark ? "text-slate-300" : "text-slate-600")}>Total Balance</p>
                <select
                  aria-label="Display currency"
                  value={activeDisplayCurrency}
                  onChange={(event) => setDisplayCurrency(event.target.value as DisplayCurrency)}
                  className={"max-w-[150px] rounded-lg border px-2 py-1 text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-400 " + (isDark ? "border-[#3a506d] bg-[#203650] text-white" : "border-slate-200 bg-slate-50 text-slate-800")}
                  data-testid="select-display-currency"
                >
                  {DISPLAY_CURRENCIES.map((currency) => (
                    <option key={currency.code} value={currency.code}>{currency.flag} {currency.code}</option>
                  ))}
                </select>
              </div>
              <p className={"mt-1 break-words text-[clamp(2rem,8vw,2.75rem)] font-extrabold leading-tight tracking-tight tabular-nums sm:text-5xl " + (isDark ? "text-white" : "text-slate-950")} data-testid="text-total-balance">
                {balanceVisible
                  ? formatBankingAmount(
                      exchangeRate && exchangeRate > 0
                        ? Number(primaryAccount?.balance ?? 0) * exchangeRate
                        : primaryAccount?.balance ?? 0,
                      exchangeRate && exchangeRate > 0 ? activeDisplayCurrency : primaryCurrency,
                      regional,
                    )
                  : "••••••"}
              </p>
              {activeDisplayCurrency !== primaryCurrency && (
                <p className={"mt-1 text-[10px] " + (isDark ? "text-slate-400" : "text-slate-500")}>
                  {exchangeRate && exchangeRate > 0
                    ? "Converted from " + primaryCurrency + (rateUpdatedAt ? " · Rate updated " + new Date(rateUpdatedAt).toLocaleString() : "")
                    : "Showing original " + primaryCurrency + " balance while exchange rate is unavailable"}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setBalanceVisible((visible) => !visible)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
              aria-label={balanceVisible ? "Hide balance" : "Show balance"}
              aria-pressed={!balanceVisible}
              data-testid="button-toggle-balance"
            >
              {balanceVisible ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
            </button>
          </div>
          <p className={`mt-2 text-[11px] font-medium ${isDark ? "text-slate-300" : "text-slate-500"}`}>Available · Updated just now</p>
          {dashboardQuery.isLoading && <div className="absolute inset-0 animate-pulse rounded-[20px] bg-white/70" aria-label="Loading balance" />}
          {primaryAccount?.accountNumber && (
            <div className={`mt-4 flex items-center justify-between gap-3 border-t pt-3 ${isDark ? "border-white/10" : "border-slate-200"}`}>
              <div className="min-w-0">
                <p className={`text-[10px] font-semibold uppercase tracking-[0.12em] ${isDark ? "text-slate-400" : "text-slate-500"}`}>Account Number</p>
                <p className={`mt-1 truncate font-mono text-sm font-semibold tracking-[0.04em] ${isDark ? "text-slate-100" : "text-slate-800"}`} data-testid="text-primary-account-number">{primaryAccount.accountNumber}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(String(primaryAccount.accountNumber));
                    setAccountCopied(true);
                    window.setTimeout(() => setAccountCopied(false), 1800);
                  } catch {
                    setAccountCopied(false);
                  }
                }}
                className={`flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ${isDark ? "border-white/15 bg-white/5 text-slate-100 hover:bg-white/10" : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"}`}
                aria-label="Copy account number"
                data-testid="button-copy-account-number"
              >
                {accountCopied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                <span>{accountCopied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          )}
          {accounts.length > 1 && <p className="mt-2 text-[10px] opacity-70">Primary account balance</p>}
        </section>

        <section className="grid grid-cols-2 gap-3 sm:gap-4" aria-label="Quick banking actions" data-testid="section-quick-actions">
          <Link href={`${base}/transfer`} className={`flex min-h-[82px] flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-4 text-center shadow-sm transition hover:-translate-y-0.5 ${isDark ? "border-[#31445f] bg-[#172b45] text-white hover:bg-[#1c3453]" : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50"}`} data-testid="link-quick-action-send">
            <ArrowUpRight className="h-6 w-6" style={{ color: isDark ? "#93c5fd" : "#1d4ed8" }} /><span className="text-sm font-semibold">Send</span>
          </Link>
          <button type="button" onClick={() => setReceiveOpen(true)} className={`flex min-h-[82px] flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-4 text-center shadow-sm transition hover:-translate-y-0.5 ${isDark ? "border-[#31445f] bg-[#172b45] text-white hover:bg-[#1c3453]" : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50"}`} aria-haspopup="dialog" data-testid="button-quick-action-request">
            <ArrowDownLeft className="h-6 w-6" style={{ color: isDark ? "#93c5fd" : "#1d4ed8" }} /><span className="text-sm font-semibold">Request</span>
          </button>
          <Link href={`${base}/actions/bill_payment`} className={`flex min-h-[82px] flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-4 text-center shadow-sm transition hover:-translate-y-0.5 ${isDark ? "border-[#31445f] bg-[#172b45] text-white hover:bg-[#1c3453]" : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50"}`} data-testid="link-quick-action-pay-bill">
            <FileText className="h-6 w-6" style={{ color: isDark ? "#93c5fd" : "#1d4ed8" }} /><span className="text-sm font-semibold">Pay Bill</span>
          </Link>
          <Link href={`${base}/deposit`} className={`flex min-h-[82px] flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-4 text-center shadow-sm transition hover:-translate-y-0.5 ${isDark ? "border-[#31445f] bg-[#172b45] text-white hover:bg-[#1c3453]" : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50"}`} data-testid="link-quick-action-deposit">
            <ArrowDownToLine className="h-6 w-6" style={{ color: isDark ? "#93c5fd" : "#1d4ed8" }} /><span className="text-sm font-semibold">Deposit</span>
          </Link>
        </section>
        {resumableDeposits.length > 0 && (
          <section className="bank-surface rounded-2xl border p-4 sm:p-5" aria-labelledby="resume-deposit-heading" data-testid="section-resumable-deposits">
            <div className="flex items-center justify-between gap-3">
              <h2 id="resume-deposit-heading" className="bank-title text-sm font-semibold">Pending deposits</h2>
              <span className="bank-muted text-xs">Continue where you left off</span>
            </div>
            <div className="mt-3 space-y-2">
              {resumableDeposits.map((deposit) => (
                <article key={deposit.id} className="flex flex-col gap-3 rounded-xl border border-[var(--bank-line)] p-3 sm:flex-row sm:items-center sm:justify-between" data-testid={`card-resumable-deposit-${deposit.id}`}>
                  <div className="min-w-0">
                    <p className="bank-title text-sm font-semibold">{formatBankingAmount(deposit.amount, deposit.currency, regional)}</p>
                    <p className="bank-muted mt-1 truncate text-xs">{displayType(deposit.method)} · Ref {deposit.reference}</p>
                    <p className="mt-1 text-xs font-medium text-amber-700">
                      {deposit.sessionExpiresAt ? `Time remaining: ${depositCountdown(deposit.sessionExpiresAt, serverNow)}` : "Legacy deposit · no expiry set"}
                    </p>
                  </div>
                  <Link
                    href={`${base}/deposit?resumeDepositId=${deposit.id}`}
                    className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bank-accent)] px-4 text-xs font-semibold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bank-accent)]"
                    data-testid={`link-resume-deposit-${deposit.id}`}
                  >
                    Resume deposit
                  </Link>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="overflow-hidden rounded-2xl border-0 bg-transparent" aria-labelledby="recent-activity-heading" data-testid="card-recent-transactions">
          <div className="flex items-center justify-between px-1 pb-3 pt-1 sm:px-1">
            <h2 id="recent-activity-heading" className={`text-sm font-bold ${isDark ? "text-white" : "text-slate-900"}`}>Recent transactions</h2>
            <Link href={`${base}/transactions`} className="flex min-h-8 items-center gap-1 text-xs font-semibold text-blue-700 hover:opacity-75" data-testid="link-view-all-transactions">
              View all <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {dashboardQuery.isLoading ? (
            <div className="space-y-2" aria-label="Loading activity">
              {Array.from({ length: 10 }, (_, item) => item).map((item) => <div key={item} className="flex items-center gap-3 px-4 py-4 sm:px-5"><div className="h-10 w-10 animate-pulse rounded-full bg-[var(--bank-surface-soft)]" /><div className="flex-1 space-y-2"><div className="h-3 w-36 animate-pulse rounded bg-[var(--bank-surface-soft)]" /><div className="h-2.5 w-24 animate-pulse rounded bg-[var(--bank-surface-soft)]" /></div><div className="h-3 w-16 animate-pulse rounded bg-[var(--bank-surface-soft)]" /></div>)}
            </div>
          ) : transactions.length === 0 ? (
            <div className="px-5 py-9 text-center" data-testid="empty-recent-transactions">
              <FileText className="bank-muted mx-auto h-6 w-6" />
              <p className="bank-title mt-3 text-sm font-semibold">{t("No transactions yet")}</p>
              <p className="bank-muted mt-1 text-xs">{t("Your transactions will appear here")}</p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--bank-line)]">
              {transactions.map((transaction) => {
                const Icon = transactionIcon(transaction.transactionType);
                const tone = transactionTone(transaction.transactionType, transaction.direction);
                return (
                  <div key={transaction.id} className={`flex items-center gap-3 rounded-xl border px-3 py-3 shadow-sm sm:px-4 ${isDark ? "border-[#223852] bg-[#142740]" : "border-slate-200 bg-white"}`} data-testid={`row-transaction-${transaction.id}`}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ color: tone.color, background: tone.background }}><Icon className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-[13px] font-bold ${isDark ? "text-slate-100" : "text-slate-800"}`}>{transaction.transactionType === "transfer" && (transferNameByReference.get(String(transaction.reference)) ?? transferNameByReference.get(String(transaction.sourceId ?? transaction.metadata?.sourceId))) ? `Transfer ${transaction.direction === "incoming" ? "from" : "to"} ${transferNameByReference.get(String(transaction.reference)) ?? transferNameByReference.get(String(transaction.sourceId ?? transaction.metadata?.sourceId))}` : transactionTitle(transaction)}</p>
                      <p className={`mt-0.5 flex min-w-0 items-center gap-1 truncate text-[10px] ${isDark ? "text-slate-300" : "text-slate-500"}`}>
                        {displayType(transaction.transactionType)}
                        {(isSuccessful(transaction.status) ? transaction.completedAt ?? transaction.createdAt : transaction.createdAt)
                          ? ` · ${formatBankingTransactionDateTime(
                              isSuccessful(transaction.status) ? transaction.completedAt ?? transaction.createdAt! : transaction.createdAt!,
                              regional,
                            )}`
                          : ""}
                        {transaction.status && <span className={`ml-1 inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold ${
                          isSuccessful(transaction.status)
                            ? "bg-emerald-500/10 text-emerald-400"
                            : transactionStatusLabel(transaction.status) === "Pending"
                              ? "border border-amber-400/25 bg-amber-400/15 text-amber-300"
                              : "bg-rose-500/10 text-rose-400"
                        }`}>{transactionStatusLabel(transaction.status)}</span>}
                      </p>
                    </div>
                    <p className="w-[104px] shrink-0 text-right text-sm font-bold tabular-nums" style={{ color: tone.prefix === "+" ? "#34d399" : tone.prefix === "−" ? "#fb7185" : tone.color }}>
                      {tone.prefix}{formatBankingAmount(Math.abs(displayAmount(transaction)), transaction.currency || primaryCurrency, regional)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {otherAccounts.length > 0 && (
          <section aria-labelledby="other-accounts-heading" data-testid="section-other-accounts">
            <h2 id="other-accounts-heading" className="bank-title mb-2 text-xs font-semibold uppercase tracking-wide">Other accounts</h2>
            <div className="space-y-2">
              {otherAccounts.map((account) => (
                <article key={account.id} className="bank-surface flex min-h-[68px] items-center justify-between gap-3 rounded-2xl border px-4 py-3" data-testid={`card-account-${account.id}`}>
                  <div className="min-w-0">
                    <p className="bank-title truncate text-sm font-semibold">{displayType(account.accountType)}</p>
                    <p className="bank-muted mt-1 truncate font-mono text-[10px]">{account.accountNumber ? maskBankingAccount(account.accountNumber) : "Account number unavailable"}</p>
                  </div>
                  <p className="bank-title shrink-0 text-right text-sm font-semibold tabular-nums">
                    {formatBankingAmount(account.balance, account.currency || regional.fallbackCurrency, regional)}
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}

        <p className="bank-muted pb-2 text-center text-[10px]">Your account information is private and protected.</p>
      </div>
      <Dialog open={receiveOpen} onOpenChange={setReceiveOpen}>
        <DialogContent className="max-h-[85dvh] max-w-lg overflow-y-auto border-border bg-background text-foreground">
          <DialogHeader>
            <DialogTitle>Receive a transfer</DialogTitle>
            <DialogDescription>
              Share these account details with someone who is sending you money.
            </DialogDescription>
          </DialogHeader>
          {accounts.length > 0 ? (
            <div className="space-y-3">
              {accounts.map((account) => (
                <article key={account.id} className="rounded-xl border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold">{displayType(account.accountType)}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{account.currency || regional.fallbackCurrency}</p>
                    </div>
                    <Wallet className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                  </div>
                  <div className="mt-4 space-y-3 border-t border-border pt-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Account holder</p>
                      <p className="mt-1 text-sm font-medium">
                        {[customer?.firstName, customer?.lastName].filter(Boolean).join(" ") || customer?.username || "Account holder"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Account number</p>
                      <p className="mt-1 break-all font-mono text-sm font-medium" data-testid={`text-receive-account-number-${account.id}`}>
                        {account.accountNumber || "Account number unavailable"}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
              <p className="text-xs text-muted-foreground">Never share your password or transaction PIN.</p>
            </div>
          ) : (
            <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
              No account details are available yet.
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReceiveOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CustomerBankingLayout>
  );
}