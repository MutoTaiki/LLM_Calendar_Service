# app.py (対策強化版: プロンプト強化 ＋ 常時タイトル再生成)

import json
from datetime import datetime
import pytz
from llama_cpp import Llama
from flask import Flask, request, jsonify
from flask_cors import CORS
import threading
import os

# --- ユーザー設定項目 ---
MODEL_PATH = r"C:\Users\tmuto\Desktop\program\models\japanese-stablelm-instruct-beta-7b.Q8_0.gguf" 
N_GPU_LAYERS = 0

# --- [変更点] 連携するカレンダーサービスAPIのURL ---
# Dockerコンテナ間で通信するため、localhostではなくサービス名 "gcal-api" を指定
# ポートはコンテナが公開しているポート (5001)
CALENDAR_API_URL = "http://gcal-api:5001/register_event"

# --- [対策1] プロンプトの大幅な強化 ---
PROMPT_TEMPLATE = """
あなたは、自然言語をGoogle Calendar APIのJSON形式に変換する、極めて優秀で厳格なAIアシスタントです。
あなたの唯一の任務は、与えられたテキストからスケジュール情報を抽出し、一貫性と正確性を保ちながら、有効なJSONオブジェクトを生成することです。

# 最重要原則
- **常にJSONを出力**: いかなる場合でも、有効なJSONオブジェクトのみを出力してください。説明、謝罪、前置き、後書き、マークダウン記法(```json)は絶対に含めてはいけません。
- **必須キーの網羅**: `summary`, `start`, `end` は必須項目です。情報が不足している場合でも、文脈から最大限推測して必ずこれらのキーを含むJSONを生成してください。

# JSON構造とルール
- `summary` (string):
  - **最重要**: イベントの核心を表す簡潔な**名詞句**のタイトル（5～15文字）。
  - **厳禁**: **絶対に入力テキストをそのままコピーしてはいけない。** 例えば「明日の15時から会議」という入力からは「会議」や「定例会議」のように、目的となる単語だけを抽出すること。
  - `description`に詳細を記述するため、`summary`は体言止めで簡潔にすること。
- `start` / `end` (object):
  - **日時指定あり**: `{{"dateTime": "YYYY-MM-DDTHH:MM:SS+09:00", "timeZone": "Asia/Tokyo"}}` 形式。
  - **終日イベント**: `{{"date": "YYYY-MM-DD", "timeZone": "Asia/Tokyo"}}` 形式。`end.date`は`start.date`の**翌日**を指定する（Google Calendarの仕様）。
  - **終了時刻不明**: 開始時刻の1時間後を終了時刻とする。
  - **時間指定なし**: 終日イベントとみなす。
- `description` (string, optional): `summary`で含めきれなかった補足情報。**入力テキストをここに要約して含めること。**
- `location` (string, optional): 場所。

# 実践例
入力テキスト: 明日の15時から17時まで顧客と会議
基準日時: 2024-10-26T10:00:00+09:00
生成されるJSON:
{{
  "summary": "顧客との会議",
  "description": "明日の15時から17時まで顧客と会議。",
  "start": {{
    "dateTime": "2024-10-27T15:00:00+09:00",
    "timeZone": "Asia/Tokyo"
  }},
  "end": {{
    "dateTime": "2024-10-27T17:00:00+09:00",
    "timeZone": "Asia/Tokyo"
  }}
}}
---
# 実行
基準日時: {current_time}
入力テキスト: {user_input}
生成されるJSON:
"""

# --- タイトル再生成用の、より具体的で簡単なプロンプト ---
SUMMARY_PROMPT_TEMPLATE = """
# 指示
以下の「テキスト」から、カレンダーの予定にふさわしい5～15文字の簡潔なタイトルを抽出してください。

# ルール
- 必ず「タイトル」のみを出力し、説明や他の文章は絶対に含めないでください。
- 日時や場所などの補足情報は含めず、**イベントの目的**を表す言葉だけを抜き出してください。
- 「会議」「打ち合わせ」のような単語の場合は、そのまま出力してください。

# 例
テキスト: 明日の15時から山田さんとクライアントA社で打ち合わせ
タイトル: 山田さんと打ち合わせ

テキスト: 来週月曜は終日、大阪出張です
タイトル: 大阪出張

テキスト: 歯医者の予約
タイトル: 歯医者

# 本番
テキスト: {text_to_summarize}
タイトル:
"""

# --- LLM関連の関数 ---
def initialize_llm(model_path: str, n_gpu_layers: int):
    print("LLMモデルを初期化しています...")
    try:
        llm = Llama(model_path=model_path, n_ctx=4096, n_gpu_layers=n_gpu_layers, verbose=False)
        print("モデルの初期化が完了しました。")
        return llm
    except Exception as e:
        print(f"モデルのロードに失敗しました: {e}")
        return None

def generate_text_from_llm(llm: Llama, prompt: str, max_tokens=1024, stop=None) -> str:
    if not llm: return ""
    if stop is None: stop = ["\n\n", "入力テキスト:", "##", "テキスト:"]
    
    output = llm(prompt, max_tokens=max_tokens, temperature=0.1, stop=stop, echo=False)
    return output["choices"][0]["text"].strip()

def create_calendar_json_from_natural_language(llm: Llama, user_input: str) -> str:
    jst = pytz.timezone('Asia/Tokyo')
    current_time = datetime.now(jst).isoformat()
    prompt = PROMPT_TEMPLATE.format(current_time=current_time, user_input=user_input)
    
    generated_text = generate_text_from_llm(llm, prompt)
    
    json_start_index = generated_text.find('{')
    if json_start_index != -1:
        json_end_index = generated_text.rfind('}')
        if json_end_index != -1:
            return generated_text[json_start_index : json_end_index + 1]
    return ""

# --- グローバル変数 ---
llm_instance = None

# --- Flaskアプリケーションのセットアップ ---
app = Flask(__name__)
CORS(app)

@app.route('/check_health', methods=['GET'])
def check_health():
    global llm_instance
    if llm_instance:
        return jsonify({"status": "ok", "message": "LLMモデルは正常に初期化されています。"}), 200
    else:
        return jsonify({"status": "error", "message": "LLMモデルが初期化されていません。"}), 503

@app.route('/chat', methods=['POST'])
def chat_handler():
    global llm_instance
    if not llm_instance:
        return jsonify({"type": "error", "message": "LLMモデルが初期化されていません。"}), 503

    data = request.get_json()
    if not data or 'message' not in data:
        return jsonify({"type": "error", "message": "message is required"}), 400

    user_message = data['message']
    print(f"\nフロントエンドから受信: {user_message}")
    
    # 1. メインのプロンプトでカレンダーJSONを生成
    generated_json_str = create_calendar_json_from_natural_language(llm_instance, user_message)

    try:
        parsed_json = json.loads(generated_json_str)
        
        required_keys = ['start', 'end'] # summaryは後で生成するので必須チェックから外す
        missing_keys = [key for key in required_keys if key not in parsed_json]
        if missing_keys:
             raise ValueError(f"必須キー ({', '.join(missing_keys)}) が欠けています。")
        
        # --- [対策2] 常時タイトル再生成 ---
        print(f"タイトルを専用プロンプトで再生成します... (LLMの一次提案: {parsed_json.get('summary', 'N/A')})")
        
        # 2. タイトル生成専用プロンプトで、再度LLMを呼び出し
        summary_prompt = SUMMARY_PROMPT_TEMPLATE.format(text_to_summarize=user_message)
        new_summary = generate_text_from_llm(llm_instance, summary_prompt, max_tokens=30, stop=["\n"])
        
        # 3. クォーテーションなどの不要な文字を削除
        new_summary = new_summary.strip().replace('"', '').replace("'", "").replace("「", "").replace("」", "")

        # 4. 新しいタイトルが有効であればJSONにセット。失敗した場合は一次提案かデフォルト値を入れる
        if new_summary:
            print(f"新しいタイトルを生成しました: {new_summary}")
            parsed_json['summary'] = new_summary
        else:
            print("タイトルの生成に失敗しました。一次提案またはデフォルト値を使用します。")
            # 既にsummaryがあればそれを使う、なければ'名称未設定'
            if 'summary' not in parsed_json or not parsed_json['summary']:
                parsed_json['summary'] = '名称未設定の予定'
        
        # 5. 最終的なJSONをフロントエンドに返す
        response_data = {"type": "event_proposal", "events": [parsed_json]}
        print(f"フロントエンドへの応答 (成功): {json.dumps(response_data, ensure_ascii=False, indent=2)}")
        return jsonify(response_data)

    except (json.JSONDecodeError, ValueError) as e:
        print(f"\n[エラー] LLM出力の処理中にエラーが発生しました: {e}")
        print(f"LLMの生出力: \n---\n{generated_json_str}\n---")
        response_data = {"type": "text", "message": f"予定の形式をうまく認識できませんでした。\n\n(デバッグ情報: {e})"}
        return jsonify(response_data)

def run_llm_initialization():
    global llm_instance
    llm_instance = initialize_llm(MODEL_PATH, N_GPU_LAYERS)

if __name__ == '__main__':
    init_thread = threading.Thread(target=run_llm_initialization)
    init_thread.start()
    app.run(port=5000, debug=True, use_reloader=False)