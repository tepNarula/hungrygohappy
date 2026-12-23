import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { fetchGmapsList, RateLimitedError } from "@/lib/gmaps-core";
import { planGmapsSync } from "@/lib/gmaps-sync-plan";
import { locationColumns, parseAddress } from "@/lib/restaurants";

export const Route = createFileRoute("/api/public/jobs/refresh-gmaps-lists")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: sources, error } = await supabaseAdmin
          .from("gmaps_list_sources")
          .select("id, list_code, gmaps_list_id")
          .order("last_synced_at", { ascending: true, nullsFirst: true })
          .limit(25);
        if (error) return Response.json({ error: error.message }, { status: 500 });

        const summary: Array<{ list: string; added: number; renamed: number; error?: string }> = [];
        for (const src of sources ?? []) {
          try {
            const { places } = await fetchGmapsList(src.gmaps_list_id);
            const { data: existing, error: readError } = await supabaseAdmin
              .from("restaurants")
              .select("id, google_maps_url, name, gmaps_name, gmaps_place_id")
              .eq("list_code", src.list_code);
            if (readError) throw readError;
            const plan = planGmapsSync((existing ?? []).map((r) => ({
              id: r.google_maps_url, googleMapsUrl: r.google_maps_url, name: r.name ?? undefined,
              gmapsName: r.gmaps_name ?? undefined, placeId: r.gmaps_place_id ?? undefined,
            })), places.map((p) => ({ id: p.url, googleMapsUrl: p.url, name: p.name, placeId: p.placeId, ...parseAddress(p.address) })), src.gmaps_list_id);
            // New rows carry parsed location metadata so the spin filter works immediately.
            const inserts = plan.added.map((p) => ({ list_code: src.list_code, google_maps_url: p.googleMapsUrl, name: p.name, gmaps_name: p.gmapsName, source_list_id: src.gmaps_list_id, gmaps_place_id: p.placeId ?? null, ...locationColumns(p) }));
            if (inserts.length) {
              const { error } = await supabaseAdmin.from("restaurants").upsert(inserts, { onConflict: "list_code,google_maps_url", ignoreDuplicates: true });
              if (error) throw error;
            }

            let renamed = 0;
            for (const p of plan.updates) {
              const row = existing?.find((r) => r.google_maps_url === p.googleMapsUrl);
              if (!row) continue;
              let query = supabaseAdmin.from("restaurants").update({ name: p.name ?? null, gmaps_name: p.gmapsName ?? null, source_list_id: src.gmaps_list_id, gmaps_place_id: p.placeId ?? null, ...locationColumns(p) }).eq("id", row.id);
              query = row.name == null ? query.is("name", null) : query.eq("name", row.name);
              const { error } = await query;
              if (error) throw error;
              if (row.name !== (p.name ?? null)) renamed++;
            }
            const { error: syncError } = await supabaseAdmin.from("gmaps_list_sources").update({ last_synced_at: new Date().toISOString() }).eq("id", src.id);
            if (syncError) throw syncError;
            summary.push({ list: src.list_code, added: inserts.length, renamed });
          } catch (e) {
            console.error("refresh list failed", src.gmaps_list_id, e);
            // Record a single summary entry per list; abort remaining queue on upstream 429.
            if (e instanceof RateLimitedError) {
              summary.push({ list: src.list_code, added: 0, renamed: 0, error: "Aborted remaining sync queue due to upstream rate limiting" });
              break;
            } else {
              summary.push({ list: src.list_code, added: 0, renamed: 0, error: String(e) });
            }
          }
        }
        return Response.json({ success: true, summary });
      },
    },
  },
});
