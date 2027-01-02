/** 共有に使う画像（PNG）。ななめ・上から・横からを、1枚に並べて描く。 */
import {
  cellAt,
  corners,
  floorFaces,
  project,
  viewFrom,
  visibleFaces,
  type Board,
  type Camera,
  type Cell,
  type Point,
  type Side,
} from "../../../lib/4x4x4";

const WIDTH = 1200;
const HEIGHT = 675;
/** 書体を待つ上限（ミリ秒）。長く待つと、ボタンを押した操作の続きとみなされず、ブラウザが共有やコピーを拒むため。 */
const FONT_WAIT = 1000;
const TITLE = "言い訳キューブ";
const SITE = "rrnnm.fans（非公式）";

interface Shape {
  board: Board;
  camera: Camera;
  side: Side;
  sideLabel: string;
  /** 「横から」がどちらから見た図かを示す、床の上の矢印。 */
  arrow: readonly Point[];
}

/** 色と書体は、`root` の CSS から読む。 */
export async function drawShareImage(
  root: Element,
  { board, camera, side, sideLabel, arrow }: Shape,
): Promise<Blob> {
  const style = getComputedStyle(root);
  const color = (name: string) => style.getPropertyValue(name).trim();
  const font = (size: number) => `700 ${size}px ${style.fontFamily}`;
  const labels = { top: "上から", side: `横から（${sideLabel}）` };
  await Promise.race([
    document.fonts.load(font(32), TITLE + SITE + labels.top + labels.side).catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, FONT_WAIT)),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d")!;
  context.lineJoin = "round";

  const text = (value: string, x: number, y: number, size: number, align: CanvasTextAlign) => {
    context.fillStyle = color("--color-outline");
    context.font = font(size);
    context.textAlign = align;
    context.fillText(value, x, y);
  };

  const card = (x: number, y: number, fill: string) => {
    context.beginPath();
    context.roundRect(x, y, 1120, 595, 36);
    context.fillStyle = fill;
    context.fill();
  };
  context.fillStyle = color("--color-bg");
  context.fillRect(0, 0, WIDTH, HEIGHT);
  card(46, 46, color("--color-outline"));
  card(34, 34, color("--color-surface"));
  context.strokeStyle = color("--color-outline");
  context.lineWidth = 6;
  context.stroke();

  const polygon = (points: readonly Point[], fill: string, stroke?: string) => {
    context.beginPath();
    for (const point of points) {
      const [x, y] = project(point, camera);
      context.lineTo(460 + x * 86, 338 + y * 86);
    }
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    if (!stroke) return;
    context.strokeStyle = stroke;
    context.lineWidth = 2.5;
    context.stroke();
  };
  for (const face of floorFaces(camera)) {
    polygon(corners(face), color("--cube-floor"), color("--cube-floor-edge"));
  }
  polygon(arrow, color("--color-decor-pink"));
  const filled = (cell: Point) => cellAt(board, cell) !== null;
  for (const face of visibleFaces(camera, filled, filled)) {
    const name = `--cube-${cellAt(board, face.cell)!}`;
    const axis = face.normal.x ? "x" : face.normal.y ? "y" : "z";
    polygon(corners(face), color(`${name}-${axis}`), color(`${name}-edge`));
  }

  const grid = (view: readonly (readonly Cell[])[], label: string, y: number) => {
    const left = 872;
    const size = 216;
    const step = size / 4;
    text(label, left + size / 2, y - 14, 26, "center");
    const cells = view.flat().map((cell, i) => ({
      cell,
      x: left + (i % 4) * step,
      y: y + Math.floor(i / 4) * step,
    }));
    for (const { cell, x, y } of cells) {
      context.save();
      context.beginPath();
      context.rect(x, y, step, step);
      context.fillStyle = color(cell === "black" ? "--cube-ink" : "--cube-white-z");
      context.fill();
      context.clip();
      context.strokeStyle = color("--cube-none");
      context.lineWidth = 5;
      // 空きは、白いキューブと見分けがつくよう、斜線にする。
      for (let from = x - step; !cell && from < x + step; from += 12) {
        context.beginPath();
        context.moveTo(from, y + step);
        context.lineTo(from + step, y);
        context.stroke();
      }
      context.restore();
    }
    // 明るい線は、黒どうしの境目だけに残す。ほかの境目は、あとから引く濃い線が上に重なる。
    context.lineWidth = 2;
    for (const black of [true, false]) {
      context.strokeStyle = color(black ? "--cube-black-edge" : "--cube-ink");
      for (const { cell, x, y } of cells) {
        if ((cell === "black") === black) context.strokeRect(x, y, step, step);
      }
    }
    context.strokeStyle = color("--cube-ink");
    context.lineWidth = 4;
    context.strokeRect(left, y, size, size);
  };
  grid(viewFrom(board, "top"), labels.top, 102);
  grid(viewFrom(board, side), labels.side, 376);

  text(TITLE, 74, 96, 34, "left");
  text(SITE, 74, 604, 22, "left");

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("PNG を作れない"))),
      "image/png",
    );
  });
}
