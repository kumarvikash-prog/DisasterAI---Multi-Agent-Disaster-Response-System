export function BrandMark({
  dark = false,
  size,
  alt = "",
}: {
  dark?: boolean;
  size?: number;
  alt?: string;
}) {
  const px = size ?? (dark ? 32 : 36);
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: px,
        height: px,
        flexShrink: 0,
        borderRadius: dark ? 10 : undefined,
        background: dark ? "#FFFFFF" : undefined,
        padding: dark ? 3 : undefined,
        boxSizing: "border-box",
      }}
    >
      <img
        src="/favicon.png"
        alt={alt}
        width={dark ? px - 6 : px}
        height={dark ? px - 6 : px}
        style={{
          display: "block",
          width: "100%",
          height: "100%",
          objectFit: "contain",
        }}
      />
    </span>
  );
}

