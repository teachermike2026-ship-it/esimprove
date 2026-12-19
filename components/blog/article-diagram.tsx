/** A small explaining picture for each blog guide: files in public/blog, text in English like the guides. */
const DIAGRAMS = {
  setup: {
    src: "/blog/esim-setup-steps.svg",
    alt: "Three steps to set up a travel eSIM: check the phone and scan the QR code at home, switch on the eSIM and its data roaming after landing, and keep data roaming off on the home SIM.",
    caption: "How to set up a travel eSIM, before and after the flight.",
  },
  twoLines: {
    src: "/blog/home-sim-and-travel-esim.svg",
    alt: "One phone with two lines: the home SIM keeps the normal number for calls and SMS codes, and the travel eSIM carries mobile data for maps, WhatsApp and browsing.",
    caption: "Two lines in one phone: what each one does while you travel.",
  },
  compare: {
    src: "/blog/esim-roaming-local-sim.svg",
    alt: "Comparison: a travel eSIM is prepaid and set up before the flight, home roaming needs no setup but can bring extra charges, and a local SIM gives a local number but needs a shop visit.",
    caption: "Travel eSIM, home roaming and local SIM side by side.",
  },
  dataUse: {
    src: "/blog/travel-data-examples.svg",
    alt: "Example trips: a light user on a 7-day trip needs about 2 GB, a moderate user on a 10-day trip about 6 to 7 GB, and a heavy user on a 14-day trip about 25 to 27 GB.",
    caption: "Example trips with a 20 to 30% margin. Your own use can differ.",
  },
} as const;

const BY_SLUG: Record<string, keyof typeof DIAGRAMS> = {
  "how-much-data-do-i-need-travel": "dataUse",
  "whatsapp-with-esim-keep-number": "twoLines",
  "use-esim-and-physical-sim-dual-sim": "twoLines",
  "esim-vs-physical-sim-vs-roaming": "compare",
  "esim-vs-roaming-vs-local-sim": "compare",
};

export function ArticleDiagram({ slug }: { slug: string }) {
  const diagram = DIAGRAMS[BY_SLUG[slug] ?? "setup"];
  return (
    <figure className="blog-diagram" lang="en" dir="ltr">
      <img src={diagram.src} alt={diagram.alt} width={720} height={520} loading="lazy" decoding="async" />
      <figcaption>{diagram.caption}</figcaption>
    </figure>
  );
}
