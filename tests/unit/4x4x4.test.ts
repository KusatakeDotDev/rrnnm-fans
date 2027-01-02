import fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  applyBrush,
  brushCells,
  CAMERAS,
  cellAt,
  changedCells,
  clampLength,
  clampPitch,
  corners,
  decodeBoard,
  encodeBoard,
  filledBoard,
  floorFaces,
  moveCell,
  nearestYaw,
  paintOrder,
  pickFace,
  project,
  targetCell,
  viewFrom,
  visibleFaces,
  visibleNormals,
  wheelStep,
  type Board,
  type Brush,
  type Camera,
  type Cell,
  type Direction,
  type Move,
  type Point,
} from "../../src/lib/4x4x4";

/**
 * src/lib/4x4x4.ts — 4×4×4（src/unreleased/play/4x4x4.astro）の、DOM に触らないところ。
 * 壊れると「指したところと違うマスに置かれる」「奥のキューブが手前に描かれる」「横からの図が左右逆になる」の形で出る。
 */

const EMPTY = filledBoard(null);
const BRUSH: Brush = { tool: "place", color: "black", height: 1, width: 1 };
const ISO: Camera = { yaw: Math.PI / 6, pitch: Math.PI / 6 };

const p = (x: number, y: number, z: number): Point => ({ x, y, z });
const put = (board: Board, cells: readonly Point[], color: "black" | "white"): Board =>
  applyBrush(board, cells, { ...BRUSH, color });
const draw = (view: Cell[][]) =>
  view.map((row) => row.map((cell) => (cell ? cell[0] : ".")).join("")).join(" ");
const key = ({ x, y, z }: Point) => `${x}${y}${z}`;

const coordinate = fc.integer({ min: 0, max: 3 });
const point = fc.record({ x: coordinate, y: coordinate, z: coordinate });
const length = fc.integer({ min: 1, max: 4 });
/** fc.double は 0 の近くに偏り、回り込んだ向きをほとんど試さないので、度で振る。 */
const degrees = (min: number, max: number) =>
  fc.integer({ min, max }).map((n) => (n * Math.PI) / 180);
const camera = fc.record({ yaw: degrees(-400, 400), pitch: degrees(6, 80) });
const board = fc.array(fc.constantFrom<Cell>("black", "white", null), {
  minLength: 64,
  maxLength: 64,
});

describe("見る向きごとの図", () => {
  // 左の列の奥の上に黒、右の列の手前の下に白を1つずつ置く。
  const two = put(put(EMPTY, [p(0, 0, 3)], "black"), [p(3, 3, 0)], "white");

  it.each<[Direction, string]>([
    ["top", "b... .... .... ...w"],
    ["front", "b... .... .... ...w"],
    ["right", "...b .... .... w..."],
    ["back", "...b .... .... w..."],
    ["left", "b... .... .... ...w"],
  ])("%s から見た図は、上の行から、見る側の左から右へ並ぶ", (direction, expected) => {
    expect(draw(viewFrom(two, direction))).toBe(expected);
  });

  it.each<[Direction, Point]>([
    ["top", p(1, 1, 3)],
    ["front", p(1, 3, 1)],
    ["right", p(3, 1, 1)],
    ["back", p(1, 0, 1)],
    ["left", p(0, 1, 1)],
  ])("%s から見ると、いちばん手前のキューブが見える", (direction, nearest) => {
    const view = viewFrom(
      applyBrush(filledBoard("white"), [nearest], { ...BRUSH, tool: "paint" }),
      direction,
    );
    expect(view.flat().filter((cell) => cell === "black")).toHaveLength(1);
  });

  it("カメラをその向きへ回したときに見える並びと、図の並びがそろう", () => {
    fc.assert(
      fc.property(board, (cells) => {
        for (const direction of ["top", "front", "right", "back", "left"] as const) {
          const view = viewFrom(cells, direction);
          for (const [row, line] of view.entries()) {
            for (const [column, cell] of line.entries()) {
              const hit = pickFace(cells, CAMERAS[direction], column - 1.5, row - 1.5);
              expect(hit ? cellAt(cells, hit.cell) : null).toBe(cell);
            }
          }
        }
      }),
      { numRuns: 20 },
    );
  });
});

describe("投影", () => {
  it("立体の中心は、どこから見ても画面の中心に来る", () => {
    fc.assert(
      fc.property(camera, (view) => {
        const [x, y] = project(p(2, 2, 2), view);
        expect(x).toBeCloseTo(0);
        expect(y).toBeCloseTo(0);
      }),
    );
  });

  it("右から見ると、手前が左、奥が右に来る", () => {
    expect(project(p(4, 4, 2), CAMERAS.right)[0]).toBeCloseTo(-2);
    expect(project(p(4, 0, 2), CAMERAS.right)[0]).toBeCloseTo(2);
  });

  it("斜めからは、右へ回り込んだぶん手前が左へ寄り、見下ろしたぶん手前が下がる", () => {
    const [x, y] = project(p(2, 4, 2), { yaw: Math.PI / 3, pitch: Math.PI / 6 });
    expect(x).toBeCloseTo(-Math.sqrt(3));
    expect(y).toBeCloseTo(0.5);
  });

  it("斜めから見ると3面、真横と真上からは1面だけが見える", () => {
    expect(visibleNormals(ISO)).toEqual([p(1, 0, 0), p(0, 1, 0), p(0, 0, 1)]);
    expect(visibleNormals(CAMERAS.top)).toEqual([p(0, 0, 1)]);
    expect(visibleNormals({ yaw: 1, pitch: Math.PI / 2 })).toEqual([p(0, 0, 1)]);
    expect(visibleNormals(CAMERAS.left)).toEqual([p(-1, 0, 0)]);
    expect(visibleNormals(CAMERAS.back)).toEqual([p(0, -1, 0)]);
  });

  it("描く順では、見る側に近いマスほど後に来る", () => {
    fc.assert(
      fc.property(camera, (view) => {
        const order = new Map(paintOrder(view).map((cell, i) => [key(cell), i]));
        expect(order.size).toBe(64);
        for (const [x, y, z] of [
          [Math.sign(Math.sin(view.yaw)), 0, 0],
          [0, Math.sign(Math.cos(view.yaw)), 0],
          [0, 0, 1],
        ] as const) {
          const far = p(1, 1, 1);
          const near = p(1 + x, 1 + y, 1 + z);
          if (key(near) !== key(far))
            expect(order.get(key(near))).toBeGreaterThan(order.get(key(far))!);
        }
      }),
    );
  });

  it("キューブどうしが接した面は、隠れるので描かない", () => {
    const pair = put(EMPTY, [p(1, 1, 0), p(2, 1, 0)], "white");
    const filled = (cell: Point) => cellAt(pair, cell) !== null;
    const faces = visibleFaces(ISO, filled, filled);
    expect(faces.map(({ cell, normal }) => `${key(cell)} ${key(normal)}`)).toEqual([
      "110 010",
      "110 001",
      "210 100",
      "210 010",
      "210 001",
    ]);
  });

  it("面の四隅は、面の上を1周する", () => {
    expect(corners({ cell: p(1, 2, 3), normal: p(0, 0, 1) })).toEqual([
      p(1, 2, 4),
      p(2, 2, 4),
      p(2, 3, 4),
      p(1, 3, 4),
    ]);
    expect(corners({ cell: p(1, 2, 3), normal: p(1, 0, 0) })[0]).toEqual(p(2, 2, 3));
    expect(corners({ cell: p(1, 2, 3), normal: p(0, 1, 0) })[0]).toEqual(p(1, 3, 3));
    expect(corners({ cell: p(1, 2, 3), normal: p(-1, 0, 0) })).toEqual([
      p(1, 2, 3),
      p(1, 3, 3),
      p(1, 3, 4),
      p(1, 2, 4),
    ]);
  });
});

describe("指した面", () => {
  const centerOf = (cell: Point, normal: Point, view: Camera) => {
    const points = corners({ cell, normal }).map((corner) => project(corner, view));
    return [0, 1].map((i) => points.reduce((sum, at) => sum + at[i]!, 0) / 4) as [number, number];
  };

  it("何も無ければ、指した床のマスが当たる", () => {
    fc.assert(
      fc.property(camera, coordinate, coordinate, (view, x, y) => {
        const hit = pickFace(EMPTY, view, ...centerOf(p(x, y, -1), p(0, 0, 1), view));
        expect(hit).toEqual({ cell: p(x, y, -1), normal: p(0, 0, 1) });
        expect(targetCell(hit!, "place")).toEqual(p(x, y, 0));
        expect(targetCell(hit!, "erase")).toBeNull();
      }),
    );
  });

  it("重なって見えるところでは、手前のキューブの面が当たる", () => {
    const column = put(EMPTY, [p(3, 3, 0), p(3, 3, 1)], "white");
    const hit = pickFace(column, ISO, ...centerOf(p(3, 3, 1), p(0, 1, 0), ISO));
    expect(hit).toEqual({ cell: p(3, 3, 1), normal: p(0, 1, 0) });
    expect(targetCell(hit!, "paint")).toEqual(p(3, 3, 1));
    // 手前の端の、外を向いた面の先にはマスが無い。
    expect(targetCell(hit!, "place")).toBeNull();
  });

  it("立体の外と、真横から見た床には当たらない", () => {
    expect(pickFace(EMPTY, ISO, 10, 0)).toBeNull();
    expect(floorFaces(CAMERAS.front)).toEqual([]);
    expect(floorFaces(CAMERAS.top)).toHaveLength(16);
  });
});

describe("ブラシ", () => {
  it("どこを指しても、指したマスを含み、縦×横の数のマスが盤の中に収まる", () => {
    fc.assert(
      fc.property(point, length, length, camera, (target, height, width, view) => {
        const cells = brushCells(target, { height, width }, view);
        expect(new Set(cells.map(key)).size).toBe(height * width);
        expect(cells.map(key)).toContain(key(target));
        for (const { x, y, z } of cells)
          for (const n of [x, y, z]) expect([0, 1, 2, 3]).toContain(n);
      }),
    );
  });

  it("縦は上へ、横は画面の右へ伸びる", () => {
    const wide = { height: 1, width: 2 };
    expect(brushCells(p(1, 1, 0), { height: 2, width: 1 }, CAMERAS.front)).toEqual([
      p(1, 1, 0),
      p(1, 1, 1),
    ]);
    expect(brushCells(p(1, 1, 0), wide, CAMERAS.front)).toEqual([p(1, 1, 0), p(2, 1, 0)]);
    expect(brushCells(p(1, 1, 0), wide, CAMERAS.right)).toEqual([p(1, 1, 0), p(1, 0, 0)]);
    expect(brushCells(p(1, 1, 0), wide, CAMERAS.back)).toEqual([p(1, 1, 0), p(0, 1, 0)]);
    expect(brushCells(p(1, 1, 0), wide, CAMERAS.left)).toEqual([p(1, 1, 0), p(1, 2, 0)]);
  });

  const mixed = put(put(EMPTY, [p(0, 0, 0)], "white"), [p(1, 0, 0)], "black");
  const row = [p(0, 0, 0), p(1, 0, 0), p(2, 0, 0)];

  it.each<[Brush["tool"], Cell[], Point[]]>([
    ["place", ["white", "black", "black"], [p(2, 0, 0)]],
    ["paint", ["black", "black", null], [p(0, 0, 0)]],
    ["erase", [null, null, null], [p(0, 0, 0), p(1, 0, 0)]],
  ])("%s は、変わるマスだけを変え、元の盤は変えない", (tool, expected, changed) => {
    const brush = { ...BRUSH, tool };
    const before = [...mixed];
    expect(changedCells(mixed, row, brush)).toEqual(changed);
    expect(row.map((cell) => cellAt(applyBrush(mixed, row, brush), cell))).toEqual(expected);
    expect(mixed).toEqual(before);
  });

  it("縦と横の数は、1〜4 に収める", () => {
    expect([0, 1, 4, 5].map(clampLength)).toEqual([1, 1, 4, 4]);
  });
});

describe("ホイールとカメラ", () => {
  it("マウスの1目盛りで1段進み、大きく回しても1回で1段にとどめる", () => {
    expect(wheelStep(0, 100)).toEqual({ step: 1, stored: 0 });
    expect(wheelStep(0, -400)).toEqual({ step: -1, stored: 0 });
    expect(wheelStep(0, 40)).toEqual({ step: 1, stored: 0 });
  });

  it("トラックパッドの小さい量はためて、向きを変えたら捨てる", () => {
    expect(wheelStep(0, 25)).toEqual({ step: 0, stored: 25 });
    expect(wheelStep(25, 25)).toEqual({ step: 1, stored: 0 });
    expect(wheelStep(25, -25)).toEqual({ step: 0, stored: -25 });
  });

  it("上下の傾きは、真横から真上まで", () => {
    expect(clampPitch(-1)).toBe(0);
    expect(clampPitch(1)).toBe(1);
    expect(clampPitch(3)).toBe(Math.PI / 2);
  });

  it("向きを変えるときは、半周より多く回らない", () => {
    fc.assert(
      fc.property(degrees(-1700, 1700), fc.constantFrom(...Object.values(CAMERAS)), (from, to) => {
        const yaw = nearestYaw(from, to.yaw);
        expect(Math.abs(yaw - from)).toBeLessThanOrEqual(Math.PI + 1e-9);
        expect(Math.cos(yaw - to.yaw)).toBeCloseTo(1);
      }),
    );
  });
});

describe("キーボードで動かすマス", () => {
  const from = p(1, 2, 1);

  it.each<[Exclude<Direction, "top">, Point, Point]>([
    ["front", p(2, 2, 1), p(1, 1, 1)],
    ["right", p(1, 1, 1), p(0, 2, 1)],
    ["back", p(0, 2, 1), p(1, 3, 1)],
    ["left", p(1, 3, 1), p(2, 2, 1)],
  ])("%s から見て、画面の右と奥へ動く", (side, right, away) => {
    expect(moveCell(from, "right", CAMERAS[side])).toEqual(right);
    expect(moveCell(from, "away", CAMERAS[side])).toEqual(away);
  });

  it.each<[Move, Move]>([
    ["right", "left"],
    ["away", "near"],
    ["up", "down"],
  ])("%s の逆は %s", (there, back) => {
    for (const side of ["front", "right", "back", "left"] as const) {
      const moved = moveCell(from, there, CAMERAS[side]);
      expect(moved).not.toEqual(from);
      expect(moveCell(moved, back, CAMERAS[side])).toEqual(from);
    }
  });

  it("上下は z で、端では動かない", () => {
    expect(moveCell(from, "up", ISO)).toEqual(p(1, 2, 2));
    expect(moveCell(p(1, 2, 3), "up", ISO)).toEqual(p(1, 2, 3));
    expect(moveCell(p(0, 2, 0), "left", CAMERAS.front)).toEqual(p(0, 2, 0));
  });
});

describe("共有する URL の文字列", () => {
  it("どの立体も、URL に書ける17文字にして、元に戻せる", () => {
    fc.assert(
      fc.property(board, (cells) => {
        const code = encodeBoard(cells);
        expect(code).toMatch(/^[A-Za-z0-9_-]{17}$/);
        expect(decodeBoard(code)).toEqual(cells);
      }),
    );
  });

  it("共有済みの URL が別の形にならないよう、並べ方を変えない", () => {
    const shape = put(
      put(EMPTY, [p(0, 0, 0), p(3, 3, 3)], "black"),
      [p(1, 0, 0), p(0, 1, 2)],
      "white",
    );
    expect(encodeBoard(EMPTY)).toBe("AAAAAAAAAAAAAAAAA");
    expect(encodeBoard(shape)).toBe("UdH-UaGN7c9LlbkcO");
  });

  it("全部が白の立体（いちばん大きい値）まで読む", () => {
    expect(decodeBoard(encodeBoard(filledBoard("white")))).toEqual(filledBoard("white"));
  });

  // 最後の2つは、立体の数（3^64）ちょうどと、17文字で書けるいちばん大きい値。
  it.each([
    "",
    "AAAA",
    "AAAAAAAAAAAAAAAAAA",
    "AAAAAAAAAAAAAAAA!",
    "B0rf5x4Jyk3jvStVr",
    "_________________",
  ])("立体を表さない文字列（%s）は読まない", (code) => {
    expect(decodeBoard(code)).toBeNull();
  });
});
