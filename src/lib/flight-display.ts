type FlightTimeSource = {
  scheduledDepartureAt: string;
  scheduledArrivalAt: string;
  enteredDepartureLocalText?: string | null;
  enteredArrivalLocalText?: string | null;
  latestDepartureAt?: string | null;
  latestArrivalAt?: string | null;
};

export function flightDurationLabel(source: FlightTimeSource) {
  // FlightAware timestamps include the origin/destination timezone offsets.
  // The entered local text has no timezone and subtracting those strings
  // ignores the timezone difference between airports.
  const departure = source.latestDepartureAt || source.scheduledDepartureAt;
  const arrival = source.latestArrivalAt || source.scheduledArrivalAt;
  const totalMinutes = Math.round(
    (new Date(arrival).getTime() - new Date(departure).getTime()) / 60_000,
  );
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return "";
  const days = Math.floor(totalMinutes / 1_440);
  const hours = Math.floor((totalMinutes % 1_440) / 60);
  const minutes = totalMinutes % 60;
  return [
    days ? `${days} วัน` : "",
    hours ? `${hours} ชม.` : "",
    minutes ? `${minutes} นาที` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
