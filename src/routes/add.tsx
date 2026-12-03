import { createFileRoute } from "@tanstack/react-router";
import { AddPage } from "@/components/AddPage";

export const Route = createFileRoute("/add")({
  validateSearch: (search: Record<string, unknown>) => ({
    gmapslink: typeof search["gmapslink"] === "string" ? search["gmapslink"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Add to Default List — HungryGoHappy" },
      { name: "description", content: "Add a restaurant to your lunch picker from a Google Maps link." },
      { property: "og:title", content: "Add to Default List — HungryGoHappy" },
      { property: "og:description", content: "Add a restaurant to your lunch picker from a Google Maps link." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Add,
});

function Add() {
  const { gmapslink } = Route.useSearch();
  return <AddPage list="default" gmapslink={gmapslink} />;
}
