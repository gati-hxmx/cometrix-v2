import Link from "next/link";
import { ContactLink } from "./ContactLink";

/** 画面の一番下。使い方・利用規約・プライバシーポリシー・特商法の表示・お問い合わせへの入口（#11・#79・#81） */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <nav aria-label="規約と表示">
        <Link href="/help">使い方</Link>
        <Link href="/terms">利用規約</Link>
        <Link href="/privacy">プライバシーポリシー</Link>
        <Link href="/legal">特定商取引法に基づく表示</Link>
        <ContactLink />
      </nav>
    </footer>
  );
}
