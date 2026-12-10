import { useMemo } from "react";
import { Link, useLocation } from "wouter";
import { useBankingAuth } from "@/lib/banking-auth";
import WebsiteLogo from "@/components/website-logo";
import { LayoutDashboard, FileText, CreditCard, Bell, User, Building2, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { makeTheme } from "@/lib/make-theme";
import CustomerBrandLoader from "@/components/customer/customer-brand-loader";
import { useCustomerLocalization } from "@/lib/customer-localization";
import { useQuery } from "@tanstack/react-query";
import { publicInfo } from "@/lib/portal-api";
import { useWebsiteTheme } from "@/lib/website-theme";

interface Props {
  children: React.ReactNode;
  websiteUid: string;
  websiteName?: string;
  appearance?: "dark" | "banking";
}

export default function CustomerBankingLayout({ children, websiteUid, websiteName, appearance = "dark" }: Props) {
  const { customer, logout } = useBankingAuth();
  const { mode } = useWebsiteTheme();
  const { t, locale, setLanguage, config } = useCustomerLocalization();
  const [location, navigate] = useLocation();
  const brandQuery = useQuery({
    queryKey: ["website-theme", websiteUid],
    queryFn: () => publicInfo(websiteUid),
    retry: false,
  });
  const brand = brandQuery.data as { name?: string; logoUrl?: string | null; primaryColor?: string | null } | undefined;
  const bankName = String(websiteName ?? brand?.name ?? "").trim();
  const brandLogo = brand?.logoUrl || customer?.logoUrl;

  const theme = useMemo(
    () => makeTheme(brand?.primaryColor ?? customer?.primaryColor ?? "#2563eb"),
    [brand?.primaryColor, customer?.primaryColor],
  );


  if (!customer) return <CustomerBrandLoader websiteUid={websiteUid} fullScreen label="Loading customer portal" />;

  const base = `/banking/${websiteUid}`;

  const bottomNavItems = [
    { href: `${base}/dashboard`, label: "Home", icon: LayoutDashboard },
    { href: `${base}/transactions`, label: "Activity", icon: FileText },
    { href: `${base}/cards`, label: "Cards", icon: CreditCard },
    { href: `${base}/profile`, label: "Profile", icon: User },
  ];

  return (
    <div
      className={cn("customer-banking-shell min-h-[100dvh]", appearance === "banking" && (mode === "dark" ? "bg-[#081321] text-white" : "bg-[#e4e8f0] text-slate-900"))}
      data-mode={mode}
      style={{ "--bank-primary": theme.accent } as React.CSSProperties}
    >
      <header
        className="sticky top-0 z-30 border-b"
        style={{
          background: appearance === "banking" ? (mode === "dark" ? "#071a3b" : "#071a3b") : mode === "light" ? "#ffffff" : "#182630",
          borderColor: appearance === "banking" ? "#071a3b" : mode === "light" ? "#e1e7eb" : "#31414b",
        }}
      >
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <Link
            href={`${base}/dashboard`}
            className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3"
            aria-label={bankName || t("Dashboard")}
            data-testid="link-banking-brand-home"
          >
            {brandLogo ? (
              <WebsiteLogo src={brandLogo} alt={bankName} size={36} />
            ) : (
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  color: "#ffffff",
                  background: theme.accent,
                }}
              >
                <Building2 className="h-5 w-5" />
              </span>
            )}
            {bankName && <span className="min-w-0">
              <span
                className={cn("block whitespace-nowrap text-[11px] font-bold tracking-[0.02em] sm:text-sm", appearance === "banking" ? "text-white" : "text-[var(--bank-text)]")}
                data-testid="text-banking-brand"
              >
                {bankName.toUpperCase()}
              </span>
            </span>}
          </Link>

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
            {config.enabled && config.allowCustomerOverride && (
              <select
                value={locale}
                onChange={(event) => void setLanguage(event.target.value as typeof locale)}
                aria-label={t("Language")}
                data-testid="select-banking-language"
                className="h-9 max-w-[68px] rounded-lg border border-white/20 bg-[#071a3b] px-1.5 text-[11px] font-semibold text-white outline-none focus:ring-2 focus:ring-white/40 sm:max-w-[76px] sm:px-2 sm:text-xs"
              >
                {([["en", "🇬🇧 EN"], ["es", "🇪🇸 ES"], ["de", "🇩🇪 DE"]] as const)
                  .filter(([code]) => config.supportedLocales.includes(code))
                  .map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            )}
            <Link
              href={`${base}/notifications`}
              className={cn("flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-white/10", appearance === "banking" ? "text-white" : "text-[var(--bank-muted)]")}
              aria-label={t("Notifications")}
              data-testid="link-banking-notifications"
            >
              <Bell className="h-5 w-5" />
            </Link>
            <Link
              href={`${base}/profile`}
              className={cn("flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-white/10", appearance === "banking" ? "text-white" : "text-[var(--bank-muted)]")}
              aria-label={t("Profile")}
              data-testid="link-banking-profile"
            >
              <User className="h-5 w-5" />
            </Link>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate(`${base}/login`);
              }}
              className="flex h-10 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 sm:w-auto sm:gap-2 sm:px-3 sm:text-sm"
              aria-label={t("Logout")}
              data-testid="button-banking-logout"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">{t("Logout")}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="min-h-[calc(100dvh-132px)] p-4 pb-28 sm:px-6 lg:px-8 lg:py-8 lg:pb-28" style={{ color: appearance === "banking" && mode === "dark" ? "#f8fafc" : appearance === "banking" ? "#0f172a" : "var(--bank-text)" }}>
        {children}
      </main>

      <nav
        className="fixed bottom-0 left-0 right-0 z-40 border-t"
        style={{
          background: appearance === "banking" ? "#071a3b" : mode === "light" ? "#ffffff" : "#182630",
          borderColor: appearance === "banking" ? "#071a3b" : mode === "light" ? "#e1e7eb" : "#31414b",
          borderRadius: appearance === "banking" ? "22px 22px 0 0" : undefined,
          height: "calc(76px + env(safe-area-inset-bottom))",
          paddingBottom: "env(safe-area-inset-bottom)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
        }}
        aria-label="Banking navigation"
      >
        <div className="mx-auto flex h-full max-w-2xl items-stretch justify-around px-2">
          {bottomNavItems.map(({ href, label, icon: Icon }) => {
            if (!href) return (
              <span
                key={label}
                className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[var(--bank-muted)] opacity-45"
                aria-disabled="true"
                title="Not available"
                data-testid="nav-bottom-credit-score-disabled"
              >
                <Icon className="h-5 w-5" />
                <span className="max-w-full truncate text-[10px] font-semibold leading-none">{label}</span>
              </span>
            );
            const active = location === href || location.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 transition-colors",
                  appearance === "banking" ? "text-slate-300" : "text-[var(--bank-muted)]",
                  active && (appearance === "banking" ? "bg-[#263b5d] text-white" : "text-[var(--bank-text)]"),
                )}
                aria-current={active ? "page" : undefined}
                data-testid={`link-bottom-nav-${href.split("/").at(-1)}`}
              >
                <Icon className="h-5 w-5" style={{ color: active && appearance !== "banking" ? theme.accent : undefined }} />
                <span className="max-w-full truncate text-[10px] font-semibold leading-none">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

    </div>
  );
}
