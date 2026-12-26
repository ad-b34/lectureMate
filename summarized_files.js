let files = []; // Store the fetched files globally

// Helper function to get today's date in YYYY-MM-DD format
function getTodayDate() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0'); // Months are 0-indexed
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// Function to convert text (separated by newlines) into an unordered HTML list (<ul>)
function formatAsBulletList(text) {
    if (!text) return '<ul><li>No content available.</li></ul>';

    // Split text by newlines, filter out empty lines, and map to <li> tags
    const items = text.split('\n').filter(line => line.trim() !== '');

    // Join all <li> items into a <ul> structure
    const listItems = items.map(item => `<li>${item.trim()}</li>`).join('');

    return `<ul>${listItems}</ul>`;
}

// ==========================================================
// --- UNIFIED FILTERING LOGIC ---
// ==========================================================

// Function to calculate the list of files based on ALL active filters
function getFilteredFiles() {
    const subjectFilter = document.getElementById('subject-filter').value;
    const dateFilter = document.getElementById('date-filter').value;
    const searchTerm = document.getElementById('search-bar').value.toLowerCase();
    
    return files.filter(file => {
        const matchesSubject = subjectFilter === "" || file.subject === subjectFilter;
        const matchesDate = dateFilter === "" || file.date === dateFilter;
        const matchesSearch = searchTerm === "" || file.name.toLowerCase().includes(searchTerm);
        
        return matchesSubject && matchesDate && matchesSearch;
    });
}

// Function to refresh the file display
function filterFiles() {
    const filtered = getFilteredFiles();
    renderFiles(filtered);
}

// Function triggered by the Search button (same as filterFiles for simplicity)
function searchFiles() {
    filterFiles();
}

// Function triggered by the Refresh button
function refreshFiles() {
    fetchFiles();
}

// Function to populate the subject dropdown filter
function populateSubjectFilter(filesToUse) {
    const subjectSelect = document.getElementById('subject-filter');
    // Save current selection to restore it later
    const currentSelection = subjectSelect.value;
    
    // Clear existing options, keeping only 'All'
    subjectSelect.innerHTML = '<option value="">All</option>';

    // Get unique subjects
    const subjects = [...new Set(filesToUse.map(file => file.subject))].sort();

    // Add unique subjects as options
    subjects.forEach(subject => {
        if (subject) { // Ensure subject is not null or empty string
            const option = document.createElement('option');
            option.value = subject;
            option.textContent = subject;
            subjectSelect.appendChild(option);
        }
    });

    // Restore the previous selection if it still exists
    if (currentSelection && subjects.includes(currentSelection)) {
        subjectSelect.value = currentSelection;
    }

    // Add event listener to trigger filtering on change
    subjectSelect.onchange = filterFiles;
}

// ==========================================================
// --- FETCH AND RENDER LOGIC ---
// ==========================================================

// Function to fetch the list of files from the Flask backend
function fetchFiles() {
    // NOTE: The server is expected to be running on 127.0.0.1:5000
    fetch('http://127.0.0.1:5000/get-files')
        .then(response => response.json())
        .then(data => {
            if (data.status === 'success') {
                files = data.files;
                renderFiles(files);
            } else {
                console.error('Error fetching files:', data.message);
                alert('Failed to load summarized files.');
            }
        })
        .catch(error => {
            console.error('Fetch error:', error);
            alert('Failed to connect to the server to fetch files. Ensure Flask is running.');
        });
}

// Function to render the files into the HTML table
function renderFiles(filteredFiles) {
    const tableBody = document.getElementById('files-body');
    tableBody.innerHTML = ''; // Clear existing rows

    filteredFiles.forEach(file => {
        const row = tableBody.insertRow();
        row.insertCell().textContent = file.name;
        row.insertCell().textContent = file.subject;
        row.insertCell().textContent = file.date;
        
        const actionsCell = row.insertCell();
        
        // 1. View Notes Button
        const viewButton = document.createElement('button');
        viewButton.textContent = 'View Notes';
        viewButton.onclick = () => viewFile(file.filename);
        viewButton.className = 'action-btn view-btn';
        actionsCell.appendChild(viewButton);
        
        // 2. YouTube Link (NEW)
        if (file.youtube_url) {
            const youtubeLink = document.createElement('a');
            youtubeLink.href = file.youtube_url;
            youtubeLink.target = '_blank'; // Open in new tab
            // Font-Awesome icon for YouTube, matching styles.css
            youtubeLink.innerHTML = '<i class="fab fa-youtube" style="color: #ff0000; margin-left: 10px; font-size: 1.2em;"></i>'; 
            youtubeLink.title = 'View Original Video';
            actionsCell.appendChild(youtubeLink);
        }
    });
    
    // Always re-populate the subject filter with the full file list
    populateSubjectFilter(files); 
}

// ==========================================================
// --- MODAL LOGIC ---
// ==========================================================

// Function to open the modal
function openModal() {
    document.getElementById('notes-modal').style.display = 'block';
}

// Function to close the modal
function closeModal() {
    document.getElementById('notes-modal').style.display = 'none';
}

// Function to fetch and display the file content in the modal
function viewFile(filename) {
    const modalContent = document.getElementById('modal-content-area');
    modalContent.innerHTML = '<h1>Loading Summary...</h1>';
    openModal();
    
    const fileMetadata = files.find(f => f.filename === filename);

    // 1. Fetch the basic summary and transcription first
    fetch(`http://127.0.0.1:5000/summary/${filename}`)
        .then(response => {
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            return response.json();
        })
        .then(data => {
            // Initial render with summary
            renderModalLayout(modalContent, fileMetadata, data.summary, "Generating detailed notes...");

            // 2. Check if detailed notes are already generated or pending
            const isPending = data.detailed_notes === 'Detailed notes pending. Click "Generate Notes" to create them.' || !data.detailed_notes;

            if (isPending) {
                // Automatically trigger the generation of notes
                return fetch(`http://127.0.0.1:5000/generate_notes`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ transcription: data.transcription })
                })
                .then(res => res.json())
                .then(notesData => {
                    // Update the UI with the newly generated notes
                    const notesBox = document.querySelector('.notes-box');
                    if (notesBox) notesBox.innerText = notesData.detailed_notes;
                    
                    // Optional: Save these notes back to the JSON file via a new endpoint 
                    // or handle persistence here if your backend supports it.
                });
            } else {
                // If notes already exist, just show them
                const notesBox = document.querySelector('.notes-box');
                if (notesBox) notesBox.innerText = data.detailed_notes;
            }
        })
        .catch(error => {
            console.error('Error viewing file:', error);
            modalContent.innerHTML = `<h1 style="color: red;">Error Loading Notes</h1><p>${error.message}</p>`;
        });
}

// Helper function to keep the UI clean
function renderModalLayout(container, meta, summary, detailedNotes) {
    container.innerHTML = `
        <div class="modal-header-meta">
            <h1 style="margin-bottom: 5px;">${meta?.name || 'Lecture Notes'}</h1>
            <p style="color: #666; font-size: 0.9em;">
                <strong>Subject:</strong> ${meta?.subject || 'General'} | 
                <strong>Date:</strong> ${meta?.date || 'N/A'}
            </p>
            <hr>
        </div>

        <section class="summary-section" style="margin-bottom: 25px;">
            <h2 style="color: #2c3e50; border-left: 4px solid #149eb7; padding-left: 10px;">Short Summary</h2>
            <div class="summary-box" style="white-space: pre-wrap; background: #fdfdfd; padding: 15px; border: 1px solid #eaeaea; border-radius: 8px;">${summary}</div>
        </section>

        <section class="notes-section">
            <h2 style="color: #2c3e50; border-left: 4px solid #e67e22; padding-left: 10px;">Detailed Notes</h2>
            <div class="notes-box" style="white-space: pre-wrap; background: #fff; padding: 15px; border: 1px solid #eaeaea; border-radius: 8px; line-height: 1.6;">${detailedNotes}</div>
        </section>
        
        <div style="margin-top: 30px; text-align: center;">
            <a href="quiz.html?filename=${meta.filename}" class="action-btn view-btn" style="padding: 12px 25px; text-decoration: none; display: inline-block;">Take Practice Quiz</a>
        </div>
    `;
}


// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    fetchFiles();

    // Add a listener to close the modal when clicking outside of it
    const modal = document.getElementById('notes-modal');
    window.onclick = function(event) {
        if (event.target === modal) {
            closeModal();
        }
    }
});