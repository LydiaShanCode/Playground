import { fir, landscape } from "./winter.js";
import { deerX, ground } from "./flight-physics.js";

export function runnerArt(die) {
  const press = (path, detail) => die(path, detail, 105);
  const gift = press(
    "M-23 0V-33H-26V-41H-5C-35 -46 -12 -70 0 -45C14 -70 34 -46 5 -41H26V-33H23V0Z",
    "M-20 -5V-29H-8V-5ZM8 -5V-29H20V-5ZM-24 -33H24 M-4 -41V0 M4 -41V0 M-18 -42H18 M0 -42Q-13 -58 -14 -49Q-13 -45 0 -42Q13 -58 14 -49Q13 -45 0 -42",
  );
  const flag = press(
    "M-3 0V-94A5 5 0 1 1 3 -94V-90L38 -76L3 -62V0Z",
    "M-3 -9L3 -15M-3 -24L3 -30M-3 -39L3 -45M-3 -54L3 -60M3 -90V-62M10 -76H21M15 -81V-71",
  );
  const tree = fir(press);
  const winter = landscape(press, tree);
  const cane = press(
    "M-17 -42C-17 -70 18 -71 18 -44V0H6V-44C6 -55 -6 -54 -6 -42Z",
    "M6 -6L18 -13M6 -18L18 -25M6 -30L18 -37M6 -42L17 -49M4 -49L9 -60M-3 -49L-9 -60M-6 -44L-16 -49",
  );
  const gingerbread = press(
    "M-9 -35C-24 -62 24 -62 9 -35L21 -38C31 -40 31 -27 23 -26L12 -23L21 -9C26 1 13 4 9 -2L0 -13L-9 -2C-13 4 -26 1 -21 -9L-12 -23L-23 -26C-31 -27 -31 -40 -21 -38Z",
    "M-6 -46h3M3 -46h3M-6 -42Q0 -36 6 -42M-2 -29h4M-2 -22h4 M-18 -37l2 10M18 -37l-2 10M-17 -13l9 7M17 -13l-9 7",
  );
  const body = press(
    "M-28 -10Q-36 -11 -38 -19Q-31 -18 -27 -14C-16 -21 -6 -11 5 -17Q13 -22 16 -33L9 -40Q16 -40 20 -36Q26 -40 30 -34L39 -32Q39 -27 34 -27L26 -26Q25 -18 28 -13L24 -15L25 -8L22 -10Q22 1 15 5Q9 9 -4 5Q-13 2 -20 7C-30 11 -34 -1 -28 -10Z",
    "M24 -33l3 -1M36 -31h3M27 -28l5 -1M11 -24Q17 -19 25 -20M10 -21Q17 -16 25 -17M-25 -11Q-15 -16 -8 -12M-23 -7Q-14 -8 -14 1M6 1Q5 -10 12 -12M17 -15L21 -10M-5 1L1 2",
  );
  const antlers = press(
    "M21 -34Q15 -44 1 -45Q-15 -46 -17 -57Q-13 -50 -5 -49Q-11 -56 -8 -62Q-7 -51 2 -49L9 -47Q1 -55 4 -66Q6 -52 15 -46Q11 -56 16 -61Q14 -49 23 -38Q28 -49 20 -59Q27 -56 28 -49Q34 -54 32 -63Q37 -57 32 -50Q38 -51 39 -55Q39 -48 29 -45L25 -35Z",
  );
  const thigh = press("M-5 -4Q-1 -7 5 -4Q6 3 2 10L2 16Q0 18 -2 16Q-2 9 -5 6Z");
  const shin = press("M-2 -2H2L1 10Q0 14 6 16L6 18H-1L-2 14Z");
  const snowman = press(
    "M-14 0C-32 -9 -28 -36 -13 -43L-31 -56L-28 -60L-14 -50Q-24 -60 -12 -73H-21V-78H-12V-92H12V-78H21V-73H12Q24 -60 14 -50L28 -60L31 -56L13 -43C28 -36 32 -9 14 0Z",
    "M-12 -78H12M-14 -73H14M-8 -65h3M5 -65h3M-2 -61L10 -58H-2ZM-14 -49Q0 -43 14 -49M-13 -43Q0 -37 13 -43M-9 -42L-14 -25L-8 -23L-3 -40M-2 -32h4M-2 -22h4M-2 -12h4",
  );
  const sled = press(
    "M-35 -21H20Q29 -21 32 -27Q40 -15 21 -12H17V-6H28L36 -13Q38 0 26 0H-33V-6H-25V-12H-35Z",
    "M-31 -17H21M-25 -12H17M-25 -6H17M-19 -12V-6M11 -12V-6",
  );
  const bauble = press(
    "M-5 -30V-35H-2Q0 -42 2 -35H5V-30A16 16 0 1 1 -5 -30Z",
    "M-5 -30H5M-15 -20L-8 -14L0 -20L8 -14L15 -20M-14 -13L-8 -8L0 -14L8 -8L14 -13",
  );
  const house = press(
    "M-28 0V-37H-36L0 -73L14 -59V-68H25V-48L36 -37H28V0Z",
    "M-17 -26v12M17 -26v12M-22 -20h10M12 -20h10M-26 -6h17M9 -6h17M-28 -37L0 -64L28 -37M-30 -37Q-24 -29 -18 -37Q-12 -29 -6 -37Q0 -29 6 -37Q12 -29 18 -37Q24 -29 30 -37M-6 0V-17A6 6 0 0 1 6 -17V0M-22 -26h10v12h-10ZM12 -26h10v12H12ZM-5 -47a5 5 0 1 0 10 0a5 5 0 1 0 -10 0",
  );
  const items = { gift, tree, cane, gingerbread, snowman, sled, bauble, house };
  const ribbon = new Path2D("M0 0C-25 -23 -44 8 -65 -8C-44 14 -24 -21 0 3ZM0 1C-19 12 -41 -22 -56 -10C-40 -26 -22 9 0 -1Z");
  return (c, run) => {
    const stamp = (image, x = 0, y = 0) =>
      c.drawImage(image, x - 40, y - 105, 80, 240);
    if (run.items.length || run.finishX != null) winter(c, run.distance);
    if (run.finishX != null) {
      stamp(flag, run.finishX, ground);
      c.save();
      c.font = "bold 19px Georgia, serif";
      c.textAlign = "center";
      c.fillText("North Pole", run.finishX, ground - 114);
      c.restore();
    }
    for (const item of run.items) {
      c.save();
      c.translate(item.x, ground);
      c.scale(item.scale, item.scale);
      stamp(items[item.kind]);
      c.restore();
    }
    c.save();
    const phase = run.distance / 17;
    const air = Math.min(1, run.lift / 42);
    c.translate(
      deerX,
      ground - 38 - run.lift - (1 - air) * Math.abs(Math.sin(phase)) * 2,
    );
    c.scale(1.16, 1.16);
    c.rotate(-run.speed * 0.00032);
    function leg(front, far) {
      c.save();
      c.translate(front ? 15 : -21, 0);
      const swing = Math.sin(phase + (front ? 0 : Math.PI) + (far ? 1.35 : 0));
      const stride = run.distance ? swing * 0.62 : far ? 0.42 : -0.21;
      const tuck = front ? -0.92 : 1.1;
      c.rotate(stride * (1 - air) + air * (tuck + (far ? 0.2 : 0)));
      stamp(thigh);
      c.translate(0, 15);
      c.rotate(
        (front ? 1 : -1) * (air * 1.25 + (1 - air) * Math.max(0, swing) * 0.53),
      );
      stamp(shin);
      c.restore();
    }
    leg(true, true);
    leg(false, true);
    stamp(antlers);
    stamp(body);
    // Two trailing silk ribbons follow the stride.
    c.save();
    c.translate(12,-22);
    c.scale(1,1+.12*Math.sin(phase));
    c.fillStyle = "#000";
    c.fill(ribbon);
    c.restore();
    leg(true, false);
    leg(false, false);
    c.restore();
  };
}
