// Car definitions in SI units (m, kg, N·m, rad/s). Local frame: +x = front,
// +y = up, origin = centre of mass (kept low, like a real car's engine/floor).

export const CARS = {
  kitrinaki: {
    id: 'kitrinaki',
    name: 'Κιτρινάκι',
    color: '#F6E27A',
    mass: 300,
    // Convex pieces of the body (used for collisions and inertia).
    body: [
      [{ x: -1.4, y: -0.3 }, { x: 1.4, y: -0.3 }, { x: 1.4, y: 0.25 }, { x: -1.4, y: 0.25 }],
      [{ x: -0.9, y: 0.25 }, { x: 0.6, y: 0.25 }, { x: 0.35, y: 0.85 }, { x: -0.7, y: 0.85 }],
    ],
    // Touching the ground with this = upside down = explosion.
    roof: [{ x: -0.65, y: 0.78 }, { x: 0.3, y: 0.78 }, { x: 0.3, y: 0.92 }, { x: -0.65, y: 0.92 }],
    wheels: [
      { x: -1.0, y: -0.3, radius: 0.4, mass: 20, drive: true },
      { x: 1.0, y: -0.3, radius: 0.4, mass: 20, drive: true },
    ],
    // Quarter-car ≈ 170 kg: k = m(2π·2 Hz)² ≈ 27 000 N/m, damping ratio ≈ 0.45.
    suspension: { stiffness: 27000, damping: 1900, lower: -0.2, upper: 0.12 },
    engine: {
      torque: 320,          // N·m per driven wheel at standstill
      maxWheelSpeed: 45,    // rad/s → 18 m/s (65 km/h) with 0.4 m wheels
      reverseSpeed: 15,     // rad/s
      brakeTorque: 1400,    // N·m per wheel
      engineBrake: 15,      // N·m per driven wheel when coasting
    },
    grip: 1.0,              // tyre friction factor (× surface factor)
    rollingResistance: 0.015,
    dragArea: 0.7,          // Cd·A in m²
    airControl: 380,        // N·m extra chassis torque while airborne (tuned in step 2)
    maxAirSpin: 3.0,        // rad/s limit for air control
  },
};
