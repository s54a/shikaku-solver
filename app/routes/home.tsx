import { ShikakuApp } from "@/components/shikaku-app";

export function meta() {
  return [
    { title: "Shikaku solver" },
    {
      name: "description",
      content:
        "Interactive rectangular & cutout Shikaku puzzle solver, screenshot OCR importer, and playable levels.",
    },
  ];
}

export default function Home() {
  return <ShikakuApp />;
}
