# calendar_service.py (トークン自動更新機能付き)

import json
import os.path
from flask import Flask, request, jsonify
from flask_cors import CORS

# --- Google API関連のインポート ---
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from google.auth.exceptions import RefreshError

# --- Google Calendar API 設定 ---
SCOPES = ['https://www.googleapis.com/auth/calendar']

app = Flask(__name__)
CORS(app)

# グローバル変数としてサービスオブジェクトを保持
calendar_service = None

def initialize_calendar_service():
    """
    Google Calendar APIのサービスオブジェクトを初期化・取得する。
    トークンが期限切れの場合は自動的にリフレッシュする。
    """
    global calendar_service
    creds = None

    # 1. token.jsonから認証情報を読み込む
    if os.path.exists('token.json'):
        creds = Credentials.from_authorized_user_file('token.json', SCOPES)
    
    # 2. 認証情報が存在しない、または無効な場合の処理
    if not creds or not creds.valid:
        # 3. リフレッシュトークンが存在し、トークンが期限切れの場合
        if creds and creds.expired and creds.refresh_token:
            try:
                print("認証トークンが期限切れのため、リフレッシュしています...")
                # トークンをリフレッシュ
                creds.refresh(Request())
                print("トークンをリフレッシュしました。")
            except RefreshError as e:
                print(f"トークンのリフレッシュに失敗しました: {e}")
                print("ユーザーがアプリの連携を解除した可能性があります。")
                print("手動で 'token.json' を削除し、'quickstart.py' を再実行して認証をやり直してください。")
                return False # サービスを初期化せずに終了
            except Exception as e:
                print(f"予期せぬエラーでトークンのリフレッシュに失敗しました: {e}")
                return False
            else:
                # 4. 【重要】リフレッシュ成功後、新しい認証情報をtoken.jsonに保存
                with open('token.json', 'w') as token:
                    token.write(creds.to_json())
                print("'token.json' を新しい認証情報で更新しました。")
        else:
            # リフレッシュもできない場合（token.jsonがない、リフレッシュトークンがない等）
            print("'token.json' が見つからないか、無効です。")
            print("'quickstart.py' などを実行して、最初に認証を完了させてください。")
            return False
            
    try:
        # 5. 有効な認証情報でAPIサービスを構築
        calendar_service = build('calendar', 'v3', credentials=creds)
        print("Google Calendarサービスが正常に初期化されました。")
        return True
    except HttpError as error:
        print(f'サービスオブジェクトのビルド中にエラーが発生しました: {error}')
        return False

@app.route('/register_event', methods=['POST'])
def register_event():
    """イベント情報をJSONで受け取り、Google Calendarに登録するAPIエンドポイント"""
    if not calendar_service:
        return jsonify({"error": "Google Calendarサービスが利用できません。サーバーログを確認してください。"}), 503

    event_body = request.get_json()
    if not event_body:
        return jsonify({"error": "リクエストボディにJSONデータが含まれていません。"}), 400

    try:
        print(f"登録リクエスト受信: {json.dumps(event_body, indent=2, ensure_ascii=False)}")
        
        created_event = calendar_service.events().insert(
            calendarId='primary', 
            body=event_body
        ).execute()

        print("カレンダーへの登録に成功しました。")
        return jsonify({
            "status": "success",
            "message": "カレンダーに正常に登録されました。",
            "event": created_event
        }), 201

    except HttpError as error:
        # Google APIからのエラーをハンドリング
        # (注: ライブラリが自動リフレッシュを試みた後に失敗した場合、ここに来ることがあります)
        error_details = json.loads(error.content.decode())
        message = error_details.get('error', {}).get('message', '不明なAPIエラー')
        error_code = error_details.get('error', {}).get('code')
        
        # 401エラーは認証情報の問題
        if error_code == 401:
            message = "認証に失敗しました。トークンが無効になっている可能性があります。"
            print("認証エラー(401)が発生。'token.json' を削除して再認証することをお勧めします。")
        
        error_message = f"カレンダーへの登録に失敗しました: {message}"
        print(error_message)
        return jsonify({
            "status": "error",
            "message": error_message
        }), 400
    except Exception as e:
        print(f"予期せぬエラーが発生しました: {e}")
        return jsonify({
            "status": "error",
            "message": "サーバー内部でエラーが発生しました。"
        }), 500

if __name__ == '__main__':
    if initialize_calendar_service():
        app.run(port=5001, debug=True)
    else:
        print("サーバーを起動できませんでした。認証情報を確認してください。")