import Link from "next/link";

/** 画面の一番下。利用規約・プライバシーポリシー・特商法の表示への入口（#11） */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <nav aria-label="規約と表示">
        <Link href="/terms">利用規約</Link>
        <Link href="/privacy">プライバシーポリシー</Link>
        <Link href="/legal">特定商取引法に基づく表示</Link>
      </nav>
    </footer>
  );
}
