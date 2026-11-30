"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** 一番下の「お問い合わせ」。今の画面の道筋を添えて開く（どの画面の話かがわかるように、#81） */
export function ContactLink() {
  const path = usePathname();
  const from = path && path !== "/contact" ? `?from=${encodeURIComponent(path)}` : "";
  return <Link href={`/contact${from}`}>お問い合わせ</Link>;
}
