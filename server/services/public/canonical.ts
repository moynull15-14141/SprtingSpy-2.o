/**
 * The one deterministic serializer used for every cache identity in the public
 * layer (SS-DEV-02G, Batch 5).
 *
 * `JSON.stringify` output depends on property insertion order, so two objects
 * that mean the same thing can serialize differently — which would split cache
 * entries that should be shared, and, worse, let a key look "new" for a
 * configuration that is actually identical. This sorts object keys recursively
 * and drops `undefined`, so equal values always produce an equal string.
 *
 * Array order is PRESERVED: in a layout it carries meaning (resolution order,
 * manual selection order), so two orders are deliberately different identities.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}
