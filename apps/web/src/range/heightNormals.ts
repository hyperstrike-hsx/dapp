/** Central differences on a tiled height canvas. Avoid modulo and hypot in the inner
 * loop, which runs over four million texels on the larger floors. */
export function heightNormals(context: CanvasRenderingContext2D, width: number, height: number, strength: number) {
  const pixels = context.getImageData(0, 0, width, height).data;
  const image = context.createImageData(width, height);
  const target = image.data;
  const stride = width * 4;
  const scale = strength / 255;
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    const above = y ? -stride : (height - 1) * stride;
    const below = y + 1 === height ? -(height - 1) * stride : stride;
    for (let i = row; i < row + stride; i += 4) {
      const left = i === row ? i + stride - 4 : i - 4;
      const right = i + 4 === row + stride ? row : i + 4;
      const dx = (pixels[right] - pixels[left]) * scale;
      const dy = (pixels[i + below] - pixels[i + above]) * scale;
      const unit = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
      target[i] = 127.5 - dx * unit;
      target[i + 1] = 127.5 + dy * unit;
      target[i + 2] = 127.5 + unit;
      target[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
}
