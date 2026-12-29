"use client";

import { useEffect, useState } from "react";
import { BookingConfirmed } from "@/components/checkout/BookingConfirmed";

type Result = {
  state: string;
  booking?: React.ComponentProps<typeof BookingConfirmed>;
};

export default function PaymentReturn() {
  const [result, setResult] = useState<Result>({ state: "pending" });

  useEffect(() => {
    const holdId = new URLSearchParams(window.location.search).get("holdId");
    const controller = new AbortController();
    let timer: number | undefined;
    async function verify(attempt: number) {
      const response = await fetch("/api/stripe/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holdId }),
        signal: controller.signal,
      })
        .then((r) => r.json() as Promise<Result>)
        .catch(() => ({ state: "pending" }));
      if (controller.signal.aborted) return;
      if (response.state === "pending" && attempt < 5) {
        timer = window.setTimeout(() => void verify(attempt + 1), 2000);
      } else {
        setResult(response.state === "pending" ? { state: "retry" } : response);
      }
    }
    void verify(0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <main className="mx-auto max-w-2xl px-5 py-20 text-center">
      {result.state === "confirmed" && result.booking ? (
        <BookingConfirmed {...result.booking} />
      ) : (
        <section
          aria-live="polite"
          className="rounded-md border border-stone-200 bg-white p-8"
        >
          <p className="text-xs uppercase tracking-widest text-emerald-800">
            Stripe test checkout
          </p>
          <h1 className="mt-4 text-2xl font-semibold">
            {result.state === "pending"
              ? "Verifying your payment…"
              : result.state === "refund"
                ? "Your hold expired. A refund was requested."
                : result.state === "expired"
                  ? "Your checkout expired."
                  : result.state === "missing"
                    ? "Open this page in the browser you used to book."
                    : "We could not verify your payment yet. Please check again before paying."}
          </h1>
          {result.state === "retry" && (
            <button
              className="mt-6 underline"
              onClick={() => window.location.reload()}
            >
              Check payment again
            </button>
          )}
        </section>
      )}
    </main>
  );
}
