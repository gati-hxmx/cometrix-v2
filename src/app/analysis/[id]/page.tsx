import { currentUser } from "../../../auth/current";
import { AnalysisView } from "../../../components/AnalysisView";
import { Header } from "../../../components/Header";
import { UserStoreProvider } from "../../../components/UserStore";
import { parseStartSec } from "../../../lib/channel-rank";

export default async function AnalysisPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  // ?t=秒：その時刻から開く（チャンネルのランキングの場面 #72）
  const startSec = parseStartSec((await searchParams).t);
  // ログインしていれば、メモ・切り抜きの範囲・保存した絞り込みをアカウントに保存する（#71）
  const signedIn = (await currentUser()) !== null;
  return (
    <>
      <Header />
      <UserStoreProvider signedIn={signedIn}>
        <AnalysisView id={id} startSec={startSec} />
      </UserStoreProvider>
    </>
  );
}
