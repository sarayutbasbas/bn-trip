import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/src/lib/auth";
import { loadTrip } from "@/src/lib/trip-loaders";
import { TripContentsPage } from "@/src/components/trip-contents-page";
import type { Trip } from "@/src/components/bn-trip-app";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contents ของทริป" };

export default async function TripContentsRoute({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/");
  const { id } = await params;
  const trip = await loadTrip(session, id) as Trip | null;
  if (!trip) notFound();
  return <TripContentsPage trip={{ id: trip.id, name: trip.name, destination: trip.destination, access_role: trip.access_role }} demo={Boolean(session.isDemo)} />;
}
