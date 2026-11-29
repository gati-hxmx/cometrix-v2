"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 履歴のサムネイル（#8）。絵が読めない（消えた動画・オフライン）ときは、置き場の名前の枠にする。
 * 外の小さな絵を出すだけなので next/image（remotePatterns の設定）は使わない。
 * className：大きさを CSS で変えるとき（ランキング #72 は `.rank-thumb`、スマホ 80×45・PC 120×68）。
 * time：右下に重ねる時刻（ランキングの場面ごと）。
 */
export function HistoryThumb({
  src,
  platform,
  className,
  time,
}: {
  src: string | null;
  platform: "youtube" | "twitch";
  className?: string;
  time?: string;
}) {
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // 画面が動き出す前に読めなかった絵は onError が届かないので、動き出したときに確かめる
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setBroken(true);
  }, []);
  const sized = className !== undefined;
  const box = {
    flex: "0 0 auto",
    width: sized ? "100%" : 96,
    height: sized ? "100%" : 54,
    boxSizing: "border-box",
    borderRadius: "var(--radius)",
    border: "1px solid var(--line)",
    background: "var(--bg)",
    objectFit: "cover",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 12,
    color: "var(--muted)",
  } as const;
  const inner =
    src && !broken ? (
      // biome-ignore lint/performance/noImgElement: 上のとおり
      <img
        ref={img}
        src={src}
        alt=""
        width={96}
        height={54}
        loading="lazy"
        style={box}
        onError={() => setBroken(true)}
      />
    ) : (
      <span style={box}>{platform === "twitch" ? "Twitch" : "YouTube"}</span>
    );
  if (!sized && time === undefined) return inner;
  return (
    <span
      className={className}
      style={{ flex: "0 0 auto", position: "relative", display: "block" }}
    >
      {inner}
      {time !== undefined && (
        <span
          style={{
            position: "absolute",
            right: 4,
            bottom: 4,
            padding: "0 5px",
            borderRadius: 4,
            background: "var(--surface)",
            color: "var(--text)",
            fontSize: 12,
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {time}
        </span>
      )}
    </span>
  );
}
