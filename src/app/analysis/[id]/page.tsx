import { currentUser } from "../../../auth/current";
import { AnalysisView } from "../../../components/AnalysisView";
import { Header } from "../../../components/Header";
import { UserStoreProvider } from "../../../components/UserStore";

export default async function AnalysisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // ログインしていれば、メモ・切り抜きの範囲・保存した絞り込みをアカウントに保存する（#71）
  const signedIn = (await currentUser()) !== null;
  return (
    <>
      <Header />
      <UserStoreProvider signedIn={signedIn}>
        <AnalysisView id={id} />
      </UserStoreProvider>
    </>
  );
}
