"use client";

import { rememberHold } from "../chat/ConciergeProvider";
import { searchQuery, readSearch } from "@/lib/search";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import { CheckoutSummary } from "@/components/checkout/CheckoutSummary";
import { HoldCountdown } from "@/components/checkout/HoldCountdown";
import { formatCurrency } from "@/lib/format";
import { nightsBetween } from "@/lib/dates";
import {
  parseBookingHoldResult,
  type BookingHoldResultDTO,
  type RoomAvailabilityDTO,
} from "@/types/hotel";

interface CheckoutParams {
  roomId: string;
  roomSlug: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  children?: number;
  holdId: string;
  quotedTotal: string | null;
}

function parseCheckoutParams(searchParams: URLSearchParams): CheckoutParams {
  return {
    roomId: searchParams.get("roomId") ?? "",
    roomSlug: searchParams.get("roomSlug") ?? "",
    checkIn: searchParams.get("checkIn") ?? "",
    checkOut: searchParams.get("checkOut") ?? "",
    children: readSearch(searchParams).children,
    guests: Number(searchParams.get("guests") ?? 2),
    quotedTotal: searchParams.get("quotedTotal"),
    holdId: searchParams.get("holdId") ?? "",
  };
}

function heldRoom({ room, hold }: BookingHoldResultDTO): RoomAvailabilityDTO {
  return {
    ...room,
    roomCount: hold.roomCount,
    nights: nightsBetween(hold.checkIn, hold.checkOut),
    totalPriceCents: hold.totalPriceCents,
    availableNow: 0,
  };
}

export function CheckoutExperience() {
  const searchParams = useSearchParams();
  const params = useMemo(
    () => parseCheckoutParams(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );
  return <CheckoutContent key={searchParams.toString()} params={params} />;
}

function CheckoutContent({ params }: { params: CheckoutParams }) {
  const search = useSearchParams();
  const roomSearchParams = searchQuery(
    readSearch(new URLSearchParams(search.toString())),
  );
  if (search.get("mode") === "ai") roomSearchParams.set("mode", "ai");
  if (search.get("lowest") === "1") roomSearchParams.set("lowest", "1");
  const back = "/rooms?" + roomSearchParams;
  const searchCancelled = search.get("cancelled") === "1";
  const [room, setRoom] = useState<RoomAvailabilityDTO | null>(null);
  const [holdResult, setHoldResult] = useState<BookingHoldResultDTO | null>(
    null,
  );
  useEffect(() => {
    if (holdResult) rememberHold(holdResult.hold.expiresAt);
  }, [holdResult]);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");
  const [isLoadingRoom, setIsLoadingRoom] = useState(true);
  const [isHolding, setIsHolding] = useState(false);
  const [expired, setExpired] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [holdError, setHoldError] = useState<string | null>(null);
  const [priceChanged, setPriceChanged] = useState(false);
  const [holdConflict, setHoldConflict] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        if (params.holdId) {
          const response = await fetch(
            `/api/bookings/hold?holdId=${params.holdId}`,
            { signal: controller.signal },
          );
          const data = (await response.json()) as unknown;
          if (!response.ok) {
            throw new Error(
              "This hold has expired, was released, or belongs to another browser.",
            );
          }
          const result = parseBookingHoldResult(data);
          if (!result) {
            throw new Error(
              "This hold has expired, was released, or belongs to another browser.",
            );
          }

          setHoldResult(result);
          setGuestName(result.hold.guestName);
          setGuestEmail(result.hold.guestEmail);
          setSpecialRequests(result.hold.specialRequests ?? "");
          setRoom(heldRoom(result));
          return;
        }

        const query = new URLSearchParams({
          checkIn: params.checkIn,
          checkOut: params.checkOut,
          guests: String(params.guests),
          ...(params.children !== undefined
            ? { children: String(params.children) }
            : {}),
        });
        if (params.roomId) query.set("roomId", params.roomId);
        const response = await fetch(`/api/rooms/search?${query.toString()}`, {
          signal: controller.signal,
        });
        const data = (await response.json()) as {
          rooms?: RoomAvailabilityDTO[];
          error?: unknown;
        };
        if (!response.ok) {
          throw new Error("Unable to load room details.");
        }

        const availableRoom = (data.rooms ?? []).find((candidate) =>
          params.roomId
            ? candidate.id === params.roomId
            : candidate.slug === params.roomSlug,
        );
        if (!availableRoom) {
          setLoadError(
            "This room is no longer available for your stay. Please choose another room.",
          );
          return;
        }
        setPriceChanged(
          params.quotedTotal !== null &&
            Number(params.quotedTotal) !== availableRoom.totalPriceCents,
        );
        setRoom(availableRoom);
      } catch (fetchError: unknown) {
        if (
          fetchError instanceof DOMException &&
          fetchError.name === "AbortError"
        ) {
          return;
        }
        setLoadError(
          fetchError instanceof Error
            ? fetchError.message
            : "Unable to load room details.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingRoom(false);
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [params]);

  useEffect(() => {
    if (!holdResult) return;
    const delay = Date.parse(holdResult.hold.expiresAt) - Date.now();
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, delay));
    return () => window.clearTimeout(timer);
  }, [holdResult]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room || expired || priceChanged) {
      return;
    }

    setHoldError(null);
    setHoldConflict(false);

    if (holdResult) {
      setIsConfirming(true);
      try {
        const response = await fetch("/api/stripe/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ holdId: holdResult.hold.id, specialRequests }),
        });
        const data = (await response.json()) as {
          url?: string;
        };
        if (!response.ok || !data.url) {
          throw new Error(
            response.status === 409
              ? "This hold is no longer available. Please check your dates again."
              : response.status === 503
                ? "Stripe test checkout is not configured yet. Your hold remains active."
                : "Unable to open Stripe Checkout. Please retry.",
          );
        }
        window.location.assign(data.url);
      } catch (confirmError) {
        setHoldError(
          confirmError instanceof Error
            ? confirmError.message
            : "Unable to confirm the booking.",
        );
      } finally {
        setIsConfirming(false);
      }
      return;
    }

    setIsHolding(true);
    try {
      const response = await fetch("/api/bookings/hold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomTypeId: room.id,
          expectedTotalCents: room.totalPriceCents,
          guestName,
          guestEmail,
          specialRequests,
          guestsCount: params.guests,
          children: params.children,
          checkIn: params.checkIn,
          checkOut: params.checkOut,
        }),
      });
      const data = (await response.json()) as unknown;

      if (response.status === 409) {
        if ((data as { error?: string })?.error === "PRICE_CHANGED") {
          const query = new URLSearchParams({
            roomId: room.id,
            checkIn: params.checkIn,
            checkOut: params.checkOut,
            guests: String(params.guests),
            ...(params.children !== undefined
              ? { children: String(params.children) }
              : {}),
          });
          const refreshed = await fetch("/api/rooms/search?" + query);
          if (!refreshed.ok)
            throw new Error("Unable to refresh the rate. Please try again.");
          const latest = (await refreshed.json()).rooms?.[0];
          if (latest) {
            setRoom(latest);
            setPriceChanged(true);
            return;
          }
        }
        setHoldConflict(true);
        return;
      }

      const result = parseBookingHoldResult(data);
      if (!response.ok || !result) {
        throw new Error("Unable to place the room hold.");
      }

      setHoldResult(result);
      setRoom(heldRoom(result));
      const url = new URL(window.location.href);
      url.searchParams.set("holdId", result.hold.id);
      window.history.replaceState(null, "", url);
    } catch (holdException) {
      setHoldError(
        holdException instanceof Error
          ? holdException.message
          : "Unable to place the room hold.",
      );
    } finally {
      setIsHolding(false);
    }
  }

  if (isLoadingRoom) {
    return (
      <main className="min-h-screen bg-background px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl animate-pulse">
          <div className="h-12 w-72 rounded bg-stone-200" />
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_0.75fr]">
            <div className="h-[560px] rounded-md bg-stone-200" />
            <div className="h-[520px] rounded-md bg-stone-200" />
          </div>
        </div>
      </main>
    );
  }

  if (loadError || !room) {
    return (
      <main className="min-h-screen bg-background px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl rounded-md border border-red-200 bg-white p-8 text-center">
          <h1 className="text-2xl font-semibold text-red-800">
            Room details unavailable
          </h1>
          <p className="mt-3 text-stone-600">
            {loadError ?? "This room could not be found."}
          </p>
          <Link
            className="mt-6 inline-flex rounded-md bg-emerald-950 px-5 py-3 font-semibold text-white"
            href={back}
          >
            Return to room search
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="wrap checkout">
      <div>
        <header>
          <Link className="text-link" href={back}>
            ← Back to rooms
          </Link>
          <h1>Your reservation</h1>
          <p>
            Room selected　/　
            <strong>{holdResult ? "Details saved" : "Guest details"}</strong>
            　/　Payment
          </p>
        </header>

        {searchCancelled && holdResult && !expired && (
          <p
            role="status"
            className="mb-5 rounded-md bg-amber-50 p-4 text-amber-950"
          >
            You returned from Stripe. Resume payment below or release your hold.
          </p>
        )}

        {priceChanged && (
          <div
            role="alert"
            className="mb-6 rounded-md bg-amber-50 p-4 text-amber-950"
          >
            The stay total changed to {formatCurrency(room.totalPriceCents)}.
            <button
              type="button"
              className="text-link ml-2"
              onClick={() => setPriceChanged(false)}
            >
              Accept updated price
            </button>
          </div>
        )}
        {holdConflict ? (
          <div className="mb-6 rounded-md border border-amber-300 bg-amber-50 p-5 text-amber-950">
            <p className="font-semibold">
              There are no longer enough rooms for this stay.
            </p>
            <Link
              className="text-link mt-3"
              href={`/rooms?${roomSearchParams.toString()}`}
            >
              Back to rooms with these dates
            </Link>
          </div>
        ) : null}

        {holdResult ? (
          <div className="mb-6">
            {expired ? (
              <Link
                className="block rounded-md bg-amber-50 p-4 font-semibold text-amber-900 hover:bg-amber-100"
                href={`/rooms?${roomSearchParams}`}
              >
                Your hold expired. Check these dates again
              </Link>
            ) : (
              <HoldCountdown expiresAt={holdResult.hold.expiresAt} />
            )}
          </div>
        ) : null}

        <div className="reservation">
          <section className="guest-form">
            <h2 className="text-2xl font-semibold">Guest details</h2>
            <p className="mt-2 text-sm text-stone-600">
              {expired
                ? "Check availability again to continue."
                : holdResult
                  ? "Your selection is held. Review your details before payment."
                  : "We’ll hold your selection for 30 minutes once you submit your details."}
            </p>

            <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
              <label className="flex flex-col gap-2 text-sm font-medium text-stone-700">
                Full name
                <input
                  className="rounded-md border border-stone-300 px-4 py-3 text-stone-950 outline-none focus:border-emerald-900"
                  readOnly={!!holdResult || isHolding}
                  pattern=".*\S.*"
                  maxLength={120}
                  value={guestName}
                  onChange={(event) => setGuestName(event.target.value)}
                  autoComplete="name"
                  required
                />
              </label>

              <label className="flex flex-col gap-2 text-sm font-medium text-stone-700">
                Email address
                <input
                  className="rounded-md border border-stone-300 px-4 py-3 text-stone-950 outline-none focus:border-emerald-900"
                  readOnly={!!holdResult || isHolding}
                  maxLength={254}
                  value={guestEmail}
                  onChange={(event) => setGuestEmail(event.target.value)}
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>

              <label className="flex flex-col gap-2 text-sm font-medium text-stone-700">
                Special requests (optional)
                <textarea
                  className="min-h-20 rounded-md border border-stone-300 px-4 py-3 text-stone-950 outline-none focus:border-emerald-900"
                  maxLength={1000}
                  readOnly={isHolding || isConfirming}
                  value={specialRequests}
                  onChange={(event) => setSpecialRequests(event.target.value)}
                  placeholder="Crib setup, 1:00 PM late checkout, airport pickup..."
                />
              </label>

              <div className="terms">
                <h3>Before you continue</h3>
                <p>
                  This is a test reservation. A hold costs nothing and expires
                  automatically. You can release it in this browser before
                  payment.
                </p>
                <p>
                  Opening Stripe Checkout starts a single 31-minute payment
                  window. Use a test card only.
                </p>
              </div>
              {holdError ? (
                <p role="alert" className="text-sm text-red-700">
                  {holdError}
                </p>
              ) : null}

              <button
                className="btn w-full"
                type="submit"
                disabled={
                  isHolding ||
                  isConfirming ||
                  holdConflict ||
                  expired ||
                  priceChanged
                }
              >
                {expired
                  ? "Hold expired"
                  : isHolding
                    ? "Holding selection..."
                    : isConfirming
                      ? "Opening Stripe..."
                      : holdResult
                        ? "Continue to test payment"
                        : room.roomCount > 1
                          ? "Hold " + room.roomCount + " rooms for 30 minutes"
                          : "Hold room for 30 minutes"}
              </button>
            </form>
          </section>

          <CheckoutSummary
            room={room}
            checkIn={holdResult?.hold.checkIn ?? params.checkIn}
            checkOut={holdResult?.hold.checkOut ?? params.checkOut}
            guests={holdResult?.hold.guestsCount ?? params.guests}
          />
        </div>
      </div>
    </main>
  );
}
