// Seed data: markets, stores and parts. Copied into the database at start-up.
// Card lengths, sockets and memory limits come from the PCPartPicker-based
// "pc-part-dataset"; case and cooler dimensions are the makers' published figures.
// `estimate` is a rough INR price (December 2026). It is shown, marked "estimate",
// only when no store price has been found.

export const markets = [
  { code: 'PK', name: 'Pakistan', currency: 'PKR', locale: 'en-PK', per_inr: 3.0 },   // the first one is the default
  { code: 'IN', name: 'India', currency: 'INR', locale: 'en-IN', per_inr: 1 },
];

// adapter = how prices are read. PakByte's robots.txt asks programs not to use its
// search, so its prices are looked up by hand (Search, then Type price).
export const stores = [
  { id: 'md', market: 'IN', name: 'MD Computers', base_url: 'https://mdcomputers.in', search_url: 'https://mdcomputers.in/?route=product/search&search={q}', adapter: 'html' },
  { id: 'prime', market: 'IN', name: 'PrimeABGB', base_url: 'https://www.primeabgb.com', search_url: 'https://www.primeabgb.com/?post_type=product&s={q}', adapter: 'woo' },
  { id: 'vedant', market: 'IN', name: 'Vedant Computers', base_url: 'https://www.vedantcomputers.com', search_url: 'https://www.vedantcomputers.com/index.php?route=product/search&search={q}', adapter: 'html' },
  { id: 'pcstudio', market: 'IN', name: 'PC Studio', base_url: 'https://www.pcstudio.in', search_url: 'https://www.pcstudio.in/?post_type=product&s={q}', adapter: 'woo' },
  { id: 'elite', market: 'IN', name: 'EliteHubs', base_url: 'https://elitehubs.com', search_url: 'https://elitehubs.com/search?type=product&q={q}', adapter: 'shopify' },
  { id: 'techmatched', market: 'PK', name: 'TechMatched', base_url: 'https://techmatched.pk', search_url: 'https://techmatched.pk/?post_type=product&s={q}', adapter: 'woo' },
  { id: 'zestro', market: 'PK', name: 'Zestro Gaming', base_url: 'https://zestrogaming.com', search_url: 'https://zestrogaming.com/?post_type=product&s={q}', adapter: 'woo' },
  { id: 'eezepc', market: 'PK', name: 'EezePC', base_url: 'https://eezepc.com', search_url: 'https://eezepc.com/?post_type=product&s={q}', adapter: 'woo' },
  { id: 'zah', market: 'PK', name: 'Zah Computers', base_url: 'https://zahcomputers.pk', search_url: 'https://zahcomputers.pk/?post_type=product&s={q}', adapter: 'auto' },
  { id: 'pakbyte', market: 'PK', name: 'PakByte', base_url: 'https://www.pakbyte.pk', search_url: 'https://www.pakbyte.pk/?post_type=product&s={q}', adapter: 'manual' },
  { id: 'junaid', market: 'PK', name: 'Junaid Tech', base_url: 'https://junaidtech.pk', search_url: 'https://junaidtech.pk/?post_type=product&s={q}', adapter: 'auto' },
];

const parts = [];
const add = (category, id, brand, name, estimate, specs, all, none = [], search) =>
  parts.push({ id, category, brand, name, estimate, specs, all, none, search: (search || `${brand} ${name}`).replace(/[()]/g, '') });

// power = maximum sustained package power in watts, box = cooler included in the box
const cpu = (id, brand, name, est, socket, cores, boost, power, igpu, box, mem) =>
  add('cpu', id, brand, name, est, { socket, cores, boost, power, igpu, box, mem }, [name.toLowerCase().replace(/^core /, '')],
    ['motherboard', 'tray', 'laptop', 'pc', 'rtx', 'geforce', 'rx', ...(box ? ['oem'] : [])], `${name}`);
cpu('r5-5600', 'AMD', 'Ryzen 5 5600', 13000, 'AM4', 6, 4.4, 76, false, true, ['DDR4']);
cpu('r5-5600gt', 'AMD', 'Ryzen 5 5600GT', 20800, 'AM4', 6, 4.6, 88, true, true, ['DDR4']);
cpu('r7-5700x', 'AMD', 'Ryzen 7 5700X', 15700, 'AM4', 8, 4.6, 76, false, false, ['DDR4']);
cpu('r5-7500f', 'AMD', 'Ryzen 5 7500F', 14800, 'AM5', 6, 5.0, 88, false, false, ['DDR5']);
cpu('r5-7600', 'AMD', 'Ryzen 5 7600', 19400, 'AM5', 6, 5.1, 88, true, true, ['DDR5']);
cpu('r5-9600x', 'AMD', 'Ryzen 5 9600X', 18900, 'AM5', 6, 5.4, 88, true, false, ['DDR5']);
cpu('r7-7700', 'AMD', 'Ryzen 7 7700', 26000, 'AM5', 8, 5.3, 88, true, true, ['DDR5']);
cpu('r7-9700x', 'AMD', 'Ryzen 7 9700X', 27000, 'AM5', 8, 5.5, 88, true, false, ['DDR5']);
cpu('r7-7800x3d', 'AMD', 'Ryzen 7 7800X3D', 30000, 'AM5', 8, 5.0, 162, true, false, ['DDR5']);
cpu('r7-9800x3d', 'AMD', 'Ryzen 7 9800X3D', 45500, 'AM5', 8, 5.2, 162, true, false, ['DDR5']);
cpu('r9-9900x', 'AMD', 'Ryzen 9 9900X', 38000, 'AM5', 12, 5.6, 162, true, false, ['DDR5']);
cpu('r9-9950x', 'AMD', 'Ryzen 9 9950X', 58900, 'AM5', 16, 5.7, 230, true, false, ['DDR5']);
cpu('i3-12100f', 'Intel', 'Core i3-12100F', 10500, 'LGA1700', 4, 4.3, 89, false, true, ['DDR4', 'DDR5']);
cpu('i5-12400f', 'Intel', 'Core i5-12400F', 13700, 'LGA1700', 6, 4.4, 117, false, true, ['DDR4', 'DDR5']);
cpu('i5-14400f', 'Intel', 'Core i5-14400F', 15300, 'LGA1700', 10, 4.7, 148, false, true, ['DDR4', 'DDR5']);
cpu('i5-14600k', 'Intel', 'Core i5-14600K', 28400, 'LGA1700', 14, 5.3, 181, true, false, ['DDR4', 'DDR5']);
cpu('i7-14700k', 'Intel', 'Core i7-14700K', 43300, 'LGA1700', 20, 5.6, 253, true, false, ['DDR4', 'DDR5']);
cpu('u5-225f', 'Intel', 'Core Ultra 5 225F', 13000, 'LGA1851', 10, 4.9, 121, false, true, ['DDR5']);
cpu('u5-245k', 'Intel', 'Core Ultra 5 245K', 21900, 'LGA1851', 14, 5.2, 159, true, false, ['DDR5']);
cpu('u7-265k', 'Intel', 'Core Ultra 7 265K', 31100, 'LGA1851', 20, 5.5, 250, true, false, ['DDR5']);

// "Tray" processors are sold without a box or a cooler. Most Pakistani shops sell these.
const tray = (id, brand, name, est, socket, cores, boost, power, igpu, mem) =>
  add('cpu', id, brand, `${name} (tray, no cooler)`, est, { socket, cores, boost, power, igpu, box: false, mem },
    [name.toLowerCase().replace(/^core /, ''), 'tray'], ['motherboard', 'laptop', 'pc', 'rtx', 'geforce', 'rx'], name);
tray('r5-5600-t', 'AMD', 'Ryzen 5 5600', 10500, 'AM4', 6, 4.4, 76, false, ['DDR4']);
tray('r7-5700x-t', 'AMD', 'Ryzen 7 5700X', 14800, 'AM4', 8, 4.6, 76, false, ['DDR4']);
tray('r5-7500f-t', 'AMD', 'Ryzen 5 7500F', 11000, 'AM5', 6, 5.0, 88, false, ['DDR5']);
tray('r5-9600x-t', 'AMD', 'Ryzen 5 9600X', 17300, 'AM5', 6, 5.4, 88, true, ['DDR5']);
tray('r7-7700-t', 'AMD', 'Ryzen 7 7700', 16200, 'AM5', 8, 5.3, 88, true, ['DDR5']);
tray('r7-9700x-t', 'AMD', 'Ryzen 7 9700X', 25000, 'AM5', 8, 5.5, 88, true, ['DDR5']);
tray('r7-7800x3d-t', 'AMD', 'Ryzen 7 7800X3D', 27700, 'AM5', 8, 5.0, 162, true, ['DDR5']);
tray('r7-9800x3d-t', 'AMD', 'Ryzen 7 9800X3D', 39300, 'AM5', 8, 5.2, 162, true, ['DDR5']);
tray('i5-12400-t', 'Intel', 'Core i5-12400', 14300, 'LGA1700', 6, 4.4, 117, true, ['DDR4', 'DDR5']);
tray('i5-12400f-t', 'Intel', 'Core i5-12400F', 12000, 'LGA1700', 6, 4.4, 117, false, ['DDR4', 'DDR5']);
tray('i5-14400f-t', 'Intel', 'Core i5-14400F', 14000, 'LGA1700', 10, 4.7, 148, false, ['DDR4', 'DDR5']);
tray('u5-245k-t', 'Intel', 'Core Ultra 5 245K', 18300, 'LGA1851', 14, 5.2, 159, true, ['DDR5']);

// oldBios = Ryzen 9000 may need a BIOS update before it starts on this board
const board = (id, brand, name, est, socket, form, mem, slots, maxGb, m2, sata, all, none = [], oldBios = false) =>
  add('board', id, brand, name, est, { socket, form, mem, slots, maxGb, m2, sata, oldBios }, all, none);
board('b450m-a', 'MSI', 'B450M-A PRO MAX II', 6100, 'AM4', 'Micro-ATX', 'DDR4', 2, 64, 1, 4, ['b450m a', 'max ii']);
board('b550m-k', 'Gigabyte', 'B550M K', 8500, 'AM4', 'Micro-ATX', 'DDR4', 4, 128, 2, 4, ['gigabyte', 'b550m k']);
board('b550m-vdh', 'MSI', 'B550M PRO-VDH WIFI', 10100, 'AM4', 'Micro-ATX', 'DDR4', 4, 128, 2, 4, ['b550m pro vdh', 'wifi']);
board('h610m-h', 'Gigabyte', 'H610M H V3 DDR4', 7000, 'LGA1700', 'Micro-ATX', 'DDR4', 2, 64, 1, 4, ['h610m h', 'ddr4']);
board('b760m-ds3h-d4', 'Gigabyte', 'B760M DS3H DDR4', 11500, 'LGA1700', 'Micro-ATX', 'DDR4', 4, 128, 2, 4, ['b760m ds3h', 'ddr4'], ['ax', 'wifi', 'wifi6e', 'gen5']);
board('b760m-gp', 'MSI', 'B760M GAMING PLUS WIFI', 16300, 'LGA1700', 'Micro-ATX', 'DDR5', 4, 192, 2, 4, ['msi', 'b760m gaming plus wifi'], ['ddr4', 'd4']);
board('z790-tom', 'MSI', 'MAG Z790 TOMAHAWK WIFI', 31800, 'LGA1700', 'ATX', 'DDR5', 4, 192, 4, 7, ['z790 tomahawk', 'wifi'], ['ddr4', 'd4', 'max']);
board('b650m-k', 'ASUS', 'PRIME B650M-K', 10800, 'AM5', 'Micro-ATX', 'DDR5', 2, 96, 2, 4, ['prime b650m k'], [], true);
board('b650m-gw', 'Gigabyte', 'B650M GAMING WIFI', 10000, 'AM5', 'Micro-ATX', 'DDR5', 2, 128, 1, 4, ['gigabyte', 'b650m gaming wifi'], [], true);
board('b650m-gp', 'Gigabyte', 'B650M GAMING PLUS WIFI', 14500, 'AM5', 'Micro-ATX', 'DDR5', 4, 192, 2, 4, ['gigabyte', 'b650m gaming plus wifi'], [], true);
board('b650-gp', 'MSI', 'B650 GAMING PLUS WIFI', 17500, 'AM5', 'ATX', 'DDR5', 4, 192, 2, 4, ['msi', 'b650 gaming plus wifi'], [], true);
board('b650i-ultra', 'Gigabyte', 'B650I AORUS ULTRA', 25500, 'AM5', 'Mini-ITX', 'DDR5', 2, 96, 3, 2, ['b650i aorus ultra'], [], true);
board('b850i-edge', 'MSI', 'MPG B850I EDGE TI WIFI', 27500, 'AM5', 'Mini-ITX', 'DDR5', 2, 128, 2, 2, ['b850i edge ti wifi']);
board('b850m-gp', 'MSI', 'B850M GAMING PLUS WIFI6E', 16100, 'AM5', 'Micro-ATX', 'DDR5', 4, 256, 2, 4, ['msi', 'b850m gaming plus wifi6e']);
board('b850-eagle', 'Gigabyte', 'B850 EAGLE WIFI6E', 19500, 'AM5', 'ATX', 'DDR5', 4, 256, 3, 4, ['b850 eagle', 'wifi6e'], ['ice']);
board('b850-tom', 'MSI', 'MAG B850 TOMAHAWK MAX WIFI', 24700, 'AM5', 'ATX', 'DDR5', 4, 256, 4, 4, ['b850 tomahawk max wifi']);
board('b850-s', 'MSI', 'PRO B850-S WIFI6E', 19500, 'AM5', 'ATX', 'DDR5', 4, 256, 2, 4, ['msi', 'pro b850 s']);
board('x870-tom', 'MSI', 'MAG X870 TOMAHAWK WIFI', 34200, 'AM5', 'ATX', 'DDR5', 4, 256, 4, 4, ['x870 tomahawk wifi']);
board('b860m-tuf', 'ASUS', 'TUF GAMING B860M-PLUS WIFI', 25900, 'LGA1851', 'Micro-ATX', 'DDR5', 4, 256, 3, 4, ['tuf gaming b860m plus wifi']);
board('z890-tom', 'MSI', 'MAG Z890 TOMAHAWK WIFI', 31900, 'LGA1851', 'ATX', 'DDR5', 4, 256, 4, 4, ['z890 tomahawk wifi'], ['ii']);

const ALL = ['AM4', 'AM5', 'LGA1700', 'LGA1851'];
// Air coolers: height, footprint (w x d) in mm. Liquid coolers: radiator size.
const air = (id, brand, name, est, height, w, d, watts, all, none = [], sockets = ALL) =>
  add('cooler', id, brand, name, est, { type: 'air', height, w, d, watts, sockets }, all, none);
const aio = (id, brand, name, est, radiator, watts, all, none = []) =>
  add('cooler', id, brand, name, est, { type: 'liquid', radiator, height: 60, w: 75, d: 75, watts, sockets: ALL }, all, none);
air('ag400', 'DeepCool', 'AG400', 1800, 150, 125, 92, 220, ['ag400'], ['argb', 'digital', 'plus', 'led', 'g2']);
air('se214', 'ID-Cooling', 'SE-214-XT V2 ARGB', 1800, 152, 128, 73, 200, ['se 214 xt v2', 'argb'], ['plus', 'white']);
air('ak400d', 'DeepCool', 'AK400 Digital', 3200, 155, 127, 97, 220, ['ak400 digital']);
air('hyper212', 'Cooler Master', 'Hyper 212 Spectrum V3', 1800, 154, 123, 75, 150, ['hyper 212 spectrum']);
air('ak400', 'DeepCool', 'AK400', 2200, 155, 127, 97, 220, ['ak400'], ['digital', 'zero', 'plus', 'wh', 'white']);
air('pa120', 'Thermalright', 'Peerless Assassin 120 SE', 3800, 155, 125, 135, 245, ['peerless assassin 120 se'], ['argb', 'white', 'digital']);
air('ak620', 'DeepCool', 'AK620', 5700, 160, 129, 138, 260, ['ak620'], ['digital', 'zero', 'g2']);
air('nh-d15', 'Noctua', 'NH-D15 chromax.black', 11000, 165, 150, 161, 250, ['nh d15', 'chromax'], ['nh d15s', 'g2']);
air('nh-l9a', 'Noctua', 'NH-L9a-AM5', 5100, 37, 114, 92, 95, ['nh l9a am5'], ['chromax'], ['AM5']);
aio('ml240', 'Cooler Master', 'MasterLiquid 240L Core ARGB', 5300, 240, 220, ['masterliquid 240l core'], ['white']);
aio('le520', 'DeepCool', 'LE520', 6300, 240, 220, ['le520'], ['wh', 'white']);
aio('ml360', 'Cooler Master', 'MasterLiquid 360L Core ARGB', 8200, 360, 280, ['masterliquid 360l core'], ['white']);
aio('le360', 'DeepCool', 'LE360 V2', 6200, 360, 260, ['le360', 'v2']);
aio('lf3-360', 'Arctic', 'Liquid Freezer III Pro 360', 10500, 360, 320, ['liquid freezer iii', '360'], ['argb', 'a rgb', 'white']);

const ram = (id, brand, name, est, mem, sticks, stickGb, speed, all, none = [], search) =>
  add('ram', id, brand, name, est, { mem, sticks, stickGb, speed }, all, ['laptop', 'sodimm', 'so dimm', ...none], search);
ram('d4-8-xpg', 'ADATA XPG', 'Gammix D35 8GB DDR4-3200', 6300, 'DDR4', 1, 8, 3200, ['d35', '8gb', '3200'], ['16gb', 'rgb', 'white'], 'XPG Gammix D35 8GB 3200');
ram('d4-8-tra', 'Transcend', '8GB DDR4-3200', 5700, 'DDR4', 1, 8, 3200, ['transcend', '8gb', '3200', 'ddr4'], ['16gb', '32gb'], 'Transcend 8GB 3200MHz DDR4');
ram('d4-16-d35g', 'ADATA XPG', 'Spectrix D35G RGB 16GB (2x8GB) DDR4-3200', 14700, 'DDR4', 2, 8, 3200, ['d35g', '16gb', '8gb', '3200'], ['32gb', 'white'], 'XPG Spectrix D35G 16GB');
ram('d4-16-lpx', 'Corsair', 'Vengeance LPX 16GB (2x8GB) DDR4-3200', 12800, 'DDR4', 2, 8, 3200, ['vengeance lpx', '16gb', '8gb', '3200'], ['32gb'], 'Corsair Vengeance LPX 16GB 3200');
ram('d4-16x1-lpx', 'Corsair', 'Vengeance LPX 16GB (1x16GB) DDR4-3200', 12100, 'DDR4', 1, 16, 3200, ['vengeance lpx', '16gb', '3200'], ['8gb', '32gb'], 'Corsair Vengeance LPX 16GB 3200');
ram('d4-32-lpx', 'Corsair', 'Vengeance LPX 32GB (2x16GB) DDR4-3200', 24500, 'DDR4', 2, 16, 3200, ['vengeance lpx', '32gb', '16gb', '3200'], [], 'Corsair Vengeance LPX 32GB 3200');
ram('d5-16-hik', 'Hiksemi', 'Hiker 16GB DDR5-5600', 23300, 'DDR5', 1, 16, 5600, ['hiksemi hiker', '16gb', '5600'], [], 'Hiksemi Hiker 16GB 5600MHz');
ram('d5-16-fury', 'Kingston', 'Fury Beast 16GB DDR5-5600', 34000, 'DDR5', 1, 16, 5600, ['fury beast', '16gb', '5600'], ['rgb', '32gb', '8gb', 'white'], 'Kingston Fury Beast 16GB 5600');
ram('d5-16-lancer', 'ADATA XPG', 'Lancer Blade 16GB DDR5-6000', 28400, 'DDR5', 1, 16, 6000, ['lancer blade', '16gb', '6000'], ['rgb', '32gb', 'white'], 'XPG Lancer Blade 16GB 6000');
ram('d5-32-veng', 'Corsair', 'Vengeance 32GB (2x16GB) DDR5-6000', 57000, 'DDR5', 2, 16, 6000, ['vengeance', '32gb', '16gb', '6000', 'ddr5'], ['rgb', 'white', '64gb'], 'Corsair Vengeance 32GB DDR5 6000');
ram('d5-32-flare', 'G.Skill', 'Flare X5 32GB (2x16GB) DDR5-6000', 54200, 'DDR5', 2, 16, 6000, ['flare x5', '32gb', '6000'], ['64gb'], 'G.Skill Flare X5 32GB 6000');
ram('d5-64-veng', 'Corsair', 'Vengeance 64GB (2x32GB) DDR5-6000', 112000, 'DDR5', 2, 32, 6000, ['vengeance', '64gb', '32gb', '6000', 'ddr5'], ['rgb', 'white'], 'Corsair Vengeance 64GB DDR5 6000');

// power = board power, psu = supply size the GPU maker recommends, plug = power connector
const gpu = (id, brand, name, est, chip, vram, length, thick, power, psu, plug, all, none = [], search) =>
  add('gpu', id, brand, name, est, { chip, vram, length, thick, power, psu, plug }, all, ['laptop', ...none], search);
gpu('3050-gb', 'Gigabyte', 'RTX 3050 WINDFORCE OC V2 6G', 27400, 'RTX 3050 6GB', 6, 191, 36, 70, 300, 'none', ['gigabyte', 'rtx 3050', 'windforce', 'v2'], ['8gb'], 'Gigabyte RTX 3050 Windforce OC V2 6GB');
gpu('3050-msi', 'MSI', 'RTX 3050 VENTUS 2X 6G OC', 32300, 'RTX 3050 6GB', 6, 189, 42, 70, 300, 'none', ['msi', 'rtx 3050', 'ventus 2x', '6g'], ['8gb'], 'MSI RTX 3050 Ventus 2X');
gpu('5050-gb', 'Gigabyte', 'RTX 5050 WINDFORCE OC 8G', 51000, 'RTX 5050', 8, 199, 40, 130, 550, '8-pin', ['gigabyte', 'rtx 5050', 'windforce'], [], 'Gigabyte RTX 5050 Windforce');
gpu('5050-msi', 'MSI', 'RTX 5050 VENTUS 2X OC 8G', 47300, 'RTX 5050', 8, 197, 41, 130, 550, '8-pin', ['msi', 'rtx 5050', 'ventus 2x'], [], 'MSI RTX 5050 Ventus 2X');
gpu('5060-msi', 'MSI', 'RTX 5060 VENTUS 2X OC 8G', 57100, 'RTX 5060', 8, 197, 41, 145, 550, '8-pin', ['msi', 'rtx 5060', 'ventus 2x'], ['ti'], 'MSI RTX 5060 Ventus 2X');
gpu('5060-asus', 'ASUS', 'Dual RTX 5060 OC 8GB', 57100, 'RTX 5060', 8, 228, 50, 145, 550, '8-pin', ['asus', 'dual', 'rtx 5060'], ['ti', 'palit', 'white'], 'ASUS Dual RTX 5060');
gpu('5060ti-msi', 'MSI', 'RTX 5060 Ti VENTUS 2X OC PLUS 16G', 108800, 'RTX 5060 Ti', 16, 227, 41, 180, 600, '8-pin', ['msi', 'rtx 5060 ti', 'ventus 2x', '16g'], ['8gb', 'white'], 'MSI RTX 5060 Ti Ventus 2X 16GB');
gpu('5060ti-asus', 'ASUS', 'Dual RTX 5060 Ti OC 16GB', 99000, 'RTX 5060 Ti', 16, 229, 50, 180, 600, '8-pin', ['asus', 'dual', 'rtx 5060 ti', '16gb'], ['8gb', 'white', 'palit'], 'ASUS Dual RTX 5060 Ti 16GB');
gpu('5070-msi', 'MSI', 'RTX 5070 VENTUS 2X OC 12G', 110000, 'RTX 5070', 12, 236, 50, 220, 650, '12V-2x6', ['msi', 'rtx 5070', 'ventus 2x'], ['ti'], 'MSI RTX 5070 Ventus 2X');
gpu('5070-gb', 'Gigabyte', 'RTX 5070 WINDFORCE OC SFF 12G', 108000, 'RTX 5070', 12, 282, 50, 220, 650, '12V-2x6', ['gigabyte', 'rtx 5070', 'windforce'], ['ti'], 'Gigabyte RTX 5070 Windforce');
gpu('5070-asus', 'ASUS', 'Dual RTX 5070 OC 12GB', 108800, 'RTX 5070', 12, 249, 50, 220, 650, '12V-2x6', ['asus', 'dual', 'rtx 5070', '12gb'], ['ti', 'white', 'palit'], 'ASUS Dual RTX 5070');
gpu('5070ti-msi', 'MSI', 'RTX 5070 Ti VENTUS 3X OC 16G', 161000, 'RTX 5070 Ti', 16, 303, 50, 300, 750, '12V-2x6', ['msi', 'rtx 5070 ti', 'ventus 3x'], ['white'], 'MSI RTX 5070 Ti Ventus 3X');
gpu('5070ti-gb', 'Gigabyte', 'RTX 5070 Ti GAMING OC 16G', 150000, 'RTX 5070 Ti', 16, 340, 70, 300, 750, '12V-2x6', ['gigabyte', 'rtx 5070 ti', 'gaming oc'], ['white'], 'Gigabyte RTX 5070 Ti Gaming OC');
gpu('5080-zotac', 'Zotac', 'RTX 5080 Solid Core OC 16GB', 248000, 'RTX 5080', 16, 304, 58, 360, 850, '12V-2x6', ['zotac', 'rtx 5080', 'solid core oc'], ['white'], 'Zotac RTX 5080 Solid Core OC');
gpu('5080-gb', 'Gigabyte', 'RTX 5080 GAMING OC 16G', 258500, 'RTX 5080', 16, 340, 70, 360, 850, '12V-2x6', ['gigabyte', 'rtx 5080', 'gaming oc'], ['white'], 'Gigabyte RTX 5080 Gaming OC');
gpu('b580-asr', 'ASRock', 'Arc B580 Challenger OC 12GB', 49000, 'Arc B580', 12, 249, 41, 190, 600, '8-pin', ['b580', 'challenger'], [], 'ASRock B580 Challenger');
gpu('7600-sap', 'Sapphire', 'PULSE RX 7600 8GB', 42000, 'RX 7600', 8, 240, 46, 165, 550, '8-pin', ['sapphire', 'rx 7600', 'pulse'], ['xt'], 'Sapphire Pulse RX 7600');
gpu('9060xt-sap', 'Sapphire', 'PULSE RX 9060 XT 16GB', 68900, 'RX 9060 XT', 16, 240, 45, 160, 500, '8-pin', ['sapphire', 'rx 9060 xt', 'pulse', '16gb'], ['8gb'], 'Sapphire Pulse RX 9060 XT 16GB');
gpu('9060xt-asr', 'ASRock', 'RX 9060 XT Challenger OC 16GB', 65000, 'RX 9060 XT', 16, 249, 41, 160, 500, '8-pin', ['asrock', 'rx 9060 xt', 'challenger', '16gb'], [], 'ASRock RX 9060 XT Challenger');
gpu('9070-sap', 'Sapphire', 'PULSE RX 9070 16GB', 92000, 'RX 9070', 16, 280, 50, 220, 650, '2x 8-pin', ['sapphire', 'rx 9070', 'pulse'], ['xt'], 'Sapphire Pulse RX 9070');
gpu('9070xt-sap', 'Sapphire', 'PULSE RX 9070 XT 16GB', 107900, 'RX 9070 XT', 16, 320, 61, 304, 750, '2x 8-pin', ['sapphire', 'rx 9070 xt', 'pulse'], [], 'Sapphire Pulse RX 9070 XT');

const drive = (id, brand, name, est, bus, gb, all, none = [], search) =>
  add('storage', id, brand, name, est, { bus, gb }, all, ['external', 'portable', 'heatsink', ...none], search);
drive('nv3-500', 'Kingston', 'NV3 500GB NVMe', 10200, 'M.2', 500, ['nv3', '500gb'], ['2230'], 'Kingston NV3 500GB');
drive('nm620-512', 'Lexar', 'NM620 512GB NVMe', 8500, 'M.2', 512, ['nm620', '512gb'], [], 'Lexar NM620 512GB');
drive('nv3-1t', 'Kingston', 'NV3 1TB NVMe', 13400, 'M.2', 1000, ['nv3', '1tb'], ['2230'], 'Kingston NV3 1TB');
drive('nv3-2t', 'Kingston', 'NV3 2TB NVMe', 29000, 'M.2', 2000, ['nv3', '2tb'], ['2230'], 'Kingston NV3 2TB');
drive('sn5000-1t', 'WD', 'Blue SN5000 1TB NVMe', 13700, 'M.2', 1000, ['sn5000', '1tb'], [], 'WD Blue SN5000 1TB');
drive('sn7100-1t', 'WD', 'Black SN7100 1TB NVMe', 17800, 'M.2', 1000, ['sn7100', '1tb'], [], 'WD Black SN7100 1TB');
drive('sn850x-2t', 'WD', 'Black SN850X 2TB NVMe', 44000, 'M.2', 2000, ['sn850x', '2tb'], [], 'WD Black SN850X 2TB');
drive('990pro-2t', 'Samsung', '990 PRO 2TB NVMe', 48500, 'M.2', 2000, ['990 pro', '2tb'], [], 'Samsung 990 Pro 2TB');
drive('bx500-1t', 'Crucial', 'BX500 1TB SATA SSD', 16400, 'SATA', 1000, ['bx500', '1tb'], [], 'Crucial BX500 1TB');
drive('870evo-1t', 'Samsung', '870 EVO 1TB SATA SSD', 31600, 'SATA', 1000, ['870 evo', '1tb'], [], 'Samsung 870 EVO 1TB');
drive('barracuda-2t', 'Seagate', 'BarraCuda 2TB hard drive', 12100, 'SATA', 2000, ['seagate', 'barracuda', '2tb'], ['ssd'], 'Seagate Barracuda 2TB');

const psu = (id, brand, name, est, watts, rating, form, length, plug12v, all, none = [], search) =>
  add('psu', id, brand, name, est, { watts, rating, form, length, plug12v }, all, none, search);
psu('pl550d', 'DeepCool', 'PL550D', 3800, 550, 'Bronze', 'ATX', 140, false, ['pl550d']);
psu('a550bn', 'MSI', 'MAG A550BN', 4000, 550, 'Bronze', 'ATX', 140, false, ['a550bn']);
psu('a650bn', 'MSI', 'MAG A650BN', 4900, 650, 'Bronze', 'ATX', 140, false, ['a650bn']);
psu('zil650', 'Super Flower', 'Zillion 650W Bronze', 5000, 650, 'Bronze', 'ATX', 140, false, ['super flower', 'zillion', '650', 'bronze']);
psu('cx650', 'Corsair', 'CX650', 6000, 650, 'Bronze', 'ATX', 140, false, ['cx650']);
psu('mwe650', 'Cooler Master', 'MWE 650 Bronze V3', 5200, 650, 'Bronze', 'ATX', 140, false, ['mwe', '650', 'bronze', 'v3']);
psu('a750gl', 'MSI', 'MAG A750GL PCIE5', 8700, 750, 'Gold', 'ATX', 140, true, ['a750gl'], ['white']);
psu('rm750e', 'Corsair', 'RM750e', 9600, 750, 'Gold', 'ATX', 140, true, ['rm750e'], ['white']);
psu('a850gl', 'MSI', 'MAG A850GL PCIE5', 9800, 850, 'Gold', 'ATX', 140, true, ['a850gl'], ['white']);
psu('rm850e', 'Corsair', 'RM850e', 10500, 850, 'Gold', 'ATX', 140, true, ['rm850e'], ['white']);
psu('a1000gl', 'MSI', 'MAG A1000GL PCIE5', 13300, 1000, 'Gold', 'ATX', 150, true, ['a1000gl'], ['white']);
psu('rm1000e', 'Corsair', 'RM1000e', 14400, 1000, 'Gold', 'ATX', 140, true, ['rm1000e'], ['white']);
psu('sf750', 'Corsair', 'SF750 SFX', 15500, 750, 'Platinum', 'SFX', 100, true, ['sf750'], ['white']);

// l x h = outside size seen from the side. gpu / cooler / psu = clearances in mm.
// top, front, side = longest radiator each position takes (0 = none).
const pcCase = (id, brand, name, est, l, h, forms, g, c, p, rads, psuForms, layout, all, none = []) =>
  add('case', id, brand, name, est, { l, h, forms, gpu: g, cooler: c, psu: p, ...rads, psuForms, layout }, all, none);
const ATX = ['ATX', 'Micro-ATX', 'Mini-ITX'], MATX = ['Micro-ATX', 'Mini-ITX'], ITX = ['Mini-ITX'];
pcCase('q300l', 'Cooler Master', 'MasterBox Q300L', 3900, 387, 381, MATX, 360, 159, 160, { top: 0, front: 240, side: 0 }, ['ATX'], 'standard', ['q300l'], ['v2']);
pcCase('forge130a', 'MSI', 'MAG Forge 130A Airflow', 4600, 412, 498, ATX, 330, 160, 160, { top: 240, front: 240, side: 0 }, ['ATX'], 'standard', ['forge 130a']);
pcCase('v100mini', 'Lian Li', 'Vector V100 Mini', 6600, 436, 444, MATX, 415, 163, 200, { top: 360, front: 0, side: 0 }, ['ATX'], 'standard', ['vector v100 mini']);
pcCase('l207', 'Lian Li', 'Lancool 207', 8000, 456, 456, ATX, 375, 180, 160, { top: 360, front: 0, side: 0 }, ['ATX'], 'front-psu', ['lancool 207'], ['digital']);
pcCase('cc560', 'DeepCool', 'CC560 V2', 4800, 416, 477, ATX, 370, 163, 160, { top: 240, front: 360, side: 0 }, ['ATX'], 'standard', ['cc560', 'v2'], []);
pcCase('ch560', 'DeepCool', 'CH560', 8300, 457, 461, ATX, 380, 175, 160, { top: 360, front: 360, side: 0 }, ['ATX'], 'standard', ['ch560'], ['digital']);
pcCase('4000d', 'Corsair', '4000D Airflow', 8200, 453, 466, ATX, 360, 170, 180, { top: 280, front: 360, side: 0 }, ['ATX'], 'standard', ['4000d', 'airflow'], ['rgb', 'frame']);
pcCase('f4000d', 'Corsair', 'Frame 4000D RS ARGB', 7900, 487, 486, ATX, 405, 170, 220, { top: 360, front: 360, side: 0 }, ['ATX'], 'standard', ['frame 4000d', 'argb'], ['lcd']);
pcCase('h5flow', 'NZXT', 'H5 Flow (2024)', 8900, 430, 465, ATX, 410, 170, 200, { top: 240, front: 360, side: 0 }, ['ATX'], 'standard', ['h5 flow', '2024'], ['starfield']);
pcCase('l216', 'Lian Li', 'Lancool 216', 9800, 481, 492, ATX, 392, 180, 220, { top: 360, front: 360, side: 0 }, ['ATX'], 'standard', ['lancool 216'], []);
pcCase('north', 'Fractal Design', 'North', 20100, 447, 469, ATX, 355, 170, 255, { top: 240, front: 360, side: 0 }, ['ATX'], 'standard', ['fractal', 'north'], ['xl']);
pcCase('a3', 'Lian Li', 'A3-mATX', 7100, 443, 306, MATX, 415, 165, 220, { top: 360, front: 0, side: 240 }, ['ATX', 'SFX'], 'front-psu', ['a3', 'matx'], ['wood']);
pcCase('nr200p', 'Cooler Master', 'NR200P', 9500, 376, 292, ITX, 330, 155, 130, { top: 0, front: 0, side: 280 }, ['SFX'], 'front-psu', ['nr200p'], ['max', 'v3']);

// Some shops' search looks for your exact words side by side, so "MSI RTX 5060 Ventus" misses
// "MSI GeForce RTX 5060 VENTUS". For those we search a short phrase that the titles really contain,
// then keep only the exact model.
const PHRASES = {
  'b450m-a': 'B450M-A', 'b550m-k': 'B550M K', 'b550m-vdh': 'B550M PRO-VDH', 'h610m-h': 'H610M H', 'b760m-ds3h-d4': 'B760M DS3H',
  'b760m-gp': 'B760M GAMING PLUS', 'z790-tom': 'Z790 TOMAHAWK', 'b650m-k': 'B650M-K', 'b850-s': 'B850-S', 'b850-tom': 'B850 TOMAHAWK',
  'x870-tom': 'X870 TOMAHAWK', 'z890-tom': 'Z890 TOMAHAWK', 'b850i-edge': 'B850I EDGE', 'b850m-gp': 'B850M GAMING PLUS', 'b850-eagle': 'B850 EAGLE',
  'b860m-tuf': 'B860M-PLUS', se214: 'SE-214-XT V2', hyper212: 'Hyper 212', pa120: 'Peerless Assassin', 'nh-d15': 'NH-D15',
  'ml240': 'MasterLiquid 240L', ml360: 'MasterLiquid 360L', le360: 'LE360', 'lf3-360': 'Liquid Freezer III',
  'd4-8-tra': 'Transcend', 'd4-8-xpg': 'D35', 'd4-16-d35g': 'D35G', 'd4-16-lpx': 'Vengeance LPX', 'd4-16x1-lpx': 'Vengeance LPX', 'd4-32-lpx': 'Vengeance LPX',
  'd5-16-hik': 'HIKSEMI HIKER', 'd5-16-fury': 'Fury Beast', 'd5-16-lancer': 'Lancer Blade', 'd5-32-veng': 'Corsair Vengeance', 'd5-32-flare': 'Flare X5', 'd5-64-veng': 'Corsair Vengeance',
  '3050-gb': 'RTX 3050 WINDFORCE', '3050-msi': 'VENTUS 2X', '5050-gb': 'RTX 5050 WINDFORCE', '5050-msi': 'VENTUS 2X', '5060-msi': 'VENTUS 2X', '5060ti-msi': 'VENTUS 2X', '5070-msi': 'VENTUS 2X',
  '5060-asus': 'ASUS Dual', '5060ti-asus': 'ASUS Dual', '5070-asus': 'ASUS Dual', '5070-gb': 'RTX 5070 WINDFORCE', '5070ti-msi': 'VENTUS 3X', '5070ti-gb': 'RTX 5070 Ti GAMING OC',
  '5080-zotac': 'RTX 5080', '5080-gb': 'RTX 5080 GAMING OC', 'b580-asr': 'B580', '7600-sap': 'Sapphire Pulse', '9060xt-sap': 'Sapphire Pulse', '9070-sap': 'Sapphire Pulse', '9070xt-sap': 'Sapphire Pulse',
  '9060xt-asr': 'RX 9060 XT Challenger', 'nm620-512': 'NM620', 'nv3-500': 'NV3', 'nv3-1t': 'NV3', 'nv3-2t': 'NV3', 'sn5000-1t': 'SN5000', 'sn7100-1t': 'SN7100', 'sn850x-2t': 'SN850X', '990pro-2t': '990 PRO',
  'bx500-1t': 'BX500', '870evo-1t': '870 EVO', 'barracuda-2t': 'Barracuda', a550bn: 'A550BN', a650bn: 'A650BN', mwe650: 'MWE 650', a750gl: 'A750GL', a850gl: 'A850GL', a1000gl: 'A1000GL', zil650: 'Zillion', sf750: 'SF750',
  q300l: 'Q300L', forge130a: 'FORGE 130A', cc560: 'CC560', '4000d': '4000D', f4000d: 'FRAME 4000D', h5flow: 'H5 Flow', north: 'Fractal Design North', a3: 'A3-mATX',
};
for (const p of parts) p.phrase = PHRASES[p.id] ?? (p.category === 'cpu' ? p.name.replace(/ \(.*/, '').split(/ |i\d-/).pop() : p.name);

export { parts };

// Ready-made starting points
export const presets = [
  { market: 'PK', id: 'pk-budget', name: '1080p gaming', qty: { ram: 2 }, items: { cpu: 'r5-5600-t', board: 'b550m-k', cooler: 'se214', ram: 'd4-8-tra', gpu: '5060-msi', storage: 'nv3-1t', psu: 'zil650', case: 'forge130a' } },
  { market: 'PK', id: 'pk-mid', name: '1440p gaming', items: { cpu: 'r5-9600x-t', board: 'b850-s', cooler: 'ak400d', ram: 'd5-32-veng', gpu: '5070-gb', storage: 'nv3-1t', psu: 'a850gl', case: 'l207' } },
  { market: 'PK', id: 'pk-compact', name: 'Compact desk PC', items: { cpu: 'r7-5700x-t', board: 'b550m-k', cooler: 'se214', ram: 'd4-16-d35g', gpu: '9060xt-asr', storage: 'nv3-1t', psu: 'zil650', case: 'v100mini' } },
  { market: 'PK', id: 'pk-office', name: 'Study and office', qty: { ram: 2 }, items: { cpu: 'i5-12400-t', board: 'h610m-h', cooler: 'se214', ram: 'd4-8-tra', storage: 'nm620-512', psu: 'zil650', case: 'forge130a' } },
  { market: 'PK', id: 'pk-creator', name: '4K and editing', items: { cpu: 'r7-9800x3d-t', board: 'b850-s', cooler: 'le360', ram: 'd5-32-veng', gpu: '5070ti-gb', storage: '990pro-2t', psu: 'a1000gl', case: 'f4000d' } },
  { market: 'IN', id: 'budget', name: '1080p gaming', qty: { ram: 2 }, items: { cpu: 'r5-5600', board: 'b550m-k', ram: 'd4-8-xpg', gpu: '5060-msi', storage: 'nv3-1t', psu: 'pl550d', case: 'a3' } },
  { market: 'IN', id: 'mid', name: '1440p gaming', items: { cpu: 'r5-9600x', board: 'b850-tom', cooler: 'ak400', ram: 'd5-32-veng', gpu: '5070-msi', storage: 'nv3-1t', psu: 'a750gl', case: 'f4000d' } },
  { market: 'IN', id: 'compact', name: 'Compact desk PC', items: { cpu: 'r5-7500f', board: 'b850i-edge', cooler: 'ak400', ram: 'd5-32-flare', gpu: '5060-msi', storage: 'sn7100-1t', psu: 'sf750', case: 'a3' } },
  { market: 'IN', id: 'office', name: 'Study and office', qty: { ram: 2 }, items: { cpu: 'r5-5600gt', board: 'b450m-a', ram: 'd4-8-xpg', storage: 'nv3-500', psu: 'pl550d', case: 'a3' } },
  { market: 'IN', id: 'creator', name: '4K and editing', items: { cpu: 'r9-9950x', board: 'x870-tom', cooler: 'le360', ram: 'd5-32-veng', gpu: '5080-zotac', storage: '990pro-2t', psu: 'rm1000e', case: 'l216' } },
];
