import { useMemo } from "react";
import { Link, useLocation } from "wouter";
import { useBankingAuth } from "@/lib/banking-auth";
import WebsiteLogo from "@/components/website-logo";
import {
  LayoutDashboard, ArrowDownCircle, ArrowUpCircle, ArrowLeftRight,
  FileText, CreditCard, Bell, User, Shield, LogOut, Menu, MessageSquare,
  ChevronRight, Building2, Users, Landmark, FileBarChart, Settings, Receipt,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { makeTheme } from "@/lib/make-theme";
import CustomerBrandLoader from "@/components/customer/customer-brand-loader";
import { useCustomerLocalization } from "@/lib/customer-localization";
import { getBankingRegionalConfig } from "@/lib/banking-region";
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
  const { customer } = useBankingAuth();
  const { mode } = useWebsiteTheme();
  const { t } = useCustomerLocalization();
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
  const regional = useMemo(() => getBankingRegionalConfig(customer), [customer]);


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
      className="customer-banking-shell min-h-[100dvh]"
      data-mode={mode}
      style={{ "--bank-primary": theme.accent } as React.CSSProperties}
    >
      <header
        className="sticky top-0 z-30 border-b"
        style={{
          background: mode === "light" ? "#ffffff" : "#182630",
          borderColor: mode === "light" ? "#e1e7eb" : "#31414b",
        }}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href={`${base}/dashboard`}
            className="flex min-w-0 items-center gap-3"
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
                className="block truncate text-sm font-semibold text-[var(--bank-text)]"
                data-testid="text-banking-brand"
              >
                {bankName}
              </span>
            </span>}
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href={`${base}/notifications`}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--bank-muted)] transition-colors hover:bg-[var(--bank-surface-soft)]"
              aria-label={t("Notifications")}
              data-testid="link-banking-notifications"
            >
              <Bell className="h-5 w-5" />
            </Link>
            <Link
              href={`${base}/profile`}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--bank-muted)] transition-colors hover:bg-[var(--bank-surface-soft)]"
              aria-label={t("Profile")}
              data-testid="link-banking-profile"
            >
              <User className="h-5 w-5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="min-h-[calc(100dvh-132px)] p-4 pb-28 sm:px-6 lg:px-8 lg:py-8 lg:pb-28 text-[var(--bank-text)]">
        {children}
      </main>

      <nav
        className="fixed bottom-0 left-0 right-0 z-40 border-t"
        style={{
          background: mode === "light" ? "#ffffff" : "#182630",
          borderColor: mode === "light" ? "#e1e7eb" : "#31414b",
          height: "calc(68px + env(safe-area-inset-bottom))",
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
                  "text-[var(--bank-muted)]",
                  active && "text-[var(--bank-text)]",
                )}
                aria-current={active ? "page" : undefined}
                data-testid={`link-bottom-nav-${href.split("/").at(-1)}`}
              >
                <Icon className="h-5 w-5" style={{ color: active ? theme.accent : undefined }} />
                <span className="max-w-full truncate text-[10px] font-semibold leading-none">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

    </div>
  );
}
