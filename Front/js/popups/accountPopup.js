import { createPopup } from '../popupManager.js';

export function showAccountEditPopup() {
    const currentUser = { username: "User123", email: "user@example.com" };
    const content = `
        <form id="account-edit-form" autocomplete="off">
          <div class="popup-form-group">
            <label for="account-username">ユーザー名</label>
            <input type="text" id="account-username" class="popup-input" value="${currentUser.username}" required>
          </div>
          <div class="popup-form-group">
            <label for="account-email">メールアドレス</label>
            <input type="email" id="account-email" class="popup-input" value="${currentUser.email}" required>
          </div>
          <div class="popup-form-group">
            <label for="account-password">新しいパスワード</label>
            <input type="password" id="account-password" class="popup-input" placeholder="変更する場合のみ入力">
          </div>
          <div class="popup-form-group">
            <label for="account-password-confirm">新しいパスワード（確認用）</label>
            <input type="password" id="account-password-confirm" class="popup-input" placeholder="変更する場合のみ入力">
          </div>
        </form>`;
    const actions = `
        <button type="button" class="popup-btn danger" id="account-delete-request-btn">アカウント削除</button>
        <button type="button" class="popup-btn" id="account-edit-cancel-btn">キャンセル</button>
        <button type="submit" class="popup-btn primary" form="account-edit-form">保存</button>
    `;
    createPopup('アカウント情報の編集', content, actions);
}

export function showAccountDeleteConfirmPopup() {
    const content = `
      <div class="confirm-content">
        <p>本当に「<strong>user@example.com</strong>」のアカウントを削除しますか？</p>
        <p>この操作は取り消せません。アカウント情報が完全に削除されます。</p>
      </div>`;
    const actions = `
        <button type="button" class="popup-btn" id="account-delete-cancel-btn">キャンセル</button>
        <button type="button" class="popup-btn danger" id="account-delete-confirm-btn" style="margin-left:auto; margin-right:0;">削除する</button>
    `;
    createPopup('アカウントの削除', content, actions);
}