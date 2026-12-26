from flask import Flask, request, jsonify
from flask_cors import CORS
import whisper
import os
import requests

app = Flask(__name__)
CORS(app)  # Enable CORS for all routes

# Load the Whisper model once at startup
model = whisper.load_model("base.en")

# Replace with your actual API key
API_KEY = "e0db3892-4bfa-47b5-b13c-7197b28271a1"
SUMMARIZATION_API_URL = "https://api.arliai.com/v1/chat/completions"

@app.route('/transcribe', methods=['POST'])
def transcribe_audio():
    # Check if an audio file is provided
    if 'audio' not in request.files:
        return jsonify({'error': 'No audio file provided'}), 400

    audio_file = request.files['audio']
    audio_path = 'uploaded_audio.wav'
    audio_file.save(audio_path)

    try:
        # Transcribe the audio file
        result = model.transcribe(audio_path)
        transcription = result["text"]
        print("Transcription:", transcription)

        # Summarize the transcription using Arli AI new format
        summary_payload = {
            "model": "Gemma-3-27B-it",  # Your summarization model
            "messages": [
                {"role": "system", "content": "You are a helpful summarizer."},
                {"role": "user", "content": f"Summarize the following: {transcription}"}
            ],
            "repetition_penalty": 1.1,
            "temperature": 0.7,
            "top_p": 0.9,
            "top_k": 40,
            "max_completion_tokens": 1024,
            "stream": False
        }

        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {API_KEY}"
        }

        response = requests.post(
            SUMMARIZATION_API_URL,
            headers=headers,
            json=summary_payload
        )

        if response.status_code == 200:
            api_response = response.json()
            print("API Response:", api_response)  # Debugging log

            summary = (
                api_response.get("choices", [{}])[0]
                .get("message", {})
                .get("content", "No summary available")
            )

            return jsonify({'transcription': transcription, 'summary': summary}), 200
        else:
            print(f"Error: {response.status_code} - {response.text}")
            return jsonify({'error': 'Failed to generate summary', 'details': response.text}), 500

    except Exception as e:
        print(f"Exception occurred: {str(e)}")
        return jsonify({'error': str(e)}), 500

    finally:
        if os.path.exists(audio_path):
            os.remove(audio_path)

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
