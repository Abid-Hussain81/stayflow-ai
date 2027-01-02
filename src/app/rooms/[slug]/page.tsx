import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { roomTypes } from "@/db/schema";
import { logSearchFailure } from "@/lib/search-diagnostics";
import { RoomDetails } from "@/components/search/RoomDetails";
import "./room-details.css";

type Props = { params: Promise<{ slug: string }> };

async function Room({ params }: Props) {
  const { slug } = await params;
  let room;
  try {
    [room] = await getDatabase().select().from(roomTypes).where(eq(roomTypes.slug, slug)).limit(1);
  } catch (error) {
    logSearchFailure("catalog", error);
    return <main className="wrap py-16"><p role="alert">Room details are temporarily unavailable.</p>
      <Link className="text-link" href="/#rooms">Back to rooms &amp; suites</Link></main>;
  }
  if (!room) notFound();
  return <RoomDetails room={room} />;
}

export default function RoomPage(props: Props) {
  return <Suspense fallback={<main className="wrap py-16" role="status">Loading room details…</main>}>
    <Room {...props} />
  </Suspense>;
}
