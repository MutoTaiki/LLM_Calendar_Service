import { createPopup, closePopup } from '../popupManager.js';

export function showDoubleBookingWarningPopup(existingEvent, newEvent, onConfirm) {
    const content = `
        <div class="warning-content">
            <p>指定された時間には、既に別の予定が登録されています。</p>
            <div class="event-comparison">
                <div class="event-details">
                    <h4>既存の予定</h4>
                    <div class="event-details-box">
                        <strong>${existingEvent.title}</strong>
                        <span>${existingEvent.startDate} ${existingEvent.startTime || ''}</span>
                    </div>
                </div>
                <div class="event-details">
                    <h4>新しい予定</h4>
                    <div class="event-details-box">
                        <strong>${newEvent.title}</strong>
                        <span>${newEvent.startDate} ${newEvent.startTime || ''}</span>
                    </div>
                </div>
            </div>
        </div>`;
    const actions = `
        <button type="button" class="popup-btn" id="double-booking-cancel-btn">キャンセル</button>
        <button type="button" class="popup-btn danger" id="double-booking-save-anyway-btn" style="margin-left:auto; margin-right:0;">このまま保存</button>
    `;
    const popup = createPopup('警告：予定の重複', content, actions);
    popup.querySelector('#double-booking-save-anyway-btn').onclick = () => {
        onConfirm();
        closePopup(popup);
    };
}