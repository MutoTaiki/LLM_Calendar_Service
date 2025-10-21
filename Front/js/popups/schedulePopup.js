import { createPopup } from '../popupManager.js';
import { accounts, selectedChatAccounts, findAccountByEventId } from '../main.js';

export function openSchedulePopup(dateKey, eventToEdit = null) {
    const isEditMode = eventToEdit !== null;
    const originalAccountId = isEditMode ? findAccountByEventId(eventToEdit.id) : null;
    
    const eventData = {
        title: eventToEdit?.title || '',
        startDate: eventToEdit?.startDate || dateKey,
        endDate: eventToEdit?.endDate || dateKey,
        startTime: eventToEdit?.startTime || '',
        endTime: eventToEdit?.endTime || '',
        allDay: eventToEdit?.allDay || false,
        description: eventToEdit?.description || ''
    };

    const accountChoicesHtml = Object.entries(accounts).map(([id, acc]) => {
        const isChecked = isEditMode ? id === originalAccountId : selectedChatAccounts.includes(id);
        return `
        <label class="popup-choice">
            <input type="checkbox" class="account-choice-checkbox" value="${id}" ${isChecked ? 'checked' : ''}>
            <span style="border-left: 3px solid ${acc.color}; padding-left: 8px;">${acc.name}</span>
        </label>`;
    }).join('');

    const content = `
        <form id="schedule-form" autocomplete="off">
          <div class="popup-form-group">
            <label for="schedule-title">タイトル</label>
            <input type="text" id="schedule-title" class="popup-input" value="${eventData.title}" required>
          </div>
          <div class="popup-form-group popup-time-group ${eventData.allDay ? 'all-day-active' : ''}">
            <div class="date-time-wrapper">
                <div>
                    <label for="schedule-start-date">開始日</label>
                    <input type="date" id="schedule-start-date" class="popup-input" value="${eventData.startDate}" required>
                </div>
                <div class="time-inputs">
                    <label for="schedule-start-time">開始時間</label>
                    <input type="time" id="schedule-start-time" class="popup-input" value="${eventData.startTime}" ${eventData.allDay ? 'disabled' : ''}>
                </div>
            </div>
            <div class="arrow">→</div>
            <div class="date-time-wrapper">
                <div>
                    <label for="schedule-end-date">終了日</label>
                    <input type="date" id="schedule-end-date" class="popup-input" value="${eventData.endDate}" required>
                </div>
                <div class="time-inputs">
                    <label for="schedule-end-time">終了時間</label>
                    <input type="time" id="schedule-end-time" class="popup-input" value="${eventData.endTime}" ${eventData.allDay ? 'disabled' : ''}>
                </div>
            </div>
          </div>
          <div class="popup-form-group" style="text-align: right;">
            <label class="account-choice" style="display: inline-flex; font-size: 0.9em; align-items: center; gap: 6px; cursor: pointer;">
                <input type="checkbox" id="schedule-all-day" ${eventData.allDay ? 'checked' : ''}>
                <span>終日</span>
            </label>
          </div>
          <div class="popup-form-group">
            <label for="schedule-description">説明</label>
            <textarea id="schedule-description" class="popup-textarea" rows="3" placeholder="議題、持ち物など">${eventData.description}</textarea>
          </div>
          <div class="popup-form-group">
            <label>カレンダー</label>
            <div class="account-choice-list">${accountChoicesHtml}</div>
          </div>
        </form>`;
    
    const actions = `
        ${isEditMode ? `<button type="button" class="popup-btn danger" id="schedule-delete-btn">削除</button>` : ''}
        <button type="button" class="popup-btn" id="schedule-cancel-btn">キャンセル</button>
        <button type="submit" class="popup-btn primary" id="schedule-save-btn" form="schedule-form">保存</button>
    `;

    const popupOverlay = createPopup(isEditMode ? '予定の編集' : '予定の登録', content, actions);
    if(isEditMode) popupOverlay.dataset.eventId = eventToEdit.id;
}