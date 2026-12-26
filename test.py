from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import whisper
import os
import json
from groq import Groq
from flask_sqlalchemy import SQLAlchemy 
from datetime import datetime 
from urllib.parse import urlparse, parse_qs 
from os import path  
import yt_dlp  # Library for YouTube processing

# --- Configuration ---
app = Flask(__name__)
CORS(app)

# --- DATABASE CONFIGURATION ---
basedir = path.abspath(path.dirname(__file__))
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///' + path.join(basedir, 'summarized_lectures.db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False 

db = SQLAlchemy(app)

# --- GROQ API CONFIGURATION ---
# Using the API key you provided
API_KEY = os.getenv("GROQ_API_KEY")
client = Groq(api_key=API_KEY)
GROQ_MODEL = "llama-3.1-8b-instant"
#GROQ_MODEL = "llama-3.3-70b-versatile"

# Load Whisper model
try:
    model = whisper.load_model("base.en")
    print("Whisper model loaded successfully.")
except Exception as e:
    print(f"FATAL ERROR: Could not load Whisper model: {e}")

SUMMARY_FOLDER = 'summaries'
if not os.path.exists(SUMMARY_FOLDER):
    os.makedirs(SUMMARY_FOLDER)

# --- DATABASE MODEL ---
class SummarizedFile(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    filename = db.Column(db.String(255), unique=True, nullable=False)
    name = db.Column(db.String(255))
    subject = db.Column(db.String(100))
    date = db.Column(db.String(20)) # Added to match JS 'date'
    youtube_url = db.Column(db.String(500), nullable=True) # Added for YT links
    date_created = db.Column(db.DateTime, default=datetime.utcnow)

# --- YOUTUBE HELPER ---
def get_video_id(url):
    parsed = urlparse(url)
    if parsed.netloc == 'youtu.be': return parsed.path[1:]
    if parsed.netloc in ('www.youtube.com', 'youtube.com'):
        if parsed.path == '/watch': return parse_qs(parsed.query).get('v', [None])[0]
        if 'shorts' in parsed.path: return parsed.path.split('/')[-1]
    return None

# --- ROUTES ---

@app.route('/transcribe', methods=['POST'])
def transcribe():
    if 'audio' not in request.files:
        return jsonify({'error': 'No audio file'}), 400
    
    file = request.files['audio']
    filename = file.filename
    filepath = os.path.join(SUMMARY_FOLDER, filename)
    file.save(filepath)

    try:
        result = model.transcribe(filepath)
        transcription = result["text"].strip()

        chat_completion = client.chat.completions.create(
            messages=[{"role": "system", "content": "Summarize this lecture concisely."},
                      {"role": "user", "content": transcription}],
            model=GROQ_MODEL,
        )
        summary = chat_completion.choices[0].message.content
        
        json_filename = filename.rsplit('.', 1)[0] + '.json'
        with open(os.path.join(SUMMARY_FOLDER, json_filename), 'w') as f:
            json.dump({
                'transcription': transcription, 
                'summary': summary,
                'detailed_notes': 'Detailed notes pending. Click "Generate Notes" to create them.'
            }, f)

        return jsonify({'transcription': transcription, 'summary': summary, 'filename': json_filename}), 200
    except Exception as e:
        print(f"Transcription error: {e}")
        return jsonify({'error': str(e)}), 500
    finally:
        # Optional: Clean up the uploaded audio file to save space
        if os.path.exists(filepath):
            os.remove(filepath)

@app.route('/transcribe_youtube', methods=['POST'])
def transcribe_youtube():
    data = request.get_json()
    # Matches 'youtube_url' from your test.js
    url = data.get('youtube_url') 
    if not url: 
        return jsonify({'error': 'No URL provided'}), 400

    video_id = get_video_id(url)
    if not video_id: 
        return jsonify({'error': 'Invalid YouTube URL'}), 400

    output_path = os.path.join(SUMMARY_FOLDER, f"{video_id}.mp3")
    json_filename = f"{video_id}.json"

    try:
        ydl_opts = {
            'format': 'bestaudio/best',
            'outtmpl': os.path.join(SUMMARY_FOLDER, video_id),
            'postprocessors': [{'key': 'FFmpegExtractAudio','preferredcodec': 'mp3','preferredquality': '192'}],
            'quiet': True
        }
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])

        result = model.transcribe(output_path)
        transcription = result["text"].strip()

        chat_completion = client.chat.completions.create(
            messages=[{"role": "system", "content": "Summarize this YouTube lecture concisely."},
                      {"role": "user", "content": transcription}],
            model=GROQ_MODEL,
        )
        summary = chat_completion.choices[0].message.content

        with open(os.path.join(SUMMARY_FOLDER, json_filename), 'w') as f:
            json.dump({
                'transcription': transcription, 
                'summary': summary,
                'detailed_notes': 'Detailed notes pending. Click "Generate Notes" to create them.'
            }, f)

        return jsonify({'transcription': transcription, 'summary': summary, 'filename': json_filename}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        if os.path.exists(output_path): 
            os.remove(output_path)


@app.route('/generate_notes', methods=['POST'])
def generate_notes():
    data = request.get_json()
    transcription = data.get('transcription')
    try:
        completion = client.chat.completions.create(
            messages=[{"role": "system", "content": "Create detailed Markdown notes."},
                      {"role": "user", "content": transcription}],
            model=GROQ_MODEL,
        )
        return jsonify({'detailed_notes': completion.choices[0].message.content}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/summary/<filename>')
def get_summary(filename):
    # This function looks into the 'summaries' folder and returns the .json file
    return send_from_directory(SUMMARY_FOLDER, filename)

@app.route('/generate_quiz', methods=['POST'])
def generate_quiz():
    data = request.get_json()
    transcription = data.get('transcription')
    filename = data.get('filename')
    
    try:
        # 1. Update prompt to be explicit about the 'quiz' key
        prompt = f"Based on this text: {transcription}, generate a 5-question quiz. " \
                 f"Return a JSON object with a key 'quiz' containing an array of objects. " \
                 f"Each object must have 'question', 'options' (array of 4), and 'correct_index' (0-3)."

        response = client.chat.completions.create(
            messages=[{"role": "system", "content": "You are a quiz generator. Always output a JSON object with a 'quiz' key."},
                      {"role": "user", "content": prompt}],
            model=GROQ_MODEL,
            response_format={"type": "json_object"} # This forces {}
        )
        
        raw_quiz_data = json.loads(response.choices[0].message.content)
        
        # 2. Extract the list correctly
        if 'quiz' in raw_quiz_data:
            quiz_list = raw_quiz_data['quiz']
        elif isinstance(raw_quiz_data, list):
            quiz_list = raw_quiz_data
        else:
            # If AI used a different key (like 'questions'), try to find the first list
            quiz_list = next((v for v in raw_quiz_data.values() if isinstance(v, list)), [])

        # 3. Save to file
        json_path = os.path.join(SUMMARY_FOLDER, filename)
        if os.path.exists(json_path):
            with open(json_path, 'r+') as f:
                file_content = json.load(f)
                # Store it directly as a list object for cleaner JSON
                file_content['quiz_content'] = quiz_list 
                f.seek(0)
                json.dump(file_content, f, indent=4)
                f.truncate()

        return jsonify({'status': 'success', 'quiz_content': quiz_list}), 200
    except Exception as e:
        print(f"Quiz Generation Error: {e}")
        return jsonify({'error': str(e)}), 500
        

@app.route('/get-files', methods=['GET'])
def get_files():
    try:
        files_db = SummarizedFile.query.all()
        file_list = []
        for f in files_db:
            file_list.append({
                'filename': f.filename,
                'name': f.name,
                'subject': f.subject,
                'date': f.date,
                'youtube_url': f.youtube_url
            })
        return jsonify({'status': 'success', 'files': file_list})
    except Exception as e:
        return jsonify({'status': 'error', 'message': str(e)}), 500


@app.route('/update-file-metadata', methods=['POST'])
def update_metadata():
    data = request.get_json()
    new_entry = SummarizedFile(
        filename=data['filename'], 
        name=data['name'], 
        subject=data['subject'],
        date=data.get('date'), # Get date from frontend
        youtube_url=data.get('youtube_url') # Get URL if it exists
    )
    db.session.add(new_entry)
    db.session.commit()
    return jsonify({'status': 'success'})

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
    app.run(debug=True, port=5000)