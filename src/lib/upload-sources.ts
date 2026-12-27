export function uploadSources(
  src: string,
  loader?: (options: {
    src: string;
    width: number;
    quality?: number;
  }) => string,
  quality = 76,
) {
  if (!/^\/api\/uploads\/(?!offline-)[^?]+\.(webp|jpe?g|png)$/i.test(src))
    return;
  return [240, 400, 640, 960, 1280]
    .map((width) => {
      const url = loader
        ? loader({ src, width, quality })
        : src + "?w=" + width + "&q=" + quality;
      return url + " " + width + "w";
    })
    .join(", ");
}
