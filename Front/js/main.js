// --- Module Imports ---
import { showTemporaryMessage, closePopup } from './popupManager.js';
import { openSchedulePopup } from './popups/schedulePopup.js';
import { showEventDetailPopup } from './popups/eventDetailPopup.js';
import { showDeleteSingleEventConfirmPopup, showDeleteMultipleEventsChoicePopup, showEventDeleteConfirmPopup } from './popups/deleteConfirmPopup.js';
import { showAccountEditPopup, showAccountDeleteConfirmPopup } from './popups/accountPopup.js';
import { showDoubleBookingWarningPopup } from './popups/warningPopups.js';
import { showMultiEventEditPopup } from './popups/multiEventEditPopup.js';
import { processImageWithOCR } from './ocr-handler.js';

// --- Initial Data & State ---
const GOOGLE_CLIENT_ID = "256712910756-gehju26hjkuhdor69nnndfttflcgfvh5.apps.googleusercontent.com";
const GOOGLE_API_SCOPES = "https://www.googleapis.com/auth/calendar";
const CALENDAR_SERVICE_URL = "http://gcal-api:5001/register_event";
let tokenClient;

// Export state variables to be accessible from other modules
export let accounts = {
    "acc1": { name: "個人の予定", color: "#588157", visible: true, events: [] },
    "acc2": { name: "仕事の予定", color: "#A94D2E", visible: true, events: [] }
};
export let currentYear = new Date().getFullYear();
export let currentMonth = new Date().getMonth();
export let attachedFile = null;
export let selectedChatAccounts = ["acc1", "acc2"];
let tempBotBubble = null; // For multi-event edit

// --- UI Rendering ---
function rerenderViews() {
    renderAccountList();
    updateChatAccountSelector();

    const viewMode = document.getElementById("calendarViewMode").value;
    const monthControls = document.querySelector('.calendar-header .calendar-controls:not(#calendarYearControls)');
    const yearControls = document.getElementById('calendarYearControls');
    const monthCalendarWrapper = document.querySelector('.calendar-grid-wrapper');
    const yearCalendarContainer = document.getElementById('year-calendar');

    if (viewMode === 'month') {
        monthControls.style.display = 'flex';
        yearControls.style.display = 'none';
        monthCalendarWrapper.style.display = 'block';
        yearCalendarContainer.style.display = 'none';
        renderCalendar(currentYear, currentMonth);
    } else {
        monthControls.style.display = 'none';
        yearControls.style.display = 'flex';
        monthCalendarWrapper.style.display = 'none';
        yearCalendarContainer.style.display = 'block';
        document.getElementById('year-label').textContent = `${currentYear}年`;
        renderYearCalendar(currentYear);
    }
}

function renderAccountList() {
    const accountList = document.getElementById("account-list");
    accountList.innerHTML = "";
    Object.entries(accounts).forEach(([id, acc]) => {
        const item = document.createElement("li");
        item.className = `account-item ${acc.visible ? 'active' : ''}`;
        item.style.borderLeftColor = acc.color;
        item.innerHTML = `
            <label>
                <input type="checkbox" class="account-checkbox" data-id="${id}" ${acc.visible ? 'checked' : ''}>
                <span>${acc.name}</span>
            </label>
            <div class="account-item-menu">
                 <button class="icon-btn account-menu-btn" data-account-id="${id}" title="アカウントメニュー">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>
                </button>
                <ul class="account-dropdown" id="account-menu-${id}" style="display:none;">
                    <li class="account-logout-btn" data-account-id="${id}" data-account-name="${acc.name}">ログアウト</li>
                </ul>
            </div>
        `;
        item.querySelector('.account-checkbox').addEventListener('change', (e) => {
            accounts[id].visible = e.target.checked;
            rerenderViews();
        });
        accountList.appendChild(item);
    });
}

function renderCalendar(year, month) {
    const grid = document.getElementById('calendar-grid');
    grid.innerHTML = '';
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].forEach(day => {
        const dayHeader = document.createElement('div');
        dayHeader.className = 'day-header';
        dayHeader.textContent = day;
        grid.appendChild(dayHeader);
    });
    
    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();
    const numDays = firstDay + lastDate;
    const numRows = Math.ceil(numDays / 7);

    grid.style.gridTemplateRows = `auto repeat(${numRows}, minmax(12vh, auto))`;

    for(let i = 0; i < numRows * 7; i++) {
        const cell = document.createElement('div');
        const row = Math.floor(i / 7) + 2;
        const col = (i % 7) + 1;
        cell.style.gridArea = `${row} / ${col}`;
        const day = i - firstDay + 1;
        
        if (day > 0 && day <= lastDate) {
            const date = new Date(year, month, day);
            cell.className = 'date-cell';
            if (date.getTime() === today.getTime()) {
                cell.classList.add('today');
            }
            cell.dataset.dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            cell.innerHTML = `<div class="date-number">${day}</div>`;
        } else {
            cell.className = 'date-cell other-month';
        }
        grid.appendChild(cell);
    }
    
    document.getElementById("month-year").textContent = `${year}年 ${month + 1}月`;
    renderAllEvents(year, month, numRows);
}

function renderAllEvents(year, month, numRows) {
    const grid = document.getElementById('calendar-grid');
    grid.querySelectorAll('.event, .event-span').forEach(el => el.remove());

    const allEvents = [];
    Object.entries(accounts).forEach(([accountId, acc]) => {
        if (!acc.visible) return;
        acc.events.forEach(event => {
            allEvents.push({ ...event, accountId, color: acc.color });
        });
    });

    const firstDateInView = new Date(year, month, 1);
    firstDateInView.setDate(1 - firstDateInView.getDay());

    const lastDateInView = new Date(firstDateInView);
    lastDateInView.setDate(lastDateInView.getDate() + (numRows * 7) - 1);

    const eventsInView = allEvents.filter(event => {
        const start = new Date(event.startDate + "T00:00:00");
        const end = new Date(event.endDate + "T00:00:00");
        return start <= lastDateInView && end >= firstDateInView;
    });

    eventsInView.sort((a,b) => {
        const durationA = new Date(a.endDate) - new Date(a.startDate);
        const durationB = new Date(b.endDate) - new Date(b.startDate);
        if (durationA !== durationB) return durationB - durationA;
        return new Date(a.startDate) - new Date(b.startDate);
    });

    const dailySlotUsage = {};

    const findNextAvailableSlot = (dateKey, duration) => {
        let slot = 0;
        while (true) {
            let isAvailable = true;
            for (let i = 0; i < duration; i++) {
                const checkDate = new Date(dateKey + "T00:00:00");
                checkDate.setDate(checkDate.getDate() + i);
                const checkDateKey = checkDate.toISOString().split('T')[0];
                if (dailySlotUsage[checkDateKey] && dailySlotUsage[checkDateKey][slot]) {
                    isAvailable = false;
                    break;
                }
            }
            if (isAvailable) return slot;
            slot++;
        }
    };

    const reserveSlot = (dateKey, duration, slot) => {
        for (let i = 0; i < duration; i++) {
            const reserveDate = new Date(dateKey + "T00:00:00");
            reserveDate.setDate(reserveDate.getDate() + i);
            const reserveDateKey = reserveDate.toISOString().split('T')[0];
            if (!dailySlotUsage[reserveDateKey]) dailySlotUsage[reserveDateKey] = [];
            dailySlotUsage[reserveDateKey][slot] = true;
        }
    };

    eventsInView.forEach(event => {
        const eventStart = new Date(event.startDate + "T00:00:00");
        const eventEnd = new Date(event.endDate + "T00:00:00");

        let currentRenderDate = new Date(eventStart < firstDateInView ? firstDateInView : eventStart);
        while (currentRenderDate <= eventEnd && currentRenderDate <= lastDateInView) {
            const weekDay = currentRenderDate.getDay();
            const remainingDays = (eventEnd - currentRenderDate) / (1000 * 60 * 60 * 24) + 1;
            const span = Math.min(7 - weekDay, remainingDays);

            const duration = (eventEnd - eventStart) / (1000 * 60 * 60 * 24) + 1;
            const level = findNextAvailableSlot(event.startDate, duration);
            reserveSlot(event.startDate, duration, level);
            
            const diffDays = Math.floor((currentRenderDate - firstDateInView) / (1000 * 60 * 60 * 24));
            const weekIndex = Math.floor(diffDays / 7);

            if (weekIndex >= 0 && weekIndex < numRows) {
                const eventDiv = document.createElement('div');
                eventDiv.className = event.startDate === event.endDate ? 'event' : 'event-span';
                eventDiv.textContent = event.title;
                eventDiv.dataset.eventId = event.id;
                
                eventDiv.style.setProperty('--row-start', weekIndex + 2);
                eventDiv.style.setProperty('--col-start', weekDay + 1);
                eventDiv.style.setProperty('--col-span', span);
                eventDiv.style.setProperty('--level', level);
                eventDiv.style.setProperty('--color', event.color);
                
                grid.appendChild(eventDiv);
            }
            
            currentRenderDate.setDate(currentRenderDate.getDate() + span);
        }
    });
}

function renderYearCalendar(year) {
    const yearCalendar = document.getElementById("year-calendar");
    if (!yearCalendar) return;
    let html = '<div class="year-grid">';
    const weekDays = ["日", "月", "火", "水", "木", "金", "土"];

    const allEventDates = new Set();
    Object.values(accounts).forEach(acc => {
        if (!acc.visible) return;
        acc.events.forEach(event => {
            let current = new Date(event.startDate + 'T00:00');
            const end = new Date(event.endDate + 'T00:00');
            while(current <= end) {
                allEventDates.add(current.toISOString().split('T')[0]);
                current.setDate(current.getDate() + 1);
            }
        });
    });

    for (let m = 0; m < 12; m++) {
        html += `<div class="year-month-block" data-month="${m}">
                   <div class="year-month-title">${m + 1}月</div>
                   <table class="year-month-table">
                     <thead><tr>${weekDays.map(d => `<th>${d}</th>`).join('')}</tr></thead><tbody>`;
        const firstDay = new Date(year, m, 1).getDay();
        const lastDate = new Date(year, m + 1, 0).getDate();
        let date = 1;
        for (let i = 0; i < 6; i++) {
            html += "<tr>";
            for (let j = 0; j < 7; j++) {
                if ((i === 0 && j < firstDay) || date > lastDate) {
                    html += "<td></td>";
                } else {
                    const dateKey = `${year}-${String(m + 1).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
                    html += `<td class="${allEventDates.has(dateKey) ? 'has-event' : ''}" data-date-key="${dateKey}">${date++}</td>`;
                }
            }
            html += "</tr>";
            if (date > lastDate) break;
        }
        html += "</tbody></table></div>";
    }
    html += "</div>";
    yearCalendar.innerHTML = html;
}

// --- Main Logic & Event Handlers ---
function moveMonth(step) {
    currentMonth += step;
    if (currentMonth < 0) { currentMonth = 11; currentYear--; }
    else if (currentMonth > 11) { currentMonth = 0; currentYear++; }
    rerenderViews();
}

function moveYear(step) {
    currentYear += step;
    rerenderViews();
}

export function findEventById(eventId) {
    for (const acc of Object.values(accounts)) {
        const found = acc.events.find(e => e.id === eventId);
        if (found) return found;
    }
    return null;
}

export function findAccountByEventId(eventId) {
    for (const [accId, acc] of Object.entries(accounts)) {
        if (acc.events.some(e => e.id === eventId)) return accId;
    }
    return null;
}

function saveEvent(eventData, originalEventId = null) {
    const popup = document.querySelector('.popup-overlay');
    const selectedAccountNodes = popup.querySelectorAll('#schedule-form .account-choice-checkbox:checked');
    if (selectedAccountNodes.length === 0) {
        showTemporaryMessage("登録先のカレンダーを1つ以上選択してください。");
        return;
    }

    if (!eventData.allDay && eventData.startTime) {
        for (const accId of Array.from(selectedAccountNodes).map(n => n.value)) {
            for (const existingEvent of accounts[accId].events) {
                if (existingEvent.id === originalEventId || existingEvent.allDay || !existingEvent.startTime) continue;
                
                const newStart = new Date(`${eventData.startDate}T${eventData.startTime}`);
                const newEnd = new Date(`${eventData.endDate}T${eventData.endTime || eventData.startTime}`);
                const oldStart = new Date(`${existingEvent.startDate}T${existingEvent.startTime}`);
                const oldEnd = new Date(`${existingEvent.endDate}T${existingEvent.endTime || existingEvent.startTime}`);

                if (newStart < oldEnd && newEnd > oldStart) {
                    showDoubleBookingWarningPopup(existingEvent, eventData, () => {
                        proceedWithSave(eventData, originalEventId);
                    });
                    return;
                }
            }
        }
    }
    
    proceedWithSave(eventData, originalEventId);
}

function proceedWithSave(eventData, originalEventId = null) {
    const popup = document.querySelector('.popup-overlay');
    const selectedAccountIds = Array.from(popup.querySelectorAll('#schedule-form .account-choice-checkbox:checked')).map(node => node.value);
    
    if (originalEventId) {
        deleteEvent(originalEventId, false, false); // Do not rerender yet
    }

    const newId = originalEventId || `evt${Date.now()}`;
    const finalEventData = { ...eventData, id: newId };
    
    selectedAccountIds.forEach(accountId => {
        if (accounts[accountId] && !accounts[accountId].events.some(e => e.id === newId)) {
            accounts[accountId].events.push(JSON.parse(JSON.stringify(finalEventData)));
        }
    });

    rerenderViews();
    closePopup(popup);
}


function deleteEvent(eventId, confirm = true, doRerender = true) {
    const eventToDelete = findEventById(eventId);
    if (!eventToDelete) return;

    if (confirm) {
        showEventDeleteConfirmPopup(eventToDelete);
        return;
    }

    const accountId = findAccountByEventId(eventId);
    if (accountId && accounts[accountId]) {
        accounts[accountId].events = accounts[accountId].events.filter(ev => ev.id !== eventId);
    }
    
    if(doRerender) {
        rerenderViews();
    }
    
    document.querySelectorAll('.popup-overlay').forEach(popup => closePopup(popup));
}

function handleAddAccount() {
    try {
        if (!window.google || !window.google.accounts) {
             throw new Error("Google API client not loaded yet.");
        }
        tokenClient = google.accounts.oauth2.initTokenClient({
            client_id: GOOGLE_CLIENT_ID,
            scope: GOOGLE_API_SCOPES,
            callback: (tokenResponse) => {
                if (tokenResponse && tokenResponse.access_token) {
                    const newId = `acc_g_${Date.now()}`;
                    const newName = `Google Account ${Object.keys(accounts).length - 1}`;
                    accounts[newId] = { 
                        name: newName, 
                        color: `#${Math.floor(Math.random()*16777215).toString(16).padStart(6, '0')}`, 
                        visible: true, events: [], token: tokenResponse.access_token
                    };
                    rerenderViews();
                    showTemporaryMessage(`「${newName}」を連携しました。`);
                }
            },
        });
        tokenClient.requestAccessToken();
    } catch (error) {
        console.error(error);
        showTemporaryMessage("Google認証の準備ができていません。少し待ってから再度お試しください。");
    }
}

// --- Chat Assistant ---
function addUserMessage(html) {
    const chatWindow = document.getElementById("chat-window");
    const msg = document.createElement("div");
    msg.className = "chat-message user";
    msg.innerHTML = `<div class="chat-avatar">👤</div><div class="chat-bubble">${html}</div>`;
    chatWindow.appendChild(msg);
    chatWindow.scrollTop = chatWindow.scrollHeight;
}

function addBotMessage(html) {
    const chatWindow = document.getElementById("chat-window");
    const msg = document.createElement("div");
    msg.className = "chat-message bot";
    msg.innerHTML = `<div class="chat-avatar">🤖</div><div class="chat-bubble">${html}</div>`;
    chatWindow.appendChild(msg);
    chatWindow.scrollTop = chatWindow.scrollHeight;
    return msg;
}

function handleSendChat() {
    const chatInput = document.getElementById("chat-input");
    const text = chatInput.value.trim();
    if (!text && !attachedFile) return;

    let messageHtml = '';
    const currentFile = attachedFile; // attachedFileがクリアされる前にファイルへの参照を保持

    if (currentFile) {
        const reader = new FileReader();
        reader.onload = (e) => {
            messageHtml += `<img src="${e.target.result}" alt="添付画像" class="sent-image">`;
            if (text) messageHtml += `<p>${text}</p>`;
            addUserMessage(messageHtml);
            handleBotResponse(text, currentFile); // ファイルオブジェクトを渡す
        };
        reader.readAsDataURL(currentFile);
    } else {
        messageHtml = `<p>${text}</p>`;
        addUserMessage(messageHtml);
        handleBotResponse(text, null); // 画像がない場合はnullを渡す
    }
    
    chatInput.value = "";
    attachedFile = null; // グローバル変数をリセット
    document.getElementById('attachment-preview-container').innerHTML = '';
    document.getElementById('fileUploader').value = '';
}

async function handleBotResponse(text, imageFile) {
    // 画像ファイルが添付されている場合は、OCR処理を呼び出して終了
    if (imageFile) {
        processImageWithOCR(imageFile, addBotMessage);
        return;
    }

    // --- 以下は元のテキストベースの応答処理 ---
    const loadingMsg = addBotMessage(`<p>AIアシスタントが考えています...</p>`);
    const bubbleContent = loadingMsg.querySelector('.chat-bubble');

    const deleteKeywords = ['delete', '削除', '消して', 'キャンセル'];
    const isDeleteRequest = deleteKeywords.some(keyword => text.toLowerCase().includes(keyword));

    if (isDeleteRequest) {
        const query = text.replace(new RegExp(deleteKeywords.join('|'), 'gi'), '').trim();
        const candidates = findEventsByQuery(query);
        loadingMsg.remove();
        if (candidates.length === 0) {
            addBotMessage(`<p>「${query}」に一致する予定が見つかりませんでした。</p>`);
        } else if (candidates.length === 1) {
            showDeleteSingleEventConfirmPopup(candidates[0]);
        } else {
            showDeleteMultipleEventsChoicePopup(candidates, query);
        }
        return;
    }

    try {
        const response = await fetch('http://127.0.0.1:5000/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: text }),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ message: "サーバーから不明なエラーが返されました。" }));
            throw new Error(errorData.message || `サーバーエラー: ${response.status}`);
        }

        const data = await response.json();

        switch (data.type) {
            case 'event_proposal':
                bubbleContent.dataset.proposedEvents = JSON.stringify(data.events);
                renderBotProposal(bubbleContent);
                break;
            case 'text':
                bubbleContent.innerHTML = `<p>${data.message}</p>`;
                break;
            default:
                bubbleContent.innerHTML = `<p>AIから予期しない応答がありました。</p>`;
        }

    } catch (error) {
        console.error('チャットの応答取得中にエラーが発生しました:', error);
        bubbleContent.innerHTML = `<p>申し訳ありません、エラーが発生しました。<br>詳細: ${error.message}</p>`;
    }
}


function findEventsByQuery(query) {
    const allVisibleEvents = [];
    Object.entries(accounts).forEach(([accId, acc]) => {
        if (acc.visible) {
            acc.events.forEach(event => {
                if (event.title.toLowerCase().includes(query.toLowerCase())) {
                    allVisibleEvents.push(event);
                }
            });
        }
    });
    return allVisibleEvents;
}

function renderBotProposal(bubbleContent) {
    let proposedEvents = JSON.parse(bubbleContent.dataset.proposedEvents);
    if (proposedEvents.length === 0) {
        bubbleContent.innerHTML = `<p>登録する予定が見つかりませんでした。</p>`;
        return;
    }
    const proposedEventsHtml = proposedEvents.map((event, index) => {
        const start = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date + 'T00:00:00');
        
        const dateStr = start.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric' });
        
        let timeStr = '終日';
        if (event.start.dateTime) {
            const startTime = start.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
            const endTime = event.end.dateTime ? new Date(event.end.dateTime).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) : '';
            timeStr = `${startTime}${endTime ? ` - ${endTime}` : ''}`;
        }
        
        return `
        <li class="bot-event-item" data-index="${index}">
            <div class="bot-event-details">
                <span>${dateStr} ${timeStr}</span>
                <strong>${event.summary}</strong>
            </div>
        </li>`;
    }).join('');
    bubbleContent.innerHTML = `
        <p>以下の予定が見つかりました。内容を確認して登録できます。</p>
        <ul class="bot-event-proposal">${proposedEventsHtml}</ul>
        <div class="bot-actions">
            <button class="bot-action-btn" id="edit-proposal-btn" disabled>変更</button>
            <button class="bot-action-btn" id="confirm-all-btn">すべて登録</button>
        </div>`;
}

async function registerProposedEvents(events, bubbleElement) {
    bubbleElement.innerHTML = `<p>${events.length}件の予定をGoogleカレンダーに登録中です...</p>`;

    const registrationPromises = events.map(event => {
        return fetch(CALENDAR_SERVICE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(event)
        }).then(async response => {
            if (!response.ok) {
                const err = await response.json();
                return Promise.reject({ summary: event.summary, error: err });
            }
            return response.json();
        });
    });

    try {
        const results = await Promise.allSettled(registrationPromises);
        
        const successResults = [];
        const errorResults = [];

        results.forEach(result => {
            if (result.status === 'fulfilled') {
                successResults.push(result.value);
            } else {
                errorResults.push(result.reason);
            }
        });

        if (successResults.length > 0) {
            const targetAccountId = Object.keys(accounts).find(id => id.startsWith('acc_g_'));
            if (!targetAccountId) {
                 console.warn("Googleアカウントが見つからないため、フロントのカレンダー表示は更新されません。");
            } else {
                successResults.forEach(result => {
                    const createdEvent = result.event;
                    const newEventForFrontend = {
                        id: createdEvent.id,
                        title: createdEvent.summary,
                        startDate: createdEvent.start.date || createdEvent.start.dateTime.split('T')[0],
                        endDate: createdEvent.end.date ? new Date(new Date(createdEvent.end.date).getTime() - 86400000).toISOString().split('T')[0] : createdEvent.end.dateTime.split('T')[0],
                        startTime: createdEvent.start.dateTime ? createdEvent.start.dateTime.split('T')[1].substring(0, 5) : '',
                        endTime: createdEvent.end.dateTime ? createdEvent.end.dateTime.split('T')[1].substring(0, 5) : '',
                        allDay: !!createdEvent.start.date,
                        description: createdEvent.description || ''
                    };
                    accounts[targetAccountId].events.push(newEventForFrontend);
                });
                rerenderViews();
            }
        }
        
        let finalMessage = '';
        if (successResults.length > 0) {
            finalMessage += `<p>✅ ${successResults.length}件の予定をGoogleカレンダーに登録しました！</p>`;
        }
        if (errorResults.length > 0) {
            finalMessage += `<p>❌ ${errorResults.length}件の予定の登録に失敗しました。</p><ul>`;
            errorResults.forEach(err => {
                finalMessage += `<li><strong>${err.summary}</strong>: ${err.error.message || '不明なエラー'}</li>`;
            });
            finalMessage += `</ul>`;
        }
        bubbleElement.innerHTML = finalMessage;

    } catch (error) {
        console.error('予期せぬ登録エラー:', error);
        bubbleElement.innerHTML = `<p>予期せぬエラーで登録に失敗しました。</p>`;
    }
}

function updateChatAccountSelector() {
    const selectedAccountsDisplay = document.getElementById('selected-accounts-display');
    const accountDropdownMenu = document.getElementById('account-dropdown-menu');
    selectedAccountsDisplay.innerHTML = '';
    selectedChatAccounts.forEach(accId => {
        if (accounts[accId]) {
            const tag = document.createElement('div');
            tag.className = 'selected-account-tag';
            tag.innerHTML = `<span class="dot" style="background-color: ${accounts[accId].color};"></span> ${accounts[accId].name}`;
            selectedAccountsDisplay.appendChild(tag);
        }
    });
    if (selectedAccountsDisplay.innerHTML === '') {
        selectedAccountsDisplay.innerHTML = '<span style="color: var(--text-secondary); font-size: 0.9em;">カレンダーを選択...</span>';
    }
    accountDropdownMenu.innerHTML = '';
    Object.entries(accounts).forEach(([id, acc]) => {
        const label = document.createElement('label');
        const isChecked = selectedChatAccounts.includes(id);
        label.innerHTML = `<input type="checkbox" value="${id}" ${isChecked ? 'checked' : ''}> <span class="dot" style="background-color: ${acc.color};"></span> <span>${acc.name}</span>`;
        label.querySelector('input').addEventListener('change', (e) => {
            if (e.target.checked) {
                if (!selectedChatAccounts.includes(id)) selectedChatAccounts.push(id);
            } else {
                selectedChatAccounts = selectedChatAccounts.filter(accId => accId !== id);
            }
            updateChatAccountSelector();
        });
        accountDropdownMenu.appendChild(label);
    });
}

// --- Main DOMContentLoaded ---
document.addEventListener("DOMContentLoaded", () => {
    
    function closeAllDropdowns() {
        document.getElementById('sidebarMenuDropdown').style.display = 'none';
        document.querySelectorAll('.account-dropdown').forEach(menu => menu.style.display = 'none');
        document.getElementById('account-dropdown-menu').style.display = 'none';
    }

    document.body.addEventListener('click', (e) => {
        const target = e.target;
        const currentPopup = target.closest('.popup-overlay');
        
        if (!target.closest('.sidebar-header, .account-item-menu, .chat-account-selector')) {
            closeAllDropdowns();
        }

        if ((currentPopup && target === currentPopup) || target.matches('#schedule-cancel-btn, #event-detail-close-btn, #confirm-delete-cancel-btn, #account-edit-cancel-btn, #account-delete-cancel-btn, #double-booking-cancel-btn, #multi-edit-cancel-btn')) {
            closePopup(currentPopup);
        }

        if (target.closest('#sidebarMenuBtn')) { e.stopPropagation(); closeAllDropdowns(); document.getElementById('sidebarMenuDropdown').style.display = 'block'; }
        if (target.closest('#sidebarColorModeBtn')) { document.body.classList.toggle('light-mode'); closeAllDropdowns(); }
        if (target.closest('#sidebarAccountEditBtn')) { showAccountEditPopup(); closeAllDropdowns(); }
        if (target.closest('#sidebarLogoutBtn')) { showTemporaryMessage('ログアウトしました。'); /* window.location.href = "sign_in.html"; */ }
        if (target.closest('#addAccountBtn')) { e.preventDefault(); handleAddAccount(); }

        const accountMenuBtn = target.closest('.account-menu-btn');
        if (accountMenuBtn) {
            e.stopPropagation();
            const accountId = accountMenuBtn.dataset.accountId;
            const dropdown = document.getElementById(`account-menu-${accountId}`);
            const isVisible = dropdown.style.display === 'block';
            closeAllDropdowns();
            if (!isVisible) dropdown.style.display = 'block';
        }
        const accountLogoutBtn = target.closest('.account-logout-btn');
        if (accountLogoutBtn) {
            e.stopPropagation();
            const { accountId, accountName } = accountLogoutBtn.dataset;
            showTemporaryMessage(`「${accountName}」からログアウトしました。`);
            delete accounts[accountId];
            rerenderViews();
            closeAllDropdowns();
        }
        
        if (target.closest('.date-cell') && !target.closest('.event, .event-span, .other-month')) {
            openSchedulePopup(target.closest('.date-cell').dataset.dateKey);
        }
        if (target.closest('.event, .event-span')) {
            const eventId = target.closest('[data-event-id]').dataset.eventId;
            showEventDetailPopup(findEventById(eventId), findAccountByEventId(eventId));
        }
        if (target.closest('#year-calendar td[data-date-key]')) {
            const dateKey = target.closest('td[data-date-key]').dataset.dateKey;
            const [year, month] = dateKey.split('-').map(Number);
            currentYear = year;
            currentMonth = month - 1;
            document.getElementById('calendarViewMode').value = 'month';
            rerenderViews();
        }

        if(target.id === 'schedule-delete-btn') deleteEvent(currentPopup.dataset.eventId, true);
        if(target.id === 'event-detail-delete-btn') {
            closePopup(currentPopup);
            deleteEvent(currentPopup.dataset.eventId, true);
        }
        if(target.id === 'confirm-delete-run-btn') {
            deleteEvent(currentPopup.dataset.eventId, false);
            addBotMessage('<p>1件の予定を削除しました。</p>');
        }
        if(target.id === 'confirm-delete-selected-btn') {
            const idsToDelete = Array.from(currentPopup.querySelectorAll('input[name="delete-choice"]:checked')).map(cb => cb.value);
            if (idsToDelete.length > 0) {
                idsToDelete.forEach(id => deleteEvent(id, false, false));
                rerenderViews(); // Rerender once after all deletions
                addBotMessage(`<p>${idsToDelete.length}件の予定を削除しました。</p>`);
            }
            closePopup(currentPopup);
        }
        if(target.id === 'schedule-all-day') {
             target.closest('.popup-dialog').querySelector('.popup-time-group').classList.toggle('all-day-active', target.checked);
             target.closest('.popup-dialog').querySelectorAll('.time-inputs input').forEach(i => i.disabled = target.checked);
        }
        if(target.id === 'event-detail-edit-btn') {
            closePopup(currentPopup);
            openSchedulePopup(null, findEventById(currentPopup.dataset.eventId));
        }
        if(target.id === 'account-delete-request-btn') showAccountDeleteConfirmPopup();
        if(target.id === 'account-delete-confirm-btn') { showTemporaryMessage("アカウントは正常に削除されました。"); closePopup(currentPopup); }
        if(target.id === 'multi-edit-save-btn') {
            const updatedEvents = Array.from(currentPopup.querySelectorAll('.multi-edit-event-item:not(.is-deleted)')).map(item => ({
                title: item.querySelector('.proposed-title').value,
                dateKey: item.querySelector('.proposed-date').value,
                time: item.querySelector('.proposed-time').value,
                endTime: item.querySelector('.proposed-end-time').value,
            }));
            if(tempBotBubble) {
                tempBotBubble.dataset.proposedEvents = JSON.stringify(updatedEvents);
                renderBotProposal(tempBotBubble);
            }
            closePopup(currentPopup);
        }
        if(target.closest('.delete-multi-edit-event-btn')) {
             target.closest('.multi-edit-event-item').classList.toggle('is-deleted');
        }
        
        if (target.closest('#sendBtn')) handleSendChat();
        if (target.closest('#attachFileBtn')) document.getElementById('fileUploader').click();
        if (target.closest('#collapseBtn')) document.body.classList.remove('chat-open');
        if (target.closest('#chatExpandBtn')) document.body.classList.add('chat-open');
        if (target.closest('.chat-account-selector')) { e.stopPropagation(); closeAllDropdowns(); document.getElementById('account-dropdown-menu').style.display = 'block'; }
        
        const bubble = target.closest('.chat-bubble');
        if (bubble?.dataset.proposedEvents) {
            if(target.id === 'edit-proposal-btn') {
                tempBotBubble = bubble;
                // 機能は無効化されているため実装は省略
                // showMultiEventEditPopup(JSON.parse(bubble.dataset.proposedEvents));
            }
            if(target.id === 'confirm-all-btn') {
                registerProposedEvents(JSON.parse(bubble.dataset.proposedEvents), bubble);
            }
        }
    });

    document.body.addEventListener('submit', (e) => {
        e.preventDefault();
        const form = e.target;
        if(form.id === 'schedule-form') {
            const eventData = {
                title: form.querySelector("#schedule-title").value,
                startDate: form.querySelector("#schedule-start-date").value,
                endDate: form.querySelector("#schedule-end-date").value,
                startTime: form.querySelector("#schedule-start-time").value,
                endTime: form.querySelector("#schedule-end-time").value,
                allDay: form.querySelector("#schedule-all-day").checked,
                description: form.querySelector("#schedule-description").value,
            };
            saveEvent(eventData, form.closest('.popup-overlay').dataset.eventId);
        }
        if(form.id === 'account-edit-form') {
            showTemporaryMessage("アカウント情報を更新しました。");
            closePopup(form.closest('.popup-overlay'));
        }
    });

    window.addEventListener('mousemove', e => {
        document.documentElement.style.setProperty('--mouse-x', `${e.clientX}px`);
        document.documentElement.style.setProperty('--mouse-y', `${e.clientY}px`);
    });
    document.getElementById("prevBtn")?.addEventListener("click", () => moveMonth(-1));
    document.getElementById("nextBtn")?.addEventListener("click", () => moveMonth(1));
    document.getElementById("prevYearBtn")?.addEventListener("click", () => moveYear(-1));
    document.getElementById("nextYearBtn")?.addEventListener("click", () => moveYear(1));
    document.getElementById("calendarViewMode")?.addEventListener("change", rerenderViews);
    document.getElementById('chat-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') handleSendChat(); });
    document.getElementById('fileUploader').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            attachedFile = file;
            const previewUrl = URL.createObjectURL(file);
            document.getElementById('attachment-preview-container').innerHTML = `<img src="${previewUrl}" class="attachment-preview-image" alt="Preview"><button class="remove-attachment-btn">×</button>`;
        }
    });
    
    rerenderViews();
    document.body.classList.add('chat-open');
});