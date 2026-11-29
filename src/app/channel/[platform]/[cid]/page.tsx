import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "../../../../auth/current";
import { FollowButton } from "../../../../components/FollowButton";
import { Header } from "../../../../components/Header";
import { HistoryThumb } from "../../../../components/HistoryThumb";
import { MoreRow } from "../../../../components/MoreRow";
import { Segmented } from "../../../../components/Segmented";
import { getDb } from "../../../../db/client";
import { isFollowing } from "../../../../lib/channel-follow-db";
import { rankScenes, rankStreams } from "../../../../lib/channel-rank";
import { CHANNEL_ID, type ChannelData, loadChannel } from "../../../../lib/channel-rank-db";
import { formatTime } from "../../../../lib/chart";
import { thumbnailUrl } from "../../../../lib/history";

export const metadata: Metadata = { title: "チャンネルのランキング | Cometrix" };
export const dynamic = "force-dynamic";

/** 最初に出す行の数。それより多いときは「ほか n 本 ›」で全部（配信は最大 200、場面は最大 50） */
const FIRST = 20;

const card = {
  background: "var(--surface)",
  border: "1px solid var(--line)",
  borderRadius: "var(--radius)",
  padding: 16,
} as const;

type Row = {
  key: string;
  href: string;
  title: string;
  platform: "youtube" | "twitch";
  videoId: string | null;
  streamedAt: number;
  time?: string;
  lead: string;
  value: string;
  unit: string;
};

/** チャンネルのランキング（#72、docs/screens/channel.md）。同じチャンネルで分析した配信を、盛り上がった順に */
export default async function ChannelPage({
  params,
  searchParams,
}: {
  params: Promise<{ platform: string; cid: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { platform, cid } = await params;
  const channelId = `${platform}:${cid}`;
  if (!CHANNEL_ID.test(channelId)) notFound();
  const sp = await searchParams;
  const scene = sp.by === "scene";
  const laugh = sp.kind === "laugh";
  const all = sp.all === "1";
  const base = `/channel/${platform}/${cid}`;
  const url = (o: { scene?: boolean; laugh?: boolean; all?: boolean }) => {
    const q = new URLSearchParams();
    if (o.scene ?? scene) q.set("by", "scene");
    if (o.laugh ?? laugh) q.set("kind", "laugh");
    if (o.all) q.set("all", "1");
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };

  let data: ChannelData | null = null;
  const user = await currentUser();
  let following = false;
  try {
    [data, following] = await Promise.all([
      loadChannel(getDb(), channelId, laugh),
      user ? isFollowing(getDb(), user.id, channelId) : false,
    ]);
  } catch {
    data = null;
  }
  const count = data?.inputs.length ?? 0;
  const dates = data?.inputs.map((s) => s.streamedAt) ?? [];
  const range =
    dates.length > 1
      ? `${formatDay(Math.min(...dates))}〜${formatDay(Math.max(...dates))}`
      : dates.length === 1
        ? formatDay(dates[0])
        : null;

  const rows: Row[] = !data
    ? []
    : scene
      ? rankScenes(data.inputs).map((s) => ({
          key: `${s.jobId}-${s.startSec}`,
          href: `/analysis/${s.jobId}?t=${s.startSec}`,
          title: s.title,
          platform: s.platform,
          videoId: s.videoId,
          streamedAt: s.streamedAt,
          time: formatTime(s.startSec),
          lead: "いつもの",
          value: s.ratio.toLocaleString("ja-JP"),
          unit: "倍",
        }))
      : rankStreams(data.inputs).map((s) => ({
          key: s.jobId,
          href: `/analysis/${s.jobId}`,
          title: s.title,
          platform: s.platform,
          videoId: s.videoId,
          streamedAt: s.streamedAt,
          lead: "1分あたり",
          value: s.perMin.toLocaleString("ja-JP"),
          unit: "件",
        }));
  const shown = all ? rows : rows.slice(0, FIRST);
  const rest = rows.length - shown.length;

  return (
    <>
      <Header />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "24px 16px 32px" }}>
        <section style={card}>
          <div
            style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: "4px 12px" }}
          >
            <div style={{ flex: "1 1 0", minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>チャンネル</p>
              <h1 style={{ fontSize: 20, margin: "2px 0 0", overflowWrap: "anywhere" }}>
                {data?.name ? `${data.name} のランキング` : "このチャンネルのランキング"}
              </h1>
              {count > 0 && (
                <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--muted)" }}>
                  分析した配信 {count.toLocaleString("ja-JP")} 本{range && ` · ${range}`}
                </p>
              )}
            </div>
            {/* 登録すると新しいアーカイブを自動で分析する（#73） */}
            {data && count > 0 && followable(platform) && (
              <FollowButton
                channelId={channelId}
                initial={following}
                loginHref={user ? null : `/login?next=${encodeURIComponent(base)}`}
              />
            )}
          </div>
          {count > 1 && (
            // 2つの切り替えをまとめて右端に（基本 4）。スマホで入らなければ折り返して右に寄せる
            <div style={{ display: "flex", marginTop: 12 }}>
              <div
                style={{
                  marginLeft: "auto",
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "flex-end",
                  gap: 8,
                }}
              >
                <Segmented
                  label="並べるもの"
                  value={scene ? "scene" : "stream"}
                  options={[
                    { key: "stream", name: "配信ごと", href: url({ scene: false }) },
                    { key: "scene", name: "場面ごと", href: url({ scene: true }) },
                  ]}
                />
                <Segmented
                  label="数えるコメント"
                  value={laugh ? "laugh" : "all"}
                  options={[
                    { key: "all", name: "すべて", href: url({ laugh: false }) },
                    { key: "laugh", name: "笑い", href: url({ laugh: true }) },
                  ]}
                />
              </div>
            </div>
          )}
        </section>

        <section style={{ ...card, marginTop: 16 }} aria-label="順位">
          {!data ? (
            <p role="alert" style={{ margin: 0, color: "var(--danger)" }}>
              ⚠ ランキングを読めませんでした。しばらくしてから開き直してください。
            </p>
          ) : count === 0 ? (
            <p style={{ margin: 0, color: "var(--muted)" }}>
              このチャンネルで分析した配信はまだありません。
            </p>
          ) : count === 1 ? (
            <p style={{ margin: 0, color: "var(--muted)" }}>
              このチャンネルで分析した配信は 1
              本です。同じチャンネルの配信を分析すると、ここで比べられます。
            </p>
          ) : rows.length === 0 ? (
            <p style={{ margin: 0, color: "var(--muted)" }}>
              {laugh ? "笑いのコメントがありませんでした。" : "コメントがありませんでした。"}
            </p>
          ) : (
            <>
              <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {shown.map((r, i) => (
                  <li key={r.key} style={{ borderTop: i === 0 ? "none" : "1px solid var(--line)" }}>
                    <Link
                      href={r.href}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        minHeight: 44,
                        padding: "10px 0",
                        color: "var(--text)",
                        textDecoration: "none",
                        minWidth: 0,
                      }}
                    >
                      <RankNo n={i + 1} />
                      <HistoryThumb
                        className="rank-thumb"
                        src={thumbnailUrl(r)}
                        platform={r.platform}
                        time={r.time}
                      />
                      <span
                        style={{
                          flex: 1,
                          minWidth: 0,
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                        }}
                      >
                        <span
                          className="rank-title"
                          style={{
                            overflow: "hidden",
                            display: "-webkit-box",
                            WebkitBoxOrient: "vertical",
                            overflowWrap: "anywhere",
                          }}
                        >
                          {r.title || "（タイトルなし）"}
                        </span>
                        <span style={{ fontSize: 13, color: "var(--muted)" }}>
                          {/* 数と日付はそれぞれのかたまりで折り返す（途中で切らない） */}
                          <span style={{ whiteSpace: "nowrap" }}>
                            {r.lead}{" "}
                            <strong style={{ color: "var(--accent-dark)" }}>{r.value}</strong>{" "}
                            {r.unit}
                          </span>
                          {" · "}
                          <time
                            dateTime={new Date(r.streamedAt * 1000).toISOString()}
                            style={{ whiteSpace: "nowrap" }}
                          >
                            {formatDay(r.streamedAt)}
                          </time>
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
              {rest > 0 && (
                <MoreRow
                  href={url({ all: true })}
                  label={`ほか ${rest.toLocaleString("ja-JP")} ${scene ? "場面" : "本"}`}
                />
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}

/** 順位の丸（順番は ol で読み上げるので、丸は読み上げない） */
function RankNo({ n }: { n: number }) {
  return (
    <span
      aria-hidden
      style={{
        flex: "0 0 auto",
        minWidth: 28,
        height: 28,
        padding: "0 6px",
        boxSizing: "border-box",
        borderRadius: 999,
        background: "var(--surface-2)",
        color: "var(--muted)",
        fontWeight: 800,
        fontSize: 14,
        display: "grid",
        placeItems: "center",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {n}
    </span>
  );
}

/** 配信の日付（日本時間） */
function formatDay(sec: number): string {
  return new Date(sec * 1000).toLocaleDateString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

/** 登録して見回れる置き場か（Twitch は Helix の鍵が要る、#73） */
function followable(platform: string): boolean {
  if (platform !== "twitch") return true;
  return Boolean(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET);
}
