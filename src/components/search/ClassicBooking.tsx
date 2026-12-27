"use client";

import { useState } from "react";

import {
  ClassicSearchBar,
  type SearchFilters,
} from "@/components/search/ClassicSearchBar";
import {
  RoomGrid,
  type AvailableRoom,
} from "@/components/search/RoomGrid";
import {
  RoomHoldPanel,
  type RoomHoldResult,
} from "@/components/search/RoomHoldPanel";

function dateFromToday(daysFromToday: number) {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  return date.toISOString().slice(0, 10);
}

export function ClassicBooking() {
  const [filters, setFilters] = useState<SearchFilters>({
    checkIn: dateFromToday(14),
    checkOut: dateFromToday(16),
    guests: 2,
    quietZone: false,
  });
  const [rooms, setRooms] = useState<AvailableRoom[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<AvailableRoom | null>(null);
  const [holdResult, setHoldResult] = useState<RoomHoldResult | null>(null);
  const [holdError, setHoldError] = useState<string | null>(null);
  const [isHolding, setIsHolding] = useState(false);

  async function search() {
    setIsSearching(true);
    setHasSearched(true);
    setError(null);
    setSelectedRoom(null);
    setHoldResult(null);
    setHoldError(null);

    const params = new URLSearchParams({
      checkIn: filters.checkIn,
      checkOut: filters.checkOut,
      guests: String(filters.guests),
      quietZone: String(filters.quietZone),
    });

    try {
      const response = await fetch(`/api/rooms/search?${params.toString()}`);
      const data = (await response.json()) as {
        rooms?: AvailableRoom[];
        error?: unknown;
      };

      if (!response.ok) {
        throw new Error("Unable to search rooms. Check your dates and try again.");
      }

      setRooms(data.rooms ?? []);
    } catch (searchError) {
      setRooms([]);
      setError(
        searchError instanceof Error
          ? searchError.message
          : "Unable to search rooms.",
      );
    } finally {
      setIsSearching(false);
    }
  }

  async function holdRoom(guestName: string, guestEmail: string) {
    if (!selectedRoom) {
      return;
    }

    setIsHolding(true);
    setHoldError(null);

    try {
      const response = await fetch("/api/bookings/holds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomTypeId: selectedRoom.id,
          guestName,
          guestEmail,
          guestsCount: filters.guests,
          checkIn: filters.checkIn,
          checkOut: filters.checkOut,
        }),
      });
      const data = (await response.json()) as {
        hold?: RoomHoldResult["hold"];
        roomName?: string;
        expiresInMinutes?: number;
        error?: unknown;
      };

      if (!response.ok || !data.hold) {
        const errorCode =
          typeof data.error === "string" ? data.error : "ROOM_HOLD_FAILED";
        const messages: Record<string, string> = {
          ROOM_UNAVAILABLE_OR_HELD:
            "That room was just held by someone else. Please choose another room.",
          ROOM_NOT_FOUND:
            "This room is no longer available. Please search again.",
          GUEST_COUNT_EXCEEDS_ROOM_CAPACITY:
            "This room cannot accommodate that many guests.",
          INVALID_GUEST_DETAILS:
            "Enter a valid guest name and email address.",
        };
        throw new Error(messages[errorCode] ?? "Unable to hold this room.");
      }

      setHoldResult({
        hold: data.hold,
        roomName: data.roomName ?? selectedRoom.name,
        expiresInMinutes: data.expiresInMinutes ?? 15,
      });
      setRooms((currentRooms) =>
        currentRooms
          .map((room) =>
            room.id === selectedRoom.id
              ? { ...room, availableNow: room.availableNow - 1 }
              : room,
          )
          .filter((room) => room.availableNow > 0),
      );
    } catch (holdException) {
      setHoldError(
        holdException instanceof Error
          ? holdException.message
          : "Unable to hold this room.",
      );
    } finally {
      setIsHolding(false);
    }
  }

  function closeHoldPanel() {
    setSelectedRoom(null);
    setHoldResult(null);
    setHoldError(null);
  }

  return (
    <div className="space-y-8">
      <ClassicSearchBar
        filters={filters}
        isSearching={isSearching}
        onChange={setFilters}
        onSubmit={search}
      />
      <RoomGrid
        rooms={rooms}
        isSearching={isSearching}
        hasSearched={hasSearched}
        error={error}
        onHold={setSelectedRoom}
      />
      {selectedRoom ? (
        <RoomHoldPanel
          room={selectedRoom}
          checkIn={filters.checkIn}
          checkOut={filters.checkOut}
          guests={filters.guests}
          isHolding={isHolding}
          error={holdError}
          result={holdResult}
          onSubmit={holdRoom}
          onClose={closeHoldPanel}
        />
      ) : null}
    </div>
  );
}
