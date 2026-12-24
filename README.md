# OrcaEchoKeyConfig

Keychron Orca echo JP用の非公式キーマップエディター。Windows/JIS向け。Keychronの公式製品ではありません。GitHub Pagesなどで `index.html` と `editor/` を同じ階層に配置します。アプリに外部サービス・CDN依存はありません。

## 使う
1. 公式Launcherから書き出した **Orca echo JP（形式1.0.0）** のJSONを「Launcher JSONを開く」で選びます。元ファイルは上書きしません。
2. 編集するレイヤー → 左右のキー → 割り当てを選びます。例：「たぶ」でTab、「コピー」でCtrl+C。IME変換のEnterでは適用しません。
3. 変更は「取り消す／やり直す」が可能。同じ設定の再選択は履歴に加えません。「変更の一覧」で座標ごとの前後を確認できます。
4. 上部の「キー設定を書き出す」で別名保存。**この画面から実機に書き込む機能はありません。** 公式Launcherへの再インポートは別途試験対象です。元のJSONを残してください。

**実機から始める**：対応ブラウザで「実機を接続」→ Link mini-KMを選択 →「本体を確認して読み取る」→「配列を編集」（編集しない場合は「ライブ表示」）。ここで取り込むのは診断時点の読取値のコピー。実機の変更や現在のFnに編集画面が追従することはありません。書き出すときだけ上部の「ひな型が必要」横の「選ぶ」で、編集開始時の全448値と一致する同機種のLauncher JSONが必要です。ひな型なし・不一致でも編集・差分確認はできます。

01で止まったら、キー入力ができても本体の電源を入れ直し、「再接続して再診断」から機器を選び直してください。自動再送はしません。

**キー図の配置**：「自動／横並び／上下積み」から選びます。選んだ配置だけをこのブラウザに記憶します。横並びの最低幅を割ると一時的に上下表示し、幅が戻れば元の指定に戻ります。広いPCでは詳細は右、縦置きPCではキー図の下、スマホでは選択したキーを見ながら下部の「変更」で詳細を開きます。

## Safety / scope
- 未知値・予備位置・ノブ・拡張フィールドを保持。マクロ内容／ノブ・パッド／自由な修飾キー組み合わせを生成しません。
- JSONと下書きはブラウザのメモリだけで扱い、アップロードや自動保存はしません。画面を閉じる前に必要なJSONを書き出してください。
- WebHID診断・ライブ／PiPは元の読み取り専用基盤。未確認の機種や有線USBは列挙だけ。押下キーの履歴を保存・送信しません。ライブを始める操作は編集とは独立しています。
- 画面のキー図は物理マトリクスを基にした近似で、実物のキー形状・輪郭図ではありません。表示しない7位置の値も含めて保存します。

## Tests
```sh
node --test tests/*.test.cjs
# Optional: installed Playwright + Chromium (no runtime dependency for the app)
node tests/editor-browser.cjs
node tests/workflow-browser.cjs
# Use existing desktop Chrome: CHROME_PATH="/path/to/chrome" node tests/editor-browser.cjs
```
個人設定を含まない合成ひな型：`node tests/editor-fixture.cjs > review-fixture.json`。
