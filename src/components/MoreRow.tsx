import Link from "next/link";

/** 畳んだ一覧の最後の行「ほか n件 ›」（基本 11）。行全体を押せる */
export function MoreRow({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: 44,
        borderTop: "1px solid var(--line)",
        color: "var(--accent-dark)",
        textDecoration: "none",
      }}
    >
      <span>{label}</span>
      <span aria-hidden>›</span>
    </Link>
  );
}
