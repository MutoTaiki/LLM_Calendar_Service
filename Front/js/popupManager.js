/**
 * ポップアップのオーバーレイを表示します。
 * @param {HTMLElement} overlay - 表示するポップアップのオーバーレイ要素
 */
export function showPopup(overlay) {
    document.body.appendChild(overlay);
    setTimeout(() => overlay.classList.add('show'), 10);
}

/**
 * ポップアップのオーバーレイを閉じます。
 * @param {HTMLElement} overlay - 閉じるポップアップのオーバーレイ要素
 */
export function closePopup(overlay) {
    if (!overlay) return;
    overlay.classList.remove('show');
    overlay.addEventListener('transitionend', () => overlay.remove(), { once: true });
}

/**
 * テンプレートからポップアップダイアログを生成し、表示します。
 * @param {string} title - ポップアップのタイトル
 * @param {HTMLElement|string} content - ポップアップのメインコンテンツ
 * @param {HTMLElement|string} actions - ポップアップのアクションボタン
 * @returns {HTMLElement} 生成されたポップアップのオーバーレイ要素
 */
export function createPopup(title, content, actions) {
    const template = document.getElementById('popup-template');
    if (!template) {
        console.error('Popup template not found!');
        return null;
    }
    const popupOverlay = template.content.firstElementChild.cloneNode(true);
    
    const titleEl = popupOverlay.querySelector('[data-id="title"]');
    const contentEl = popupOverlay.querySelector('[data-id="content"]');
    const actionsEl = popupOverlay.querySelector('[data-id="actions"]');

    if (titleEl) titleEl.innerHTML = title;
    
    if (contentEl) {
        if (typeof content === 'string') contentEl.innerHTML = content;
        else contentEl.appendChild(content);
    }

    if (actionsEl) {
        if (typeof actions === 'string') actionsEl.innerHTML = actions;
        else actionsEl.appendChild(actions);
    }
    
    showPopup(popupOverlay);
    return popupOverlay;
}

/**
 * シンプルなメッセージを一時的に表示するポップアップ
 * @param {string} message - 表示するメッセージ
 * @param {number} [duration=2500] - 表示時間 (ミリ秒)
 */
export function showTemporaryMessage(message, duration = 2500) {
    const msgDiv = document.createElement('div');
    msgDiv.style.textAlign = 'center';
    msgDiv.innerHTML = `<p>${message}</p>`;

    const overlay = createPopup('', msgDiv, '');
    const dialog = overlay.querySelector('.popup-dialog');
    if(dialog) {
        dialog.style.maxWidth = '400px';
        dialog.style.padding = '2rem';
    }

    setTimeout(() => closePopup(overlay), duration);
}