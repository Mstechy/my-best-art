export type CategoryAttribute = {
  key: string;
  label: string;
  placeholder?: string;
  helpText?: string;
  type?: "text" | "textarea" | "select" | "multiselect" | "number" | "boolean" | "date" | "url";
  options?: string[];
  required?: boolean;
  unit?: string;
  validation?: {
    minLength?: number;
    maxLength?: number;
    minValue?: number;
    maxValue?: number;
  };
};

export type ProductTypeConfig = {
  key: string;
  label: string;
  subcategory?: string;
  fields: CategoryAttribute[];
  filters?: string[];
  requiredFields?: string[];
};

export type CategoryConfig = {
  title: string;
  aliases: string[];
  fields: CategoryAttribute[];
  filters: string[];
  productTypes: ProductTypeConfig[];
  supportsWarranty?: boolean;
};

const conditionField: CategoryAttribute = { key: "condition", label: "Condition", type: "select", options: ["New", "Used", "Refurbished"], required: true };
const genderField: CategoryAttribute = { key: "gender", label: "Gender", type: "select", options: ["Women", "Men", "Unisex", "Kids"], required: true };
const colorField: CategoryAttribute = { key: "color", label: "Color", placeholder: "Black, white, blue", required: true };
const brandField: CategoryAttribute = { key: "brand", label: "Brand", placeholder: "Brand or maker", required: true };

const apparelFields = (extra: CategoryAttribute[] = []): CategoryAttribute[] => [
  brandField,
  genderField,
  { key: "size", label: "Size", placeholder: "S, M, L, XL", required: true },
  colorField,
  { key: "material", label: "Fabric / Material", placeholder: "Cotton, linen, polyester", required: true },
  { key: "fit", label: "Fit", placeholder: "Slim, regular, oversized" },
  { key: "sleeveType", label: "Sleeve Type", placeholder: "Short sleeve, long sleeve" },
  { key: "pattern", label: "Pattern", placeholder: "Plain, graphic, striped" },
  { key: "season", label: "Season", placeholder: "Summer, winter, all season" },
  { key: "careInstructions", label: "Care Instructions", placeholder: "Machine wash cold" },
  ...extra,
];

const shoeFields = (label = "Shoe Size"): CategoryAttribute[] => [
  brandField,
  genderField,
  { key: "shoeSize", label, placeholder: "US 10, EU 43, UK 9", required: true },
  colorField,
  { key: "material", label: "Material", placeholder: "Leather, canvas, mesh", required: true },
  { key: "soleMaterial", label: "Sole Material", placeholder: "Rubber, EVA, leather" },
  { key: "closureType", label: "Closure Type", placeholder: "Lace-up, slip-on, buckle" },
  { key: "occasion", label: "Occasion", placeholder: "Casual, formal, sports" },
  conditionField,
];

const bagFields = (extra: CategoryAttribute[] = [], includeBagType = true): CategoryAttribute[] => [
  brandField,
  ...(includeBagType
    ? [{ key: "bagType", label: "Bag Type", type: "select", options: ["Handbag", "Backpack", "Crossbody", "Tote", "Travel bag", "Laptop bag", "Clutch", "Wallet", "Other"], required: true } satisfies CategoryAttribute]
    : []),
  { key: "material", label: "Material", placeholder: "Leather, canvas, nylon", required: true },
  colorField,
  { key: "dimensions", label: "Dimensions", placeholder: "30 x 20 x 10 cm", required: true },
  { key: "closureType", label: "Closure Type", placeholder: "Zip, magnetic, buckle" },
  { key: "strapType", label: "Strap Type", placeholder: "Adjustable, chain, crossbody" },
  { key: "capacity", label: "Capacity", placeholder: "Fits a 15-inch laptop, 20L" },
  { key: "occasion", label: "Occasion", placeholder: "Work, travel, casual" },
  conditionField,
  ...extra,
];

const homeFields = (extra: CategoryAttribute[] = []): CategoryAttribute[] => [
  { key: "material", label: "Material", placeholder: "Wood, ceramic, cotton", required: true },
  { key: "dimensions", label: "Dimensions", placeholder: "40 x 60 x 10 cm", required: true },
  colorField,
  { key: "weight", label: "Weight", placeholder: "2kg" },
  { key: "style", label: "Style", placeholder: "Modern, vintage, minimalist" },
  { key: "roomType", label: "Room", placeholder: "Living room, bedroom, kitchen" },
  ...extra,
];

const simpleType = (
  key: string,
  label: string,
  subcategory: string,
  fields: CategoryAttribute[],
  filters?: string[],
  requiredFields?: string[]
): ProductTypeConfig => ({
  key,
  label,
  subcategory,
  fields,
  filters,
  requiredFields,
});

// Phones are high-consideration products. These attributes make a 256GB iPhone
// listing comparable and trustworthy without collecting sensitive serial/IMEI
// values that should never be displayed publicly.
const phoneFields = (): CategoryAttribute[] => [
  { key: "brand", label: "Brand", placeholder: "Apple, Samsung, Xiaomi", required: true },
  { key: "model", label: "Model", placeholder: "iPhone 15 Pro, Galaxy S24", required: true },
  { key: "storage", label: "Storage", placeholder: "256GB, or Varies by variant", required: true },
  { key: "color", label: "Colour", placeholder: "Natural Titanium, or Varies by variant", required: true },
  { key: "ram", label: "RAM", placeholder: "8GB" },
  { key: "processor", label: "Processor", placeholder: "A17 Pro, Snapdragon 8 Gen 3" },
  { key: "screenSize", label: "Screen size", placeholder: "6.1 inches" },
  { key: "displayType", label: "Display type", placeholder: "OLED, AMOLED, LCD" },
  { key: "displayResolution", label: "Display resolution", placeholder: "2556 x 1179, 1080 x 2400" },
  { key: "refreshRate", label: "Refresh rate", placeholder: "60Hz, 120Hz" },
  { key: "mainCamera", label: "Main camera", placeholder: "48MP wide + 12MP ultrawide" },
  { key: "frontCamera", label: "Front camera", placeholder: "12MP" },
  { key: "battery", label: "Battery capacity", placeholder: "3274mAh" },
  { key: "charging", label: "Charging", placeholder: "USB-C 20W, wireless charging" },
  { key: "waterResistance", label: "Water / dust resistance", placeholder: "IP68, not rated" },
  { key: "marketRegion", label: "Market / model region", placeholder: "Global, US, EU, Nigeria" },
  { key: "batteryHealth", label: "Battery health", type: "select", options: ["New / not applicable", "100%", "90–99%", "80–89%", "Below 80%"], required: true },
  { key: "operatingSystem", label: "Operating system", placeholder: "iOS 18, Android 15", required: true },
  { key: "connectivity", label: "Connectivity", type: "select", options: ["Wi-Fi only (no mobile network)", "Wi-Fi + cellular mobile data", "Cellular mobile data + Wi-Fi", "Unknown"], required: true, helpText: "Choose Wi-Fi only for devices that cannot use a SIM or eSIM." },
  { key: "network", label: "Mobile network support", type: "select", options: ["No mobile network (Wi-Fi-only)", "2G / 3G", "4G LTE", "5G", "4G LTE + 5G", "Unknown"], required: true, helpText: "For Wi-Fi-only devices, choose No mobile network." },
  { key: "simType", label: "SIM / cellular support", type: "select", options: ["No SIM or eSIM support (Wi-Fi-only)", "Single physical SIM", "Dual physical SIM", "eSIM only", "Physical SIM + eSIM", "Dual physical SIM + eSIM", "Unknown"], required: true, helpText: "This tells buyers whether they can insert a SIM or activate an eSIM." },
  { key: "carrierStatus", label: "Carrier / network lock (optional)", type: "select", options: ["Factory unlocked", "Locked to a carrier", "Unknown - not tested", "Not applicable - Wi-Fi-only"], helpText: "Only complete this when the device has cellular capability. Do not guess." },
  { key: "activationLockStatus", label: "Account / activation lock (optional)", type: "select", options: ["No account lock - ready for new owner", "Account lock enabled", "Unknown - not checked", "Not applicable - device has no account lock feature", "Not applicable - new sealed device"], helpText: "Use this for iCloud, Google/FRP, or similar account locks when applicable. Never publish an IMEI or serial number." },
  { key: "cosmeticCondition", label: "Cosmetic condition", type: "select", options: ["New / sealed", "Excellent", "Good", "Fair"], required: true },
  conditionField,
  { key: "accessoriesIncluded", label: "Included in the box", placeholder: "Phone, USB-C cable, original box" },
  { key: "warranty", label: "Warranty", placeholder: "Manufacturer or seller warranty" },
];

// Laptops are comparison-heavy products. Required fields stay focused on the
// facts that determine whether two configurations are actually comparable;
// ports, webcam, weight, and battery details remain available without forcing
// sellers to invent values they cannot verify.
const laptopFields = (): CategoryAttribute[] => [
  { key: "brand", label: "Brand", placeholder: "Apple, Lenovo, HP, Dell", required: true },
  { key: "model", label: "Model", placeholder: "MacBook Air M3, ThinkPad T14 Gen 5", required: true },
  { key: "processor", label: "Processor", placeholder: "Apple M3, Intel Core Ultra 7, Ryzen 7", required: true },
  { key: "ram", label: "RAM", placeholder: "8GB, 16GB, 32GB", required: true },
  { key: "storage", label: "Storage capacity", placeholder: "512GB, 1TB", required: true },
  { key: "storageType", label: "Storage type", type: "select", options: ["SSD", "NVMe SSD", "eMMC", "HDD", "Hybrid", "Unknown"], required: true },
  { key: "storageInterface", label: "Storage interface", placeholder: "PCIe NVMe Gen 4, SATA III" },
  { key: "processorGeneration", label: "Processor generation / model number", placeholder: "13th Gen i7-1360P, Ryzen 7 8845HS" },
  { key: "memoryType", label: "Memory type", placeholder: "LPDDR5, DDR5 SODIMM" },
  { key: "memorySpeed", label: "Memory speed", placeholder: "5200MHz, 6400MHz" },
  { key: "screenSize", label: "Screen size", placeholder: "13.6 inches, 15.6 inches", required: true },
  { key: "displayResolution", label: "Display resolution", placeholder: "1920 x 1080, 2560 x 1600", required: true },
  { key: "displayType", label: "Display panel", type: "select", options: ["IPS LCD", "OLED", "Mini-LED", "TN", "VA", "Other / unknown"] },
  { key: "touchscreen", label: "Touchscreen", type: "select", options: ["Yes", "No", "Unknown"] },
  { key: "refreshRate", label: "Refresh rate", placeholder: "60Hz, 120Hz" },
  { key: "graphics", label: "Graphics / GPU", placeholder: "Integrated graphics, RTX 4060", required: true },
  { key: "gpuMemory", label: "Dedicated GPU memory", placeholder: "4GB GDDR6, Shared / integrated" },
  { key: "operatingSystem", label: "Operating system", placeholder: "Windows 11, macOS, ChromeOS, No OS", required: true },
  { key: "ports", label: "Ports", placeholder: "USB-C, USB-A, HDMI, headphone jack" },
  { key: "wireless", label: "Wireless", placeholder: "Wi-Fi 6E, Bluetooth 5.3" },
  { key: "webcam", label: "Webcam", placeholder: "1080p, 720p, IR camera" },
  { key: "keyboardLayout", label: "Keyboard layout", placeholder: "US QWERTY, UK QWERTY" },
  { key: "batteryCapacity", label: "Battery capacity", placeholder: "52.6Wh" },
  { key: "batteryHealth", label: "Battery health", type: "select", options: ["New / not applicable", "Excellent", "Good", "Fair", "Below 80%", "Unknown - not tested"] },
  { key: "cosmeticCondition", label: "Cosmetic condition", type: "select", options: ["New / sealed", "Excellent", "Good", "Fair"], required: true },
  conditionField,
  { key: "color", label: "Colour", placeholder: "Silver, black, blue" },
  { key: "weight", label: "Weight", placeholder: "1.24kg" },
  { key: "accessoriesIncluded", label: "Included in the box", placeholder: "Laptop, charger, original box" },
  { key: "warranty", label: "Warranty", placeholder: "Manufacturer or seller warranty" },
];

export const CATEGORY_CONFIGS: Record<string, CategoryConfig> = {
  electronics: {
    title: "Electronics Specifications",
    aliases: ["electronics", "computers", "gaming", "home-appliances", "phones-accessories", "phones-and-accessories"],
    filters: ["brand", "condition", "storage", "ram", "warranty"],
    fields: [
      { key: "brand", label: "Brand", placeholder: "Apple, Samsung, Sony" },
      { key: "model", label: "Model", placeholder: "iPhone 15, PlayStation 5" },
      { key: "condition", label: "Condition", type: "select", options: ["New", "Used", "Refurbished"] },
      { key: "storage", label: "Storage", placeholder: "128GB, 1TB" },
      { key: "ram", label: "RAM", placeholder: "8GB, 16GB" },
      { key: "color", label: "Color", placeholder: "Black, Silver" },
      { key: "warranty", label: "Warranty", placeholder: "1 Year, Seller warranty" },
      { key: "voltage", label: "Voltage", placeholder: "110V, 220V, Dual voltage" },
      { key: "accessoriesIncluded", label: "Accessories Included", placeholder: "Charger, cable, case" },
    ],
    productTypes: [
      {
        key: "mobile-phones",
        label: "Mobile Phones",
        filters: ["brand", "storage", "ram", "operatingSystem", "condition"],
        fields: phoneFields(),
        requiredFields: ["brand", "model", "storage", "color", "batteryHealth", "operatingSystem", "connectivity", "network", "simType", "cosmeticCondition", "condition"],
      },
      {
        key: "laptops",
        label: "Laptops & Computers",
        filters: ["brand", "processor", "ram", "storage", "condition"],
        fields: laptopFields(),
        requiredFields: ["brand", "model", "processor", "ram", "storage", "storageType", "screenSize", "displayResolution", "graphics", "operatingSystem", "cosmeticCondition", "condition"],
      },
      {
        key: "audio",
        label: "Audio & Accessories",
        fields: [
          { key: "brand", label: "Brand", placeholder: "Sony, JBL, Bose" },
          { key: "model", label: "Model", placeholder: "WH-1000XM5" },
          { key: "connectivity", label: "Connectivity", placeholder: "Bluetooth, USB-C, 3.5mm" },
          { key: "battery", label: "Battery Life", placeholder: "30 hours" },
          { key: "color", label: "Color", placeholder: "Black, Silver" },
          { key: "condition", label: "Condition", type: "select", options: ["New", "Used", "Refurbished"] },
          { key: "warranty", label: "Warranty", placeholder: "6 Months, 1 Year" },
        ],
      },
    ],
  },
  fashion: {
    title: "Fashion Details",
    aliases: ["fashion", "clothing", "bags", "glasses"],
    filters: ["brand", "gender", "size", "color", "material"],
    supportsWarranty: false,
    fields: [
      { key: "brand", label: "Brand", placeholder: "Nike, Zara, Unbranded" },
      { key: "gender", label: "Gender", type: "select", options: ["Women", "Men", "Unisex", "Kids"] },
      { key: "size", label: "Size", placeholder: "S, M, L, XL, 42" },
      { key: "material", label: "Material", placeholder: "Cotton, leather, silk" },
      { key: "color", label: "Color", placeholder: "Blue, Black" },
      { key: "fit", label: "Fit", placeholder: "Slim, Regular, Oversized" },
      { key: "sleeveType", label: "Sleeve Type", placeholder: "Short sleeve, Long sleeve" },
      { key: "season", label: "Season", placeholder: "Summer, Winter, All season" },
    ],
    productTypes: [
      {
        key: "t-shirts",
        label: "T-Shirts",
        filters: ["brand", "gender", "size", "color", "material"],
        fields: [
          { key: "brand", label: "Brand", placeholder: "Nike, Zara, Unbranded" },
          { key: "gender", label: "Gender", type: "select", options: ["Women", "Men", "Unisex", "Kids"] },
          { key: "size", label: "Size", placeholder: "S, M, L, XL" },
          { key: "color", label: "Color", placeholder: "Black, White" },
          { key: "material", label: "Material", placeholder: "Cotton, polyester blend" },
          { key: "fit", label: "Fit", placeholder: "Slim, Regular, Oversized" },
          { key: "sleeveLength", label: "Sleeve Length", placeholder: "Short sleeve, Long sleeve" },
          { key: "neckStyle", label: "Neck Style", placeholder: "Crew neck, V-neck" },
          { key: "pattern", label: "Pattern", placeholder: "Plain, striped, graphic" },
          { key: "season", label: "Season", placeholder: "Summer, All season" },
          { key: "careInstructions", label: "Care Instructions", placeholder: "Machine wash cold" },
        ],
      },
      {
        key: "bags",
        label: "Bags",
        subcategory: "Bags",
        filters: ["brand", "bagType", "material", "color", "condition"],
        fields: bagFields(),
        requiredFields: ["brand", "bagType", "material", "color", "dimensions", "condition"],
      },
      ...[
        ["handbags", "Handbags", [{ key: "style", label: "Style", placeholder: "Structured, hobo, satchel" }, { key: "pocketCount", label: "Pocket count", placeholder: "2 main compartments, 1 inner pocket" }]],
        ["backpacks", "Backpacks", [{ key: "laptopSize", label: "Laptop compatibility", placeholder: "Fits a 15-inch laptop", required: true }, { key: "compartmentCount", label: "Compartments", placeholder: "Main compartment plus 2 pockets" }, { key: "backSupport", label: "Back support", placeholder: "Padded back panel, ventilation" }]],
        ["crossbody-bags", "Crossbody Bags", [{ key: "strapDrop", label: "Strap drop", placeholder: "Adjustable, 55 cm" }, { key: "pocketCount", label: "Pocket count", placeholder: "Main compartment plus front pocket" }]],
        ["tote-bags", "Tote Bags", [{ key: "handleStyle", label: "Handle style", placeholder: "Shoulder, top handle" }, { key: "openTop", label: "Top closure", type: "select", options: ["Open top", "Zip closure", "Magnetic closure", "Other"] }]],
        ["travel-bags", "Travel Bags", [{ key: "luggageFeature", label: "Travel feature", placeholder: "Trolley sleeve, lock, wheels" }, { key: "expandable", label: "Expandable", type: "select", options: ["Yes", "No", "Unknown"] }]],
        ["laptop-bags", "Laptop Bags", [{ key: "laptopSize", label: "Laptop size", placeholder: "13-inch, 15-inch, 16-inch", required: true }, { key: "paddedCompartment", label: "Padded compartment", type: "select", options: ["Yes", "No", "Unknown"] }]],
        ["clutches", "Clutches", [{ key: "style", label: "Style", placeholder: "Envelope, evening, wristlet" }, { key: "wristlet", label: "Wrist strap", type: "select", options: ["Included", "Not included", "Unknown"] }]],
        ["wallets", "Wallets", [{ key: "walletType", label: "Wallet type", placeholder: "Bifold, card holder, zip wallet", required: true }, { key: "cardSlots", label: "Card slots", placeholder: "6 card slots" }, { key: "coinPocket", label: "Coin pocket", type: "select", options: ["Included", "Not included", "Unknown"] }]],
      ].map(([key, label, extra]) => ({
        key: key as string,
        label: label as string,
        subcategory: "Bags",
        filters: ["brand", "material", "color", "condition"],
        fields: bagFields(extra as CategoryAttribute[], false),
        requiredFields: [
          "brand",
          "material",
          "color",
          "dimensions",
          "condition",
          ...((extra as CategoryAttribute[]).filter((field) => field.required).map((field) => field.key)),
        ],
      })),
      {
        key: "glasses",
        label: "Glasses",
        fields: [
          { key: "brand", label: "Brand", placeholder: "Ray-Ban, Oakley" },
          { key: "frameMaterial", label: "Frame Material", placeholder: "Acetate, metal" },
          { key: "lensType", label: "Lens Type", placeholder: "Prescription, polarized" },
          { key: "frameColor", label: "Frame Color", placeholder: "Black, gold" },
          { key: "lensColor", label: "Lens Color", placeholder: "Clear, brown" },
          { key: "frameShape", label: "Frame Shape", placeholder: "Round, square, aviator" },
        ],
      },
    ],
  },
  shoes: {
    title: "Shoe Details",
    aliases: ["shoes"],
    filters: ["brand", "gender", "shoeSize", "color", "material", "condition"],
    supportsWarranty: false,
    fields: [
      { key: "brand", label: "Brand", placeholder: "Adidas, Clarks" },
      { key: "gender", label: "Gender", type: "select", options: ["Women", "Men", "Unisex", "Kids"] },
      { key: "shoeSize", label: "Shoe Size", placeholder: "US 10, EU 43, UK 9" },
      { key: "color", label: "Color", placeholder: "White, Brown" },
      { key: "material", label: "Material", placeholder: "Leather, canvas, mesh" },
      { key: "soleType", label: "Sole Type", placeholder: "Rubber, leather, EVA" },
      { key: "condition", label: "Condition", type: "select", options: ["New", "Used", "Refurbished"] },
    ],
    productTypes: [
      {
        key: "shoes",
        label: "Shoes",
        subcategory: "Footwear",
        filters: ["brand", "gender", "shoeSize", "color", "material", "condition"],
        fields: shoeFields(),
        requiredFields: ["brand", "gender", "shoeSize", "color", "material", "condition"],
      },
      ...[
        ["sneakers", "Sneakers", [{ key: "activity", label: "Activity", type: "select", options: ["Lifestyle", "Running", "Training", "Basketball", "Football", "Other"] }]],
        ["slides", "Slides", [{ key: "slideStyle", label: "Slide style", type: "select", options: ["Pool", "Casual", "Recovery", "Platform", "Other"] }]],
        ["sandals", "Sandals", [{ key: "sandalStyle", label: "Sandal style", placeholder: "Flat, sport, fisherman, strappy" }]],
        ["boots", "Boots", [{ key: "bootStyle", label: "Boot style", placeholder: "Chelsea, combat, work, hiking" }, { key: "shaftHeight", label: "Shaft height", placeholder: "Ankle, mid-calf, knee-high" }]],
        ["loafers", "Loafers", [{ key: "loaferStyle", label: "Loafer style", placeholder: "Penny, tassel, horsebit" }]],
        ["formal-shoes", "Formal Shoes", [{ key: "formalStyle", label: "Formal style", placeholder: "Oxford, Derby, monk strap" }]],
        ["heels", "Heels", [{ key: "heelHeight", label: "Heel height", placeholder: "Flat, 2 inches, 8 cm", required: true }, { key: "heelStyle", label: "Heel style", placeholder: "Block, stiletto, kitten" }]],
        ["flats", "Flats", [{ key: "flatStyle", label: "Flat style", placeholder: "Ballet, Mary Jane, espadrille" }]],
        ["school-shoes", "School Shoes", [{ key: "schoolLevel", label: "School level", placeholder: "Primary, secondary" }, { key: "uniformColor", label: "Uniform color", placeholder: "Black, brown, white" }]],
      ].map(([key, label, extra]) => ({
        key: key as string,
        label: label as string,
        subcategory: "Footwear",
        filters: ["brand", "gender", "shoeSize", "color", "material", "condition"],
        fields: shoeFields(),
        requiredFields: ["brand", "gender", "shoeSize", "color", "material", "condition"],
        ...(extra as CategoryAttribute[]).length ? { fields: [...shoeFields(), ...(extra as CategoryAttribute[])] } : {},
      })),
    ],
  },
  home: {
    title: "Home & Decor Specifications",
    aliases: ["home-decor", "home-and-decor", "home-garden", "home-and-garden", "kitchen", "pet-supplies", "baby-products"],
    filters: ["material", "color", "style", "roomType"],
    fields: [
      { key: "material", label: "Material", placeholder: "Wood, ceramic, cotton" },
      { key: "dimensions", label: "Dimensions", placeholder: "40 x 60 x 10 cm" },
      { key: "color", label: "Color", placeholder: "Natural, white" },
      { key: "weight", label: "Weight", placeholder: "2kg" },
      { key: "style", label: "Style", placeholder: "Modern, vintage, minimalist" },
      { key: "roomType", label: "Room Type", placeholder: "Living room, bedroom, kitchen" },
    ],
    productTypes: [
      {
        key: "rugs",
        label: "Rugs",
        fields: [
          { key: "material", label: "Material", placeholder: "Wool, cotton, jute" },
          { key: "dimensions", label: "Dimensions", placeholder: "160 x 230 cm" },
          { key: "weight", label: "Weight", placeholder: "4kg" },
          { key: "style", label: "Style", placeholder: "Modern, Persian, boho" },
          { key: "color", label: "Color", placeholder: "Neutral, blue" },
          { key: "roomType", label: "Room", placeholder: "Living room, bedroom" },
        ],
      },
      {
        key: "curtains",
        label: "Curtains",
        fields: [
          { key: "material", label: "Material", placeholder: "Linen, velvet, cotton" },
          { key: "dimensions", label: "Dimensions", placeholder: "140 x 240 cm" },
          { key: "color", label: "Color", placeholder: "White, beige" },
          { key: "style", label: "Style", placeholder: "Blackout, sheer" },
          { key: "roomType", label: "Room", placeholder: "Bedroom, living room" },
          { key: "installationType", label: "Installation Type", placeholder: "Rod pocket, eyelet" },
        ],
      },
      {
        key: "lamps",
        label: "Lamps",
        fields: [
          { key: "material", label: "Material", placeholder: "Metal, ceramic, wood" },
          { key: "dimensions", label: "Dimensions", placeholder: "45 x 20 cm" },
          { key: "style", label: "Style", placeholder: "Modern, industrial" },
          { key: "color", label: "Color", placeholder: "Black, brass" },
          { key: "roomType", label: "Room", placeholder: "Bedroom, office" },
          { key: "voltage", label: "Voltage", placeholder: "110V, 220V" },
          { key: "bulbType", label: "Bulb Type", placeholder: "LED, E27" },
        ],
      },
      {
        key: "wall-art",
        label: "Wall Art",
        fields: [
          { key: "material", label: "Material", placeholder: "Canvas, paper, wood" },
          { key: "dimensions", label: "Dimensions", placeholder: "50 x 70 cm" },
          { key: "style", label: "Style", placeholder: "Abstract, landscape" },
          { key: "color", label: "Color", placeholder: "Multicolor, neutral" },
          { key: "roomType", label: "Room", placeholder: "Living room, hallway" },
          { key: "frameIncluded", label: "Frame Included", type: "select", options: ["Yes", "No"] },
        ],
      },
      {
        key: "decorative-items",
        label: "Decorative Items",
        fields: [
          { key: "material", label: "Material", placeholder: "Ceramic, glass, wood" },
          { key: "dimensions", label: "Dimensions", placeholder: "20 x 12 cm" },
          { key: "weight", label: "Weight", placeholder: "1kg" },
          { key: "style", label: "Style", placeholder: "Minimalist, vintage" },
          { key: "color", label: "Color", placeholder: "Gold, white" },
          { key: "roomType", label: "Room", placeholder: "Living room, bedroom" },
        ],
      },
      {
        key: "storage",
        label: "Storage",
        fields: [
          { key: "material", label: "Material", placeholder: "Plastic, wood, fabric" },
          { key: "dimensions", label: "Dimensions", placeholder: "60 x 40 x 30 cm" },
          { key: "weight", label: "Weight", placeholder: "3kg" },
          { key: "color", label: "Color", placeholder: "White, natural" },
          { key: "roomType", label: "Room", placeholder: "Closet, kitchen" },
          { key: "assemblyRequired", label: "Assembly Required", type: "select", options: ["Yes", "No", "Partial"] },
        ],
      },
    ],
  },
  furniture: {
    title: "Furniture Specifications",
    aliases: ["furniture"],
    filters: ["material", "color", "style", "assemblyRequired"],
    fields: [
      { key: "material", label: "Material", placeholder: "Oak, metal, fabric" },
      { key: "dimensions", label: "Dimensions", placeholder: "120 x 80 x 75 cm" },
      { key: "assemblyRequired", label: "Assembly Required", type: "select", options: ["Yes", "No", "Partial"] },
      { key: "weight", label: "Weight", placeholder: "18kg" },
      { key: "color", label: "Color", placeholder: "Walnut, grey" },
      { key: "style", label: "Style", placeholder: "Scandinavian, industrial" },
    ],
    productTypes: [
      {
        key: "furniture",
        label: "Furniture",
        fields: [
          { key: "material", label: "Material", placeholder: "Oak, metal, fabric" },
          { key: "dimensions", label: "Dimensions", placeholder: "120 x 80 x 75 cm" },
          { key: "assemblyRequired", label: "Assembly Required", type: "select", options: ["Yes", "No", "Partial"] },
          { key: "weight", label: "Weight", placeholder: "18kg" },
          { key: "color", label: "Color", placeholder: "Walnut, grey" },
          { key: "style", label: "Style", placeholder: "Scandinavian, industrial" },
          { key: "roomType", label: "Room", placeholder: "Living room, office" },
        ],
      },
    ],
  },
  watches: {
    title: "Watch Details",
    aliases: ["watches"],
    filters: ["brand", "gender", "material", "color"],
    supportsWarranty: false,
    fields: [],
    productTypes: [
      {
        key: "watches",
        label: "Watches",
        fields: [
          { key: "brand", label: "Brand", placeholder: "Casio, Seiko, Rolex", required: true },
          { key: "gender", label: "Gender", type: "select", options: ["Women", "Men", "Unisex"], required: true },
          { key: "caseMaterial", label: "Case Material", placeholder: "Stainless steel, resin" },
          { key: "strapMaterial", label: "Strap Material", placeholder: "Leather, silicone" },
          { key: "movement", label: "Movement", placeholder: "Quartz, automatic", required: true },
          { key: "waterResistance", label: "Water Resistance", placeholder: "30m, 100m" },
          { key: "color", label: "Color", placeholder: "Silver, black", required: true },
          { key: "condition", label: "Condition", type: "select", options: ["New", "Used", "Refurbished"], required: true },
        ],
        requiredFields: ["brand", "gender", "movement", "color", "condition"],
      },
    ],
  },
  jewelry: {
    title: "Jewelry Details",
    aliases: ["jewelry"],
    filters: ["material", "metalType", "stoneType", "color"],
    supportsWarranty: false,
    fields: [],
    productTypes: [
      {
        key: "rings",
        label: "Rings",
        fields: [
          { key: "material", label: "Material", placeholder: "Gold, silver, stainless steel" },
          { key: "metalType", label: "Metal Type", placeholder: "18k gold, sterling silver" },
          { key: "stoneType", label: "Stone Type", placeholder: "Diamond, zircon, none" },
          { key: "ringSize", label: "Ring Size", placeholder: "US 7, adjustable" },
          { key: "color", label: "Color", placeholder: "Gold, silver" },
          { key: "finish", label: "Finish", placeholder: "Polished, matte" },
        ],
      },
      {
        key: "necklaces",
        label: "Necklaces",
        fields: [
          { key: "material", label: "Material", placeholder: "Gold, silver, beads" },
          { key: "metalType", label: "Metal Type", placeholder: "14k gold, stainless steel" },
          { key: "stoneType", label: "Stone Type", placeholder: "Pearl, crystal, none" },
          { key: "necklaceLength", label: "Necklace Length", placeholder: "45 cm, 18 inches" },
          { key: "color", label: "Color", placeholder: "Gold, rose gold" },
          { key: "finish", label: "Finish", placeholder: "Polished, brushed" },
        ],
      },
      {
        key: "bracelets-earrings",
        label: "Bracelets & Earrings",
        fields: [
          { key: "material", label: "Material", placeholder: "Gold, silver, acrylic" },
          { key: "metalType", label: "Metal Type", placeholder: "Sterling silver" },
          { key: "stoneType", label: "Stone Type", placeholder: "Crystal, none" },
          { key: "color", label: "Color", placeholder: "Silver, black" },
          { key: "finish", label: "Finish", placeholder: "Polished, matte" },
          { key: "closureType", label: "Closure Type", placeholder: "Hook, clasp" },
        ],
      },
    ],
  },
  beauty: {
    title: "Health & Beauty Details",
    aliases: ["beauty", "health-beauty", "health-and-beauty"],
    filters: ["brand", "skinType", "fragranceFamily", "volume"],
    supportsWarranty: false,
    fields: [],
    productTypes: [
      {
        key: "perfume",
        label: "Perfume",
        filters: ["brand", "fragranceFamily", "volume", "gender"],
        fields: [
          { key: "brand", label: "Brand", placeholder: "Dior, Chanel" },
          { key: "fragranceFamily", label: "Fragrance Family", placeholder: "Floral, woody, citrus" },
          { key: "volume", label: "Volume (ml)", placeholder: "50ml, 100ml" },
          { key: "gender", label: "Gender", type: "select", options: ["Women", "Men", "Unisex"] },
          { key: "concentration", label: "Concentration", placeholder: "EDT, EDP, Parfum" },
          { key: "ingredients", label: "Ingredients", type: "textarea", placeholder: "Key ingredients or full ingredient list" },
          { key: "expiryDate", label: "Expiry Date", type: "date" },
        ],
      },
      {
        key: "body-scrub",
        label: "Body Scrub",
        fields: [
          { key: "brand", label: "Brand", placeholder: "Tree Hut, Dove" },
          { key: "skinType", label: "Skin Type", placeholder: "Dry, oily, sensitive" },
          { key: "volume", label: "Volume", placeholder: "250ml, 500g" },
          { key: "ingredients", label: "Ingredients", type: "textarea", placeholder: "Sugar, shea butter, oils" },
          { key: "benefits", label: "Benefits", placeholder: "Exfoliating, smoothing" },
          { key: "usageInstructions", label: "Usage Instructions", type: "textarea", placeholder: "How buyers should use it" },
          { key: "expiryDate", label: "Expiry Date", type: "date" },
        ],
      },
      {
        key: "nail-products",
        label: "Nail Products",
        fields: [
          { key: "brand", label: "Brand", placeholder: "OPI, Essie" },
          { key: "shade", label: "Shade", placeholder: "Ruby red, nude" },
          { key: "finish", label: "Finish", placeholder: "Glossy, matte, glitter" },
          { key: "volume", label: "Volume", placeholder: "15ml" },
          { key: "type", label: "Type", placeholder: "Gel polish, acrylic powder" },
          { key: "ingredients", label: "Ingredients", type: "textarea", placeholder: "Ingredient list" },
        ],
      },
    ],
  },
  general: {
    title: "Product Specifications",
    aliases: ["books", "toys", "auto-parts", "vehicles", "sports", "food-drink"],
    filters: ["brand", "condition", "material", "color"],
    fields: [
      { key: "brand", label: "Brand", placeholder: "Brand or publisher" },
      { key: "condition", label: "Condition", type: "select", options: ["New", "Used", "Refurbished"] },
      { key: "material", label: "Material", placeholder: "Main material" },
      { key: "color", label: "Color", placeholder: "Primary color" },
      { key: "dimensions", label: "Dimensions", placeholder: "Package or item size" },
      { key: "weight", label: "Weight", placeholder: "Item weight" },
    ],
    productTypes: [
      {
        key: "general",
        label: "General Product",
        fields: [
          { key: "brand", label: "Brand", placeholder: "Brand, maker, or publisher" },
          { key: "condition", label: "Condition", type: "select", options: ["New", "Used", "Refurbished"] },
          { key: "material", label: "Material", placeholder: "Main material" },
          { key: "color", label: "Color", placeholder: "Primary color" },
          { key: "dimensions", label: "Dimensions", placeholder: "Package or item size" },
          { key: "weight", label: "Weight", placeholder: "Item weight" },
        ],
      },
    ],
  },
};

CATEGORY_CONFIGS.electronics.productTypes.push(
  simpleType("phones", "Phones", "Phones & Accessories", [
    ...phoneFields(),
  ], ["brand", "storage", "network", "condition"], ["brand", "model", "storage", "color", "batteryHealth", "operatingSystem", "connectivity", "network", "simType", "cosmeticCondition", "condition"]),
  simpleType("tablets", "Tablets", "Phones & Accessories", [
    brandField,
    { key: "model", label: "Model", placeholder: "iPad Air, Galaxy Tab", required: true },
    { key: "storage", label: "Storage", placeholder: "64GB, 256GB", required: true },
    { key: "screenSize", label: "Screen Size", placeholder: "10.9 inches" },
    { key: "connectivity", label: "Connectivity", type: "select", options: ["Wi-Fi only (no SIM)", "Wi-Fi + cellular", "Cellular + Wi-Fi", "Unknown"], required: true, helpText: "Select Wi-Fi only for a tablet without a SIM or eSIM." },
    { key: "simType", label: "SIM / cellular support (optional)", type: "select", options: ["No SIM or eSIM support (Wi-Fi-only)", "Single physical SIM", "eSIM only", "Physical SIM + eSIM", "Unknown"], helpText: "Only needed to clarify a cellular-capable tablet." },
    { key: "carrierStatus", label: "Carrier / network lock (optional)", type: "select", options: ["Factory unlocked", "Locked to a carrier", "Unknown - not tested", "Not applicable - Wi-Fi-only"] },
    { key: "activationLockStatus", label: "Account / activation lock (optional)", type: "select", options: ["No account lock - ready for new owner", "Account lock enabled", "Unknown - not checked", "Not applicable - device has no account lock feature", "Not applicable - new sealed device"] },
    conditionField,
    { key: "warranty", label: "Warranty", placeholder: "Manufacturer or seller warranty" },
  ], ["brand", "storage", "connectivity", "condition"], ["brand", "model", "storage", "connectivity", "condition"]),
  simpleType("tvs", "TVs", "Home Electronics", [
    brandField,
    { key: "screenSize", label: "Screen Size", placeholder: "55 inches", required: true },
    { key: "displayType", label: "Display Type", placeholder: "LED, OLED, QLED" },
    { key: "resolution", label: "Resolution", placeholder: "4K, 8K, Full HD", required: true },
    { key: "smartTv", label: "Smart TV", type: "select", options: ["Yes", "No"] },
    { key: "ports", label: "Ports", placeholder: "HDMI, USB, Ethernet" },
    conditionField,
    { key: "warranty", label: "Warranty", placeholder: "Manufacturer or seller warranty" },
  ], ["brand", "screenSize", "resolution", "condition"], ["brand", "screenSize", "resolution", "condition"]),
  simpleType("cameras", "Cameras", "Cameras", [
    brandField,
    { key: "model", label: "Model", placeholder: "Canon EOS R50", required: true },
    { key: "cameraType", label: "Camera Type", placeholder: "DSLR, mirrorless, action" },
    { key: "megapixels", label: "Megapixels", placeholder: "24MP" },
    { key: "lensIncluded", label: "Lens Included", placeholder: "18-55mm kit lens" },
    conditionField,
    { key: "warranty", label: "Warranty", placeholder: "Manufacturer or seller warranty" },
  ], ["brand", "cameraType", "condition"], ["brand", "model", "condition"]),
  simpleType("gaming-consoles", "Gaming Consoles", "Gaming", [
    brandField,
    { key: "model", label: "Model", placeholder: "PlayStation 5, Xbox Series X", required: true },
    { key: "storage", label: "Storage", placeholder: "825GB, 1TB" },
    { key: "includedGames", label: "Included Games", placeholder: "Game titles included" },
    { key: "controllers", label: "Controllers", placeholder: "1 controller, 2 controllers" },
    conditionField,
    { key: "warranty", label: "Warranty", placeholder: "Manufacturer or seller warranty" },
  ], ["brand", "model", "condition"], ["brand", "model", "condition"]),
  simpleType("smart-watches", "Smart Watches", "Wearables", [
    brandField,
    { key: "model", label: "Model", placeholder: "Apple Watch Series 9", required: true },
    { key: "caseSize", label: "Case Size", placeholder: "41mm, 45mm" },
    { key: "connectivity", label: "Connectivity", type: "select", options: ["GPS / Bluetooth / Wi-Fi", "GPS + cellular", "Wi-Fi only", "Bluetooth only", "Unknown"], required: true, helpText: "Cellular watches can use a plan; GPS or Wi-Fi watches cannot use a standalone SIM plan." },
    { key: "carrierStatus", label: "Carrier / network lock (optional)", type: "select", options: ["Factory unlocked", "Locked to a carrier", "Unknown - not tested", "Not applicable - not cellular"] },
    { key: "activationLockStatus", label: "Account / activation lock (optional)", type: "select", options: ["No account lock - ready for new owner", "Account lock enabled", "Unknown - not checked", "Not applicable - device has no account lock feature", "Not applicable - new sealed device"] },
    { key: "battery", label: "Battery Life", placeholder: "18 hours" },
    conditionField,
    { key: "warranty", label: "Warranty", placeholder: "Manufacturer or seller warranty" },
  ], ["brand", "connectivity", "condition"], ["brand", "model", "connectivity", "condition"]),
  simpleType("apple-watch", "Apple Watch", "Wearables", [
    { key: "brand", label: "Brand", placeholder: "Apple", required: true },
    { key: "model", label: "Model", placeholder: "Apple Watch Series 12, Ultra 4, SE 3", required: true },
    { key: "collection", label: "Collection", type: "select", options: ["Series", "SE", "Ultra", "Hermès", "Nike", "Other"], required: true },
    { key: "generation", label: "Generation", placeholder: "Series 12, Series 11, Ultra 4, Ultra 3, SE 3", required: true, helpText: "Enter the exact generation shown by Apple or on the device, not only Apple Watch." },
    { key: "modelNumber", label: "Apple model number", placeholder: "Axxxx", helpText: "Use the Apple Axxxx model number from Settings or the case. Never publish a serial number, IMEI, or Apple Account information." },
    { key: "partNumber", label: "Apple part number", placeholder: "Mxxxxxx/A", helpText: "Optional configuration or region part number. Do not enter a serial number." },
    { key: "caseSize", label: "Case size", type: "select", options: ["38mm", "40mm", "41mm", "42mm", "44mm", "45mm", "46mm", "49mm", "Other / not listed"], required: true },
    { key: "caseMaterial", label: "Case material", type: "select", options: ["Aluminum", "Titanium", "Stainless steel", "Ceramic", "Other / not listed"], required: true },
    { key: "color", label: "Case colour", placeholder: "Black, Natural, Starlight, Rose Gold", required: true },
    { key: "caseBackMaterial", label: "Case back material", type: "select", options: ["Aluminum back", "Ceramic back", "Titanium back", "Composite / nylon back", "Other / not listed"], helpText: "Copy the exact material from the applicable Apple technical specification." },
    { key: "displayCover", label: "Display cover", type: "select", options: ["Ion-X glass", "Sapphire crystal", "Ceramic Shield", "Other / not listed"] },
    { key: "displayType", label: "Display type", placeholder: "Always-On Retina OLED, LTPO3 OLED, Retina OLED" },
    { key: "displaySize", label: "Display size / active area", placeholder: "989 sq mm, 1220 sq mm, 1245 sq mm" },
    { key: "displayResolution", label: "Display resolution", placeholder: "374 x 446 pixels, 422 x 514 pixels" },
    { key: "displayBrightness", label: "Peak brightness", placeholder: "Up to 1000 nits, 2000 nits, or 3000 nits" },
    { key: "alwaysOnDisplay", label: "Always-On display", type: "boolean" },
    { key: "chip", label: "Chip / processor", placeholder: "S11, S10, or exact Apple chip" },
    { key: "storage", label: "Storage capacity", type: "select", options: ["64GB", "32GB", "16GB", "8GB", "Other / not stated"] },
    { key: "connectivity", label: "Connectivity model", type: "select", options: ["GPS", "GPS + Cellular", "Other / not listed"], required: true, helpText: "GPS + Cellular is required for an Apple Watch that can use a supported mobile plan. Do not describe a GPS model as cellular." },
    { key: "cellularCompatibility", label: "Cellular / carrier compatibility", placeholder: "Carrier and region compatibility, if applicable" },
    { key: "wifi", label: "Wi-Fi", placeholder: "Wi-Fi 4/802.11n, Wi-Fi 5/802.11ac, or exact supported standard" },
    { key: "bluetooth", label: "Bluetooth", placeholder: "Bluetooth 5.3, Bluetooth 5.0, or exact supported version" },
    { key: "gps", label: "GPS / navigation", placeholder: "GPS, GNSS, GLONASS, Galileo, QZSS, BeiDou, if listed by Apple" },
    { key: "nfcApplePay", label: "NFC / Apple Pay", type: "boolean" },
    { key: "sensors", label: "Sensors", type: "multiselect", options: ["Electrical heart sensor", "Optical heart sensor", "Blood oxygen sensor", "Temperature sensor", "Compass", "Always-on altimeter", "High-g accelerometer", "High dynamic range gyroscope", "Ambient light sensor", "Depth gauge", "Water temperature sensor", "Other / not listed"], helpText: "Select only sensors confirmed for the exact model and regional configuration." },
    { key: "healthFeatures", label: "Health and wellness features", type: "multiselect", options: ["Heart Rate app", "ECG app", "Blood Oxygen app", "High and low heart rate notifications", "Irregular rhythm notifications", "Cycle Tracking", "Sleep tracking", "Sleep stages", "Sleep score", "Sleep apnea notifications", "Hypertension notifications", "Noise app", "Medications app", "Fall Detection", "Crash Detection", "Other / region dependent"], helpText: "Feature availability can depend on hardware, software, region and age. Do not promise a feature without verifying the exact model." },
    { key: "waterResistance", label: "Water resistance", placeholder: "50 metres under ISO 22810:2010, 100 metres, or exact Apple rating", required: true },
    { key: "dustResistance", label: "Dust resistance", placeholder: "IP6X, not rated, or exact Apple rating" },
    { key: "depthRating", label: "Depth rating", placeholder: "Depth gauge to 6 metres, recreational diving rating, or not applicable" },
    { key: "batteryLifeNormal", label: "Battery life - normal use", placeholder: "Up to 24 hours, or exact Apple claim", required: true },
    { key: "batteryLifeLowPower", label: "Battery life - Low Power Mode", placeholder: "Up to 38 hours, 72 hours, or not stated" },
    { key: "fastCharging", label: "Fast charging", type: "boolean" },
    { key: "chargerType", label: "Charger", placeholder: "Apple Watch Magnetic Fast Charger to USB-C Cable, included or not included" },
    { key: "operatingSystem", label: "Operating system", placeholder: "watchOS 27, watchOS 26, or installed version" },
    { key: "iphoneCompatibility", label: "Compatible iPhone / iOS", placeholder: "iPhone 11 or later with iOS 27, or exact Apple compatibility" },
    { key: "bandIncluded", label: "Band included", placeholder: "Sport Band, Sport Loop, Alpine Loop, Ocean Band, or no band" },
    { key: "bandMaterial", label: "Band material", placeholder: "Fluoroelastomer, nylon, silicone, ocean material, leather, metal" },
    { key: "bandSize", label: "Band size", placeholder: "S/M, M/L, one size, or exact band size" },
    { key: "wristFit", label: "Wrist fit", placeholder: "130-200mm, 140-245mm, 130-210mm, or exact supported range" },
    { key: "dimensions", label: "Case dimensions", placeholder: "Height x width x depth in mm" },
    { key: "weight", label: "Case weight", placeholder: "Weight in grams" },
    { key: "batteryHealth", label: "Battery health", type: "select", options: ["New / not applicable", "100%", "90-99%", "80-89%", "Below 80%", "Unknown - not tested"], helpText: "For used or refurbished watches, show the Battery Health screen or state that it was not tested." },
    { key: "activationLockStatus", label: "Activation Lock status", type: "select", options: ["No Activation Lock - ready for new owner", "Activation Lock enabled", "Unknown - not checked", "Not applicable - new sealed device"], required: true, helpText: "Apple says Activation Lock must be removed before selling. Do not publish a used watch with Activation Lock enabled." },
    { key: "carrierStatus", label: "Carrier / network lock", type: "select", options: ["Factory unlocked / no lock", "Carrier plan still attached", "Unknown - not tested", "Not applicable - GPS model"] },
    { key: "condition", label: "Condition", type: "select", options: ["New", "Used", "Refurbished"], required: true },
    { key: "includedInBox", label: "Included in the box", type: "textarea", placeholder: "Watch, band, charger, box, manuals, adapters, and any missing items" },
    { key: "warranty", label: "Warranty", placeholder: "Apple warranty, AppleCare+, seller warranty, or none" },
  ], ["generation", "caseSize", "caseMaterial", "connectivity", "color", "condition"], ["brand", "model", "generation", "collection", "caseSize", "caseMaterial", "color", "connectivity", "waterResistance", "batteryLifeNormal", "activationLockStatus", "condition"]),
  simpleType("speakers", "Speakers", "Audio", [
    brandField,
    { key: "speakerType", label: "Speaker Type", placeholder: "Bluetooth, soundbar, bookshelf" },
    { key: "connectivity", label: "Connectivity", placeholder: "Bluetooth, Wi-Fi, AUX" },
    { key: "powerOutput", label: "Power Output", placeholder: "20W, 100W" },
    { key: "battery", label: "Battery Life", placeholder: "12 hours" },
    conditionField,
  ], ["brand", "speakerType", "connectivity", "condition"], ["brand", "speakerType", "condition"]),
  simpleType("networking", "Networking", "Computer Accessories", [
    brandField,
    { key: "deviceType", label: "Device Type", placeholder: "Router, extender, switch", required: true },
    { key: "speed", label: "Speed", placeholder: "AX3000, Gigabit" },
    { key: "bands", label: "Bands", placeholder: "Dual-band, tri-band" },
    { key: "ports", label: "Ports", placeholder: "4 LAN, 1 WAN" },
    conditionField,
  ], ["brand", "deviceType", "condition"], ["brand", "deviceType", "condition"]),
  simpleType("computer-parts", "Computer Parts", "Computer Parts", [
    brandField,
    { key: "partType", label: "Part Type", placeholder: "CPU, GPU, RAM, SSD", required: true },
    { key: "compatibility", label: "Compatibility", placeholder: "AM5, DDR5, PCIe 4.0" },
    { key: "capacity", label: "Capacity", placeholder: "16GB, 1TB" },
    conditionField,
    { key: "warranty", label: "Warranty", placeholder: "Manufacturer or seller warranty" },
  ], ["brand", "partType", "condition"], ["brand", "partType", "condition"]),
  simpleType("electronics-accessories", "Accessories", "Accessories", [
    brandField,
    { key: "accessoryType", label: "Accessory Type", placeholder: "Charger, cable, case", required: true },
    { key: "compatibility", label: "Compatibility", placeholder: "USB-C, iPhone, Android" },
    colorField,
    conditionField,
  ], ["brand", "accessoryType", "condition"], ["accessoryType", "condition"]),
  simpleType("home-appliances", "Home Appliances", "Home Appliances", [
    brandField,
    { key: "applianceType", label: "Appliance type", placeholder: "Refrigerator, microwave, washing machine", required: true },
    { key: "model", label: "Model", placeholder: "Model name or number", required: true },
    { key: "capacity", label: "Capacity", placeholder: "300L, 8kg, 25L" },
    { key: "powerSource", label: "Power source", placeholder: "220V electric, gas, battery" },
    { key: "energyRating", label: "Energy rating", placeholder: "A++, Energy Star, if applicable" },
    conditionField,
    { key: "warranty", label: "Warranty", placeholder: "Manufacturer or seller warranty" },
  ], ["brand", "applianceType", "condition"], ["applianceType", "model", "condition"])
);

CATEGORY_CONFIGS.fashion.productTypes.push(
  simpleType("mens-clothing", "Men's Clothing", "Clothing", apparelFields(), ["brand", "size", "color", "material"], ["size", "color", "material"]),
  simpleType("womens-clothing", "Women's Clothing", "Clothing", apparelFields(), ["brand", "size", "color", "material"], ["size", "color", "material"]),
  simpleType("kids-clothing", "Kids' Clothing", "Kids", apparelFields([{ key: "ageRange", label: "Age Range", placeholder: "2-3Y, 6-7Y", required: true }]), ["size", "color", "material"], ["size", "color", "material", "ageRange"]),
  simpleType("underwear", "Underwear", "Clothing", apparelFields([{ key: "packCount", label: "Pack Count", placeholder: "Single, 3 pack" }]), ["brand", "size", "color", "material"], ["size", "material"]),
  simpleType("sportswear", "Sportswear", "Clothing", apparelFields([{ key: "sportType", label: "Sport Type", placeholder: "Running, training, football" }]), ["brand", "size", "color", "material"], ["size", "color", "material"]),
  simpleType("traditional-wear", "Traditional Wear", "Clothing", apparelFields([{ key: "origin", label: "Style / Origin", placeholder: "Agbada, kaftan, kimono" }]), ["size", "color", "material"], ["size", "color", "material"]),
  simpleType("sneakers", "Sneakers", "Shoes", shoeFields(), ["brand", "gender", "shoeSize", "color"], ["shoeSize", "color", "material"]),
  simpleType("boots", "Boots", "Shoes", shoeFields(), ["brand", "gender", "shoeSize", "color"], ["shoeSize", "color", "material"]),
  simpleType("sandals", "Sandals", "Shoes", shoeFields("Sandal Size"), ["brand", "gender", "shoeSize", "color"], ["shoeSize", "color", "material"]),
  simpleType("wallets", "Wallets", "Bags & Accessories", [
    brandField,
    { key: "material", label: "Material", placeholder: "Leather, canvas, nylon", required: true },
    colorField,
    { key: "walletType", label: "Wallet Type", placeholder: "Bifold, card holder, clutch" },
    { key: "dimensions", label: "Dimensions", placeholder: "11 x 9 cm" },
  ], ["brand", "material", "color"], ["material", "color"]),
  simpleType("sunglasses", "Sunglasses", "Accessories", [
    brandField,
    { key: "frameMaterial", label: "Frame Material", placeholder: "Acetate, metal" },
    { key: "lensType", label: "Lens Type", placeholder: "Polarized, UV400", required: true },
    { key: "frameColor", label: "Frame Color", placeholder: "Black, gold" },
    { key: "lensColor", label: "Lens Color", placeholder: "Brown, black" },
    { key: "frameShape", label: "Frame Shape", placeholder: "Aviator, round, square" },
  ], ["brand", "lensType", "frameShape"], ["lensType"]),
  simpleType("hats", "Hats", "Accessories", [
    brandField,
    { key: "hatType", label: "Hat Type", placeholder: "Cap, beanie, fedora", required: true },
    { key: "size", label: "Size", placeholder: "One size, adjustable" },
    colorField,
    { key: "material", label: "Material", placeholder: "Cotton, wool, straw" },
  ], ["hatType", "color", "material"], ["hatType", "color"]),
  simpleType("belts", "Belts", "Accessories", [
    brandField,
    { key: "beltSize", label: "Belt Size", placeholder: "32, 34, 90cm", required: true },
    { key: "material", label: "Material", placeholder: "Leather, fabric", required: true },
    colorField,
    { key: "buckleType", label: "Buckle Type", placeholder: "Pin, automatic, reversible" },
  ], ["brand", "beltSize", "material", "color"], ["beltSize", "material", "color"])
);

CATEGORY_CONFIGS.home.productTypes.push(
  simpleType("furniture-home", "Furniture", "Furniture", homeFields([{ key: "assemblyRequired", label: "Assembly Required", type: "select", options: ["Yes", "No", "Partial"] }]), ["material", "color", "style", "roomType"], ["material", "dimensions"]),
  simpleType("lighting", "Lighting", "Lighting", homeFields([{ key: "voltage", label: "Voltage", placeholder: "110V, 220V" }, { key: "bulbType", label: "Bulb Type", placeholder: "LED, E27" }]), ["material", "color", "style", "roomType"], ["material", "dimensions"]),
  simpleType("kitchen", "Kitchen", "Kitchen", homeFields([{ key: "dishwasherSafe", label: "Dishwasher Safe", type: "select", options: ["Yes", "No"] }]), ["material", "color", "style"], ["material", "dimensions"]),
  simpleType("bedding", "Bedding", "Bedroom", homeFields([{ key: "bedSize", label: "Bed Size", placeholder: "Queen, king, twin", required: true }, { key: "threadCount", label: "Thread Count", placeholder: "300TC" }]), ["material", "color", "bedSize"], ["material", "bedSize", "color"]),
  simpleType("bathroom", "Bathroom", "Bathroom", homeFields([{ key: "waterResistant", label: "Water Resistant", type: "select", options: ["Yes", "No"] }]), ["material", "color", "style"], ["material", "dimensions"]),
  simpleType("garden", "Garden", "Garden", homeFields([{ key: "outdoorUse", label: "Outdoor Use", type: "select", options: ["Yes", "No"] }]), ["material", "color", "style"], ["material", "dimensions"])
);

CATEGORY_CONFIGS.beauty.productTypes.push(
  simpleType("makeup", "Makeup", "Makeup", [
    brandField,
    { key: "shade", label: "Shade", placeholder: "Nude, deep tan", required: true },
    { key: "finish", label: "Finish", placeholder: "Matte, dewy, satin" },
    { key: "skinType", label: "Skin Type", placeholder: "All, oily, dry" },
    { key: "ingredients", label: "Ingredients", type: "textarea", placeholder: "Ingredient list" },
    { key: "expiryDate", label: "Expiry Date", type: "date" },
  ], ["brand", "shade", "finish"], ["brand", "shade"]),
  simpleType("skincare", "Skincare", "Skincare", [
    brandField,
    { key: "skinType", label: "Skin Type", placeholder: "Dry, oily, sensitive", required: true },
    { key: "volume", label: "Volume", placeholder: "30ml, 100ml" },
    { key: "benefits", label: "Benefits", placeholder: "Hydrating, brightening" },
    { key: "ingredients", label: "Ingredients", type: "textarea", placeholder: "Ingredient list" },
    { key: "expiryDate", label: "Expiry Date", type: "date" },
  ], ["brand", "skinType"], ["brand", "skinType"]),
  simpleType("hair-care", "Hair Care", "Hair Care", [
    brandField,
    { key: "hairType", label: "Hair Type", placeholder: "Curly, straight, coily", required: true },
    { key: "volume", label: "Volume", placeholder: "250ml" },
    { key: "benefits", label: "Benefits", placeholder: "Moisturizing, anti-dandruff" },
    { key: "ingredients", label: "Ingredients", type: "textarea", placeholder: "Ingredient list" },
    { key: "expiryDate", label: "Expiry Date", type: "date" },
  ], ["brand", "hairType"], ["brand", "hairType"]),
  simpleType("mens-grooming", "Men's Grooming", "Men's Grooming", [
    brandField,
    { key: "productForm", label: "Product Form", placeholder: "Cream, oil, balm" },
    { key: "volume", label: "Volume", placeholder: "100ml" },
    { key: "skinType", label: "Skin Type", placeholder: "All, sensitive" },
    { key: "ingredients", label: "Ingredients", type: "textarea", placeholder: "Ingredient list" },
  ], ["brand", "productForm"], ["brand"]),
  simpleType("beauty-tools", "Beauty Tools", "Beauty Tools", [
    brandField,
    { key: "toolType", label: "Tool Type", placeholder: "Brush, dryer, curler", required: true },
    { key: "material", label: "Material", placeholder: "Synthetic fiber, ceramic" },
    { key: "powerSource", label: "Power Source", placeholder: "Manual, plug-in, rechargeable" },
    conditionField,
  ], ["brand", "toolType", "condition"], ["toolType", "condition"])
);

CATEGORY_CONFIGS.general.productTypes.push(
  simpleType("toys", "Toys", "Toys", [
    brandField,
    { key: "ageRange", label: "Age Range", placeholder: "3+, 6-8 years", required: true },
    { key: "material", label: "Material", placeholder: "Plastic, wood, plush" },
    { key: "safetyStandard", label: "Safety Standard", placeholder: "CE, ASTM" },
    conditionField,
  ], ["brand", "ageRange", "condition"], ["ageRange", "condition"]),
  simpleType("baby-products", "Baby Products", "Baby", [
    brandField,
    { key: "ageRange", label: "Age Range", placeholder: "0-6 months, toddler", required: true },
    { key: "material", label: "Material", placeholder: "Cotton, silicone, plastic" },
    { key: "safetyStandard", label: "Safety Standard", placeholder: "BPA-free, CE" },
    conditionField,
  ], ["brand", "ageRange", "condition"], ["ageRange", "condition"]),
  simpleType("sports", "Sports", "Sports", [
    brandField,
    { key: "sportType", label: "Sport Type", placeholder: "Football, running, yoga", required: true },
    { key: "size", label: "Size", placeholder: "M, L, standard" },
    { key: "material", label: "Material", placeholder: "Rubber, foam, steel" },
    conditionField,
  ], ["brand", "sportType", "condition"], ["sportType", "condition"]),
  simpleType("automotive", "Automotive", "Automotive", [
    brandField,
    { key: "partType", label: "Part Type", placeholder: "Brake pad, filter, bulb", required: true },
    { key: "compatibility", label: "Vehicle Compatibility", placeholder: "Toyota Corolla 2014-2019", required: true },
    { key: "partNumber", label: "Part Number", placeholder: "OEM or aftermarket part number" },
    conditionField,
  ], ["brand", "partType", "condition"], ["partType", "compatibility", "condition"]),
  simpleType("vehicles", "Vehicles", "Vehicles", [
    { key: "make", label: "Make", placeholder: "Toyota, Honda, Ford", required: true },
    { key: "model", label: "Model", placeholder: "Corolla, Civic, Ranger", required: true },
    { key: "year", label: "Year", placeholder: "2020", required: true },
    { key: "mileage", label: "Mileage", placeholder: "45,000 km", required: true },
    { key: "fuelType", label: "Fuel type", type: "select", options: ["Petrol", "Diesel", "Hybrid", "Electric", "Gas", "Other"], required: true },
    { key: "transmission", label: "Transmission", type: "select", options: ["Automatic", "Manual", "Other"], required: true },
    { key: "driveSide", label: "Drive side", type: "select", options: ["Left-hand drive", "Right-hand drive"], required: true },
    { key: "vehicleCondition", label: "Vehicle condition", type: "select", options: ["New", "Used", "Salvage / repair needed"], required: true },
    { key: "vinStatus", label: "VIN availability", type: "select", options: ["Available privately on request", "Not available"], required: true },
  ], ["make", "model", "year", "fuelType"], ["make", "model", "year", "mileage", "fuelType", "transmission", "driveSide", "vehicleCondition", "vinStatus"]),
  simpleType("food-drink", "Food & Drink", "Food & Drink", [
    brandField,
    { key: "productForm", label: "Product form", placeholder: "Snack, drink, canned, dried", required: true },
    { key: "netQuantity", label: "Net quantity", placeholder: "500g, 330ml, 12-pack", required: true },
    { key: "ingredients", label: "Ingredients", type: "textarea", placeholder: "Full ingredient list", required: true },
    { key: "allergens", label: "Allergen information", placeholder: "Contains nuts, dairy; or None declared", required: true },
    { key: "expiryDate", label: "Best-before / expiry date", type: "date", required: true },
    { key: "countryOfOrigin", label: "Country of origin", placeholder: "Nigeria, Italy, Ghana", required: true },
  ], ["brand", "productForm"], ["productForm", "netQuantity", "ingredients", "allergens", "expiryDate", "countryOfOrigin"]),
  simpleType("books", "Books", "Books", [
    { key: "author", label: "Author", placeholder: "Author name", required: true },
    { key: "publisher", label: "Publisher", placeholder: "Publisher" },
    { key: "isbn", label: "ISBN", placeholder: "ISBN-10 or ISBN-13" },
    { key: "format", label: "Format", type: "select", options: ["Paperback", "Hardcover", "Ebook", "Audiobook"] },
    conditionField,
  ], ["author", "format", "condition"], ["author", "condition"]),
  simpleType("pet-supplies", "Pet Supplies", "Pet Supplies", [
    brandField,
    { key: "petType", label: "Pet Type", placeholder: "Dog, cat, bird", required: true },
    { key: "productForm", label: "Product Form", placeholder: "Food, toy, grooming" },
    { key: "size", label: "Size", placeholder: "Small, medium, large" },
    { key: "ingredients", label: "Ingredients", type: "textarea", placeholder: "For food or treats" },
  ], ["brand", "petType", "size"], ["petType"])
);

export const findCategoryConfig = (category?: { name?: string | null; slug?: string | null } | null) => {
  const normalized = (category?.slug || category?.name || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return Object.values(CATEGORY_CONFIGS).find(config => config.aliases.includes(normalized)) ?? CATEGORY_CONFIGS.general;
};

const PRODUCT_TYPES_BY_CATEGORY: Record<string, string[]> = {
  electronics: ["mobile-phones", "laptops", "audio", "tablets", "tvs", "cameras", "gaming-consoles", "smart-watches", "apple-watch", "speakers", "networking", "computer-parts", "electronics-accessories"],
  computers: ["laptops", "networking", "computer-parts"],
  gaming: ["gaming-consoles"],
  "home-appliances": ["home-appliances"],
  // `phones` is retained in the config for existing saved listings, but new
  // listings must use the canonical `mobile-phones` type so search, filters,
  // analytics, and moderation share one phone identity.
  "phones-accessories": ["mobile-phones", "tablets", "smart-watches", "apple-watch", "audio", "electronics-accessories"],
  clothing: ["t-shirts", "mens-clothing", "womens-clothing", "kids-clothing", "underwear", "sportswear", "traditional-wear"],
  bags: ["bags", "handbags", "backpacks", "crossbody-bags", "tote-bags", "travel-bags", "laptop-bags", "clutches", "wallets"],
  glasses: ["glasses", "sunglasses"],
  shoes: ["shoes", "sneakers", "slides", "sandals", "boots", "loafers", "formal-shoes", "heels", "flats", "school-shoes"],
  "home-decor": ["rugs", "curtains", "lamps", "wall-art", "decorative-items", "storage"],
  furniture: ["furniture"],
  kitchen: ["kitchen"],
  "pet-supplies": ["pet-supplies"],
  "baby-products": ["baby-products"],
  watches: ["watches"],
  jewelry: ["rings", "necklaces", "bracelets-earrings"],
  beauty: ["perfume", "body-scrub", "nail-products", "makeup", "skincare", "hair-care", "mens-grooming", "beauty-tools"],
  "health-beauty": ["perfume", "body-scrub", "nail-products", "makeup", "skincare", "hair-care", "mens-grooming", "beauty-tools"],
  books: ["books"], toys: ["toys"], sports: ["sports"], "auto-parts": ["automotive"], vehicles: ["vehicles"], "food-drink": ["food-drink"],
};

export const normalizeCategoryKey = (category?: { name?: string | null; slug?: string | null } | null) =>
  (category?.slug || category?.name || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Restrict a category to its valid product types so unrelated form fields can
 * never be selected (for example, phone specifications for clothing). */
export const getProductTypesForCategory = (category?: { name?: string | null; slug?: string | null } | null) => {
  const categoryConfig = findCategoryConfig(category);
  const allowedKeys = PRODUCT_TYPES_BY_CATEGORY[normalizeCategoryKey(category)];
  const productTypes = allowedKeys
    ? categoryConfig.productTypes.filter(type => allowedKeys.includes(type.key))
    : categoryConfig.productTypes;

  // Legacy config extensions can contribute an older definition of a type.
  // Keep the first canonical definition so the seller form never renders
  // duplicate product-type choices or silently switches field schemas.
  return Array.from(
    productTypes.reduce((unique, type) => {
      if (!unique.has(type.key)) unique.set(type.key, type);
      return unique;
    }, new Map<string, ProductTypeConfig>()).values()
  );
};

export const getProductType = (variants: unknown): { key: string; label: string; subcategory?: string } | null => {
  if (!variants || typeof variants !== "object") return null;
  const productType = (variants as { productType?: unknown }).productType;
  if (!productType || typeof productType !== "object") return null;
  const key = (productType as { key?: unknown }).key;
  const label = (productType as { label?: unknown }).label;
  const subcategory = (productType as { subcategory?: unknown }).subcategory;
  if (typeof key !== "string" || typeof label !== "string") return null;
  return { key, label, ...(typeof subcategory === "string" ? { subcategory } : {}) };
};

export const findProductTypeConfig = (
  category?: { name?: string | null; slug?: string | null } | null,
  productTypeKey?: string | null
) => {
  const categoryConfig = findCategoryConfig(category);
  const productTypes = getProductTypesForCategory(category);
  return productTypes.find(type => type.key === productTypeKey) ?? productTypes[0] ?? {
    key: "general",
    label: "General Product",
    fields: categoryConfig.fields,
    filters: categoryConfig.filters,
  };
};

export const getSubcategories = (category?: { name?: string | null; slug?: string | null } | null) => {
  const config = findCategoryConfig(category);
  return Array.from(new Set(config.productTypes.map(type => type.subcategory || "General")));
};

export const getProductTypesForSubcategory = (
  category?: { name?: string | null; slug?: string | null } | null,
  subcategory?: string | null
) => {
  const config = findCategoryConfig(category);
  if (!subcategory) return config.productTypes;
  return config.productTypes.filter(type => (type.subcategory || "General") === subcategory);
};

export const getRequiredFields = (productType: ProductTypeConfig) => {
  const required = new Set(productType.requiredFields || []);
  productType.fields.forEach(field => {
    if (field.required) required.add(field.key);
  });
  return Array.from(required);
};

export const getCategoryAttributes = (variants: unknown): Record<string, string> => {
  if (!variants || typeof variants !== "object") return {};
  const attrs = (variants as { categoryAttributes?: unknown }).categoryAttributes;
  if (!attrs || typeof attrs !== "object") return {};
  return Object.entries(attrs as Record<string, unknown>).reduce<Record<string, string>>((acc, [key, value]) => {
    if (typeof value === "string" && value.trim()) acc[key] = value.trim();
    return acc;
  }, {});
};

export const getProductVideos = (variants: unknown): string[] => {
  if (!variants || typeof variants !== "object") return [];
  const videos = (variants as { productVideos?: unknown }).productVideos;
  return Array.isArray(videos) ? videos.filter((url): url is string => typeof url === "string" && url.trim().length > 0) : [];
};

export const mergeCategoryAttributes = (
  variants: unknown,
  categoryAttributes: Record<string, string>,
  productType?: { key: string; label: string; subcategory?: string },
  productVideos?: string[]
) => ({
  ...(variants && typeof variants === "object" ? variants as Record<string, unknown> : {}),
  categoryAttributes,
  ...(productType ? { productType } : {}),
  ...(productVideos !== undefined ? { productVideos } : {}),
});
