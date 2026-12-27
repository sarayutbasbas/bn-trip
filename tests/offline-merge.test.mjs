import assert from "node:assert/strict";
import test from "node:test";
import { fields, mergeFields, mergeResource } from "../frontend/merge.ts";

test("place edits preserve the other device's expenses", () => {
  const base = fields("place", {
    place_name: "A",
    address: "Kyoto",
    cost_items: [{ value: 100 }],
  });
  const local = { ...base, placeName: "B" };
  const remote = { ...base, costItems: [{ value: 200 }] };
  assert.deepEqual(mergeFields(base, local, remote), {
    ...remote,
    placeName: "B",
  });
  assert.equal(
    mergeFields(base, local, { ...remote, placeName: "C" }),
    undefined,
  );
  assert.deepEqual(
    mergeFields(base, local, { ...remote, placeName: "C" }, true),
    { ...remote, placeName: "B" },
  );
});
test("date and time stay together", () => {
  const base = { dayNumber: 1, startTime: "08:00", timeSlot: "morning" };
  assert.equal(
    mergeFields(
      base,
      { ...base, dayNumber: 2 },
      { ...base, startTime: "09:00" },
    ),
    undefined,
  );
});
test("a checklist completion doesn't overwrite a rename", () => {
  const base = fields("check", { title: "Train", completed_at: null });
  assert.deepEqual(
    mergeFields(base, { completed: true }, { ...base, title: "Flight" }),
    { completed: true },
  );
});
test("cards preserve separate changes and stop on a shared field", () => {
  const change = {
    method: "PATCH",
    body: {
      kind: "cards",
      input: { nickname: "Home", brand: "visa", lastFour: "1234" },
      base: JSON.stringify(["Card", "1234", "visa"]),
    },
  };
  const result = mergeResource(
    change,
    JSON.stringify(["Card", "5678", "visa"]),
  );
  assert.equal(result.body.input.lastFour, "5678");
  assert.equal(result.body.input.nickname, "Home");
  assert.equal(
    mergeResource(change, JSON.stringify(["New", "1234", "visa"])),
    undefined,
  );
});
