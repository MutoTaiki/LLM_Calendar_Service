import { createPopup } from '../popupManager.js';
import { accounts } from '../main.js';

export function showEventDetailPopup(event, accountId) {
    const account = accounts[accountId];
    
    let dateStr = '';
    const startDate = new Date(event.startDate + "T00:00:00");
    const endDate = new Date(event.endDate + "T00:00:00");
    if (event.startDate !== event.endDate) {
        dateStr = `${startDate.toLocaleDateString()} - ${endDate.toLocaleDateString()}`;
    } else {
        dateStr = startDate.toLocaleDateString();
    }

    let timeStr = '';
    if (event.allDay) {
        timeStr = '終日';
    } else if (event.startTime) {
        timeStr = `${event.startTime}${event.endTime ? ` - ${event.endTime}` : ''}`;
    }

    const content = `
        <div style="display: flex; flex-direction: column; gap: 1rem;">
            <div><strong>アカウント:</strong> <span style="color:${account.color}; font-weight:bold;">${account.name}</span></div>
            <div><strong>日付:</strong> ${dateStr}</div>
            ${timeStr ? `<div><strong>時間:</strong> ${timeStr}</div>`: ''}
            <div><strong>内容:</strong> ${event.title}</div>
            ${event.description ? `<div><strong>説明:</strong><br><p style="white-space: pre-wrap; margin: 4px 0 0; color: var(--text-secondary);">${event.description}</p></div>` : ''}
        </div>
    `;
    const actions = `
        <button type="button" class="popup-btn danger" id="event-detail-delete-btn">削除</button>
        <button type="button" class="popup-btn" id="event-detail-edit-btn">変更</button>
        <button type="button" class="popup-btn primary" id="event-detail-close-btn">閉じる</button>
    `;
    const popup = createPopup('予定の詳細', content, actions);
    popup.dataset.eventId = event.id;
}