/**
 * 4×4×4（src/unreleased/play/4x4x4.astro）のうち、DOM に触らないところ（ADR-0003「層1 — 純関数だけを置く」）。
 *
 * 座標は、x が左から右、y が奥から手前、z が下から上で、どれも 0〜3。
 * 遠近をつけずに投影するのは、真上・真横から見たときに、図と同じ 4×4 のマス目にするため。
 */

export const SIZE = 4;

export type Color = "black" | "white";
export type Cell = Color | null;
export type Board = readonly Cell[];

export interface Point {
  x: number;
  y: number;
  z: number;
}

/** yaw は手前から見るのが 0 で、右へ回り込むと増える。pitch は真横が 0、真上が π/2。 */
export interface Camera {
  yaw: number;
  pitch: number;
}

export type Side = "front" | "right" | "back" | "left";
export type Direction = "top" | Side;

export const CAMERAS: Readonly<Record<Direction, Camera>> = {
  top: { yaw: 0, pitch: Math.PI / 2 },
  front: { yaw: 0, pitch: 0 },
  right: { yaw: Math.PI / 2, pitch: 0 },
  back: { yaw: Math.PI, pitch: 0 },
  left: { yaw: -Math.PI / 2, pitch: 0 },
};

export type Tool = "place" | "paint" | "erase";

export interface Brush {
  tool: Tool;
  color: Color;
  /** 縦（z）に並べる数。 */
  height: number;
  /** 画面の横に並べる数。 */
  width: number;
}

/** 指した面。床は z が -1 のマスの上の面として扱う。 */
export interface Hit {
  cell: Point;
  normal: Point;
}

const range = Array.from({ length: SIZE }, (_, i) => i);
const indexOf = ({ x, y, z }: Point): number => x + SIZE * (y + SIZE * z);

export function isInside({ x, y, z }: Point): boolean {
  return [x, y, z].every((n) => n >= 0 && n < SIZE);
}

export function filledBoard(cell: Cell): Board {
  return Array.from({ length: SIZE ** 3 }, () => cell);
}

export function cellAt(board: Board, point: Point): Cell {
  return isInside(point) ? board[indexOf(point)]! : null;
}

/** その向きから見た図。上の行から順に、左から右へ並べる。キューブが1つも無いところは null。 */
export function viewFrom(board: Board, direction: Direction): Cell[][] {
  const last = SIZE - 1;
  // row・column は図の中の位置、depth は見る側からの奥行き。
  const at: Record<Direction, (row: number, column: number, depth: number) => Point> = {
    top: (row, column, depth) => ({ x: column, y: row, z: last - depth }),
    front: (row, column, depth) => ({ x: column, y: last - depth, z: last - row }),
    right: (row, column, depth) => ({ x: last - depth, y: last - column, z: last - row }),
    back: (row, column, depth) => ({ x: last - column, y: depth, z: last - row }),
    left: (row, column, depth) => ({ x: depth, y: column, z: last - row }),
  };
  return range.map((row) =>
    range.map(
      (column) =>
        range.map((depth) => cellAt(board, at[direction](row, column, depth))).find(Boolean) ??
        null,
    ),
  );
}

/** 画面の上の位置。キューブ1つの辺を 1、立体の中心を原点とし、右と下が正。 */
export function project({ x, y, z }: Point, { yaw, pitch }: Camera): [number, number] {
  const center = SIZE / 2;
  const dx = x - center;
  const dy = y - center;
  const toward = dx * Math.sin(yaw) + dy * Math.cos(yaw);
  return [
    dx * Math.cos(yaw) - dy * Math.sin(yaw),
    toward * Math.sin(pitch) - (z - center) * Math.cos(pitch),
  ];
}

/** 真横・真上から見たときに、線につぶれた面を「見えている」と数えないための幅。 */
const EDGE_ON = 1e-6;

/** 見る側を向いている面の法線。 */
export function visibleNormals({ yaw, pitch }: Camera): Point[] {
  const x = Math.sin(yaw) * Math.cos(pitch);
  const y = Math.cos(yaw) * Math.cos(pitch);
  return [
    { facing: Math.abs(x), normal: { x: Math.sign(x), y: 0, z: 0 } },
    { facing: Math.abs(y), normal: { x: 0, y: Math.sign(y), z: 0 } },
    { facing: Math.sin(pitch), normal: { x: 0, y: 0, z: 1 } },
  ]
    .filter(({ facing }) => facing > EDGE_ON)
    .map(({ normal }) => normal);
}

export const neighbor = (a: Point, b: Point): Point => ({
  x: a.x + b.x,
  y: a.y + b.y,
  z: a.z + b.z,
});

/** 面の四隅。まわる順に並べる。 */
export function corners({ cell, normal }: Hit): Point[] {
  const axes = (["x", "y", "z"] as const).filter((axis) => normal[axis] === 0);
  const [u, v] = axes as [keyof Point, keyof Point];
  const origin = {
    x: cell.x + Math.max(0, normal.x),
    y: cell.y + Math.max(0, normal.y),
    z: cell.z + Math.max(0, normal.z),
  };
  return [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].map(([du, dv]) => ({ ...origin, [u]: origin[u] + du!, [v]: origin[v] + dv! }));
}

/** 奥から手前の順に並べたマス。この順に描けば、手前のキューブが奥のキューブを隠す。 */
export function paintOrder({ yaw }: Camera): Point[] {
  const along = (toward: number) => (toward < 0 ? range.toReversed() : range);
  const xs = along(Math.sin(yaw));
  const ys = along(Math.cos(yaw));
  return range.flatMap((z) => ys.flatMap((y) => xs.map((x) => ({ x, y, z }))));
}

/** 描く面を、描く順に返す。`hides` が true のマスに接した面は、隠れるので除く。 */
export function visibleFaces(
  camera: Camera,
  exists: (cell: Point) => boolean,
  hides: (neighbor: Point, cell: Point) => boolean,
): Hit[] {
  const normals = visibleNormals(camera);
  return paintOrder(camera)
    .filter(exists)
    .flatMap((cell) =>
      normals
        .filter((normal) => !hides(neighbor(cell, normal), cell))
        .map((normal) => ({ cell, normal })),
    );
}

/** 床のマス。真横から見ているときは、線につぶれるので無い。 */
export function floorFaces(camera: Camera): Hit[] {
  if (Math.sin(camera.pitch) <= EDGE_ON) return [];
  const normal = { x: 0, y: 0, z: 1 };
  return range.flatMap((y) => range.map((x) => ({ cell: { x, y, z: -1 }, normal })));
}

function contains(polygon: readonly [number, number][], px: number, py: number): boolean {
  const turns = polygon.map(([ax, ay], i) => {
    const [bx, by] = polygon[(i + 1) % polygon.length]!;
    return (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  });
  return turns.every((turn) => turn >= 0) || turns.every((turn) => turn <= 0);
}

/** 画面の上の位置（`project` と同じ単位）で、いちばん手前に見えている面。 */
export function pickFace(board: Board, camera: Camera, px: number, py: number): Hit | null {
  const filled = (cell: Point) => cellAt(board, cell) !== null;
  const faces = [...floorFaces(camera), ...visibleFaces(camera, filled, filled)];
  return (
    faces.findLast((face) =>
      contains(
        corners(face).map((corner) => project(corner, camera)),
        px,
        py,
      ),
    ) ?? null
  );
}

/** 指した面から、ブラシの起点のマスを決める。置くときは面の向こう隣、塗る・消すときは指したキューブ。 */
export function targetCell(hit: Hit, tool: Tool): Point | null {
  const cell = tool === "place" ? neighbor(hit.cell, hit.normal) : hit.cell;
  return isInside(cell) ? cell : null;
}

/** 起点を含む `length` マス。端で足りないぶんは、短くせずに反対側へずらす。 */
function span(from: number, step: 1 | -1, length: number): number[] {
  const first = step > 0 ? Math.min(from, SIZE - length) : Math.max(from, length - 1);
  return Array.from({ length }, (_, i) => first + step * i);
}

interface Step {
  axis: "x" | "y";
  step: 1 | -1;
}

/** 画面の右と奥に、いちばん近い向きの軸。 */
function screenAxes({ yaw }: Camera): { right: Step; away: Step } {
  const x = Math.cos(yaw);
  const y = -Math.sin(yaw);
  const sign = (n: number) => (n < 0 ? -1 : 1);
  return Math.abs(x) >= Math.abs(y)
    ? { right: { axis: "x", step: sign(x) }, away: { axis: "y", step: sign(-x) } }
    : { right: { axis: "y", step: sign(y) }, away: { axis: "x", step: sign(y) } };
}

export type Move = "left" | "right" | "away" | "near" | "up" | "down";

/** 画面で見た向きへ1マス動かす。端では動かない。 */
export function moveCell(cell: Point, move: Move, camera: Camera): Point {
  const { right, away } = screenAxes(camera);
  const moves: Record<Move, [keyof Point, number]> = {
    right: [right.axis, right.step],
    left: [right.axis, -right.step],
    away: [away.axis, away.step],
    near: [away.axis, -away.step],
    up: ["z", 1],
    down: ["z", -1],
  };
  const [axis, step] = moves[move];
  const next = { ...cell, [axis]: cell[axis] + step };
  return isInside(next) ? next : cell;
}

/** ブラシが掛かるマス。横は、画面の右にいちばん近い向きの軸に取る。 */
export function brushCells(
  target: Point,
  { height, width }: Pick<Brush, "height" | "width">,
  camera: Camera,
): Point[] {
  const { axis, step } = screenAxes(camera).right;
  const across = span(target[axis], step, width);
  return span(target.z, 1, height).flatMap((z) => across.map((n) => ({ ...target, z, [axis]: n })));
}

/** ブラシで変わるマスだけに絞る。置くのは空きだけ、塗る・消すのはキューブのあるマスだけ。 */
export function changedCells(board: Board, cells: readonly Point[], brush: Brush): Point[] {
  return cells.filter((point) => {
    const cell = cellAt(board, point);
    if (brush.tool === "place") return cell === null;
    return cell !== null && (brush.tool === "erase" || cell !== brush.color);
  });
}

export function applyBrush(board: Board, cells: readonly Point[], brush: Brush): Board {
  const next = [...board];
  for (const point of changedCells(board, cells, brush)) {
    next[indexOf(point)] = brush.tool === "erase" ? null : brush.color;
  }
  return next;
}

export const clampLength = (n: number): number => Math.min(SIZE, Math.max(1, n));

export const clampPitch = (pitch: number): number => Math.min(Math.PI / 2, Math.max(0, pitch));

/** ホイールのこの量（px）で1段。マウスの1目盛りはこれより大きく、トラックパッドの1回の量はこれより小さい。 */
const WHEEL_STEP = 40;

/** ホイールの量をためて、1段ぶんになったら、その向き（1・-1）を返す。1回で2段は進めない。 */
export function wheelStep(stored: number, delta: number): { step: -1 | 0 | 1; stored: number } {
  // 向きを変えたら、前の向きにためたぶんは捨てる。
  const total = stored * delta < 0 ? delta : stored + delta;
  if (Math.abs(total) < WHEEL_STEP) return { step: 0, stored: total };
  return { step: total > 0 ? 1 : -1, stored: 0 };
}

/** 近いほうへ回って着く yaw。 */
export function nearestYaw(from: number, to: number): number {
  const turn = 2 * Math.PI;
  return to + Math.round((from - to) / turn) * turn;
}

const CELLS: readonly Cell[] = [null, "black", "white"];
const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/** 1マスが3通りなので、全体の 3^64 通りは 2^102 に収まり、6ビットずつの17文字になる。 */
const CODE_LENGTH = 17;
const CODES = 3n ** BigInt(SIZE ** 3);

/** 立体を、URL にそのまま書ける17文字にする。並べ方を変えると、共有済みの URL が別の形になる。 */
export function encodeBoard(board: Board): string {
  let rest = board.reduceRight((sum, cell) => sum * 3n + BigInt(CELLS.indexOf(cell)), 0n);
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += DIGITS[Number(rest % 64n)]!;
    rest /= 64n;
  }
  return code;
}

/** `encodeBoard` の逆。途中で切れた URL など、立体を表さない文字列は null。 */
export function decodeBoard(code: string): Board | null {
  const digits = code.split("").map((char) => DIGITS.indexOf(char));
  if (digits.length !== CODE_LENGTH || digits.includes(-1)) return null;
  let rest = digits.reduceRight((sum, digit) => sum * 64n + BigInt(digit), 0n);
  if (rest >= CODES) return null;
  return filledBoard(null).map(() => {
    const cell = CELLS[Number(rest % 3n)]!;
    rest /= 3n;
    return cell;
  });
}
