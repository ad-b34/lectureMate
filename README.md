# lectureMate

An AI-powered audio and video lecture summarizer built with Python, Flask, speech-to-text (Whisper/STT), and the Groq API to generate transcripts, structured summaries, interactive quizzes, and saved lecture records.

## Features
- **Lecture Ingestion:** Accepts uploaded audio/video files (`.mp3`, `.m4a`, `.wav`, `.mp4`) and recorded media streams.
- **Speech-to-Text Transcription:** Converts spoken lectures into transcripts (`stt.py`).
- **AI Summarization:** Generates concise study notes and JSON summary records using Groq-hosted models (`server.py`, `test.py`).
- **Interactive Quizzes:** Study and review generated quizzes (`quiz.html`).
- **Library & History:** Browse, inspect, and manage previously summarized lectures (`summarized_files.html`, `summarized_files.js`, SQLite storage).

## Project Structure
```text
lectureMate/
├── .gitignore
├── Process Models.txt
├── server.py
├── stt.py
├── test.py
├── test_original.py
├── script.js
├── test.js
├── summarized_files.js
├── styles.css
├── summarized_styles.css
├── index.html
├── about.html
├── quiz.html
├── summarized_files.html
└── instance/                # Local SQLite DB (ignored in Git)
```

> Sample media (`audio_sample/`, `video_sample/`) and generated outputs (`summaries/*.json`, `summaries/*.mp3`, `summaries/*.m4a`, `summaries/*.wav`) are excluded via `.gitignore` to keep the repository lightweight. Attach large demo clips to a GitHub Release if needed.

## Setup & Installation

1. **Clone the repository**
   ```bash
   git clone [https://github.com/ad-b34/lectureMate.git](https://github.com/ad-b34/lectureMate.git)
   cd lectureMate
   ```

2. **Create and activate a virtual environment**
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

3. **Install dependencies**
   ```powershell
   pip install flask groq python-dotenv
   ```

4. **Configure environment variables**
   Set `GROQ_API_KEY` in your environment or a local `.env` file (never hardcode API keys in source files):
   ```powershell
   $env:GROQ_API_KEY="your_groq_api_key_here"
   ```

5. **Run the server**
   ```powershell
   python server.py
   ```
   Open the local URL printed by Flask in your browser to access `index.html`.

## Configuration Notes
- **Secrets:** `test.py` reads `GROQ_API_KEY` from the environment via `os.getenv("GROQ_API_KEY")`.
- **Database:** Local SQLite persistence (`summarized_lectures.db`) is ignored so machine-specific history doesn't pollute commits.
