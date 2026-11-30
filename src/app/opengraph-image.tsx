import { ImageResponse } from "next/og";
import { APP_COLORS } from "../lib/app-colors";
import { loadOgpFont } from "../lib/share-ogp";
import { SITE_NAME, SITE_TAGLINE } from "../lib/site";

// サイトを SNS に貼ったときの絵（#79）。共有リンクの絵（#68）と同じ形で、見本のグラフと一言。
// 共有リンク（/s/…）は自分の絵を持つので、こちらは使わない。
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Cometrix：配信のチャットの盛り上がりのグラフ";
// 字を Google Fonts から取るので、ビルドのときではなく開かれたときに作る
export const dynamic = "force-dynamic";

const C = APP_COLORS.light;
// 見本の山（架空の配信）。いちばん高い棒を強調の色にする
const BARS = [3, 4, 5, 4, 6, 9, 14, 8, 5, 4, 6, 7, 12, 18, 11, 6, 4, 3, 5, 4, 6, 8, 5, 3];
const LEAD = "YouTube・Twitch の配信アーカイブの URL を入れるだけ";

export default async function Image() {
  const font = await loadOgpFont(`${SITE_TAGLINE}${LEAD}${SITE_NAME}`);
  const max = Math.max(...BARS);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: "56px 64px",
        background: C.surface,
        color: C.text,
        ...(font ? { fontFamily: "Noto Sans JP" } : {}),
      }}
    >
      {font && (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 60, fontWeight: 700 }}>{SITE_TAGLINE}</div>
          <div style={{ display: "flex", fontSize: 30, color: C.muted, marginTop: 8 }}>{LEAD}</div>
        </div>
      )}
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          gap: 8,
          flex: 1,
          marginTop: 36,
          borderBottom: `2px solid ${C.line}`,
        }}
      >
        {BARS.map((b, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: 棒は順番が固定
            key={i}
            style={{
              flex: 1,
              height: `${(b / max) * 100}%`,
              background: b === max ? C.accent : C.chart1,
              borderRadius: "4px 4px 0 0",
            }}
          />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 20, fontSize: 32 }}>
        <span style={{ color: C.accent, fontWeight: 700 }}>{SITE_NAME}</span>
      </div>
    </div>,
    font ? { ...size, fonts: [{ name: "Noto Sans JP", data: font, weight: 700 }] } : size,
  );
}
