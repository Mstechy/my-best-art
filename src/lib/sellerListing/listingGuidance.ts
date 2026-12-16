export type SellerListingGuidance = {
  title: string;
  summary: string;
  buyerChecklist: string[];
  photoChecklist: string[];
  optionHint: string;
};

const DEFAULT_GUIDANCE: SellerListingGuidance = {
  title: "Make the listing easy to compare",
  summary: "Add facts a buyer can verify, then use Options for combinations with different prices, stock, sizes, or colours.",
  buyerChecklist: [
    "Use the exact product type, brand, condition, and material where applicable.",
    "Add dimensions or compatibility details when they affect the buying decision.",
    "Keep price, stock, and variant values in Options when they differ by configuration.",
  ],
  photoChecklist: [
    "Use a clear primary image with the complete product visible.",
    "Add close-ups, another angle, packaging, and any visible flaw or wear.",
  ],
  optionHint: "If a colour, size, or configuration has a different price or stock level, add it as an option rather than hiding the difference in the description.",
};

const GUIDANCE_BY_TYPE: Record<string, SellerListingGuidance> = {
  shoes: {
    title: "Footwear listing checklist",
    summary: "Help buyers choose the right pair by showing the exact footwear type, size system, fit-relevant facts, and condition.",
    buyerChecklist: [
      "Confirm the gender or age group, shoe size system, colour, and material.",
      "Describe the sole material, closure, intended occasion, and any fit or sizing note.",
      "Use Options for each size or colour when stock or price differs.",
    ],
    photoChecklist: [
      "Show the pair together as the primary image, with left and right shoes visible.",
      "Add side, top, heel, outsole, size label, packaging, and close-ups of wear or defects.",
    ],
    optionHint: "Create one SKU per size/colour combination when inventory is tracked separately; do not put all sizes into one free-text field.",
  },
  sneakers: {
    title: "Sneaker listing checklist",
    summary: "Identify the sneaker clearly and give buyers the activity, fit, and condition information they need before ordering.",
    buyerChecklist: [
      "State the activity or use: lifestyle, running, training, basketball, football, or other.",
      "Confirm size system, upper material, sole material, closure, colour, and condition.",
      "Use Options for each size and colour with its own stock quantity.",
    ],
    photoChecklist: [
      "Show both shoes and the silhouette clearly in the primary image.",
      "Add side profile, outsole tread, tongue/label, heel, box, and any wear close-up.",
    ],
    optionHint: "A sneaker size is a purchasable configuration. Keep it in Options so buyers see the available size and stock instead of guessing from the description.",
  },
  slides: {
    title: "Slides listing checklist",
    summary: "Slides are size-led products. Make the style, fit, sole, and size availability obvious before a buyer adds them to a cart.",
    buyerChecklist: [
      "Choose the slide style: pool, casual, recovery, platform, or other.",
      "Add size system, footbed/upper material, sole material, colour, and condition.",
      "Record each size and colour as an option when inventory differs.",
    ],
    photoChecklist: [
      "Show the complete pair from above and from the side.",
      "Add sole tread, strap/upper detail, size label, packaging, and any marks.",
    ],
    optionHint: "Do not list all sizes as one sentence. Add size/colour combinations as separate options so unavailable sizes can be disabled accurately.",
  },
  sandals: {
    title: "Sandal listing checklist",
    summary: "Show how the sandal is worn and fastened so buyers can understand the fit and intended use.",
    buyerChecklist: [
      "Add sandal style, size system, strap or closure, material, sole material, colour, and condition.",
      "State whether it is casual, formal, beach, sport, or another use when relevant.",
      "Use Options for colour and size combinations that have separate stock.",
    ],
    photoChecklist: [
      "Show the pair, top view, side profile, fastening, and outsole.",
      "Photograph size/brand labels and disclose scratches, worn soles, or missing accessories.",
    ],
    optionHint: "Use one option row for each size/colour combination; buyers should never need to message you to discover whether their size is available.",
  },
  boots: {
    title: "Boot listing checklist",
    summary: "Boot buyers need the style, shaft height, fit, materials, and sole details before purchase.",
    buyerChecklist: [
      "Add boot style, shaft height, size system, upper and sole material, closure, colour, and condition.",
      "Include waterproofing or lining only when it is a verified product fact.",
      "Use Options for size/colour combinations with separate stock.",
    ],
    photoChecklist: [
      "Show the full pair standing upright, side profile, sole, heel, and fastening.",
      "Add close-ups of leather, stitching, label, packaging, and visible wear.",
    ],
    optionHint: "Keep shaft height and fit information in the details; keep sellable size/colour combinations in Options.",
  },
  "formal-shoes": {
    title: "Formal shoe listing checklist",
    summary: "Formal shoes should make the style, material, size, finish, and occasion clear at a glance.",
    buyerChecklist: [
      "State Oxford, Derby, monk strap, loafer-style, or the verified formal style.",
      "Add size system, material, sole, closure, colour, finish, and condition.",
      "Use Options for size/colour combinations with separate stock.",
    ],
    photoChecklist: [
      "Show the pair, toe shape, side profile, heel, sole, and fastening.",
      "Show the size label and disclose scuffs, creases, or sole wear for used pairs.",
    ],
    optionHint: "Keep style as a product detail and the actual purchasable sizes/colours as Options.",
  },
  heels: {
    title: "Heels listing checklist",
    summary: "Buyers need heel height and style information as well as the usual size, material, colour, and condition facts.",
    buyerChecklist: [
      "Add heel height, heel style, size system, material, closure, colour, occasion, and condition.",
      "Describe sizing only from a verified measurement or the seller's size chart.",
      "Use Options for each available size and colour.",
    ],
    photoChecklist: [
      "Show the complete pair, heel profile, sole, fastening, and toe shape.",
      "Add close-ups of the heel tip, size label, packaging, and any defect.",
    ],
    optionHint: "Never imply that every size is available. Options should reflect the actual stock you can fulfil.",
  },
  flats: {
    title: "Flats listing checklist",
    summary: "Make the flat style, size, material, comfort-related construction, and condition easy to compare.",
    buyerChecklist: [
      "Add flat style, size system, material, closure, colour, occasion, and condition.",
      "Include sole material and any verified fit or lining detail.",
      "Use Options for sizes and colours with separate stock.",
    ],
    photoChecklist: [
      "Show the pair from above, side, heel, toe, and outsole.",
      "Show the size/brand label, packaging, and any wear or flaw.",
    ],
    optionHint: "Use Options for the sizes a buyer can actually select, not a comma-separated size list in the title.",
  },
  "school-shoes": {
    title: "School shoe listing checklist",
    summary: "Parents need a clear size, school-level, uniform-colour, material, and condition view before ordering.",
    buyerChecklist: [
      "Add school level, uniform colour, size system, material, sole, closure, and condition.",
      "State whether the pair is new or used and show wear honestly.",
      "Use Options for each size and colour available.",
    ],
    photoChecklist: [
      "Show both shoes, sole, fastening, size label, and the actual colour in natural light.",
      "Add close-ups of scuffs, worn soles, stitching, and packaging.",
    ],
    optionHint: "Size availability should be selectable and stock-controlled, especially for school-season demand.",
  },
  bags: {
    title: "Bag listing checklist",
    summary: "A bag listing should tell buyers what kind of bag it is, what it holds, how it closes, and how it is carried.",
    buyerChecklist: [
      "Choose the bag type, then add brand, material, colour, dimensions, closure, strap, capacity, and condition.",
      "State laptop compatibility or compartment details when the bag is designed for them.",
      "Use Options for colours or sizes with different stock or prices.",
    ],
    photoChecklist: [
      "Show the full front of the bag as the primary image on a clean background.",
      "Add back, side, inside compartments, hardware, strap/handles, dimensions, packaging, and flaws.",
    ],
    optionHint: "The bag type belongs in the product type/details. Colour or size combinations that can sell out belong in Options.",
  },
  backpacks: {
    title: "Backpack listing checklist",
    summary: "Backpack buyers need capacity, laptop fit, compartment layout, straps, and dimensions—not just a lifestyle photo.",
    buyerChecklist: [
      "Add laptop compatibility, dimensions, capacity, compartment count, back support, strap type, material, and closure.",
      "State the measured laptop size it fits; do not infer compatibility from a product name.",
      "Use Options for colour or size variants with separate stock.",
    ],
    photoChecklist: [
      "Show the front, back straps, side profile, and the bag opened with compartments visible.",
      "Add a dimension reference, laptop compartment, zips/hardware, label, and any wear.",
    ],
    optionHint: "Laptop compatibility is a detail; colour/size combinations with separate inventory should be Options.",
  },
  "tote-bags": {
    title: "Tote bag listing checklist",
    summary: "Tote buyers care about handle drop, capacity, opening, dimensions, and what the bag can carry.",
    buyerChecklist: [
      "Add handle style, top closure, dimensions, capacity, material, colour, and occasion.",
      "Describe an open top or closure accurately and include interior pockets when available.",
      "Use Options for colours or sizes that have separate stock.",
    ],
    photoChecklist: [
      "Show the front, side profile, handles, open interior, base, and closure/hardware.",
      "Add a dimension reference and disclose stains, scratches, or loose stitching.",
    ],
    optionHint: "Keep tote style and capacity in details; use Options only for purchasable variants.",
  },
  "laptop-bags": {
    title: "Laptop bag listing checklist",
    summary: "Laptop bag buyers need measured device compatibility, padding, dimensions, and compartment information.",
    buyerChecklist: [
      "Add compatible laptop size, padded compartment, dimensions, material, closure, strap, and capacity.",
      "State whether the measurement is for the device or the compartment.",
      "Use Options for colour or size combinations with separate stock.",
    ],
    photoChecklist: [
      "Show the bag front, side, inside padded compartment, handles/strap, and hardware.",
      "Add a measurement reference and show the interior label or any wear.",
    ],
    optionHint: "Do not make buyers guess from a 15-inch label. Add the measured compatibility detail and real selectable variants.",
  },
  "travel-bags": {
    title: "Travel bag listing checklist",
    summary: "Travel bags need capacity, dimensions, expansion, compartments, and travel hardware information.",
    buyerChecklist: [
      "Add dimensions, capacity, closure, strap, travel features, expandability, material, and condition.",
      "Describe wheels, trolley sleeve, locks, and compartments only when present and verified.",
      "Use Options for colour or size variants with separate stock.",
    ],
    photoChecklist: [
      "Show the complete bag, base, handles, straps, inside compartments, and travel hardware.",
      "Add a dimension reference, expanded/unexpanded view, label, and visible flaws.",
    ],
    optionHint: "Keep capacity and travel features in details; use Options for the actual sellable size/colour combinations.",
  },
  handbags: {
    title: "Handbag listing checklist",
    summary: "Handbag buyers need the silhouette, carry style, dimensions, closure, compartments, and condition.",
    buyerChecklist: [
      "Add style, dimensions, material, colour, closure, strap/handle type, pocket count, and occasion.",
      "State whether the strap is included and disclose condition of corners, handles, and hardware.",
      "Use Options for colours or sizes with separate stock.",
    ],
    photoChecklist: [
      "Show the front, back, base, side profile, inside, handles/strap, and hardware.",
      "Add a dimension reference and show the brand label or any wear clearly.",
    ],
    optionHint: "Style is a product detail; selectable colour/size variants need their own option rows and stock.",
  },
  "crossbody-bags": {
    title: "Crossbody bag listing checklist",
    summary: "Crossbody buyers need strap adjustability, drop length, capacity, compartments, and closure information.",
    buyerChecklist: [
      "Add strap type/drop, dimensions, material, colour, closure, pocket count, and occasion.",
      "Measure the strap drop when it affects how the bag is worn.",
      "Use Options for colours or sizes with separate stock.",
    ],
    photoChecklist: [
      "Show the bag front, back, side, strap fully extended, inside, and hardware.",
      "Add a dimension/strap reference and disclose scuffs or missing parts.",
    ],
    optionHint: "Keep strap measurements in details; keep sellable colour/size combinations in Options.",
  },
  clutches: {
    title: "Clutch listing checklist",
    summary: "Clutch buyers need the occasion, size, closure, capacity, strap details, and material.",
    buyerChecklist: [
      "Add clutch style, dimensions, material, colour, closure, wrist strap, and occasion.",
      "Say whether a chain or wrist strap is included and show the interior capacity.",
      "Use Options for colours or sizes with separate stock.",
    ],
    photoChecklist: [
      "Show the front, back, open interior, closure, chain/wrist strap, and base.",
      "Add a dimension reference and disclose scratches or worn corners.",
    ],
    optionHint: "Use Options for actual sellable variants; keep included straps and capacity in the details.",
  },
  wallets: {
    title: "Wallet listing checklist",
    summary: "Wallet buyers compare type, card capacity, compartments, dimensions, material, and closure.",
    buyerChecklist: [
      "Add wallet type, card slots, coin pocket, dimensions, material, colour, closure, and condition.",
      "Count card slots and describe compartments accurately from the actual wallet.",
      "Use Options for colours or sizes with separate stock.",
    ],
    photoChecklist: [
      "Show the closed wallet, open interior, card slots, coin pocket, closure, and edges.",
      "Add a scale/dimension reference and disclose scratches, peeling, or stains.",
    ],
    optionHint: "Capacity details belong in the wallet fields; colour variants with separate stock belong in Options.",
  },
};

export function getSellerListingGuidance(
  categorySlug: string | undefined,
  productTypeKey: string | undefined,
  productTypeLabel?: string,
): SellerListingGuidance {
  const key = productTypeKey || categorySlug || "";
  const guidance = GUIDANCE_BY_TYPE[key];

  if (guidance) return guidance;
  if (categorySlug === "shoes") return GUIDANCE_BY_TYPE.shoes;
  if (categorySlug === "bags" || categorySlug === "fashion") return GUIDANCE_BY_TYPE.bags;

  return productTypeLabel
    ? { ...DEFAULT_GUIDANCE, title: `${productTypeLabel} listing checklist` }
    : DEFAULT_GUIDANCE;
}
