// State Management
let state = {
    theme: 'light',
    completion_progress: 0,
    active_tags: {
        cc: [],
        sym: [],
        eye: [],
        onset: [],
        vc: [],
        consult: [],
        surg: [],
        trauma: [],
        med: [],
        fam: [],
        allergy: [],
        rx: [],
        sle_od: [],
        sle_os: [],
        fundus_od: [],
        fundus_os: []
    }
};

// BUG FIX #4: Use replaceAll (or a regex with /g flag) to replace ALL underscores,
// not just the first one. group.replace('_', '-') only replaces the first underscore,
// so groups like 'sle_od' would resolve to 'sle-od' but 'fundus_od' would still fail.
function toggleCustomTag(group) {
    const containerId = group.replace(/_/g, '-') + '-quick';
    const container = document.getElementById(containerId);
    if (!container) return;

    const existing = container.querySelector('.inline-tag-input');
    if (existing) {
        existing.focus();
        return;
    }

    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Type finding...';
    input.className = 'inline-tag-input';
    input.style.width = '120px';
    input.style.fontSize = '0.75rem';
    input.style.padding = '0.2rem 0.5rem';
    input.style.borderRadius = '6px';
    input.style.border = '1px dashed var(--accent)';
    input.style.background = 'transparent';
    input.style.outline = 'none';

    const finishInput = () => {
        const value = input.value.trim();
        if (value) {
            const tag = document.createElement('span');
            tag.className = 'tag tag-sm active';
            tag.textContent = value;
            tag.onclick = function() { toggleTag(this, group); };

            if (!state.active_tags[group]) state.active_tags[group] = [];
            state.active_tags[group].push(value);
            container.insertBefore(tag, input);
            saveDraft();
            updateProgress();
            updateLiveSummary();
        }
        input.remove();
    };

    input.onkeydown = (e) => {
        if (e.key === 'Enter') finishInput();
        if (e.key === 'Escape') input.remove();
    };

    input.onblur = finishInput;

    container.appendChild(input);
    input.focus();
}

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    loadTheme();
    setupEventListeners();
    loadEditRecordIfNeeded(); // Only restore if ?edit=true — otherwise start fresh
    updateProgress();
    if (window.lucide) {
        lucide.createIcons();
    }
});

// ── Edit Record Flow ──────────────────────────────────────────────────────────
// Normal visits always show a blank form. Data is only restored when coming
// from the records archive via the Edit button (?edit=true).
function loadEditRecordIfNeeded() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('edit') === 'true') {
        const raw = localStorage.getItem('opto-edit-record');
        if (raw) {
            try {
                const record = JSON.parse(raw);
                populateFormFromRecord(record);
                localStorage.removeItem('opto-edit-record');
                window.history.replaceState({}, '', 'dashboard.html');
                updateLiveSummary();
                updateProgress();
            } catch(e) {
                console.error('Failed to load edit record', e);
            }
        }
    }
    // No else — fresh blank form for every new visit
}

function populateFormFromRecord(record) {
    const inputs = record.data?.inputs || {};

    // ── Step 1: Restore all input / select / textarea values ──────────────────
    if (Object.keys(inputs).length > 0) {
        Object.entries(inputs).forEach(([id, val]) => {
            const el = document.getElementById(id);
            if (el && val !== undefined && val !== null && val !== '') {
                el.value = val;
            }
        });
    } else {
        // Fallback for older records that didn't store a full data snapshot
        const nameEl = document.getElementById('name');
        const dateEl = document.getElementById('examdate');
        if (nameEl) nameEl.value = record.patientName || '';
        if (dateEl) dateEl.value = record.examDate || '';
    }

    // ── Step 2: Restore clinical tags (active state) ────────────────────────
    const tags = record.data?.tags || record.tags || {};
    if (tags && typeof tags === 'object') {
        Object.keys(tags).forEach(group => {
            if (!state.active_tags[group]) state.active_tags[group] = [];
            state.active_tags[group] = Array.isArray(tags[group]) ? tags[group] : [];

            document.querySelectorAll(`[onclick*="toggleTag(this, '${group}')"]`).forEach(el => {
                if (state.active_tags[group].includes(el.textContent.trim())) {
                    el.classList.add('active');
                }
            });
        });
    }

    // ── Step 3: Auto-reveal hidden cards that have restored data ────────────
    // Any card-* div that is currently hidden but contains a filled input
    // should be made visible so the clinician can see the restored values.
    document.querySelectorAll('[id^="card-"]').forEach(card => {
        if (card.style.display === 'none' || card.style.display === '') {
            const hasData = Array.from(card.querySelectorAll('input, select, textarea'))
                .some(el => el.value && el.value.trim() !== '' && el.value !== el.defaultValue);
            if (hasData) {
                card.style.display = 'block';
                // Also mark the corresponding toggle tag as active
                const cardId = card.id.replace('card-', '');
                document.querySelectorAll(`[onclick*="toggleMedHistoryCard(this, '${cardId}')"]`)
                    .forEach(btn => btn.classList.add('active'));
            }
        }
    });

    // ── Step 4: Show edit mode banner ───────────────────────────────────────
    // Remove any existing banner first
    const existing = document.getElementById('edit-mode-banner');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.id = 'edit-mode-banner';
    banner.style.cssText = [
        'position:fixed', 'top:1rem', 'right:1rem',
        'background:var(--accent)', 'color:white',
        'padding:0.6rem 1.1rem', 'border-radius:12px',
        'font-size:0.85rem', 'font-weight:600',
        'z-index:9999', 'box-shadow:0 4px 20px rgba(59,130,246,0.4)',
        'display:flex', 'align-items:center', 'gap:0.6rem',
        'transition:opacity 0.4s'
    ].join(';');
    banner.innerHTML = `
        ✏️ Editing record for <strong style="margin-left:4px;">${record.patientName || 'Patient'}</strong>
        <button onclick="this.parentElement.remove()"
            style="background:rgba(255,255,255,0.2);border:none;color:white;
                   border-radius:6px;width:22px;height:22px;cursor:pointer;
                   font-size:0.9rem;display:flex;align-items:center;justify-content:center;">✕</button>
    `;
    document.body.appendChild(banner);

    // Auto-dismiss after 5 seconds
    setTimeout(() => {
        if (banner.parentElement) {
            banner.style.opacity = '0';
            setTimeout(() => banner.remove(), 400);
        }
    }, 5000);
}

// ── Event Listeners ───────────────────────────────────────────────────────────
function setupEventListeners() {
    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) {
        themeBtn.addEventListener('click', toggleTheme);
    }

    // Input changes for live summary and progress (Event Delegation)
    document.addEventListener('input', (e) => {
        if (e.target.matches('input, select, textarea')) {
            updateProgress();
            updateLiveSummary();
        }
    });

    // Auto-save to records archive when the clinician navigates away or closes the tab.
    // Only saves if at least a patient name has been entered.
    window.addEventListener('beforeunload', () => {
        autoSaveRecord();
    });
}

// ── Auto-Save on Exit ─────────────────────────────────────────────────────────
// Silently saves the current form to 'opto-history' when the page is left.
// Skips save if the name field is empty (nothing meaningful to save).
function autoSaveRecord() {
    const nameEl = document.getElementById('name');
    const name = nameEl ? nameEl.value.trim() : '';
    if (!name) return; // Nothing to save — blank form

    const date = document.getElementById('examdate')?.value || new Date().toLocaleDateString();
    const diagEl = document.getElementById('diag');
    const diagnosis = diagEl ? diagEl.value || 'No diagnosis recorded' : 'No diagnosis recorded';
    const cc = state.active_tags.cc.join(', ') || 'N/A';
    const summaryText = `CC: ${cc} | Diagnosis: ${diagnosis}`;

    const record = {
        id: Date.now(),
        patientName: name,
        examDate: date,
        diagnosis: diagnosis,
        timestamp: new Date().toLocaleString(),
        summary: summaryText,
        tags: JSON.parse(JSON.stringify(state.active_tags)),
        data: {
            tags: JSON.parse(JSON.stringify(state.active_tags)),
            inputs: {}
        }
    };

    document.querySelectorAll('input, select, textarea').forEach(el => {
        if (el.id) record.data.inputs[el.id] = el.value;
    });

    let records = [];
    try {
        records = JSON.parse(localStorage.getItem('opto-history')) || [];
    } catch(e) {
        records = [];
    }

    // Avoid duplicate saves: skip if the same patient was saved in the last 60 seconds
    const lastRecord = records[0];
    const sixtySecondsAgo = Date.now() - 60000;
    if (lastRecord && lastRecord.patientName === name && (lastRecord.id || 0) > sixtySecondsAgo) {
        return; // Already saved this session
    }

    records.unshift(record);
    if (records.length > 50) records = records.slice(0, 50);
    localStorage.setItem('opto-history', JSON.stringify(records));
}

// ── Theme Logic ───────────────────────────────────────────────────────────────
function toggleTheme() {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    applyTheme();
}

function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);

    // BUG FIX #3: Guard against null icon element — theme-toggle may not exist
    // on every page (e.g. index.html). Without this check, setAttribute throws.
    const icon = document.querySelector('#theme-toggle i');
    if (icon) {
        icon.setAttribute('data-lucide', state.theme === 'dark' ? 'moon' : 'sun');
        if (window.lucide) {
            lucide.createIcons();
        }
    }

    localStorage.setItem('opto-theme', state.theme);
}

function loadTheme() {
    state.theme = localStorage.getItem('opto-theme') || 'light';
    applyTheme();
}

// ── Progress Tracking ─────────────────────────────────────────────────────────
function updateProgress() {
    const allFields = document.querySelectorAll('input:not([type="hidden"]), select, textarea');
    const totalFields = allFields.length;

    // BUG FIX #1: Guard against division by zero when no form fields exist.
    if (totalFields === 0) {
        state.completion_progress = 0;
        return;
    }

    const filledFields = Array.from(allFields)
        .filter(el => el.value && el.value.trim() !== '').length;

    const progress = Math.round((filledFields / totalFields) * 100);
    state.completion_progress = progress;

    // Update progress bar if it exists on this page
    const progressFill = document.querySelector('.progress-fill');
    if (progressFill) {
        progressFill.style.width = progress + '%';
    }
}

// ── Tag Management ────────────────────────────────────────────────────────────
function toggleTag(el, group) {
    el.classList.toggle('active');
    const tagText = el.textContent.trim();

    if (!state.active_tags[group]) state.active_tags[group] = [];

    if (el.classList.contains('active')) {
        if (!state.active_tags[group].includes(tagText)) {
            state.active_tags[group].push(tagText);
        }
    } else {
        state.active_tags[group] = state.active_tags[group].filter(t => t !== tagText);
    }

    updateLiveSummary();
    updateProgress();
    saveDraft();
}

function addChipValue(inputId, value) {
    const el = document.getElementById(inputId);
    if (!el) return;

    const currentVal = el.value.trim();
    if (currentVal === "") {
        el.value = value;
    } else if (!currentVal.includes(value)) {
        el.value = currentVal + ", " + value;
    }

    updateLiveSummary();
    updateProgress();
    saveDraft();
}

// ── Live Summary ──────────────────────────────────────────────────────────────
function updateLiveSummary() {
    const summaryEl = document.getElementById('live-summary');
    if (!summaryEl) return;

    // BUG FIX #2: All getElementById calls must be null-checked before accessing .value.
    const nameEl     = document.getElementById('name');
    const ageEl      = document.getElementById('age');
    const sexEl      = document.getElementById('sex');
    const durationEl = document.getElementById('cc-duration');
    const vTypeEl    = document.getElementById('cc-vision-type');
    const eyeEl      = document.getElementById('cc-eye');
    const eomEl      = document.getElementById('eom');
    const pupilsEl   = document.getElementById('pupils');
    const ctDistEl   = document.getElementById('ct-dist');
    const diagEl     = document.getElementById('diag');
    const adviceEl   = document.getElementById('advice');
    const optomEl    = document.getElementById('dr-optom');
    const ophthalEl  = document.getElementById('dr-ophthal');

    const name        = nameEl     ? nameEl.value     || 'New Patient'  : 'New Patient';
    const age         = ageEl      ? ageEl.value       : '';
    const sex         = sexEl      ? sexEl.value       : '';
    const duration    = durationEl ? durationEl.value  : '';
    const vType       = vTypeEl    ? vTypeEl.value     : '';
    const eyeAffected = eyeEl      ? eyeEl.value       : '';
    const eom         = eomEl      ? eomEl.value       : '';
    const pupils      = pupilsEl   ? pupilsEl.value    : '';
    const ctDist      = ctDistEl   ? ctDistEl.value    : '';
    const diag        = diagEl     ? diagEl.value      || 'Pending...'  : 'Pending...';
    const advice      = adviceEl   ? adviceEl.value    || 'Pending...'  : 'Pending...';
    const optom       = optomEl    ? optomEl.value     : '';
    const ophthalm    = ophthalEl  ? ophthalEl.value   : '';

    const cc = state.active_tags.cc.join(', ') || 'N/A';

    const ocularHost = [
        ...state.active_tags.vc,
        ...state.active_tags.surg,
        ...state.active_tags.trauma
    ].filter(v => v !== 'None' && v !== 'Not Aware').join(', ') || 'No significant history';

    const medHistory = state.active_tags.med.filter(v => v !== 'Not Aware').join(', ') || 'None reported';

    // BUG FIX #8: Check completion_progress BEFORE building the HTML string.
    if (state.completion_progress === 0) {
        summaryEl.innerHTML = `
            <p style="color: var(--text-muted); text-align: center; padding: 2rem 0;">
                Start filling the form to generate a live clinical summary.
            </p>
        `;
        return;
    }

    summaryEl.innerHTML = `
        <div class="summary-item">
            <span class="summary-label">Patient Demographics</span>
            <strong>${name}</strong>${age ? `, ${age}Y` : ''}${sex ? ` / ${sex}` : ''}
        </div>
        <div class="summary-item">
            <span class="summary-label">Chief Complaint</span>
            ${cc}${duration ? ` (${duration})` : ''}
            ${vType ? `<br>Type: ${vType}` : ''}
            ${eyeAffected ? `<br>Eye: ${eyeAffected}` : ''}
        </div>
        <div class="summary-item">
            <span class="summary-label">Clinical Observations</span>
            ${eom ? `EOM: ${eom}<br>` : ''}
            ${pupils ? `Pupils: ${pupils}<br>` : ''}
            ${ctDist ? `Cover Test: ${ctDist}` : ''}
        </div>
        <div class="summary-item">
            <span class="summary-label">Relevant History</span>
            Ocular: ${ocularHost}<br>
            Medical: ${medHistory}
        </div>
        <div class="summary-item">
            <span class="summary-label">Clinical Impression</span>
            ${diag}
        </div>
        <div class="summary-item">
            <span class="summary-label">Advised Management</span>
            ${advice}
        </div>
        ${optom || ophthalm ? `
        <div class="summary-item" style="border-top: 1px dashed var(--border); margin-top: 1rem; padding-top: 0.5rem; font-size: 0.75rem;">
            ${optom ? `Optometrist: ${optom}<br>` : ''}
            ${ophthalm ? `Ophthalmologist: ${ophthalm}` : ''}
        </div>` : ''}
    `;
}

// ── Action Functions ──────────────────────────────────────────────────────────
function clearAll() {
    if (!confirm('Clear all clinical findings and patient data?')) return;

    Object.keys(state.active_tags).forEach(key => { state.active_tags[key] = []; });
    document.querySelectorAll('.tag.active').forEach(tag => tag.classList.remove('active'));
    document.querySelectorAll('input, select, textarea').forEach(el => { el.value = ''; });

    const durationUnit = document.getElementById('duration-unit');
    if (durationUnit) durationUnit.value = 'Days';

    saveDraft();
    updateProgress();
    updateLiveSummary();
    alert('Form cleared successfully.');
}

function addMedicationCard() {
    const list = document.getElementById('medications-list');
    if (!list) return;
    const count = list.querySelectorAll('.medication-card').length + 1;

    const card = document.createElement('div');
    card.className = 'medication-card glass';
    card.style = 'padding: 1rem; border-radius: 12px; margin-bottom: 1rem; border: 1px solid var(--border);';

    // BUG FIX #9: Dynamic medication inputs now have unique IDs so saveDraft()
    // can capture their values.
    const uid = `med-${Date.now()}`;
    card.innerHTML = `
        <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
            <span style="font-size: 0.7rem; font-weight: bold; color: var(--accent); text-transform: uppercase;">Medication History ${count}</span>
            <button class="tag tag-sm" style="padding: 0 0.4rem; color: var(--danger); border-color: var(--danger); font-size: 0.6rem;" onclick="this.closest('.medication-card').remove()">Remove</button>
        </div>
        <div class="grid-2">
            <div class="input-group">
                <label>Medication Name</label>
                <input type="text" id="${uid}-name" placeholder="e.g. Metformin" class="med-name">
            </div>
            <div class="input-group">
                <label>Disease / Indication</label>
                <input type="text" id="${uid}-indication" placeholder="e.g. Diabetes" class="med-indication">
            </div>
        </div>
        <div class="grid-3" style="margin-top: 1rem;">
            <div class="input-group">
                <label>Route</label>
                <select id="${uid}-route" class="med-route">
                    <option>Oral</option><option>Drops</option><option>Injection</option><option>Other</option>
                </select>
            </div>
            <div class="input-group">
                <label>Timing</label>
                <select id="${uid}-timing" class="med-timing">
                    <option>AM</option><option>PM</option><option>BD</option><option>TDS</option>
                </select>
            </div>
            <div class="input-group">
                <label>Duration</label>
                <input type="text" id="${uid}-duration" placeholder="e.g. 5 years" class="med-duration">
            </div>
        </div>
    `;
    list.appendChild(card);
}

function saveRecord() {
    const nameEl = document.getElementById('name');
    const name = nameEl ? nameEl.value || 'Unnamed Patient' : 'Unnamed Patient';
    const date = document.getElementById('examdate')?.value || new Date().toLocaleDateString();
    const diagEl = document.getElementById('diag');
    const diagnosis = diagEl ? diagEl.value || 'No diagnosis recorded' : 'No diagnosis recorded';

    const cc = state.active_tags.cc.join(', ') || 'N/A';
    const summaryText = `CC: ${cc} | Diagnosis: ${diagnosis}`;

    const record = {
        id: Date.now(),
        patientName: name,
        examDate: date,
        diagnosis: diagnosis,
        timestamp: new Date().toLocaleString(),
        summary: summaryText,
        tags: JSON.parse(JSON.stringify(state.active_tags)), // top-level for display
        data: {
            tags: JSON.parse(JSON.stringify(state.active_tags)),
            inputs: {}
        }
    };

    document.querySelectorAll('input, select, textarea').forEach(el => {
        if (el.id) record.data.inputs[el.id] = el.value;
    });

    let records = [];
    try {
        records = JSON.parse(localStorage.getItem('opto-history')) || [];
    } catch (e) {
        console.error("Failed to parse opto-history", e);
        records = [];
    }
    records.unshift(record);

    if (records.length > 50) {
        records = records.slice(0, 50);
    }

    // Key: 'opto-history' (hyphen) — standardised across the entire codebase
    localStorage.setItem('opto-history', JSON.stringify(records));
    alert(`Clinical Record for ${name} has been successfully saved to the Archive.`);
}

function copySummaryText() {
    const nameEl   = document.getElementById('name');
    const diagEl   = document.getElementById('diag');
    const adviceEl = document.getElementById('advice');
    const optomEl  = document.getElementById('dr-optom');
    const ophthalEl = document.getElementById('dr-ophthal');

    const name    = nameEl   ? nameEl.value   || 'Unnamed Patient' : 'Unnamed Patient';
    const diag    = diagEl   ? diagEl.value   || 'Not specified'   : 'Not specified';
    const advice  = adviceEl ? adviceEl.value || 'Not specified'   : 'Not specified';
    const optom   = optomEl  ? optomEl.value  : '';
    const ophthalm = ophthalEl ? ophthalEl.value : '';
    const cc = state.active_tags.cc.join(', ') || 'N/A';

    const text = `OPTOMETRY RECORD SUMMARY
-------------------------
Patient: ${name}
Chief Complaint: ${cc}
Diagnosis: ${diag}
Advice: ${advice}
${optom ? `Optometrist: ${optom}\n` : ''}${ophthalm ? `Ophthalmologist: ${ophthalm}\n` : ''}
Report Generated: ${new Date().toLocaleString()}`;

    navigator.clipboard.writeText(text).then(() => {
        alert('Case summary copied to clipboard!');
    }).catch(err => {
        console.error('Clipboard error:', err);
        alert('Clipboard access failed! Please copy the summary manually from the screen.');
    });
}

function exportToExcel() {
    if (!window.XLSX) {
        alert("Excel Export Library (SheetJS) is not loaded properly. Please check your internet connection.");
        return;
    }

    const data = [];
    const fields = document.querySelectorAll('input, select, textarea');

    const nameEl = document.getElementById('name');
    const name = nameEl ? nameEl.value || 'Unnamed Patient' : 'Unnamed Patient';
    data.push({ "Field Group": "Demographics", "Clinical Field": "Patient Name", "Value": name });

    const examDateEl = document.getElementById('examdate');
    data.push({ "Field Group": "Demographics", "Clinical Field": "Examination Date", "Value": examDateEl ? examDateEl.value || new Date().toLocaleDateString() : new Date().toLocaleDateString() });

    fields.forEach(f => {
        if (f.id === 'name' || f.id === 'examdate') return;
        const label = f.closest('.input-group')?.querySelector('label')?.textContent || f.placeholder || f.id;
        const val = f.value;
        if (val && val.trim() !== '') {
            data.push({
                "Field Group": f.closest('section')?.querySelector('h3')?.textContent || "Miscellaneous",
                "Clinical Field": label,
                "Value": val
            });
        }
    });

    Object.keys(state.active_tags).forEach(group => {
        if (state.active_tags[group].length > 0) {
            data.push({ "Field Group": group.toUpperCase(), "Clinical Field": "Findings", "Value": state.active_tags[group].join(', ') });
        }
    });

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Clinical Records");
    const filename = `OptoRecord_${name.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(wb, filename);
}

const exportExcel = exportToExcel;

// ── Report Population ─────────────────────────────────────────────────────────
function populateReportData() {
    const reportDate = document.getElementById('report-date');
    if (reportDate) reportDate.textContent = `Date: ${new Date().toLocaleDateString()} | ${new Date().toLocaleTimeString()}`;

    const nameEl = document.getElementById('name');
    const rName = document.getElementById('r-name');
    if (rName) rName.textContent = nameEl ? nameEl.value || 'N/A' : 'N/A';

    const mrdEl = document.getElementById('mrd');
    const rMrd = document.getElementById('r-mrd');
    if (rMrd) rMrd.textContent = mrdEl ? mrdEl.value || 'N/A' : 'N/A';

    const ageEl = document.getElementById('age');
    const sexEl = document.getElementById('sex');
    const rAgeSex = document.getElementById('r-age-sex');
    if (rAgeSex) rAgeSex.textContent = `${ageEl ? ageEl.value || '--' : '--'}Y / ${sexEl ? sexEl.value || '--' : '--'}`;

    const occEl = document.getElementById('occupation');
    const rOcc = document.getElementById('r-occ');
    if (rOcc) rOcc.textContent = occEl ? occEl.value || 'N/A' : 'N/A';

    const cc = state.active_tags.cc.join(', ') || 'None';
    const durEl = document.getElementById('cc-duration');
    const dur = durEl ? durEl.value : '';
    const rCc = document.getElementById('r-cc');
    if (rCc) rCc.textContent = `${cc}${dur ? ` (${dur})` : ''}`;

    const ocularHist = [...state.active_tags.vc, ...state.active_tags.surg, ...state.active_tags.trauma]
        .filter(v => v !== 'None' && v !== 'Not Aware').join(', ');
    const medHist = state.active_tags.med.filter(v => v !== 'Not Aware').join(', ');
    const rHistory = document.getElementById('r-history');
    if (rHistory) rHistory.textContent = `Ocular: ${ocularHist || 'None'} | Systemic: ${medHist || 'None'}`;

    const rFields = ['r-acc-od-sph','r-acc-od-cyl','r-acc-od-axis','r-acc-od-va',
                     'r-acc-os-sph','r-acc-os-cyl','r-acc-os-axis','r-acc-os-va'];
    const srcFields = ['acc-od-sph','acc-od-cyl','acc-od-axis','acc-od-va',
                       'acc-os-sph','acc-os-cyl','acc-os-axis','acc-os-va'];
    rFields.forEach((fId, i) => {
        const rEl = document.getElementById(fId);
        const srcEl = document.getElementById(srcFields[i]);
        if (rEl) rEl.textContent = srcEl ? srcEl.value || '-' : '-';
    });

    const diagEl = document.getElementById('diag');
    const rDiag = document.getElementById('r-diag');
    if (rDiag) rDiag.textContent = diagEl ? diagEl.value || 'No diagnosis recorded' : 'No diagnosis recorded';

    const adviceEl = document.getElementById('advice');
    const rAdvice = document.getElementById('r-advice');
    if (rAdvice) rAdvice.textContent = adviceEl ? adviceEl.value || 'No advice recorded' : 'No advice recorded';

    const optomEl = document.getElementById('dr-optom');
    const ophthalEl = document.getElementById('dr-ophthal');
    const rClinician = document.getElementById('r-clinician');
    if (rClinician) rClinician.textContent = (optomEl?.value || ophthalEl?.value || 'Attending Optometrist');
}

// ── Print ─────────────────────────────────────────────────────────────────────
function printRecord() {
    populateReportData();
    const reportEl = document.getElementById("report");
    if (!reportEl) return;

    const content = reportEl.innerHTML;
    const styles = Array.from(document.querySelectorAll('style')).map(s => s.innerHTML).join('\n');
    const links = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
        .map(link => `<link rel="stylesheet" href="${link.href}">`)
        .join("\n");

    const win = window.open('', '', 'width=900,height=650');
    if (!win) {
        alert("The Print Preview window was blocked by your browser. Please allow popups for this clinical tool to enable record printing.");
        return;
    }

    // BUG FIX #5: Split the closing </script> tag so the HTML parser doesn't
    // terminate the enclosing script block prematurely.
    win.document.write(`
        <html>
        <head>
            <title>Print Clinical Record</title>
            ${links}
            <style>
                body { font-family: 'Inter', Arial, sans-serif; padding: 20mm; background: white !important; }
                ${styles}
                #report { position: static; left: 0; top: 0; width: 100%; display: block; background: white !important; color: black !important; }
            </style>
        </head>
        <body>
            <div id="report">${content}</div>
            <script>
                window.onload = () => {
                    setTimeout(() => { window.print(); window.close(); }, 500);
                };
            ${'<'}/script>
        </body>
        </html>
    `);
    win.document.close();
}

const printSection = printRecord;

function navigateToDoc() {
    window.location.href = "documentation-hub.html";
}

// ── PDF Export ────────────────────────────────────────────────────────────────
function generatePDF() {
    if (!window.jspdf || !window.html2canvas) {
        alert("PDF system not loaded! Please ensure jsPDF and html2canvas libraries are included.");
        return;
    }

    populateReportData();

    const { jsPDF } = window.jspdf;
    const report = document.getElementById("report");
    if (!report) return;

    html2canvas(report, { scale: 2, backgroundColor: "#ffffff" }).then(canvas => {
        const imgData = canvas.toDataURL("image/png");
        const doc = new jsPDF('p', 'mm', 'a4');
        const imgWidth = 190;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;

        doc.addImage(imgData, 'PNG', 10, 10, imgWidth, imgHeight);

        const nameEl = document.getElementById('name');
        const name = nameEl ? nameEl.value || "Patient" : "Patient";
        const date = new Date().toISOString().split('T')[0];
        doc.save(`OptoRecord_Report_${name}_${date}.pdf`);
    });
}

const downloadPDF = generatePDF;

// ── Draft Storage ─────────────────────────────────────────────────────────────
function saveDraft() {
    const formData = {};
    document.querySelectorAll('input, select, textarea').forEach(el => {
        if (el.id) formData[el.id] = el.value;
    });
    localStorage.setItem('opto-draft', JSON.stringify({ formData, tags: state.active_tags }));
}

function loadDraft() {
    const raw = localStorage.getItem('opto-draft');
    if (!raw) return;

    // BUG FIX #6: Wrap JSON.parse in try/catch to handle corrupted localStorage data.
    let draft;
    try {
        draft = JSON.parse(raw);
    } catch (e) {
        console.warn('Corrupted draft data in localStorage. Clearing.', e);
        localStorage.removeItem('opto-draft');
        return;
    }

    for (const [id, val] of Object.entries(draft.formData || {})) {
        const el = document.getElementById(id);
        if (el) el.value = val;
    }

    state.active_tags = draft.tags || {};

    document.querySelectorAll('.tag').forEach(tag => {
        const text = tag.textContent.trim();
        for (let group in state.active_tags) {
            if (Array.isArray(state.active_tags[group]) && state.active_tags[group].includes(text)) {
                tag.classList.add('active');
            }
        }
    });

    updateProgress();
    updateLiveSummary();
}
