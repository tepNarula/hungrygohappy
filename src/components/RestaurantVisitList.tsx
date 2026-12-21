/**
 * @file src/components/RestaurantVisitList.tsx
 * @description Dedicated, sortable full restaurant visit list component.
 * 
 * Provides:
 * - Interactive bidirectional sorting by Name (A-Z/Z-A), Last Visit, and Rolling Visits.
 * - Read-only view with clickable Google Maps links and localized date formatting.
 * - Comprehensive edit mode featuring:
 *   1. Primary row with dedicated Name, Date picker, Total visits inputs, and Delete triggers.
 *   2. Full-width URL row spanning across all columns (colSpan=4) to maximize horizontal
 *      space for inspecting and modifying long Google Maps URLs.
 */

import { Fragment, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { displayName, isValidGmapsUrl, recentVisitCount, type Restaurant } from "@/lib/restaurants";

type SortKey = "name" | "lastVisit" | "recentVisits";

const inputCls = "w-full rounded border border-input bg-card px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-ring";

export function RestaurantVisitList({
  restaurants,
  editing = false,
  onChange,
}: {
  restaurants: Restaurant[];
  editing?: boolean;
  onChange?: (r: Restaurant[]) => void;
}) {
  const [sort, setSort] = useState<SortKey>("recentVisits");
  const [ascending, setAscending] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  // Compute sorted restaurants based on the active sort key and direction
  const sorted = useMemo(() => {
    const now = new Date();
    return [...restaurants].sort((a, b) => {
      const comparison = sort === "name"
        ? displayName(a).localeCompare(displayName(b))
        : sort === "lastVisit"
          ? (Date.parse(a.lastVisitedAt ?? "") || 0) - (Date.parse(b.lastVisitedAt ?? "") || 0)
          : recentVisitCount(a, now) - recentVisitCount(b, now);
      return (ascending ? comparison : -comparison) || displayName(a).localeCompare(displayName(b));
    });
  }, [restaurants, sort, ascending]);

  // Propagate updates to the parent component
  const update = (id: string, patch: Partial<Restaurant>) =>
    onChange?.(restaurants.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  // Validate and update Google Maps URL, rejecting empty, duplicate, or malformed URLs
  const changeUrl = (r: Restaurant, url: string) => {
    const u = url.trim();
    if (!u || u === r.id || !isValidGmapsUrl(u) || restaurants.some((x) => x.id === u)) return false;
    update(r.id, { id: u, googleMapsUrl: u });
    return true;
  };

  // Helper to render sortable table headers with accessibility attributes
  const heading = (key: SortKey, label: string) => (
    <th scope="col" aria-sort={sort === key ? (ascending ? "ascending" : "descending") : "none"} className="px-2 py-3 text-left align-bottom">
      <Button variant="ghost" className="h-auto max-w-full justify-start whitespace-normal px-0 py-1 text-left text-xs" onClick={() => {
        if (sort === key) setAscending(!ascending);
        else { setSort(key); setAscending(key === "name"); }
      }}>
        {label}{sort === key && (ascending ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </Button>
    </th>
  );

  return (
    <table className="w-full table-fixed text-sm">
      <thead className="border-b">
        <tr>
          {heading("name", "Name")}
          {heading("lastVisit", "Last visit")}
          {heading("recentVisits", editing ? "Total visits" : "Visits · last 3 months")}
          {editing && <th className="w-full" />}
        </tr>
      </thead>
      <tbody>
        {sorted.map((r) => (
          <Fragment key={r.id}>
            {/* Primary Restaurant Information Row */}
            <tr className={editing ? "border-t border-border/40" : "border-b"}>
              <td className="break-words px-2 py-3 align-top">
                {editing ? (
                  <input
                    className={inputCls}
                    aria-label="Name"
                    defaultValue={r.name ?? ""}
                    placeholder={displayName(r)}
                    onBlur={(e) => update(r.id, { name: e.target.value.trim() || undefined })}
                  />
                ) : r.googleMapsUrl ? (
                  <a className="font-medium text-primary underline underline-offset-2" href={r.googleMapsUrl} target="_blank" rel="noopener noreferrer">
                    {displayName(r)}
                  </a>
                ) : (
                  displayName(r)
                )}
              </td>
              <td className="px-2 py-3 align-top text-muted-foreground">
                {editing ? (
                  <input
                    type="date"
                    className={inputCls}
                    aria-label="Last visit"
                    defaultValue={r.lastVisitedAt && Number.isFinite(Date.parse(r.lastVisitedAt)) ? new Date(r.lastVisitedAt).toISOString().slice(0, 10) : ""}
                    onBlur={(e) => update(r.id, { lastVisitedAt: e.target.value ? new Date(e.target.value).toISOString() : undefined })}
                  />
                ) : r.lastVisitedAt && Number.isFinite(Date.parse(r.lastVisitedAt)) ? (
                  new Date(r.lastVisitedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
                ) : (
                  "Never visited"
                )}
              </td>
              <td className="px-2 py-3 align-top tabular-nums">
                {editing ? (
                  <input
                    type="number"
                    min={0}
                    className={inputCls}
                    aria-label="Total visits"
                    defaultValue={r.visits ?? 0}
                    onBlur={(e) => update(r.id, { visits: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                  />
                ) : (
                  recentVisitCount(r)
                )}
              </td>
              {editing && (
                <td className="px-1 py-3 align-top">
                  {confirmId === r.id ? (
                    <div className="flex flex-col gap-1">
                      <Button size="sm" variant="destructive" className="h-7 px-2 text-xs" onClick={() => { onChange?.(restaurants.filter((x) => x.id !== r.id)); setConfirmId(null); }}>
                        Delete
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setConfirmId(null)}>
                        Keep
                      </Button>
                    </div>
                  ) : (
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label={`Delete ${displayName(r)}`} onClick={() => setConfirmId(r.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </td>
              )}
            </tr>

            {/* Extended Full-Width URL Input Row (Only rendered in Edit mode across all 4 columns) */}
            {editing && (
              <tr className="border-b border-border/70 bg-muted/20">
                <td colSpan={4} className="px-2 pb-3 pt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider shrink-0">
                      URL:
                    </span>
                    <input
                      className={`${inputCls} text-xs font-mono`}
                      aria-label="Google Maps URL"
                      defaultValue={r.googleMapsUrl}
                      placeholder="https://maps.google.com/..."
                      onBlur={(e) => {
                        if (!changeUrl(r, e.target.value)) {
                          e.target.value = r.googleMapsUrl;
                        }
                      }}
                    />
                  </div>
                </td>
              </tr>
            )}
          </Fragment>
        ))}
        {sorted.length === 0 && (
          <tr>
            <td colSpan={editing ? 4 : 3} className="py-8 text-center text-muted-foreground">
              No restaurants yet.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}
