import type { BrandShowcaseItem, ProductCardData } from "@/lib/config/store";

/**
 * STRICT ISOLATION GUARD:
 * Demonstration fixtures are ONLY returned during local development previews
 * (or when explicitly opted-in via NEXT_PUBLIC_ENABLE_DEMO_PREVIEW=true).
 * They NEVER carry fabricated prices, fake ratings, fake inventory counts,
 * or invented discounts, and cannot accidentally become live production catalog data.
 */
export function isDemoPreviewActive(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.NEXT_PUBLIC_ENABLE_DEMO_PREVIEW === "true"
  );
}

const DEMO_BESTSELLERS: readonly ProductCardData[] = [
  {
    id: "demo-ref-double-door",
    slug: "frost-free-double-door-refrigerator",
    brandName: "Refrigeration Series",
    title: "Frost-Free Double Door Refrigerator",
    categoryName: "Refrigerators",
    categorySlug: "refrigerators",
    imageUrl: "/images/cat-refrigerator.jpg",
    keySpecs: ["Frost-Free Cooling", "Family Capacity"],
    highlights: [
      "Brushed stainless exterior built for easy cleaning",
      "Convertible freezer-to-fridge storage flexibility",
      "Stabilizer-free operation options available in-store",
    ],
    offerPrice: null,
    mrp: null,
    inStock: true,
    availabilityLabel: "Available for enquiry",
    badges: ["Popular Category"],
    deliverySummary: "Delivery details confirmed at checkout",
    isDemoFixture: true,
  },
  {
    id: "demo-ac-inverter-split",
    slug: "inverter-split-air-conditioner",
    brandName: "Cooling Series",
    title: "Inverter Split Air Conditioner",
    categoryName: "Air Conditioners",
    categorySlug: "air-conditioners",
    imageUrl: "/images/cat-air-conditioner.jpg",
    keySpecs: ["Inverter Compressor", "Copper Condenser"],
    highlights: [
      "Variable-speed compressor designed for steady room cooling",
      "Clean airflow louvers with washable dust filtration",
      "Multiple tonnage capacities stocked across brands",
    ],
    offerPrice: null,
    mrp: null,
    inStock: true,
    availabilityLabel: "Available for enquiry",
    badges: ["Summer Essential"],
    deliverySummary: "Installation guidance provided with purchase",
    isDemoFixture: true,
  },
  {
    id: "demo-wm-front-load",
    slug: "front-load-automatic-washing-machine",
    brandName: "Laundry Care Series",
    title: "Front-Load Automatic Washing Machine",
    categoryName: "Washing Machines",
    categorySlug: "washing-machines",
    imageUrl: "/images/cat-washing-machine.jpg",
    keySpecs: ["Fully Automatic", "Gentle Drum Care"],
    highlights: [
      "Multiple fabric wash programs for daily Indian wear",
      "Water-efficient tumble wash with high-speed spin",
      "Clear dial interface easy for every family member",
    ],
    offerPrice: null,
    mrp: null,
    inStock: true,
    availabilityLabel: "Available for enquiry",
    badges: ["Family Favourite"],
    deliverySummary: "Delivery details confirmed at checkout",
    isDemoFixture: true,
  },
  {
    id: "demo-tv-4k-smart",
    slug: "ultra-hd-smart-led-television",
    brandName: "Display Series",
    title: "Ultra-HD 4K Smart LED Television",
    categoryName: "Televisions",
    categorySlug: "televisions",
    imageUrl: "/images/cat-television.jpg",
    keySpecs: ["4K LED Panel", "Slim Bezel Design"],
    highlights: [
      "Crisp picture clarity for sports, news, and family movies",
      "Tabletop stand and wall-mount compatibility",
      "Multiple screen sizes available for living rooms and bedrooms",
    ],
    offerPrice: null,
    mrp: null,
    inStock: true,
    availabilityLabel: "Available for enquiry",
    badges: ["Home Entertainment"],
    deliverySummary: "Check showroom for live screen demo",
    isDemoFixture: true,
  },
];

const DEMO_NEW_ARRIVALS: readonly ProductCardData[] = [
  {
    id: "demo-fan-bldc-ceiling",
    slug: "bldc-energy-saving-ceiling-fan",
    brandName: "Air Circulation Series",
    title: "BLDC Energy-Saving 3-Blade Ceiling Fan",
    categoryName: "Ceiling Fans",
    categorySlug: "ceiling-fans",
    imageUrl: "/images/cat-ceiling-fan.jpg",
    keySpecs: ["BLDC Motor", "Low Power Draw"],
    highlights: [
      "Designed to reduce electricity consumption over long summer hours",
      "Quiet balanced airflow with modern metallic finish",
      "Runs smoothly even during inverter backup",
    ],
    offerPrice: null,
    mrp: null,
    inStock: true,
    availabilityLabel: "Available for enquiry",
    badges: ["New Arrival"],
    deliverySummary: "Ready for showroom pickup or delivery",
    isDemoFixture: true,
  },
  {
    id: "demo-cooler-desert-honeycomb",
    slug: "desert-honeycomb-air-cooler",
    brandName: "Cooling Series",
    title: "High-Airflow Desert Honeycomb Air Cooler",
    categoryName: "Air Coolers",
    categorySlug: "air-coolers",
    imageUrl: "/images/cat-air-cooler.jpg",
    keySpecs: ["Honeycomb Pads", "Large Tank"],
    highlights: [
      "Strong air throw suited for dry summer heat and open rooms",
      "Easy-roll caster wheels for effortless room-to-room movement",
      "Compatible with home inverter power backup",
    ],
    offerPrice: null,
    mrp: null,
    inStock: true,
    availabilityLabel: "Available for enquiry",
    badges: ["New Arrival"],
    deliverySummary: "Ready for showroom pickup or delivery",
    isDemoFixture: true,
  },
  {
    id: "demo-fan-high-velocity-table",
    slug: "high-velocity-table-fan",
    brandName: "Air Circulation Series",
    title: "High-Velocity Matte Finish Table Fan",
    categoryName: "Table Fans",
    categorySlug: "table-fans",
    imageUrl: "/images/cat-table-fan.jpg",
    keySpecs: ["3-Speed Control", "Wide Oscillation"],
    highlights: [
      "Focused airflow for study desks, kitchens, and bedrooms",
      "Sturdy protective grille and weighted anti-slip base",
      "Compact footprint with smooth tilt adjustment",
    ],
    offerPrice: null,
    mrp: null,
    inStock: true,
    availabilityLabel: "Available for enquiry",
    badges: ["Compact Pick"],
    deliverySummary: "Ready for showroom pickup or delivery",
    isDemoFixture: true,
  },
  {
    id: "demo-ref-compact-kitchen",
    slug: "everyday-family-refrigerator",
    brandName: "Refrigeration Series",
    title: "Brushed Steel Multi-Airflow Refrigerator",
    categoryName: "Refrigerators",
    categorySlug: "refrigerators",
    imageUrl: "/images/cat-refrigerator.jpg",
    keySpecs: ["Multi-Airflow", "Toughened Shelves"],
    highlights: [
      "Even cooling across every shelf for fresh vegetables and dairy",
      "Heavy-duty glass shelves built for Indian steel cookware",
      "Low-noise compressor engineered for long daily life",
    ],
    offerPrice: null,
    mrp: null,
    inStock: true,
    availabilityLabel: "Available for enquiry",
    badges: ["New Arrival"],
    deliverySummary: "Delivery details confirmed at checkout",
    isDemoFixture: true,
  },
];

const DEMO_FEATURED_SHOWCASE: ProductCardData = {
  id: "demo-featured-ac",
  slug: "featured-inverter-split-ac",
  brandName: "Featured Showroom Spotlight",
  title: "All-Weather Inverter Split Air Conditioner",
  categoryName: "Air Conditioners",
  categorySlug: "air-conditioners",
  imageUrl: "/images/cat-air-conditioner.jpg",
  keySpecs: ["Inverter Cooling", "Copper Coil", "Low-Noise Mode"],
  highlights: [
    "Engineered for high ambient Indian summers with consistent cooling performance",
    "Copper condenser design for simpler long-term maintenance and durability",
    "Quiet indoor airflow suited for family bedrooms and study rooms",
    "Ask our showroom team to match the right tonnage to your room size",
  ],
  offerPrice: null,
  mrp: null,
  inStock: true,
  availabilityLabel: "Available in multiple capacities",
  badges: ["Featured Showcase"],
  deliverySummary: "Check showroom for current models & pricing",
  isDemoFixture: true,
};

/**
 * Neutral appliance-department brand directory slots for development preview.
 * Does NOT invent real third-party brand partnerships or imply authorization.
 * Admin panel replaces these with owner-verified brand logos & names in Phase 3.
 */
const DEMO_BRAND_TILES: readonly BrandShowcaseItem[] = [
  {
    id: "brand-slot-cooling",
    name: "Cooling & AC Brands",
    slug: "cooling-ac-brands",
    logoUrl: null,
    monogram: "AC",
    categoryFocus: "Split & Window Air Conditioners",
    isActive: true,
    isDemoFixture: true,
  },
  {
    id: "brand-slot-refrigeration",
    name: "Refrigeration Brands",
    slug: "refrigeration-brands",
    logoUrl: null,
    monogram: "RF",
    categoryFocus: "Single & Double Door Fridges",
    isActive: true,
    isDemoFixture: true,
  },
  {
    id: "brand-slot-laundry",
    name: "Laundry Care Brands",
    slug: "laundry-care-brands",
    logoUrl: null,
    monogram: "WM",
    categoryFocus: "Front-Load & Top-Load Washers",
    isActive: true,
    isDemoFixture: true,
  },
  {
    id: "brand-slot-tv",
    name: "Television Brands",
    slug: "television-brands",
    logoUrl: null,
    monogram: "TV",
    categoryFocus: "HD, Full HD & 4K Smart LED",
    isActive: true,
    isDemoFixture: true,
  },
  {
    id: "brand-slot-fans",
    name: "Fan & Airflow Brands",
    slug: "fan-airflow-brands",
    logoUrl: null,
    monogram: "FN",
    categoryFocus: "BLDC Ceiling & Table Fans",
    isActive: true,
    isDemoFixture: true,
  },
  {
    id: "brand-slot-coolers",
    name: "Air Cooler Brands",
    slug: "air-cooler-brands",
    logoUrl: null,
    monogram: "CL",
    categoryFocus: "Desert & Personal Air Coolers",
    isActive: true,
    isDemoFixture: true,
  },
];

export function getPreviewBestsellers(): readonly ProductCardData[] {
  return isDemoPreviewActive() ? DEMO_BESTSELLERS : [];
}

export function getPreviewNewArrivals(): readonly ProductCardData[] {
  return isDemoPreviewActive() ? DEMO_NEW_ARRIVALS : [];
}

export function getPreviewFeaturedProduct(): ProductCardData | null {
  return isDemoPreviewActive() ? DEMO_FEATURED_SHOWCASE : null;
}

export function getPreviewBrandTiles(): readonly BrandShowcaseItem[] {
  return isDemoPreviewActive() ? DEMO_BRAND_TILES : [];
}
