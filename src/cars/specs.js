// Car definitions in SI units (m, kg, N·m, rad/s). Local frame: +x = front,
// +y = up, origin = centre of mass (kept low, like a real car's engine/floor).
//
// How the numbers were chosen (checked in tests/cars.test.js):
//   suspension: quarter-car mass m = mass/2, k = m·(2π·f)², c = 2ζ·√(k·m), ζ ≈ 0.45–0.55
//   torque:     launch acceleration a ≈ 2·torque / radius / (mass + wheel masses)
//   top speed:  maxWheelSpeed · radius
//   airControl: sized against each car's own rotational inertia (see tests)
//
// The cars are a ladder: the Κιτρινάκι is the weakest at everything, and a dearer car is better overall
// (carPower in upgrades.js: `power` when new, + 1 for each upgrade that helps it drive). Each keeps its own character.

// Hard landings: a car explodes when it lands faster than `maxLanding` m/s into the ground (falling
// h metres onto flat ground: v = √(2gh)). Each suspension upgrade adds `perLevel`. Cars without
// their own maxLanding get `base`. A landing it survives is softened to `soak` m/s (car.js soak).
export const LANDING = { base: 15, perLevel: 1.5, soak: 8 };

const box = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const quad = (...p) => p.map(([x, y]) => ({ x, y }));
const wheels = (x, y, radius, mass) => [
  { x: -x, y, radius, mass, drive: true },
  { x, y, radius, mass, drive: true },
];

export const CARS = {
  kitrinaki: {
    id: 'kitrinaki',
    name: 'Κιτρινάκι',
    desc: 'Το πρώτο και πιο αδύναμο. Με όλες τις αναβαθμίσεις βγάζει και το τελευταίο επίπεδο!',
    color: '#F6E27A',
    price: 0,
    power: 10,
    mass: 300,
    // Convex pieces of the body (used for collisions and inertia).
    body: [box(-1.4, -0.3, 1.4, 0.25), quad([-0.9, 0.25], [0.6, 0.25], [0.35, 0.85], [-0.7, 0.85])],
    // Touching the ground with this = upside down = explosion.
    roof: box(-0.65, 0.78, 0.3, 0.92),
    wheels: wheels(1.0, -0.3, 0.4, 20),
    // Quarter-car ≈ 170 kg: k = m(2π·2 Hz)² ≈ 27 000 N/m, damping ratio ≈ 0.45.
    suspension: { stiffness: 27000, damping: 1900, lower: -0.2, upper: 0.12 },
    engine: {
      torque: 320,          // N·m per driven wheel at standstill
      maxWheelSpeed: 45,    // rad/s → 18 m/s (65 km/h) with 0.4 m wheels
      reverseSpeed: 28,     // rad/s → 11 m/s (40 km/h)
      brakeTorque: 1400,    // N·m per wheel
      engineBrake: 15,      // N·m per driven wheel when coasting
    },
    grip: 1.0,              // tyre friction factor (× surface factor)
    rollingResistance: 0.015,
    dragArea: 0.7,          // Cd·A in m²
    airControl: 380,        // N·m extra chassis torque while airborne (tuned in step 2)
    maxAirSpin: 3.0,        // rad/s limit for air control
  },

  tzip: {
    id: 'tzip',
    name: 'Τζιπ',
    desc: 'Βαρύ και σταθερό. Ανεβαίνει παντού, πετάει λίγο.',
    color: '#7C9A3C',
    price: 600,
    power: 14,
    mass: 450,
    body: [box(-1.5, -0.25, 1.5, 0.35), quad([-1.25, 0.35], [0.55, 0.35], [0.45, 1.0], [-1.25, 1.0])],
    roof: box(-1.15, 0.93, 0.4, 1.07),
    wheels: wheels(1.15, -0.3, 0.5, 35),
    // m = 225 kg, f = 2 Hz, ζ ≈ 0.45, long travel
    suspension: { stiffness: 35500, damping: 2550, lower: -0.3, upper: 0.15 },
    maxLanding: 17, // m/s it lands safely at (LANDING)
    engine: { torque: 680, maxWheelSpeed: 38, reverseSpeed: 23, brakeTorque: 2400, engineBrake: 25 },
    grip: 1.3,
    rollingResistance: 0.018,
    dragArea: 1.0,
    airControl: 810,
    maxAirSpin: 2.4,
  },

  mini: {
    id: 'mini',
    name: 'Μίνι',
    desc: 'Μικρό και ελαφρύ. Γυρίζει στον αέρα σαν σβούρα.',
    color: '#5BB8F0',
    price: 1200,
    power: 17,
    mass: 180,
    body: [box(-1.1, -0.2, 1.1, 0.25), quad([-0.8, 0.25], [0.45, 0.25], [0.3, 0.75], [-0.7, 0.75])],
    roof: box(-0.6, 0.68, 0.25, 0.82),
    wheels: wheels(0.78, -0.22, 0.35, 12),
    // m = 90 kg, f = 2.2 Hz, ζ ≈ 0.45; travel sized for bumps at speed with a short wheelbase
    suspension: { stiffness: 17200, damping: 1120, lower: -0.22, upper: 0.12 },
    maxLanding: 16.5, // m/s it lands safely at (LANDING)
    engine: { torque: 205, maxWheelSpeed: 57, reverseSpeed: 33, brakeTorque: 850, engineBrake: 8 },
    grip: 1.1,
    rollingResistance: 0.015,
    dragArea: 0.55,
    airControl: 232,
    maxAirSpin: 4.0,
  },

  agonistiko: {
    id: 'agonistiko',
    name: 'Αγωνιστικό',
    desc: "Το πιο γρήγορο απ' όλα. Χαμηλό και σκληρό.",
    color: '#E0453A',
    price: 2500,
    power: 20,
    mass: 250,
    body: [quad([-1.7, -0.2], [1.7, -0.2], [1.6, 0.12], [-1.7, 0.25]),
      quad([-0.7, 0.19], [0.4, 0.16], [0.1, 0.55], [-0.55, 0.55])],
    roof: box(-0.5, 0.48, 0.05, 0.62),
    wheels: wheels(1.2, -0.22, 0.38, 18),
    // m = 125 kg, f = 2.6 Hz, ζ ≈ 0.55, short travel
    suspension: { stiffness: 33400, damping: 2250, lower: -0.12, upper: 0.08 },
    maxLanding: 17, // m/s it lands safely at (LANDING)
    engine: { torque: 335, maxWheelSpeed: 68, reverseSpeed: 31, brakeTorque: 1400, engineBrake: 12 },
    grip: 1.08,
    rollingResistance: 0.012,
    dragArea: 0.45,
    airControl: 490,
    maxAirSpin: 2.6,
  },

  teras: {
    id: 'teras',
    name: 'Τέρας',
    desc: 'Τεράστιες ρόδες. Σκαρφαλώνει και αντέχει τα πάντα.',
    color: '#8A4FC4',
    price: 4000,
    power: 24,
    mass: 700,
    body: [box(-1.5, 0.0, 1.5, 0.55), quad([-0.9, 0.55], [0.5, 0.55], [0.35, 1.15], [-0.8, 1.15])],
    roof: box(-0.75, 1.08, 0.3, 1.22),
    wheels: wheels(1.3, -0.1, 0.75, 80),
    // m = 350 kg, f = 1.5 Hz, ζ ≈ 0.5, very long travel
    suspension: { stiffness: 31000, damping: 3300, lower: -0.45, upper: 0.2 },
    maxLanding: 21, // m/s it lands safely at (LANDING)
    engine: { torque: 1950, maxWheelSpeed: 30, reverseSpeed: 16, brakeTorque: 5600, engineBrake: 60 },
    grip: 1.35,
    rollingResistance: 0.02,
    dragArea: 1.4,
    airControl: 1640,
    maxAirSpin: 2.0,
  },

  selinakatos: {
    id: 'selinakatos',
    name: 'Σεληνάκατος',
    desc: 'Το κορυφαίο αμάξι: δυνατό, γρήγορο και άνετο στον αέρα.',
    color: '#D8DCE6',
    price: 5500,
    power: 28,
    mass: 200,
    body: [box(-1.5, -0.15, 1.5, 0.1), quad([-0.7, 0.1], [0.3, 0.1], [0.2, 0.8], [-0.6, 0.8])],
    roof: box(-0.55, 0.73, 0.15, 0.87),
    wheels: wheels(1.25, -0.2, 0.45, 15),
    // m = 100 kg, f = 1.6 Hz, ζ ≈ 0.45, long travel
    suspension: { stiffness: 10100, damping: 900, lower: -0.35, upper: 0.15 },
    maxLanding: 21.5, // m/s it lands safely at (LANDING)
    engine: { torque: 340, maxWheelSpeed: 54, reverseSpeed: 28, brakeTorque: 1100, engineBrake: 10 },
    grip: 1.3,
    rollingResistance: 0.014,
    dragArea: 0.6,
    airControl: 375,
    maxAirSpin: 3.4,
  },

  baniera: {
    id: 'baniera',
    name: 'Μπανιέρα',
    desc: 'Μια μπανιέρα με ρόδες. Γιατί όχι;',
    color: '#F4F7FA',
    price: 0,
    power: 12,
    secret: { stat: 'flips', count: 50, hint: 'Κάνε 50 τούμπες' },
    mass: 260,
    body: [quad([-1.0, -0.2], [1.0, -0.2], [1.15, 0.35], [-1.15, 0.35]),
      quad([-0.3, 0.35], [0.2, 0.35], [0.15, 0.75], [-0.25, 0.75])],
    roof: box(-0.2, 0.68, 0.1, 0.82),
    wheels: wheels(0.75, -0.25, 0.34, 10),
    // m = 130 kg, f = 2 Hz, ζ ≈ 0.45
    suspension: { stiffness: 20500, damping: 1470, lower: -0.25, upper: 0.12 },
    maxLanding: 15.5, // m/s it lands safely at (LANDING)
    engine: { torque: 235, maxWheelSpeed: 55, reverseSpeed: 33, brakeTorque: 950, engineBrake: 10 },
    grip: 1.03,
    rollingResistance: 0.02,
    dragArea: 0.9,
    airControl: 312,
    maxAirSpin: 4.5,
  },
};

export const CAR_LIST = Object.values(CARS);
