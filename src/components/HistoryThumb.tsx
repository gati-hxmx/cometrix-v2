"use client";

import { useState } from "react";

/**
 * 履歴のサムネイル（#8）。絵が読めない（消えた動画・オフライン）ときは、置き場の名前の枠にする。
 * 外の小さな絵を出すだけなので next/image（remotePatterns の設定）は使わない。
 */
export function HistoryThumb({
  src,
  platform,
}: {
  src: string | null;
  platform: "youtube" | "twitch";
}) {
  const [broken, setBroken] = useState(false);
  const box = {
    flex: "0 0 auto",
    width: 96,
    height: 54,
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
  if (src && !broken)
    return (
      // biome-ignore lint/performance/noImgElement: 上のとおり
      <img
        src={src}
        alt=""
        width={96}
        height={54}
        loading="lazy"
        style={box}
        onError={() => setBroken(true)}
      />
    );
  return <span style={box}>{platform === "twitch" ? "Twitch" : "YouTube"}</span>;
}
