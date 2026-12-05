import type { SymbolDef } from "@sgpt/schema";
import { placeholderFill, type Look } from "@sgpt/presenter";

/** SVG version of a placeholder symbol, for panels (matches the stage textures). */
export function SymbolIcon({
  def,
  look,
  size = 40,
}: {
  def: SymbolDef;
  look: Look;
  size?: number;
}) {
  const fill = `#${placeholderFill(def, look).toString(16).padStart(6, "0")}`;
  const n = parseInt(fill.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  const ink = lum > 0.6 ? "#1b1f27" : "#f6f7fa";
  const label = def.placeholder.label ?? def.id;
  const shape = def.placeholder.shape;
  const stroke = look === "greybox" ? "#20252e" : "rgba(0,0,0,.35)";
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-label={`${def.id} placeholder`}
      role="img"
    >
      {shape === "star" && (
        <polygon
          points="32,5 39.5,23.5 59,24 43.5,36.5 49,56 32,45 15,56 20.5,36.5 5,24 24.5,23.5"
          fill={fill}
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      {shape === "diamond" && (
        <polygon
          points="32,4 60,32 32,60 4,32"
          fill={fill}
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      {shape === "circle" && (
        <circle cx="32" cy="32" r="27" fill={fill} stroke={stroke} strokeWidth="2" />
      )}
      {shape === "hex" && (
        <polygon
          points="32,4 56,18 56,46 32,60 8,46 8,18"
          fill={fill}
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      {shape === "box" && (
        <rect
          x="4"
          y="4"
          width="56"
          height="56"
          rx="10"
          fill={fill}
          stroke={stroke}
          strokeWidth="2"
        />
      )}
      {shape === "box" && def.tier === "high" && (
        <rect
          x="9"
          y="9"
          width="46"
          height="46"
          rx="7"
          fill="none"
          stroke={ink}
          strokeOpacity=".35"
          strokeWidth="1.5"
        />
      )}
      <text
        x="32"
        y={shape === "star" ? 40 : 37}
        textAnchor="middle"
        fontSize={shape === "star" || shape === "diamond" ? 10 : label.length > 3 ? 11 : 15}
        fontWeight="700"
        fill={ink}
        fontFamily="Inter, Segoe UI, system-ui"
      >
        {label}
      </text>
    </svg>
  );
}
