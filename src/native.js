// Androidアプリ（Capacitor）だけの機能。ウェブ版では何もしない
const cap = window.Capacitor, P = cap?.isNativePlatform?.() ? cap.Plugins : null;
export const isApp = !!P;
export const onBack = (fn) => P?.App?.addListener('backButton', fn);
// 別のアプリに移ったとき（遅い端末では visibilitychange が届かないことがある）
export const onLeave = (fn) => P?.App?.addListener('pause', fn);
export const exitApp = () => P?.App?.exitApp();
// 共有メニューを出したら true。画像は一度、アプリの一時置き場に書いてから渡す
export async function shareApp(text, url, photo) {
  if (!P?.Share) return false;
  let files;
  if (photo) {
    try {
      const data = await new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = ng; r.readAsDataURL(photo); });
      files = [(await P.Filesystem.writeFile({ path: 'shasho.jpg', data, directory: 'CACHE' })).uri];
    } catch (e) { console.warn(e); }
  }
  try { await P.Share.share(files ? { text: `${text}\n${url}`, files } : { text, url }); } catch { /* 閉じただけのときもここに来る */ }
  return true;
}
