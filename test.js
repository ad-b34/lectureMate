(function() {
    // --- GLOBAL VARIABLE DECLARATIONS ---
    let mediaRecorder;
    let audioChunks = [];
    let audioPlayer = document.getElementById('audio-player');
    let playButton = document.getElementById('play-btn');
    let removeButton = document.getElementById('remove-btn');
    let startBtn = document.getElementById('start-btn');
    let stopBtn = document.getElementById('stop-btn');
    let summarizeBtn = document.getElementById('summarize-btn');
    let summaryFormModal = document.getElementById('summary-form-modal'); // LINK TO HTML ID
    let currentDetailedNotes = '';
    let isRecording = false;
    let audioBlob = null; 

    let currentTranscription = ''; 
    let currentSummary = ''; 
    let currentFilename = ''; 

    // --- BUTTON STATE MANAGEMENT ---
    function updateButtonStates() {
        startBtn.disabled = isRecording;
        stopBtn.disabled = !isRecording;
        
        if (isRecording) {
            startBtn.style.opacity = "0.5";
            stopBtn.style.opacity = "1";
        } else {
            startBtn.style.opacity = "1";
            stopBtn.style.opacity = "0.5";
        }
    }

    // --- RECORDING LOGIC ---
    function startRecording() {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            navigator.mediaDevices.getUserMedia({ audio: true })
                .then(stream => {
                    mediaRecorder = new MediaRecorder(stream); 
                    audioChunks = []; // Reset chunks for new recording
                    
                    mediaRecorder.ondataavailable = function(event) {
                        if (event.data.size > 0) {
                            audioChunks.push(event.data);
                        }
                    };

                    mediaRecorder.onstart = function() {
                        isRecording = true;
                        updateButtonStates();
                        document.getElementById('recording-status').style.display = 'block';
                        document.getElementById('recording-status').textContent = '🔴 Recording...';
                    };

                    mediaRecorder.onstop = function () {
                        isRecording = false;
                        updateButtonStates();
                        document.getElementById('recording-status').style.display = 'none';

                        // Create the final Audio Blob
                        audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
                        const audioUrl = URL.createObjectURL(audioBlob);
                        
                        // Setup Audio Player
                        audioPlayer.src = audioUrl;
                        audioPlayer.style.display = 'block';
                    
                        // Show Action Buttons
                        playButton.style.display = 'inline-block';
                        summarizeBtn.style.display = 'inline-block';
                        removeButton.style.display = 'inline-block';
                    };

                    mediaRecorder.start();
                })
                .catch(err => {
                    console.error('Error accessing microphone:', err);
                    alert("Microphone access denied or not available.");
                });
        } else {
            alert("Your browser does not support audio recording.");
        }
    }

    function stopRecording() {
        if (mediaRecorder && isRecording) {
            mediaRecorder.stop();
            // Stop all tracks in the stream to release the microphone
            mediaRecorder.stream.getTracks().forEach(track => track.stop());
        }
    }

    function removeAudio() {
        audioPlayer.src = ''; 
        audioPlayer.style.display = 'none'; 
        playButton.style.display = 'none'; 
        summarizeBtn.style.display = 'none'; 
        removeButton.style.display = 'none'; 
        audioChunks = []; 
        audioBlob = null;
        updateButtonStates(); 
        document.getElementById('summary').textContent = 'Summary will be displayed here.'; 
    }

// --- SUMMARIZATION AND BACKEND LOGIC ---
function generateSummary() {
    const uploadedFile = document.getElementById('upload-file').files[0];
    if (!audioBlob && uploadedFile) audioBlob = uploadedFile;
    
    if (audioBlob) {
        document.getElementById('summary').textContent = 'Processing... Please wait.';
        sendAudioToBackend(audioBlob);
    } else {
        alert('Please record or upload a file.');
    }
}

function sendAudioToBackend(blob) {
    const formData = new FormData();
    const fileName = blob.name || 'recorded_media.wav'; 
    formData.append('audio', blob, fileName); 

    fetch('http://127.0.0.1:5000/transcribe', {
        method: 'POST',
        body: formData,
    })
    .then(res => res.json())
    .then(data => {
        currentTranscription = data.transcription;
        currentSummary = data.summary;
        currentFilename = data.filename; 
        document.getElementById('summary').textContent = data.summary;
        document.getElementById('notes-btn').style.display = 'inline-block';
        document.getElementById('quiz-btn').style.display = 'inline-block';
    });
}

// --- YOUTUBE TRANSCRIPTION (FIXED TO MATCH BACKEND) ---
function transcribeYoutube() {
    const youtubeUrl = document.getElementById('youtube-url').value.trim();
    if (!youtubeUrl) return alert('Please paste a YouTube URL.');

    document.getElementById('summary').textContent = 'Processing YouTube...';

    fetch('http://127.0.0.1:5000/transcribe_youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ youtube_url: youtubeUrl }) // KEY: youtube_url
    })
    .then(res => res.json())
    .then(data => {
        currentTranscription = data.transcription;
        currentSummary = data.summary;
        currentFilename = data.filename;
        document.getElementById('summary').textContent = data.summary;
        document.getElementById('notes-btn').style.display = 'inline-block';
        document.getElementById('quiz-btn').style.display = 'inline-block';
    })
    .catch(err => alert('Failed to process YouTube: ' + err));
}

// --- PDF AND METADATA LOGIC ---
function submitSummary() {
    const docName = document.getElementById('doc-name').value.trim();
    const docSubject = document.getElementById('doc-subject').value.trim();
    const docDate = document.getElementById('doc-date').value.trim();

    if (!currentDetailedNotes) {
        alert("Detailed notes are empty!");
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const pageHeight = doc.internal.pageSize.height; // Get page height (approx 297)
    const margin = 10;
    let y = 15;

    // Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(`Lecture Notes: ${docName}`, margin, y);
    
    y += 10;
    doc.setFontSize(12);
    doc.text(`Subject: ${docSubject} | Date: ${docDate}`, margin, y);
    
    y += 10;
    doc.line(margin, y, 200, y); 
    y += 10;

    // Content Body
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);

    // Split text to fit width (180mm)
    const splitNotes = doc.splitTextToSize(currentDetailedNotes, 180);
    
    // Loop through lines and check for page overflow
    splitNotes.forEach(line => {
        if (y > pageHeight - 20) { // If near bottom, add page
            doc.addPage();
            y = 20; // Reset Y to top of new page
        }
        doc.text(line, margin, y);
        y += 7; // Increment vertical position
    });
    
    doc.save(`${docName}_Detailed_Notes.pdf`);

    // Update Metadata
    fetch('http://127.0.0.1:5000/update-file-metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            filename: currentFilename, 
            name: docName,
            subject: docSubject,
            date: docDate
        })
    }).then(() => {
        window.cancelSummaryForm(); // Close the modal
    });
}


// --- Update generateDetailedNotes to store the result ---
function generateDetailedNotes() {
    if (!currentTranscription) {
        return alert("No transcription available to generate notes from.");
    }

    const notesOutput = document.getElementById('detailed-notes-output');
    notesOutput.style.display = 'block';
    notesOutput.innerHTML = 'Generating detailed notes...';

    fetch('http://127.0.0.1:5000/generate_notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcription: currentTranscription })
    })
    .then(res => res.json())
    .then(data => {
        if (data.detailed_notes) {
            // Store the notes in our global variable for the PDF
            currentDetailedNotes = data.detailed_notes;
            
            // Display in UI
            notesOutput.innerHTML = `<h3>Detailed Notes</h3><div>${data.detailed_notes.replace(/\n/g, '<br>')}</div>`;
            document.getElementById('save-btn').style.display = 'block';
        } else {
            notesOutput.textContent = "Failed to generate notes.";
        }
    })
    .catch(err => {
        console.error("Error:", err);
        notesOutput.textContent = "Error generating notes.";
    });
}


//submit quiz 
function submitQuiz() {
    let score = 0;
    quizData.forEach((q, index) => {
        const selected = document.querySelector(`input[name="q${index}"]:checked`);
        const questionBlock = document.getElementById(`q-${index}`);
        
        // Find the label for the correct answer to highlight it green
        const correctLabel = questionBlock.querySelectorAll('.option-label')[q.correct_index];
        correctLabel.classList.add('correct-answer');

        if (selected) {
            if (parseInt(selected.value) === q.correct_index) {
                score++;
            } else {
                // Highlight the user's wrong answer red
                const wrongLabel = selected.parentElement;
                wrongLabel.classList.add('incorrect-answer');
            }
        }
    });
    
    // Display result
    document.getElementById('score-display').innerHTML = `You scored ${score} out of ${quizData.length}`;
    document.getElementById('results-container').style.display = 'block';
}

// --- EXPOSE FUNCTIONS ---
window.startRecording = startRecording;
window.stopRecording = stopRecording;
window.removeAudio = removeAudio;
window.playAudio = () => audioPlayer.play();
window.transcribeYoutube = transcribeYoutube;
window.generateSummary = generateSummary;
window.submitSummary = submitSummary;
window.showSummaryForm = () => {
        // Find it again in case the DOM wasn't ready at first
        if (!summaryFormModal) summaryFormModal = document.getElementById('summary-form-modal');
        if (summaryFormModal) {
            summaryFormModal.style.display = 'flex'; // Use flex to center the modal
        }
    };

    window.cancelSummaryForm = () => {
        if (summaryFormModal) {
            summaryFormModal.style.display = 'none';
        }
    };

window.generateQuiz = () => {
    if (!currentTranscription || !currentFilename) {
        return alert("Please generate a summary first.");
    }

    document.getElementById('summary').textContent = "Generating Quiz... Please wait.";

    // Call the backend to generate and save the quiz
    fetch('http://127.0.0.1:5000/generate_quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
            transcription: currentTranscription,
            filename: currentFilename 
        })
    })
    .then(res => res.json())
    .then(data => {
        if (data.status === 'success') {
            // Only redirect AFTER the backend confirms the quiz is saved
            window.location.href = `quiz.html?filename=${currentFilename}`;
        } else {
            alert("Error: " + data.error);
        }
    })
    .catch(err => {
        console.error("Quiz Error:", err);
        alert("Failed to generate quiz. Check server console.");
    });
};
window.generateDetailedNotes = generateDetailedNotes;
// Initial state setup
    updateButtonStates();
})();