import { createPopup } from '../popupManager.js';

export function showDeleteSingleEventConfirmPopup(event) {
    const timeStr = event.allDay ? '終日' : `${event.startTime || ''}${event.endTime ? ` - ${event.endTime}` : ''}`;
    const content = `
        <div class="confirm-content">
            <p>以下の予定を完全に削除します。よろしいですか？<br>この操作は取り消せません。</p>
            <div class="event-to-delete">
                <strong>${event.title}</strong>
                <span>${new Date(event.startDate + "T00:00:00").toLocaleDateString()} ${timeStr}</span>
            </div>
        </div>
    `;
    const actions = `
        <button type="button" class="popup-btn" id="confirm-delete-cancel-btn">キャンセル</button>
        <button type="button" class="popup-btn danger" id="confirm-delete-run-btn" style="margin-left:auto; margin-right:0;">削除する</button>
    `;
    const popup = createPopup('予定の削除', content, actions);
    popup.dataset.eventId = event.id;
}

export function showDeleteMultipleEventsChoicePopup(events, query) {
    const choicesHtml = events.map((event) => {
         const timeStr = event.allDay ? '終日' : `${event.startTime || ''}${event.endTime ? ` - ${event.endTime}` : ''}`;
         return `
            <label class="popup-choice">
                <input type="checkbox" name="delete-choice" value="${event.id}">
                <div class="event-details-box" style="width:100%; text-align:left;">
                    <strong>${event.title}</strong>
                    <span>${new Date(event.startDate + "T00:00:00").toLocaleDateString()} ${timeStr}</span>
                </div>
            </label>
        `;
    }).join('');

    const content = `
        <div class="confirm-content">
            <p>"<strong>${query}</strong>" に一致する予定が複数見つかりました。削除する予定をすべて選択してください。</p>
            <div class="popup-choice-list">${choicesHtml}</div>
        </div>
    `;
    const actions = `
        <button type="button" class="popup-btn" id="confirm-delete-cancel-btn">キャンセル</button>
        <button type="button" class="popup-btn danger" id="confirm-delete-selected-btn" style="margin-left:auto; margin-right:0;" disabled>選択した予定を削除</button>
    `;
    const popup = createPopup('削除する予定の選択', content, actions);
    
    popup.querySelectorAll('input[name="delete-choice"]').forEach(checkbox => {
        checkbox.addEventListener('change', () => {
            const anyChecked = popup.querySelector('input[name="delete-choice"]:checked');
            popup.querySelector('#confirm-delete-selected-btn').disabled = !anyChecked;
        });
    });
}

export function showEventDeleteConfirmPopup(event) {
    const content = `
        <div class="confirm-content">
            <p>以下の予定を本当に削除しますか？<br>この操作は取り消せません。</p>
            <div class="event-to-delete">
                <strong>${event.title}</strong>
                <span>${event.startDate.replace(/-/g, '/')} ${event.startTime || ''}</span>
            </div>
        </div>
    `;
    const actions = `
        <button type="button" class="popup-btn" id="confirm-delete-cancel-btn">キャンセル</button>
        <button type="button" class="popup-btn danger" id="confirm-delete-run-btn" style="margin-left:auto; margin-right:0;">削除する</button>
    `;
    const popup = createPopup('予定の削除', content, actions);
    popup.dataset.eventId = event.id;
}