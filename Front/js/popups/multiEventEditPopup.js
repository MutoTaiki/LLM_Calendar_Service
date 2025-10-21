import { createPopup } from '../popupManager.js';

export function showMultiEventEditPopup(events, onSave) {
    const eventsHtml = events.map((event, index) => `
        <li class="multi-edit-event-item" data-index="${index}">
            <div class="multi-edit-event-inputs">
                <input type="text" class="proposed-title" value="${event.title}">
                <div>
                    <input type="date" class="proposed-date" value="${event.dateKey}">
                    <input type="time" class="proposed-time" value="${event.time || ''}">
                    <span>-</span>
                    <input type="time" class="proposed-end-time" value="${event.endTime || ''}">
                </div>
            </div>
            <button class="icon-btn delete-multi-edit-event-btn" title="この予定を削除">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
            </button>
        </li>`).join('');

    const content = `<ul class="multi-edit-event-list">${eventsHtml}</ul>`;
    const actions = `
        <button type="button" class="popup-btn" id="multi-edit-cancel-btn">キャンセル</button>
        <button type="button" class="popup-btn primary" id="multi-edit-save-btn">保存</button>
    `;
    const popup = createPopup('提案された予定の編集', content, actions);
    
    // onSaveを直接イベントリスナーに設定する代わりに、
    // main.jsのイベントデリゲーションで処理するようにします。
    // そのため、ここではonSaveをデータ属性などに持たせる必要はありません。
}