import { createFileRoute } from "@tanstack/react-router";
import { RoulettePage } from "@/components/RoulettePage";
import { normalizeListCode } from "@/lib/restaurants";

export const Route = createFileRoute("/$list/")({
  validateSearch: (search: Record<string, unknown>): { view?: string | undefined } => ({
    view: typeof search["view"] === "string" ? search["view"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "HungryGoHappy — Where to go for lunch today?" },
      {
        name: "description",
        content:
          "Can't decide where to eat? Spin the HungryGoHappy wheel and let fate pick your lunch spot.",
      },
      { property: "og:title", content: "HungryGoHappy" },
      {
        property: "og:description",
        content: "Let fate pick your lunch spot.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const { view } = Route.useSearch();
  const { list } = Route.useParams();
  return <RoulettePage key={list} list={normalizeListCode(list)} initialView={view} />;
}
