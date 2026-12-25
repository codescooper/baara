// Built-in catalogue of the workshop: the brands and models most often repaired in
// West-African shops (phones first, then tablets and laptops). Every shop can add its own
// models on top (workshop_models); a model's id is modelKey(brand, model), so renaming an
// entry here would orphan the parts linked to it: add, never rename.
const range = (prefix: string, names: (string | number)[]) => names.map((name) => `${prefix}${name}`);

export type DeviceCategory = "mobile" | "ordinateur";
export const DEVICE_CATEGORIES: { id: DeviceCategory; label: string; hint: string }[] = [
  { id: "mobile", label: "Mobile", hint: "Téléphone, tablette, montre" },
  { id: "ordinateur", label: "Ordinateur", hint: "Portable, bureau, tout-en-un" },
];
export const isDeviceCategory = (value: unknown): value is DeviceCategory => value === "mobile" || value === "ordinateur";

// Phones, tablets and watches.
export const DEVICE_CATALOG: [string, string[]][] = [
  ["Apple", [
    ...range("iPhone ", ["6", "6 Plus", "6s", "6s Plus", "SE (2016)", "7", "7 Plus", "8", "8 Plus", "X", "XR", "XS", "XS Max",
      "11", "11 Pro", "11 Pro Max", "SE (2020)", "12 mini", "12", "12 Pro", "12 Pro Max", "13 mini", "13", "13 Pro", "13 Pro Max", "SE (2022)",
      "14", "14 Plus", "14 Pro", "14 Pro Max", "15", "15 Plus", "15 Pro", "15 Pro Max", "16", "16 Plus", "16 Pro", "16 Pro Max", "16e",
      "17", "17 Pro", "17 Pro Max", "Air"]),
    ...range("iPad ", ["(9e génération)", "(10e génération)", "Air", "mini", "Pro 11 pouces", "Pro 12,9 pouces"]),
    "Apple Watch",
  ]],
  ["Samsung", [
    ...range("Galaxy A", ["01", "02", "02s", "03", "03s", "04", "04s", "05", "05s", "06", "10", "10s", "11", "12", "13", "14", "14 5G", "15", "15 5G", "16", "16 5G",
      "20", "20s", "21s", "22", "23", "24", "25 5G", "26 5G", "30", "30s", "31", "32", "33 5G", "34 5G", "35 5G", "36 5G",
      "50", "51", "52", "52s 5G", "53 5G", "54 5G", "55 5G", "56 5G", "70", "71", "72", "73 5G"]),
    ...range("Galaxy S", ["8", "8+", "9", "9+", "10e", "10", "10+", "20", "20+", "20 Ultra", "20 FE", "21", "21+", "21 Ultra", "21 FE",
      "22", "22+", "22 Ultra", "23", "23+", "23 Ultra", "23 FE", "24", "24+", "24 Ultra", "24 FE", "25", "25+", "25 Ultra", "25 Edge"]),
    ...range("Galaxy Note ", ["8", "9", "10", "10+", "20", "20 Ultra"]),
    ...range("Galaxy Z ", ["Flip3", "Flip4", "Flip5", "Flip6", "Fold3", "Fold4", "Fold5", "Fold6"]),
    ...range("Galaxy M", ["12", "21", "31", "32"]),
    ...range("Galaxy Tab ", ["A7", "A8", "A9", "S6 Lite", "S7", "S8", "S9"]),
  ]],
  ["Tecno", [
    ...range("Spark ", ["6", "7", "8", "8C", "9", "10", "10 Pro", "20", "20 Pro", "30", "Go 2022", "Go 2023", "Go 2024"]),
    ...range("Camon ", ["17", "18", "19", "20", "20 Pro", "30"]),
    ...range("Pova ", ["4", "5", "6 Pro"]),
    ...range("Pop ", ["5", "6", "7", "8"]),
    "Phantom X2", "Phantom V Fold",
  ]],
  ["Infinix", [
    ...range("Hot ", ["10", "10i", "11", "12", "20", "30", "40", "40i", "50"]),
    ...range("Smart ", ["5", "6", "7", "8", "9"]),
    ...range("Note ", ["10", "11", "12", "30", "40", "40 Pro"]),
    "Zero 30", "GT 20 Pro",
  ]],
  ["itel", [
    ...range("A", ["16", "25", "26", "33", "48", "49", "56", "58", "60", "70"]),
    ...range("P", ["36", "40", "55"]),
    "S16", "S23", "Vision 1", "Vision 3",
  ]],
  ["Xiaomi", [
    ...range("Redmi ", ["9", "9A", "9C", "10", "10A", "10C", "12", "12C", "13", "13C", "14C", "A1", "A2", "A3"]),
    ...range("Redmi Note ", ["8", "9", "10", "11", "12", "13", "13 Pro", "14", "14 Pro"]),
    ...range("Xiaomi ", ["11T", "12T", "13T", "14T"]),
    ...range("POCO ", ["X3", "X5", "X6", "M5", "F5"]),
  ]],
  ["Huawei", ["P20", "P20 lite", "P30", "P30 lite", "P40 lite", "Mate 20 lite", "Y6 (2019)", "Y7 (2019)", "Y9 (2019)", "Y6p", "Y7a", "Nova 3i", "Nova 5T", "Nova 7i", "Nova 9", "MatePad"]],
  ["Oppo", ["A5 (2020)", "A9 (2020)", "A15", "A16", "A17", "A18", "A38", "A54", "A57", "A58", "A78", "Reno 6", "Reno 7", "Reno 8", "Reno 10", "Reno 11"]],
  ["Vivo", ["Y11", "Y12", "Y16", "Y17", "Y20", "Y21", "Y22", "Y35", "Y36", "V21", "V23", "V25", "V27"]],
  ["Realme", ["C11", "C21", "C25", "C30", "C31", "C33", "C35", "C51", "C53", "C55", "C61", "C63", "8", "9", "10", "11"]],
  ["Honor", ["X6", "X7", "X8", "X8a", "X9a", "50", "70", "90"]],
  ["Nokia", ["C1", "C2", "C10", "C20", "C21", "C30", "G10", "G20", "G21", "105", "106", "110"]],
  ["Google", range("Pixel ", ["6", "6a", "7", "7a", "8", "8a", "9", "9a"])],
  ["Motorola", range("Moto ", ["E13", "E20", "E22", "G04", "G14", "G24", "G54", "G84"])],
  ["Lenovo", ["Tab M10"]],
];

// Laptops, desktops and all-in-ones. "MacBook Air", "Pavilion"… keep the ids they had
// when they were listed with the phones.
export const COMPUTER_CATALOG: [string, string[]][] = [
  ["Apple", ["MacBook Air", "MacBook Pro", "iMac", "Mac mini"]],
  ["HP", ["Pavilion", "EliteBook", "ProBook", "Victus", "250 G8", "250 G9", "255 G9", "Envy", "Spectre", "Omen", "Chromebook", "EliteDesk", "ProDesk", "All-in-One"]],
  ["Dell", ["Inspiron", "Latitude", "Vostro", "XPS", "Precision", "OptiPlex", "Alienware", "G15"]],
  ["Lenovo", ["IdeaPad", "ThinkPad", "ThinkBook", "Legion", "Yoga", "V15", "V14", "ThinkCentre", "IdeaCentre"]],
  ["Acer", ["Aspire", "Nitro", "Swift", "Extensa", "TravelMate", "Predator", "Chromebook"]],
  ["Asus", ["VivoBook", "ZenBook", "TUF Gaming", "ROG", "ExpertBook", "Chromebook"]],
  ["Samsung", ["Galaxy Book", "Galaxy Book2", "Galaxy Book3", "Galaxy Book4"]],
  ["Huawei", ["MateBook D14", "MateBook D15", "MateBook 14"]],
  ["Microsoft", ["Surface Laptop", "Surface Pro"]],
  ["MSI", ["Modern", "Katana", "Thin GF63", "Prestige"]],
  ["Toshiba", ["Satellite", "Tecra", "Portégé"]],
  ["Infinix", ["InBook X1", "InBook Y1"]],
  ["Tecno", ["Megabook T1"]],
];
