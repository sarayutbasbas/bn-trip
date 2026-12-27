"use client";

type Loader<T> = () => Promise<T>;

const values = new Map<string, unknown>();
const requests = new Map<string, Promise<unknown>>();

export const flightResourceKey = (tripId: string) => `trip:${tripId}:flights`;
export const insuranceResourceKey = (tripId: string) =>
  `trip:${tripId}:insurance`;
export const accommodationResourceKey = (tripId: string) =>
  `trip:${tripId}:accommodations`;
export const workspaceResourceKey = (tripId: string, tab: string) =>
  `trip:${tripId}:workspace:${tab}`;
export const MASTER_CHECKLIST_RESOURCE_KEY = "account:master-checklist";

export function peekClientResource<T>(key: string) {
  const value = values.get(key) as T | undefined;
  if (value !== undefined) {
    values.delete(key);
    values.set(key, value);
  }
  return value;
}

export function invalidateClientResource(...keys: string[]) {
  for (const key of keys) {
    values.delete(key);
    requests.delete(key);
  }
}

export function invalidateClientResourcesContaining(fragment: string) {
  const matchingKeys = new Set([...values.keys(), ...requests.keys()]);
  invalidateClientResource(
    ...[...matchingKeys].filter((key) => key.includes(fragment)),
  );
}

export function loadClientResource<T>(
  key: string,
  loader: Loader<T>,
  force = false,
) {
  if (!force) {
    const cached = peekClientResource<T>(key);
    if (cached !== undefined) return Promise.resolve(cached);
    const pending = requests.get(key) as Promise<T> | undefined;
    if (pending) return pending;
  }
  const request = loader()
    .then((result) => {
      if (requests.get(key) === request) {
        values.set(key, result);
        if (values.size > 48) values.delete(values.keys().next().value!);
      }
      return result;
    })
    .finally(() => {
      if (requests.get(key) === request) requests.delete(key);
    });
  requests.set(key, request);
  return request;
}
