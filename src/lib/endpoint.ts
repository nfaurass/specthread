import type { Endpoint, HttpMethod } from "./types";

export interface TagGroup {
  tag: string;
  endpoints: Endpoint[];
}

/** Filter endpoints by a search needle + active methods, then group by tag. */
export function filterAndGroupEndpoints(
  endpoints: Endpoint[],
  filter: string,
  methods: HttpMethod[]
): TagGroup[] {
  const needle = filter.trim().toLowerCase();
  const matched = endpoints.filter((e) => {
    if (methods.length > 0 && !methods.includes(e.method)) return false;
    if (!needle) return true;
    return (
      e.path.toLowerCase().includes(needle) ||
      e.method.toLowerCase().includes(needle) ||
      e.tag.toLowerCase().includes(needle) ||
      (e.summary?.toLowerCase().includes(needle) ?? false)
    );
  });

  const byTag = new Map<string, Endpoint[]>();
  for (const endpoint of matched) {
    const list = byTag.get(endpoint.tag) ?? [];
    list.push(endpoint);
    byTag.set(endpoint.tag, list);
  }
  return [...byTag.entries()].map(([tag, list]) => ({ tag, endpoints: list }));
}
