import { useLayoutEffect, useRef } from "react";

/** A strike or expiry must never disappear behind a line clamp. */
export function QuestionTitle({
  text,
  ticker,
}: {
  text: string;
  ticker?: string;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const node = title.current!;
    const fit = () => {
      node.style.removeProperty("font-size");
      if (!node.clientWidth) return;
      const style = getComputedStyle(node);
      const fits = () =>
        node.clientHeight <= 2 * parseFloat(style.lineHeight) + 1 &&
        node.scrollWidth <= node.clientWidth + 1;
      if (fits()) return;
      let low = 14,
        high = Math.floor(parseFloat(style.fontSize));
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        node.style.fontSize = mid + "px";
        if (fits()) low = mid;
        else high = mid - 1;
      }
      node.style.fontSize = low + "px";
    };
    fit();
    let width = node.clientWidth;
    const observer = new ResizeObserver(() => {
      if (node.clientWidth === width) return;
      width = node.clientWidth;
      fit();
    });
    observer.observe(node);
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
    };
  }, [text]);
  if (!ticker) return <h2 ref={title}>{text}</h2>;
  const [lead, condition] = text.split(ticker);
  return (
    <h1 ref={title} aria-live="polite">
      {lead}
      <em>{ticker}</em>
      {condition}
    </h1>
  );
}
