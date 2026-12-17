"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/lib/api/client";

type Price = { currency: string; amount: number; decimals: number; interval: string; count: number };
type Catalog = { PRO: Price | null; TEAM: Price | null };
const plans = [
  { id: "FREE", name: "Free", detail: "Personal and team workspaces with standard storage, processing and AI budgets.", action: "Create an account", href: "/register" },
  { id: "PRO", name: "Pro", detail: "Higher storage, document processing and AI limits for organizations with a growing library.", action: "View Pro subscription options", href: "/organizations" },
  { id: "TEAM", name: "Team", detail: "The largest storage, processing and AI budgets when the Team plan is available.", action: "View Team subscription options", href: "/organizations" },
] as const;

function formatPrice(price: Price) {
  const formatted = new Intl.NumberFormat("en", {
    style: "currency", currency: price.currency, currencyDisplay: "code",
    minimumFractionDigits: price.decimals, maximumFractionDigits: price.decimals,
  }).format(price.amount / 10 ** price.decimals);
  return price.count === 1 ? `${formatted} per ${price.interval}` : `${formatted} every ${price.count} ${price.interval}s`;
}

export function PublicPlans() {
  const [prices, setPrices] = useState<Catalog | null>(null);
  useEffect(() => {
    let active = true;
    void apiRequest<{ data: Catalog }>("/billing/plans").then(
      ({ data }) => { if (active) setPrices(data); },
      () => { if (active) setPrices(null); },
    );
    return () => { active = false; };
  }, []);
  return (
    <div className="mt-7 grid gap-4 md:grid-cols-3">
      {plans.map(({ id, name, detail, action, href }) => {
        const price = id === "FREE" ? null : prices?.[id];
        return (
          <article key={id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xl font-semibold">{name}</h3>
            <p className="mt-2 font-semibold text-slate-900">
              {id === "FREE" ? "No subscription fee" : price ? formatPrice(price) : "See price at checkout"}
            </p>
            <p className="mt-2 flex-1 text-sm leading-6 text-slate-700">{detail}</p>
            <Link href={href} className="mt-4 w-fit text-sm font-semibold text-teal-800 underline underline-offset-4">{action}</Link>
          </article>
        );
      })}
    </div>
  );
}
