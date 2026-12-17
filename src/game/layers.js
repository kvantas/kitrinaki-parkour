// Collision category bits. Loops are split in two halves on different layers
// so the entry arc doesn't block the car on its way out (see Run.updateLoops).
export const GROUND = 1;
export const LOOP_A = 2; // first half: bottom → right side → top
export const LOOP_B = 4; // second half: top → left side → bottom
export const CAR = 8;
