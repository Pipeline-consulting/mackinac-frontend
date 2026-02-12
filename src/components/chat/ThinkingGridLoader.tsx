const offset = 5;
const squares = [
  { x: -offset, y: -offset, delay: 0 },
  { x: 0, y: -offset, delay: 75 },
  { x: offset, y: -offset, delay: 150 },
  { x: -offset, y: 0, delay: 225 },
  { x: 0, y: 0, delay: 300 },
  { x: offset, y: 0, delay: 375 },
  { x: -offset, y: offset, delay: 450 },
  { x: 0, y: offset, delay: 525 },
  { x: offset, y: offset, delay: 600 },
];

interface ThinkingGridLoaderProps {
  className?: string;
  itemClassName?: string;
}

export function ThinkingGridLoader({
  className,
  itemClassName,
}: ThinkingGridLoaderProps) {
  return (
    <div
      className={`thinking-loader ${className ?? ""}`}
      style={{
        "--loader-size": "14px",
        "--square-size": "3px",
      } as CSSProperties}
      aria-hidden="true"
    >
      {squares.map((square, index) => {
        const style = {
          animationDelay: `${square.delay}ms`,
          "--x": `${square.x}px`,
          "--y": `${square.y}px`,
        } as CSSProperties;

        return (
          <span
            key={`${square.x}-${square.y}-${index}`}
            className={`thinking-loader__square ${itemClassName ?? ""}`}
            style={style}
          />
        );
      })}
    </div>
  );
}
import type { CSSProperties } from "react";
