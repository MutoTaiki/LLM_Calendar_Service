/**
 * Tesseract.jsを使用して添付された画像ファイルのOCR処理を実行します。
 * @param {File} imageFile - OCR処理対象の画像ファイル
 * @param {function(string): HTMLElement} addBotMessage - チャットウィンドウにボットメッセージを追加する関数
 */
export async function processImageWithOCR(imageFile, addBotMessage) {
    // Tesseractライブラリがロードされているか確認
    if (typeof Tesseract === 'undefined') {
        console.error("Tesseract.js is not loaded. Please include it in your HTML.");
        addBotMessage('<p style="color: var(--danger);">OCRライブラリが読み込まれていません。</p>');
        return;
    }

    const loadingMsg = addBotMessage(`<p>解析中...</p>`);
    const bubble = loadingMsg.querySelector('.chat-bubble');
    const chatInput = document.getElementById('chat-input');
    
    try {
        // 1. Tesseract.jsワーカーの準備
        bubble.innerHTML = `<p>OCRエンジンの準備をしています...</p>`;
        const worker = await Tesseract.createWorker('jpn+eng', 1, {
            logger: m => {
                // 2. 処理進捗のリアルタイム表示
                if (m.status === 'recognizing text') {
                    const progress = (m.progress * 100).toFixed(1);
                    bubble.innerHTML = `<p>文字を認識中... ${progress}%</p>`;
                }
            },
        });

        // 3. OCRの実行
        bubble.innerHTML = `<p>画像を解析しています... (少し時間がかかります)</p>`;
        const { data: { text } } = await worker.recognize(imageFile);
        
        // 4. 実行結果の表示と入力欄へのセット
        bubble.innerHTML = `<p>画像から以下のテキストを抽出しました。内容を修正して送信してください。</p><pre class="ocr-result">${text || '(テキストを検出できませんでした)'}</pre>`;
        if (chatInput) {
            chatInput.value = text;
            chatInput.focus(); // ユーザーがすぐ編集できるようにフォーカス
        }

        // 5. ワーカーの終了
        await worker.terminate();

    } catch (error) {
        console.error("OCR Error:", error);
        bubble.innerHTML = `<p style="color: var(--danger);">OCR処理中にエラーが発生しました。</p><p style="font-size:0.8em; color:var(--text-secondary);">${error.message || 'Unknown error'}</p>`;
    }
}