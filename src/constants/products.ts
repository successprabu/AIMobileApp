import type { MaterialCommunityIcons } from "@expo/vector-icons";

type Icon = keyof typeof MaterialCommunityIcons.glyphMap;

export type ProductId = "digimoi" | "mahal" | "construction" | "school";

/** The coloured top of the sign-in screens: base colour, a deeper and a lighter glow (layered circles). */
export type HeroPalette = { bg: string; deep: string; glow: string };

export type Product = {
  id: ProductId;
  /** Short name on the sign-in tabs. */
  label: string;
  icon: Icon;
  /** Buttons, links and the selected tab. */
  color: string;
  hero: HeroPalette;
  /** Small pictures floating in the hero. */
  heroIcons: Icon[];
  /** English line under "My Success" (translated with the key in taglineKey). */
  tagline: string;
  taglineKey: string;
  /** MySuccess API user types that sign in on this tab (School signs in on its own server). */
  userTypes: string[];
};

const PINK: HeroPalette = { bg: "#b0124f", deep: "#7a0a3a", glow: "#ec407a" };

/**
 * The four products on the sign-in screen. DigiMoi, Mahal and Construction share one MySuccess login per mobile
 * number and user type: the tab says which account to open when one number has several.
 */
export const PRODUCTS: Product[] = [
  {
    id: "digimoi",
    label: "DigiMoi",
    icon: "hand-heart-outline",
    color: "#c2185b",
    hero: PINK,
    heroIcons: ["ring", "flower-tulip-outline", "party-popper", "gift-outline", "heart-outline", "silverware-fork-knife"],
    tagline: "Moi & function accounts — receipts, expenses & gifts",
    taglineKey: "login_tagline_digimoi",
    // SU: the MySuccess super admin.
    userTypes: ["AU", "NU", "SU"],
  },
  {
    id: "mahal",
    label: "Mahal",
    icon: "office-building-outline",
    // Wedding maroon with gold.
    color: "#991b1b",
    hero: { bg: "#7f1d1d", deep: "#450a0a", glow: "#d4a017" },
    heroIcons: ["calendar-check", "silverware-fork-knife", "party-popper", "flower-tulip-outline", "cash-multiple", "account-group-outline"],
    tagline: "Marriage hall bookings — calendar, payments & staff",
    taglineKey: "login_tagline_mahal",
    userTypes: ["MU", "MS", "SU"],
  },
  {
    id: "construction",
    label: "Construction",
    icon: "crane",
    color: "#ea580c",
    hero: { bg: "#c2410c", deep: "#7c2d12", glow: "#fb923c" },
    heroIcons: ["crane", "account-hard-hat", "dump-truck", "wall", "hammer-wrench", "clipboard-check-outline"],
    tagline: "Construction sites — attendance, materials & daily reports",
    taglineKey: "login_tagline_construction",
    userTypes: ["CU", "CS"],
  },
  {
    id: "school",
    label: "School",
    icon: "school-outline",
    color: "#059669",
    hero: { bg: "#047857", deep: "#064e3b", glow: "#34d399" },
    heroIcons: ["book-open-variant", "pencil-outline", "bus-school", "calculator-variant-outline", "trophy-outline", "account-school-outline"],
    tagline: "School ERP & Parent Portal — attendance, fees, homework",
    taglineKey: "school_login_tagline",
    userTypes: [],
  },
];

export const product = (id: ProductId) => PRODUCTS.find((p) => p.id === id) ?? PRODUCTS[0];

/** The product a MySuccess user type belongs to (super admin: DigiMoi). */
export const productOfUserType = (userType: string): ProductId | null =>
  PRODUCTS.find((p) => p.id !== "mahal" && p.userTypes.includes(userType))?.id ??
  PRODUCTS.find((p) => p.userTypes.includes(userType))?.id ??
  null;
