"use client";

import { useEffect, useRef, useState } from "react";
import { DayPicker } from "react-day-picker";
import {
  addDays,
  dateFromToday,
  formatStayDate,
  nightsBetween,
} from "@/lib/dates";
import "react-day-picker/style.css";
import "./stay-dates.css";

type Stay = { checkIn: string; checkOut: string };
const fields = { checkIn: "Check-in", checkOut: "Check-out" } as const;
type Field = keyof Stay;

// Calendar cells use local days. Keep hotel dates as date-only strings in search.
function calendarDate(value: string) {
  return new Date(value + "T12:00:00");
}

function dateKey(day: Date) {
  return [
    day.getFullYear(),
    String(day.getMonth() + 1).padStart(2, "0"),
    String(day.getDate()).padStart(2, "0"),
  ].join("-");
}

function label(value: string) {
  return value && addDays(value, 0) === value
    ? formatStayDate(value)
    : "Select date";
}

export function StayDates({
  checkIn,
  checkOut,
  onChange,
}: Stay & { onChange: (stay: Stay) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<Field>("checkIn");
  const [draft, setDraft] = useState({ checkIn, checkOut });
  const [month, setMonth] = useState<Date>();
  const [wide, setWide] = useState(false);
  const today = dateFromToday(0);
  const nights = nightsBetween(draft.checkIn, draft.checkOut);
  const choosingEnd = active === "checkOut";
  const dates = { checkIn, checkOut };

  useEffect(() => {
    const media = window.matchMedia("(min-width: 760px)");
    const resize = () => setWide(media.matches);
    resize();
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);

  function open(field: Field) {
    const validStart = checkIn >= today && addDays(checkIn, 0) === checkIn;
    const start = validStart ? checkIn : today;
    const end =
      checkOut > start &&
      checkOut <= addDays(start, 365) &&
      addDays(checkOut, 0) === checkOut
        ? checkOut
        : "";
    setDraft({ checkIn: start, checkOut: end });
    setActive(validStart ? field : "checkIn");
    setMonth(calendarDate(field === "checkOut" && end ? end : start));
    dialog.current?.showModal();
  }

  function select(day: Date) {
    const value = dateKey(day);
    if (!choosingEnd) {
      setDraft({ checkIn: value, checkOut: "" });
      setActive("checkOut");
      if (!wide && addDays(value, 1).slice(0, 7) !== value.slice(0, 7)) {
        setMonth(calendarDate(addDays(value, 1)));
      }
    } else {
      setDraft({ ...draft, checkOut: value });
    }
  }

  return (
    <>
      {(["checkIn", "checkOut"] as const).map((field) => (
        <button
          key={field}
          type="button"
          aria-haspopup="dialog"
          onClick={() => open(field)}
          className="group flex min-w-0 cursor-pointer flex-col gap-2 text-left text-sm font-medium text-stone-700"
        >
          {fields[field]} Date
          <span className="flex min-h-[46px] w-full items-center justify-between gap-1 rounded-md border border-stone-300 px-3 text-stone-950 transition group-hover:border-emerald-800 group-focus-visible:ring-2 group-focus-visible:ring-emerald-800">
            {label(dates[field])}
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              className="shrink-0 text-emerald-900"
            >
              <rect x="3" y="5" width="18" height="16" rx="3" />
              <path d="M7 3v4m10-4v4M3 10h18M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1" />
            </svg>
          </span>
        </button>
      ))}
      <dialog
        ref={dialog}
        aria-label="Choose stay dates"
        className="stay-picker"
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="bg-white p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold tracking-tight text-emerald-950">
              Choose your dates
            </h2>
            <button
              type="button"
              aria-label="Close calendar"
              onClick={() => dialog.current?.close()}
              className="size-11 cursor-pointer rounded-md bg-stone-100 text-xl hover:bg-stone-200"
            >
              &times;
            </button>
          </div>
          <div className="mb-4 grid grid-cols-2 gap-2">
            {(["checkIn", "checkOut"] as const).map((field) => (
              <button
                key={field}
                type="button"
                aria-pressed={field === active}
                onClick={() => {
                  setActive(field);
                  setMonth(calendarDate(draft[field] || draft.checkIn));
                }}
                className="cursor-pointer rounded-md border border-stone-200 px-3 py-2 text-left text-sm font-semibold aria-pressed:border-emerald-800 aria-pressed:bg-emerald-50"
              >
                <span className="mb-1 block text-xs font-normal text-stone-600">
                  {fields[field]}
                </span>
                {label(draft[field])}
              </button>
            ))}
          </div>
          <DayPicker
            mode="range"
            month={month}
            onMonthChange={setMonth}
            numberOfMonths={wide ? 2 : 1}
            fixedWeeks
            today={calendarDate(today)}
            startMonth={calendarDate(choosingEnd ? draft.checkIn : today)}
            endMonth={
              choosingEnd
                ? calendarDate(addDays(draft.checkIn, 365))
                : undefined
            }
            disabled={
              choosingEnd
                ? [
                    { before: calendarDate(addDays(draft.checkIn, 1)) },
                    { after: calendarDate(addDays(draft.checkIn, 365)) },
                  ]
                : { before: calendarDate(today) }
            }
            selected={{
              from: calendarDate(draft.checkIn),
              to: draft.checkOut ? calendarDate(draft.checkOut) : undefined,
            }}
            onSelect={(_, day) => select(day)}
          />
          <div className="mt-4 flex items-center justify-between gap-2 border-t border-stone-200 pt-4">
            <span
              aria-live="polite"
              className="text-sm font-medium text-stone-600"
            >
              {nights
                ? nights + (nights === 1 ? " night" : " nights")
                : "Select check-out"}
            </span>
            <button
              type="button"
              disabled={!nights || nights > 365}
              onClick={() => {
                onChange(draft);
                dialog.current?.close();
              }}
              className="cursor-pointer rounded-md bg-emerald-950 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Apply dates
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
