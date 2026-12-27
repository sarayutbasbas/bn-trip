export function splitFlightIdent(ident: string) {
  const normalized = ident.replace(/[\s-]/g, "").toUpperCase();
  // Prefer the two-character IATA designator (TG670 => TG + 670).
  // A three-letter ICAO designator is accepted when the third character is a letter (THA670 => THA + 670).
  const match =
    normalized.match(/^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/) ||
    normalized.match(/^([A-Z]{3})(\d{1,4}[A-Z]?)$/);
  if (!match) throw new Error("invalid_ident");
  return { airlineCode: match[1], flightNumber: match[2] };
}
