import { uploadSources } from "../src/lib/upload-sources";
import type { ComponentProps } from "react";
export default function Image({
  fill,
  priority,
  unoptimized,
  loader,
  quality,
  style,
  loading,
  ...props
}: ComponentProps<"img"> & {
  fill?: boolean;
  priority?: boolean;
  unoptimized?: boolean;
  loader?: (options: {
    src: string;
    width: number;
    quality?: number;
  }) => string;
  quality?: number;
}) {
  if (
    typeof props.src === "string" &&
    props.src.startsWith("https://images.kiwi.com/airlines/") &&
    !navigator.onLine
  ) {
    return (
      <b aria-hidden="true">{props.src.split("/").pop()?.split(".")[0]}</b>
    );
  }
  const src = props.src;
  const srcSet =
    !unoptimized && props.sizes && typeof src === "string"
      ? (uploadSources(src, loader, Number(quality) || 76) ?? props.srcSet)
      : props.srcSet;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Vite uses native images.
    <img
      {...props}
      srcSet={srcSet}
      decoding={props.decoding || "async"}
      fetchPriority={priority ? "high" : props.fetchPriority}
      alt={props.alt || ""}
      loading={priority ? "eager" : loading || "lazy"}
      style={
        fill
          ? {
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              ...style,
            }
          : style
      }
    />
  );
}
