"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";

type PaidPlan = "PRO" | "TEAM";

interface Billing {
  configured: boolean;
  availablePlans: PaidPlan[];
  plan: "FREE" | PaidPlan;
  status: string | null;
  periodEnd?: string | null;
  trialEnd?: string | null;
  cancelAtPeriodEnd: boolean;
  canOpenPortal: boolean;
  canStartCheckout: boolean;
  ai?: {
    inputTokens: number;
    outputTokens: number;
    tokenLimit: number;
    costMicroUsd: number;
    requests: number;
    estimatedRequests: number;
  };
  usage: {
    maxBytes: number;
    usedBytes: number;
    jobsUsed: number;
    jobsPerDay: number;
  };
  invoices: {
    id: string;
    number: string | null;
    status: string;
    amountDue: number;
    amountPaid: number;
    currency: string;
    issuedAt: string;
  }[];
}

const PLAN_LABEL = { FREE: "Free", PRO: "Pro", TEAM: "Team" };
const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  trialing: "Trial",
  past_due: "Payment past due",
  unpaid: "Payment required",
  paused: "Paused",
  canceled: "Cancelled",
  incomplete: "Awaiting payment",
  incomplete_expired: "Checkout expired",
};

function amount(value: number, currency: string) {
  const formatter = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
  });
  return formatter.format(
    value / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2),
  );
}

export function OrganizationBilling({
  organizationId,
  opened = false,
}: {
  organizationId: string;
  opened?: boolean;
}) {
  const endpoint = `/organizations/${encodeURIComponent(organizationId)}/billing`;
  const [open, setOpen] = useState(opened);
  const [billing, setBilling] = useState<Billing | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    void apiRequest<{ data: Billing }>(endpoint, {
      requiresAuth: true,
      signal: abort.signal,
    })
      .then(({ data }) => {
        if (!abort.signal.aborted) setBilling(data);
      })
      .catch((failure: unknown) => {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load billing.",
          );
      });
    return () => abort.abort();
  }, [endpoint, open, refresh]);

  async function redirect(plan?: PaidPlan) {
    setBusy(true);
    setError("");
    try {
      const { data } = await apiRequest<{ data: { url: string } }>(
        `${endpoint}/${plan ? "checkout" : "portal"}`,
        {
          method: "POST",
          requiresAuth: true,
          ...(plan ? { body: JSON.stringify({ plan }) } : {}),
        },
      );
      const url = new URL(data.url);
      if (
        url.protocol !== "https:" ||
        url.host !== (plan ? "checkout.stripe.com" : "billing.stripe.com")
      ) {
        throw new Error("Invalid billing redirect.");
      }
      window.location.assign(url.href);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not open billing.",
      );
      setBusy(false);
    }
  }

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 text-sm"
    >
      <summary className="cursor-pointer font-medium">
        Billing and usage
      </summary>
      {open && (
        <div className="mt-4 space-y-4">
          {error && <p role="alert">{error}</p>}
          {!billing && !error && <p role="status">Loading billing…</p>}
          {billing && (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <h3 className="font-semibold">
                  {PLAN_LABEL[billing.plan]} plan
                </h3>
                {billing.status && (
                  <span className="text-[var(--text-secondary)]">
                    {STATUS_LABEL[billing.status] ?? billing.status}
                  </span>
                )}
              </div>
              {billing.status === "trialing" && billing.trialEnd && (
                <p>
                  Trial ends {new Date(billing.trialEnd).toLocaleDateString()}.
                </p>
              )}
              {billing.periodEnd && (
                <p>
                  {billing.cancelAtPeriodEnd
                    ? "Access ends"
                    : "Current period ends"}{" "}
                  {new Date(billing.periodEnd).toLocaleDateString()}.
                </p>
              )}
              <div className="grid gap-2 rounded border border-[var(--border)] p-3 text-xs sm:grid-cols-2">
                <p>
                  Storage · {(billing.usage.usedBytes / 1024 ** 3).toFixed(2)}{" "}
                  of {(billing.usage.maxBytes / 1024 ** 3).toFixed(2)} GiB
                </p>
                <p>
                  Document processing · {billing.usage.jobsUsed} of{" "}
                  {billing.usage.jobsPerDay} today
                </p>
                {billing.ai && (
                  <>
                    <p>
                      AI tokens ·{" "}
                      {(
                        billing.ai.inputTokens + billing.ai.outputTokens
                      ).toLocaleString()}{" "}
                      of {billing.ai.tokenLimit.toLocaleString()} today
                    </p>
                    <p>
                      Estimated AI cost ·{" "}
                      {amount(billing.ai.costMicroUsd / 10_000, "usd")} for{" "}
                      {billing.ai.requests} requests
                    </p>
                    {billing.ai.estimatedRequests > 0 && (
                      <p>
                        {billing.ai.estimatedRequests} requests include
                        estimated token counts.
                      </p>
                    )}
                  </>
                )}
              </div>
              <div className="flex flex-wrap gap-3">
                {billing.canStartCheckout &&
                  billing.availablePlans.map((plan) => (
                    <button
                      type="button"
                      key={plan}
                      disabled={busy}
                      className="rounded border border-[var(--border)] px-3 py-1.5"
                      onClick={() => void redirect(plan)}
                    >
                      Choose {PLAN_LABEL[plan]}
                    </button>
                  ))}
                {billing.canOpenPortal && (
                  <button
                    type="button"
                    disabled={busy}
                    className="rounded border border-[var(--border)] px-3 py-1.5"
                    onClick={() => void redirect()}
                  >
                    Open billing portal
                  </button>
                )}
                {billing.configured && (
                  <button
                    type="button"
                    className="underline"
                    onClick={() => {
                      setError("");
                      setRefresh((value) => value + 1);
                    }}
                  >
                    Refresh billing
                  </button>
                )}
              </div>
              {billing.invoices.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <caption className="mb-2 text-left font-semibold">
                      Invoices
                    </caption>
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Date</th>
                        <th>Status</th>
                        <th>Due</th>
                        <th>Paid</th>
                      </tr>
                    </thead>
                    <tbody>
                      {billing.invoices.map((invoice) => (
                        <tr
                          key={invoice.id}
                          className="border-t border-[var(--border)]"
                        >
                          <td className="py-2">{invoice.number ?? "Draft"}</td>
                          <td>
                            {new Date(invoice.issuedAt).toLocaleDateString()}
                          </td>
                          <td>{invoice.status}</td>
                          <td>{amount(invoice.amountDue, invoice.currency)}</td>
                          <td>
                            {amount(invoice.amountPaid, invoice.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </details>
  );
}
