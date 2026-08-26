// ================================================================
// FIREBASE HELPERS
// ================================================================
let currentUser = null;
let data = { subjects: [] };
let currentSubjectId = null;
let currentLanguage = 'en';
let settings = { rounding: 2, viewMode: 'grid', idleTimeout: 5 };
let inactivityTimer;
let noteTimeout;
let deferredPrompt = null;

const USERS_COLLECTION = 'users';

function getUserDocRef(username) {
    return db.collection(USERS_COLLECTION).doc(username);
}

// ================================================================
// ACCOUNT: SIGNUP
// ================================================================
async function createAccount() {
    const name = document.getElementById('accName').value.trim();
    const username = document.getElementById('accUsername').value.trim();
    const pin = document.getElementById('accPin').value.trim();
    const pinConfirm = document.getElementById('accPinConfirm').value.trim();
    const errorEl = document.getElementById('accError');

    if (!name) { errorEl.textContent = 'Please enter your name.'; return; }
    if (!username) { errorEl.textContent = 'Please choose a username.'; return; }
    if (pin.length !== 6 || !/^\d{6}$/.test(pin)) { errorEl.textContent = 'PIN must be exactly 6 digits.'; return; }
    if (pin !== pinConfirm) { errorEl.textContent = 'PINs do not match.'; return; }

    errorEl.textContent = '';

    try {
        const doc = await getUserDocRef(username).get();
        if (doc.exists) {
            errorEl.textContent = 'Username already taken. Please choose another.';
            return;
        }

        await getUserDocRef(username).set({
            name: name,
            avatar: selectedAvatar,
            pin: pin,
            data: { subjects: [] },
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        currentUser = { username, name, avatar: selectedAvatar, data: { subjects: [] } };
        data = { subjects: [] };
        showToast('✅ Account created successfully!');
        unlockApp(currentUser);
    } catch (err) {
        errorEl.textContent = 'Error: ' + err.message;
        console.error(err);
    }
}

// ================================================================
// ACCOUNT: LOGIN
// ================================================================
async function loginUser() {
    const username = document.getElementById('loginUsername').value.trim();
    const pin = document.getElementById('loginPin').value.trim();
    const errorEl = document.getElementById('loginError');

    if (!username) { errorEl.textContent = 'Please enter your username.'; return; }
    if (pin.length !== 6 || !/^\d{6}$/.test(pin)) { errorEl.textContent = 'Valid 6-digit PIN required.'; return; }

    errorEl.textContent = '';

    try {
        const doc = await getUserDocRef(username).get();
        if (!doc.exists) {
            errorEl.textContent = 'User not found. Please sign up first.';
            return;
        }

        const userData = doc.data();
        if (userData.pin !== pin) {
            errorEl.textContent = '❌ Incorrect PIN. Please try again.';
            document.getElementById('loginPin').value = '';
            updatePinDots('loginPin', 'loginPinDots');
            document.getElementById('loginPin').focus();
            return;
        }

        currentUser = {
            username: username,
            name: userData.name || username,
            avatar: userData.avatar || '🧑',
            data: userData.data || { subjects: [] }
        };
        data = currentUser.data;
        if (!data.subjects) data.subjects = [];
        showToast(`👋 Welcome back, ${currentUser.name}!`);
        unlockApp(currentUser);
    } catch (err) {
        errorEl.textContent = 'Error: ' + err.message;
        console.error(err);
    }
}

// ================================================================
// SAVE DATA TO FIREBASE
// ================================================================
async function saveDataToFirebase() {
    if (!currentUser) return;
    try {
        await getUserDocRef(currentUser.username).update({
            data: data
        });
        currentUser.data = data;
    } catch (err) {
        console.error('Save error:', err);
        showToast('⚠️ Failed to save data to cloud.', 'error');
    }
}

// ================================================================
// UI: UNLOCK / LOCK
// ================================================================
function unlockApp(user) {
    document.getElementById('accountCreateOverlay').classList.remove('active');
    document.getElementById('loginOverlay').classList.remove('active');
    document.getElementById('app').classList.add('visible');

    renderAvatarElement(document.getElementById('headerAvatar'), user.avatar);
    document.getElementById('headerName').textContent = user.name || 'User';

    currentSubjectId = null;
    updateUI();
    renderSubjects();
    renderOverallSummary();
    showToast(`👋 Welcome, ${user.name}!`);
    history.pushState({ view: 'subjects' }, '');
    resetInactivityTimer();
}

function lockApp() {
    document.getElementById('app').classList.remove('visible');
    document.getElementById('detailView').classList.add('hidden');
    document.getElementById('subjectsView').classList.remove('hidden');
    document.getElementById('resultsSection').classList.add('hidden');
    currentSubjectId = null;
    currentUser = null;
    data = { subjects: [] };
}

function logoutAccount() {
    if (confirm('Logout?')) {
        lockApp();
        document.getElementById('loginOverlay').classList.add('active');
        document.getElementById('loginUsername').value = '';
        document.getElementById('loginPin').value = '';
        updatePinDots('loginPin', 'loginPinDots');
        document.getElementById('loginError').textContent = '';
        showToast('🔓 Logged out.');
    }
}

function switchToLogin() {
    document.getElementById('accountCreateOverlay').classList.remove('active');
    document.getElementById('loginOverlay').classList.add('active');
    document.getElementById('loginError').textContent = '';
    document.getElementById('loginUsername').value = '';
    document.getElementById('loginPin').value = '';
    updatePinDots('loginPin', 'loginPinDots');
    setTimeout(() => document.getElementById('loginUsername').focus(), 200);
}

function switchToSignup() {
    document.getElementById('loginOverlay').classList.remove('active');
    document.getElementById('accountCreateOverlay').classList.add('active');
    document.getElementById('accError').textContent = '';
    setTimeout(() => document.getElementById('accName').focus(), 200);
}

// ================================================================
// AVATAR
// ================================================================
const AVATARS = ['🧑', '👩', '🧑‍💻', '👩‍💻', '🧑‍🎤', '👨‍🎤', '🧑‍🚀', '👩‍🚀', '🧑‍🎓', '👩‍🎓', '🧑‍🍳', '👩‍🍳', '🧑‍🏫', '👩‍🏫', '🧑‍💼', '👩‍💼', '🧑‍🔬', '👩‍🔬', '🧑‍🎨', '👩‍🎨', '🦊', '🐼', '🐨', '🦁', '🐯', '🐱', '🐶', '🐺', '🦄', '🐉', '🦋', '🌟', '🌈', '🔥', '💎', '🎯'];
let selectedAvatar = '🧑';

function renderAvatarGrid() {
    const grid = document.getElementById('avatarGrid');
    grid.innerHTML = AVATARS.map(a =>
        `<div class="avatar-option ${a === selectedAvatar ? 'selected' : ''}" onclick="selectAvatar('${a}')">${a}</div>`
    ).join('');
    updateAvatarPreview();
}

function selectAvatar(emoji) {
    selectedAvatar = emoji;
    document.querySelectorAll('.avatar-option').forEach(el => el.classList.toggle('selected', el.textContent === emoji));
    updateAvatarPreview();
}

function updateAvatarPreview() {
    document.getElementById('avatarPreview').innerHTML = selectedAvatar || '🧑';
    document.getElementById('avatarPreviewName').textContent = selectedAvatar || '🧑';
}

// ================================================================
// PIN HELPERS
// ================================================================
function togglePin(inputId) {
    const input = document.getElementById(inputId);
    input.type = input.type === 'password' ? 'text' : 'password';
}

function updatePinDots(inputId, dotsId) {
    const input = document.getElementById(inputId);
    const dots = document.getElementById(dotsId);
    const val = input.value || '';
    const spans = dots.querySelectorAll('span');
    spans.forEach((span, i) => span.classList.toggle('filled', i < val.length));
}

// ================================================================
// THEME & SETTINGS
// ================================================================
const THEME_KEY = 'splitwise_theme';
const SETTINGS_KEY = 'splitwise_settings';

function getDefaultSettings() {
    return { rounding: 2, viewMode: 'grid', idleTimeout: 5 };
}

function getSettings() {
    try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw) { const parsed = JSON.parse(raw); return { ...getDefaultSettings(), ...parsed }; }
    } catch (_) {}
    return getDefaultSettings();
}

function saveSettings(settings) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }

function getTheme() { return localStorage.getItem(THEME_KEY) || 'dark'; }

function setTheme(theme) {
    document.documentElement.classList.toggle('light-theme', theme === 'light');
    localStorage.setItem(THEME_KEY, theme);
    const toggle = document.getElementById('themeToggle');
    toggle.textContent = theme === 'dark' ? '🌙' : '☀️';
}

function toggleTheme() { const current = getTheme();
    setTheme(current === 'dark' ? 'light' : 'dark'); }

function resetInactivityTimer() {
    clearTimeout(inactivityTimer);
    if (settings.idleTimeout > 0) {
        inactivityTimer = setTimeout(() => {
            if (document.getElementById('app').classList.contains('visible')) {
                lockApp();
                document.getElementById('loginOverlay').classList.add('active');
                document.getElementById('loginError').textContent = '🔒 Session expired. Please log in again.';
                setTimeout(() => document.getElementById('loginUsername').focus(), 300);
            }
        }, settings.idleTimeout * 60 * 1000);
    }
}

// ================================================================
// DATA LAYER (with Firebase sync)
// ================================================================
function saveData() {
    saveDataToFirebase();
    updateUI();
}

function updateUI() {
    renderSubjects();
    renderOverallSummary();
    if (currentSubjectId) {
        const sub = data.subjects.find(s => s.id === currentSubjectId);
        if (sub) {
            renderDetail(currentSubjectId);
            renderSettlementLog(currentSubjectId);
        } else {
            currentSubjectId = null;
            document.getElementById('detailView').classList.add('hidden');
            document.getElementById('subjectsView').classList.remove('hidden');
            renderSubjects();
        }
    }
    updateI18n();
    updateCounts();
}

function updateCounts() { document.getElementById('subjectCount').textContent = `${data.subjects.length} ${t('subjectsCount')}`; }

// ================================================================
// I18N
// ================================================================
const translations = {
    en: {
        newSubject: 'New',
        mySubjects: 'My Subjects',
        noSubjectsTitle: 'No subjects yet',
        noSubjectsDesc: 'Create your first subject.',
        createFirst: 'Create First Subject',
        back: 'Back',
        delete: 'Delete',
        people: 'People',
        addPerson: 'Add Person',
        personNamePlaceholder: 'Name...',
        calculate: 'Split',
        reset: 'Reset',
        share: 'Share',
        distribution: 'Distribution',
        total: 'Total',
        settlement: 'Settlement',
        sharePerPerson: 'Share per person',
        person: 'Person',
        paid: 'Paid',
        status: 'Status',
        owes: 'Owes',
        gets: 'Gets back',
        settled: 'Settled',
        pending: 'Pending',
        paidStatus: 'Paid',
        createSubjectDesc: 'Create a new expense group.',
        subjectName: 'Subject Name',
        subjectNamePlaceholder: 'e.g. Goa Trip',
        subjectType: 'Type',
        trip: 'Trip',
        cinema: 'Cinema',
        food: 'Food',
        other: 'Other',
        cancel: 'Cancel',
        create: 'Create',
        noPeople: 'No people added yet.',
        addPeopleFirst: 'Add at least 2 people to calculate.',
        peopleCount: 'people',
        subjectsCount: 'subjects',
        confirmDeletePerson: 'Remove this person?',
        owed: 'Owes',
        getsBack: 'Gets back',
        settledLabel: 'Settled',
        enterValidAmount: 'Enter a valid amount.',
        enterName: 'Enter a name.',
        duplicateName: 'Name already exists.',
        deleteSubjectConfirm: 'Delete "{name}"?',
        resetConfirm: 'Reset all data?',
        subjectDeleted: 'Deleted',
        subjectReset: 'Reset',
        overallSummary: 'Overall Summary',
        totalPaid: 'Total Paid',
        balance: 'Balance',
        shareTitle: 'Expense Split',
        shareError: 'Add at least 2 people.',
        markPaid: 'Mark as Paid',
    },
    ml: {
        newSubject: 'പുതിയത്',
        mySubjects: 'എന്റെ വിഷയങ്ങൾ',
        noSubjectsTitle: 'വിഷയങ്ങൾ ഇല്ല',
        noSubjectsDesc: 'ആദ്യ വിഷയം സൃഷ്ടിക്കുക.',
        createFirst: 'ആദ്യ വിഷയം',
        back: 'തിരികെ',
        delete: 'ഇല്ലാതാക്കുക',
        people: 'ആളുകൾ',
        addPerson: 'ആളെ ചേർക്കുക',
        personNamePlaceholder: 'പേര്...',
        calculate: 'വിഭജിക്കുക',
        reset: 'പുനഃസജ്ജമാക്കുക',
        share: 'പങ്കിടുക',
        distribution: 'വിതരണം',
        total: 'ആകെ',
        settlement: 'ഒത്തുതീർപ്പ്',
        sharePerPerson: 'ഓരോരുത്തർക്കും',
        person: 'ആൾ',
        paid: 'അടച്ചു',
        status: 'നില',
        owes: 'കൊടുക്കേണ്ടത്',
        gets: 'തിരികെ ലഭിക്കേണ്ടത്',
        settled: 'തീർപ്പാക്കി',
        pending: 'ബാക്കിയുണ്ട്',
        paidStatus: 'അടച്ചു',
        createSubjectDesc: 'പുതിയ ഗ്രൂപ്പ് സൃഷ്ടിക്കുക.',
        subjectName: 'വിഷയത്തിന്റെ പേര്',
        subjectNamePlaceholder: 'ഉദാ: ഗോവ യാത്ര',
        subjectType: 'തരം',
        trip: 'യാത്ര',
        cinema: 'സിനിമ',
        food: 'ഭക്ഷണം',
        other: 'മറ്റുള്ളവ',
        cancel: 'റദ്ദാക്കുക',
        create: 'സൃഷ്ടിക്കുക',
        noPeople: 'ആളുകളെ ചേർക്കുക.',
        addPeopleFirst: 'കുറഞ്ഞത് 2 ആളുകൾ.',
        peopleCount: 'ആളുകൾ',
        subjectsCount: 'വിഷയങ്ങൾ',
        confirmDeletePerson: 'ഈ ആളെ ഒഴിവാക്കണോ?',
        owed: 'കൊടുക്കേണ്ടത്',
        getsBack: 'തിരികെ ലഭിക്കേണ്ടത്',
        settledLabel: 'തീർപ്പാക്കി',
        enterValidAmount: 'ശരിയായ തുക നൽകുക.',
        enterName: 'പേര് നൽകുക.',
        duplicateName: 'ഈ പേര് നിലവിലുണ്ട്.',
        deleteSubjectConfirm: '"{name}" ഇല്ലാതാക്കണോ?',
        resetConfirm: 'എല്ലാം പുനഃസജ്ജമാക്കണോ?',
        subjectDeleted: 'ഇല്ലാതാക്കി',
        subjectReset: 'പുനഃസജ്ജമാക്കി',
        overallSummary: 'മൊത്തം സംഗ്രഹം',
        totalPaid: 'ആകെ അടച്ചത്',
        balance: 'ബാക്കി',
        shareTitle: 'ചെലവ് പങ്കിടൽ',
        shareError: 'കുറഞ്ഞത് 2 ആളുകൾ.',
        markPaid: 'അടച്ചതായി അടയാളപ്പെടുത്തുക',
    }
};

function t(key, vars) {
    vars = vars || {};
    let txt = translations[currentLanguage]?.[key] ?? translations.en[key] ?? key;
    for (const [k, v] of Object.entries(vars)) txt = txt.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
    return txt;
}

function updateI18n() {
    document.querySelectorAll('[data-i18n]').forEach(el => { const key = el.getAttribute('data-i18n');
        el.textContent = t(key); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { const key = el.getAttribute('data-i18n-placeholder');
        el.placeholder = t(key); });
    document.querySelectorAll('.lang-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.lang ===
        currentLanguage));
}

function setLanguage(lang) {
    if (lang === currentLanguage) return;
    currentLanguage = lang;
    document.documentElement.lang = lang;
    updateI18n();
    if (currentSubjectId) {
        renderDetail(currentSubjectId);
        renderSettlementLog(currentSubjectId);
    }
    renderSubjects();
    renderOverallSummary();
    saveData();
}

// ================================================================
// UTILITY
// ================================================================
function fmt(num) { return Number(num).toFixed(settings.rounding); }

function escapeHtml(str) { const d = document.createElement('div');
    d.textContent = str; return d.innerHTML; }

function getPersonTotal(p) { return (p.expenses || []).reduce((sum, e) => sum + (e.amount || 0), 0); }

function showToast(message, type) {
    type = type || 'success';
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
    toast.innerHTML =
        `<span class="toast-icon">${icon}</span><span>${message}</span><button class="toast-close" onclick="this.parentElement.remove()">✕</button>`;
    container.appendChild(toast);
    setTimeout(() => { if (toast.parentElement) toast.remove(); }, 4000);
}

function openModal(id) { document.getElementById(id).classList.add('active');
    document.body.style.overflow = 'hidden'; }

function closeModal(id) { document.getElementById(id).classList.remove('active');
    document.body.style.overflow = ''; }

function toggleViewMode() {
    const current = settings.viewMode;
    settings.viewMode = current === 'grid' ? 'list' : 'grid';
    saveSettings(settings);
    document.getElementById('subjectsGrid').className = settings.viewMode === 'grid' ? 'subjects-grid' :
    'subjects-list';
    document.getElementById('viewToggleBtn').textContent = settings.viewMode === 'grid' ? '📋' : '📊';
    renderSubjects();
}

// ================================================================
// AUTO-SUGGEST
// ================================================================
function getAllPersonNames() {
    if (!data || !data.subjects) return [];
    const names = new Set();
    data.subjects.forEach(sub => {
        sub.people.forEach(p => { if (p.name) names.add(p.name); });
    });
    return Array.from(names);
}

function showNameSuggestions(input) {
    const list = document.getElementById('nameAutocompleteList');
    const val = input.value.trim().toLowerCase();
    if (!val || val.length < 1) { list.style.display = 'none'; return; }
    const matches = getAllPersonNames().filter(name => name.toLowerCase().startsWith(val));
    if (matches.length === 0) { list.style.display = 'none'; return; }
    list.innerHTML = matches.map(name =>
        `<div class="suggestion" onclick="selectNameSuggestion('${escapeHtml(name)}')">${escapeHtml(name)}</div>`
    ).join('');
    list.style.display = 'block';
}

function selectNameSuggestion(name) {
    document.getElementById('personNameInput').value = name;
    document.getElementById('nameAutocompleteList').style.display = 'none';
    document.getElementById('personNameInput').focus();
}

// ================================================================
// OVERALL SUMMARY
// ================================================================
function renderOverallSummary() {
    const container = document.getElementById('overallSummary');
    const body = document.getElementById('overallSummaryBody');
    if (!data || !data.subjects || data.subjects.length === 0) { container.classList.add('hidden'); return; }

    const personMap = new Map();
    data.subjects.forEach(sub => {
        sub.people.forEach(p => {
            if (!personMap.has(p.name)) personMap.set(p.name, { total: 0 });
        });
    });
    data.subjects.forEach(sub => {
        sub.people.forEach(p => {
            const total = getPersonTotal(p);
            const entry = personMap.get(p.name);
            if (entry) entry.total += total;
        });
    });

    let rows = '';
    let grandTotal = 0;
    personMap.forEach((entry, name) => {
        const balance = entry.total;
        grandTotal += entry.total;
        let balanceClass = 'amount-zero',
            balanceText = '₹0';
        if (Math.abs(balance) < 0.005) { balanceText = '₹0';
            balanceClass = 'amount-zero'; } else if (balance > 0) { balanceText = `+₹${fmt(balance)}`;
            balanceClass = 'amount-positive'; } else { balanceText = `-₹${fmt(-balance)}`;
            balanceClass = 'amount-negative'; }
        rows +=
            `<tr><td><strong>${escapeHtml(name)}</strong></td><td>₹${fmt(entry.total)}</td><td class="${balanceClass}">${balanceText}</td></tr>`;
    });
    rows +=
        `<tr style="border-top:2px solid var(--border-glass);font-weight:600;"><td><strong>${t('total')}</strong></td><td>₹${fmt(grandTotal)}</td><td></td></tr>`;
    body.innerHTML = rows;
    container.classList.remove('hidden');
}

// ================================================================
// SUBJECTS
// ================================================================
function renderSubjects() {
    const grid = document.getElementById('subjectsGrid');
    const empty = document.getElementById('emptyState');
    if (!data || !data.subjects || data.subjects.length === 0) { grid.innerHTML = '';
        empty.classList.remove('hidden'); return; }
    empty.classList.add('hidden');

    const searchTerm = document.getElementById('subjectSearch').value.toLowerCase();
    const sortBy = document.getElementById('subjectSort').value;
    let filtered = data.subjects.filter(sub => {
        const nameMatch = sub.name.toLowerCase().includes(searchTerm);
        const tagMatch = (sub.tags || []).some(t => t.toLowerCase().includes(searchTerm));
        return nameMatch || tagMatch;
    });
    filtered.sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'date') return (a.date || '').localeCompare(b.date || '');
        if (sortBy === 'amount') {
            const totalA = a.people.reduce((s, p) => s + getPersonTotal(p), 0);
            const totalB = b.people.reduce((s, p) => s + getPersonTotal(p), 0);
            return totalB - totalA;
        }
        return 0;
    });

    const iconMap = { trip: '✈️', cinema: '🎬', food: '🍽️', other: '📌' };
    const isList = settings.viewMode === 'list';
    grid.innerHTML = filtered.map((sub, idx) => {
        const total = sub.people.reduce((s, p) => s + getPersonTotal(p), 0);
        const count = sub.people.length;
        const icon = iconMap[sub.type] || '📂';
        const dateStr = sub.date ? new Date(sub.date).toLocaleDateString() : '';
        const tags = (sub.tags || []).map(t => `<span class="tag-badge">#${escapeHtml(t)}</span>`).join('');
        let overdueBadge = '';
        if (sub.dueDate) {
            const due = new Date(sub.dueDate);
            const today = new Date();
            if (due < today) overdueBadge = `<span class="overdue-badge">⚠️ Overdue</span>`;
        }
        return `
            <div class="subject-card glass animate-in" style="animation-delay:${(idx * 0.04)}s;" onclick="openSubject('${sub.id}')">
                ${!isList ? `<button class="card-delete" onclick="event.stopPropagation();deleteSubject('${sub.id}')" title="${t('delete')}">🗑</button>` : ''}
                <div class="card-icon">${icon}</div>
                <div class="card-title">${escapeHtml(sub.name)} ${overdueBadge}</div>
                <div class="card-meta">
                    <span>👤 ${count} ${t('peopleCount')}</span>
                    <span>💰 ₹${fmt(total)}</span>
                    ${dateStr ? `<span>📅 ${dateStr}</span>` : ''}
                    ${isList ? `<button class="card-delete" onclick="event.stopPropagation();deleteSubject('${sub.id}')" title="${t('delete')}">🗑</button>` : ''}
                </div>
                <div style="margin-top:4px;">${tags}</div>
                <div style="margin-top:6px;"><span class="card-badge">${t(sub.type) || sub.type}</span></div>
            </div>
        `;
    }).join('');
}

function openCreateSubject() {
    document.getElementById('subjectNameInput').value = '';
    document.getElementById('subjectTypeInput').value = 'trip';
    document.getElementById('subjectDateInput').value = new Date().toISOString().split('T')[0];
    openModal('createModal');
    setTimeout(() => document.getElementById('subjectNameInput').focus(), 200);
    history.pushState({ view: 'modal' }, '');
}

function createSubject() {
    const name = document.getElementById('subjectNameInput').value.trim();
    const type = document.getElementById('subjectTypeInput').value;
    const date = document.getElementById('subjectDateInput').value || '';
    if (!name) { showToast(t('enterName'), 'error'); return; }
    const id = 'sub_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    data.subjects.push({ id, name, type, date, people: [], notes: '', tags: [], dueDate: '', receipt: '',
        settlementLog: [], createdAt: Date.now() });
    saveData();
    closeModal('createModal');
    showToast(`${t('create')}: ${name}`);
    openSubject(id);
    if (history.state && history.state.view === 'modal') history.back();
}

function deleteSubject(id) {
    const sub = data.subjects.find(s => s.id === id);
    if (!sub) return;
    if (!confirm(t('deleteSubjectConfirm', { name: sub.name }))) return;
    data.subjects = data.subjects.filter(s => s.id !== id);
    if (currentSubjectId === id) {
        currentSubjectId = null;
        document.getElementById('detailView').classList.add('hidden');
        document.getElementById('subjectsView').classList.remove('hidden');
    }
    saveData();
    showToast(t('subjectDeleted'));
}

function deleteCurrentSubject() { if (currentSubjectId) deleteSubject(currentSubjectId); }

// ================================================================
// DETAIL
// ================================================================
function openLightbox(src) {
    document.getElementById('lightboxImage').src = src;
    document.getElementById('receiptLightbox').classList.add('active');
}

function closeLightbox() { document.getElementById('receiptLightbox').classList.remove('active'); }

function openSubject(id) {
    currentSubjectId = id;
    document.getElementById('subjectsView').classList.add('hidden');
    document.getElementById('detailView').classList.remove('hidden');
    document.getElementById('resultsSection').classList.add('hidden');
    renderDetail(id);
    renderSettlementLog(id);
    history.pushState({ view: 'detail' }, '');
}

function goBack() {
    currentSubjectId = null;
    document.getElementById('detailView').classList.add('hidden');
    document.getElementById('subjectsView').classList.remove('hidden');
    renderSubjects();
    renderOverallSummary();
    history.pushState({ view: 'subjects' }, '');
}

function getCurrentSubject() { return data.subjects.find(s => s.id === currentSubjectId); }

function renderDetail(id) {
    const sub = data.subjects.find(s => s.id === id);
    if (!sub) { goBack(); return; }
    document.getElementById('detailTitle').textContent = sub.name;
    document.getElementById('detailType').textContent = t(sub.type) || sub.type;
    document.getElementById('detailDate').textContent = sub.date ? new Date(sub.date).toLocaleDateString() : '';
    document.getElementById('peopleCount').textContent = `${sub.people.length} ${t('peopleCount')}`;
    document.getElementById('subjectNotes').value = sub.notes || '';

    document.getElementById('subjectDueDate').value = sub.dueDate || '';
    document.getElementById('subjectTags').value = (sub.tags || []).join(', ');

    const preview = document.getElementById('receiptPreview');
    if (sub.receipt) {
        preview.innerHTML = `
            <div class="receipt-container">
                <img src="${sub.receipt}" onclick="openLightbox('${sub.receipt}')" alt="Receipt" />
                <button class="delete-icon" onclick="removeReceipt()" title="Delete receipt">✕</button>
            </div>
        `;
    } else { preview.innerHTML = ''; }

    const overdueEl = document.getElementById('detailOverdue');
    if (sub.dueDate) {
        const due = new Date(sub.dueDate);
        const today = new Date();
        if (due < today) overdueEl.style.display = 'inline-block';
        else overdueEl.style.display = 'none';
    } else { overdueEl.style.display = 'none'; }

    const grid = document.getElementById('peopleGrid');
    if (sub.people.length === 0) {
        grid.innerHTML =
            `<div style="grid-column:1/-1;color:var(--text-muted);padding:20px;text-align:center;">${t('noPeople')}</div>`;
    } else {
        const colors = ['#7c3aed', '#8b5cf6', '#a78bfa', '#34d399', '#fbbf24', '#f87171', '#60a5fa', '#f472b6'];
        grid.innerHTML = sub.people.map((p, idx) => {
            const initial = p.name.charAt(0).toUpperCase() || '?';
            const color = colors[idx % colors.length];
            const total = getPersonTotal(p);
            const expensesHtml = (p.expenses || []).map((e, ei) =>
                `<div class="expense-item">
                    <span class="expense-cat">${escapeHtml(e.category || 'General')}</span>
                    <span class="expense-amount">₹${fmt(e.amount)}</span>
                    <div class="expense-actions">
                        <button onclick="editExpense('${p.id}', ${ei})" title="Edit">✏️</button>
                        <button onclick="removeExpense('${p.id}', ${ei})" title="Remove">✕</button>
                    </div>
                </div>`
            ).join('');
            return `
                <div class="person-card animate-in" style="animation-delay:${(idx * 0.04)}s;">
                    <div class="person-header">
                        <div class="person-info">
                            <div class="person-avatar" style="background:${color};">${initial}</div>
                            <span class="person-name">${escapeHtml(p.name)}</span>
                        </div>
                        <span class="person-total">Total: ₹${fmt(total)}</span>
                        <div class="person-actions">
                            <button class="person-edit" onclick="editPerson('${p.id}')" title="Edit" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:14px;">✏️</button>
                            <button class="person-remove" onclick="removePerson('${p.id}')" title="${t('delete')}" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:16px;">✕</button>
                        </div>
                    </div>
                    <div class="expense-list">
                        ${expensesHtml}
                        <div class="add-expense-row">
                            <input type="text" placeholder="Category" class="expense-cat-input" />
                            <input type="number" placeholder="Amount" class="expense-amt-input" step="0.01" min="0" />
                            <button class="btn btn-secondary btn-sm" onclick="addExpense(event, '${p.id}')">+ Add</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }
    document.getElementById('resultsSection').classList.add('hidden');
    document.getElementById('personNameInput').value = '';
}

// ================================================================
// EXPENSE OPERATIONS
// ================================================================
function addExpense(event, personId) {
    const sub = getCurrentSubject();
    if (!sub) return;
    const person = sub.people.find(p => p.id === personId);
    if (!person) return;
    const row = event.target.closest('.add-expense-row');
    if (!row) return;
    const catInput = row.querySelector('.expense-cat-input');
    const amtInput = row.querySelector('.expense-amt-input');
    const cat = catInput.value.trim() || 'General';
    const amount = parseFloat(amtInput.value) || 0;
    if (amount <= 0) { showToast('Enter a valid amount.', 'error'); return; }
    if (!person.expenses) person.expenses = [];
    person.expenses.push({ category: cat, amount });
    person.isSettled = false;
    saveData();
    renderDetail(currentSubjectId);
    renderSettlementLog(currentSubjectId);
    showToast(`Added ${cat}: ₹${fmt(amount)}`);
    catInput.value = '';
    amtInput.value = '';
    catInput.focus();
}

function editExpense(personId, expenseIndex) {
    const sub = getCurrentSubject();
    if (!sub) return;
    const person = sub.people.find(p => p.id === personId);
    if (!person) return;
    const expense = person.expenses[expenseIndex];
    if (!expense) return;
    const newCat = prompt('Category:', expense.category);
    if (newCat !== null && newCat.trim()) expense.category = newCat.trim();
    const newAmt = prompt('Amount:', expense.amount);
    if (newAmt !== null && !isNaN(parseFloat(newAmt))) expense.amount = parseFloat(newAmt) || 0;
    person.isSettled = false;
    saveData();
    renderDetail(currentSubjectId);
    renderSettlementLog(currentSubjectId);
    showToast('✅ Expense updated!');
}

function removeExpense(personId, expenseIndex) {
    const sub = getCurrentSubject();
    if (!sub) return;
    const person = sub.people.find(p => p.id === personId);
    if (!person) return;
    if (!confirm('Remove this expense?')) return;
    person.expenses.splice(expenseIndex, 1);
    person.isSettled = false;
    saveData();
    renderDetail(currentSubjectId);
    renderSettlementLog(currentSubjectId);
    showToast('🗑️ Expense removed.');
}

function editPerson(personId) {
    const sub = getCurrentSubject();
    if (!sub) return;
    const person = sub.people.find(p => p.id === personId);
    if (!person) return;
    const newName = prompt("Edit name:", person.name);
    if (newName !== null && newName.trim()) person.name = newName.trim();
    saveData();
    renderDetail(currentSubjectId);
    renderSettlementLog(currentSubjectId);
    showToast('✅ Person updated!');
}

function saveNotes() {
    const sub = getCurrentSubject();
    if (!sub) return;
    sub.notes = document.getElementById('subjectNotes').value;
    clearTimeout(noteTimeout);
    noteTimeout = setTimeout(() => { saveData(); }, 500);
}

function saveDueDate() {
    const sub = getCurrentSubject();
    if (!sub) return;
    sub.dueDate = document.getElementById('subjectDueDate').value;
    saveData();
    renderDetail(currentSubjectId);
}

function saveTags() {
    const sub = getCurrentSubject();
    if (!sub) return;
    const raw = document.getElementById('subjectTags').value;
    sub.tags = raw.split(',').map(s => s.trim()).filter(s => s);
    saveData();
    renderSubjects();
    showToast('✅ Tags updated!');
}

function uploadReceipt(event) {
    const sub = getCurrentSubject();
    if (!sub) return;
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        sub.receipt = e.target.result;
        saveData();
        renderDetail(currentSubjectId);
        showToast('✅ Receipt uploaded!');
    };
    reader.readAsDataURL(file);
}

function removeReceipt() {
    const sub = getCurrentSubject();
    if (!sub) return;
    if (!confirm('Delete receipt photo?')) return;
    sub.receipt = '';
    saveData();
    renderDetail(currentSubjectId);
    showToast('🗑️ Receipt removed.');
}

function renderSettlementLog(id) {
    const sub = data.subjects.find(s => s.id === id);
    if (!sub) return;
    const container = document.getElementById('settlementLogContainer');
    if (!sub.settlementLog || sub.settlementLog.length === 0) {
        container.innerHTML = '<div style="color:var(--text-muted);padding:8px;">No settlements yet.</div>';
        return;
    }
    const logs = sub.settlementLog.map(log =>
        `<div style="padding:4px 0;border-bottom:1px solid var(--border-glass);font-size:13px;">✅ ${escapeHtml(log.person)} paid ₹${fmt(log.amount)} on ${new Date(log.date).toLocaleString()}</div>`
    ).join('');
    container.innerHTML = logs;
}

function addPerson() {
    const sub = getCurrentSubject();
    if (!sub) return;
    const nameInput = document.getElementById('personNameInput');
    const name = nameInput.value.trim();
    if (!name) { showToast(t('enterName'), 'error');
        nameInput.focus(); return; }
    if (sub.people.some(p => p.name.toLowerCase() === name.toLowerCase())) { showToast(t('duplicateName'),
            'error');
        nameInput.focus(); return; }

    sub.people.push({ id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), name, expenses: [],
        isSettled: false });
    saveData();
    nameInput.value = '';
    nameInput.focus();
    document.getElementById('resultsSection').classList.add('hidden');
    showToast(`${t('addPerson')}: ${name}`);
    renderSettlementLog(currentSubjectId);
}

function removePerson(personId) {
    const sub = getCurrentSubject();
    if (!sub) return;
    if (!confirm(t('confirmDeletePerson'))) return;
    sub.people = sub.people.filter(p => p.id !== personId);
    document.getElementById('resultsSection').classList.add('hidden');
    saveData();
    renderSettlementLog(currentSubjectId);
}

function resetSubject() {
    const sub = getCurrentSubject();
    if (!sub) return;
    if (!confirm(t('resetConfirm'))) return;
    sub.people.forEach(p => { p.expenses = [];
        p.isSettled = false; });
    document.getElementById('resultsSection').classList.add('hidden');
    saveData();
    showToast(t('subjectReset'));
}

// ================================================================
// CALCULATE & SETTLEMENT
// ================================================================
function markAsPaid(personId) {
    const sub = getCurrentSubject();
    if (!sub) return;
    const person = sub.people.find(p => p.id === personId);
    if (!person) return;
    if (person.isSettled) { showToast('Already marked as Paid.', 'error'); return; }
    const total = sub.people.reduce((s, p) => s + getPersonTotal(p), 0);
    if (total === 0) return;
    const share = total / sub.people.length;
    const paid = getPersonTotal(person);
    const diff = paid - share;
    if (diff >= 0) { showToast('This person does not owe anything.', 'error'); return; }
    const amountOwed = -diff;
    person.isSettled = true;
    if (!sub.settlementLog) sub.settlementLog = [];
    sub.settlementLog.push({ person: person.name, amount: amountOwed, date: Date.now(), type: 'paid' });
    saveData();
    renderSettlementLog(currentSubjectId);
    calculateSplit();
    showToast(`✅ ${person.name} marked as Paid!`);
}

function calculateSplit() {
    const sub = getCurrentSubject();
    if (!sub) return;
    if (sub.people.length < 2) { showToast(t('addPeopleFirst'), 'error'); return; }
    let total = 0;
    sub.people.forEach(p => { total += getPersonTotal(p); });
    if (total === 0) { showToast(t('enterValidAmount'), 'error'); return; }
    const share = total / sub.people.length;
    const results = sub.people.map(p => {
        const paid = getPersonTotal(p);
        const diff = paid - share;
        let status, statusLabel, amountDiff;
        if (Math.abs(diff) < 0.005) { status = 'settled';
            statusLabel = t('settledLabel');
            amountDiff = 0; } else if (diff > 0) { status = 'gets';
            statusLabel = t('getsBack');
            amountDiff = diff; } else { status = 'owed';
            statusLabel = t('owed');
            amountDiff = -diff; }
        return { ...p, paid, diff, status, statusLabel, amountDiff };
    });

    document.getElementById('resultsSection').classList.remove('hidden');
    document.getElementById('totalAmount').textContent = '₹' + fmt(total);
    document.getElementById('sharePerPerson').textContent = '₹' + fmt(share);

    renderPieChart(results, total);
    renderSettlement(results);
}

function renderSettlement(results) {
    const tbody = document.getElementById('settlementBody');
    tbody.innerHTML = results.map(p => {
        let statusText, statusClass, amountDisplay;
        const owes = p.status === 'owed';
        const isSettled = p.isSettled || false;
        let settleButton = '';
        if (owes) {
            if (isSettled) {
                statusText = t('paidStatus');
                statusClass = 'paid';
                amountDisplay = `<span class="amount-settled">Paid ✅</span>`;
            } else {
                statusText = t('pending');
                statusClass = 'pending';
                amountDisplay = `<span class="amount-owed">-₹${fmt(p.amountDiff)}</span>`;
                settleButton =
                    `<button class="settle-btn-pending" onclick="markAsPaid('${p.id}')">${t('markPaid')}</button>`;
            }
        } else if (p.status === 'gets') {
            statusText = t('getsBack');
            statusClass = 'gets';
            amountDisplay = `<span class="amount-gets">+₹${fmt(p.amountDiff)}</span>`;
        } else {
            statusText = t('settledLabel');
            statusClass = 'settled';
            amountDisplay = `<span class="amount-settled">Settled</span>`;
        }
        return `
            <tr>
                <td><strong>${escapeHtml(p.name)}</strong></td>
                <td>₹${fmt(p.paid)}</td>
                <td>
                    <span class="status-badge ${statusClass}">${statusText}</span>
                    ${amountDisplay ? ` ${amountDisplay}` : ''}
                    ${settleButton}
                </td>
            </tr>
        `;
    }).join('');
}

function renderPieChart(results, total) {
    const svg = document.getElementById('pieChart');
    const legend = document.getElementById('pieLegend');
    const r = 80,
        cx = 100,
        cy = 100;
    const data = results.filter(p => p.paid > 0);
    if (data.length === 0) {
        svg.innerHTML =
            `<circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.05)" stroke-width="2"/>`;
        legend.innerHTML = `<span style="color:var(--text-muted);">${t('noPeople')}</span>`;
        return;
    }
    let currentAngle = 0;
    let paths = [];
    const colors = ['#7c3aed', '#8b5cf6', '#a78bfa', '#34d399', '#fbbf24', '#f87171', '#60a5fa', '#f472b6', '#f59e0b',
        '#10b981'
    ];
    data.forEach((p, idx) => {
        const pct = p.paid / total;
        const angle = pct * 2 * Math.PI;
        const endAngle = currentAngle + angle;
        const x1 = cx + r * Math.cos(currentAngle);
        const y1 = cy + r * Math.sin(currentAngle);
        const x2 = cx + r * Math.cos(endAngle);
        const y2 = cy + r * Math.sin(endAngle);
        const largeArc = angle > Math.PI ? 1 : 0;
        const color = colors[idx % colors.length];
        paths.push({
            path: `<path d="M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z" fill="${color}" stroke="var(--bg-primary)" stroke-width="2" style="transition:all 0.3s ease;cursor:pointer;" onmouseover="this.style.opacity='0.8';" onmouseout="this.style.opacity='1';">`,
            pct,
            color,
            label: p.name,
            paid: p.paid
        });
        currentAngle = endAngle;
    });
    svg.innerHTML = paths.map(p => p.path).join('');
    legend.innerHTML = paths.map(p =>
        `<div class="legend-item"><span class="color-dot" style="background:${p.color};"></span><span class="legend-label">${escapeHtml(p.label)}</span><span class="legend-pct">${(p.pct * 100).toFixed(1)}%</span><span style="color:var(--text-muted);font-size:11px;">₹${fmt(p.paid)}</span></div>`
    ).join('');
}

// ================================================================
// SHARE
// ================================================================
function shareExpense() {
    const sub = getCurrentSubject();
    if (!sub || sub.people.length < 2) { showToast(t('shareError'), 'error'); return; }
    const total = sub.people.reduce((s, p) => s + getPersonTotal(p), 0);
    const share = total / sub.people.length;

    document.getElementById('shareSubjectName').textContent = sub.name;
    document.getElementById('shareTotal').textContent = '₹' + fmt(total);

    const listContainer = document.getElementById('sharePersonList');
    let html = '';
    sub.people.forEach(p => {
        const paid = getPersonTotal(p);
        const diff = paid - share;
        let statusClass = 'settled',
            statusText = 'Settled';
        if (Math.abs(diff) < 0.005) { statusClass = 'settled';
            statusText = '✅ Settled'; } else if (diff > 0) { statusClass = 'gets';
            statusText = `🟢 Gets ₹${fmt(diff)}`; } else {
            if (p.isSettled) { statusClass = 'paid';
                statusText = '✅ Paid'; } else { statusClass = 'pending';
                statusText = '⏳ Pending'; }
        }
        const expensesHtml = (p.expenses || []).map(e =>
            `<div class="expense-row"><span class="cat">${escapeHtml(e.category || 'General')}</span><span class="amt">₹${fmt(e.amount)}</span></div>`
        ).join('');
        html += `
            <div class="person-card">
                <div class="person-name">${escapeHtml(p.name)}</div>
                ${expensesHtml}
                <div class="person-total-share">
                    <span>Total: ₹${fmt(paid)}</span>
                    <span class="person-status ${statusClass}">${statusText}</span>
                </div>
            </div>
        `;
    });
    listContainer.innerHTML = html;

    showToast('📸 Generating detailed image...', 'info');
    const element = document.getElementById('shareTemplate');
    html2canvas(element, { scale: 2, backgroundColor: null, useCORS: true, allowTaint: false, logging: false,
            width: 1080, height: 1920 }).then(canvas => {
        canvas.toBlob(function(blob) {
            const file = new File([blob], 'splitwise-share.png', { type: 'image/png' });
            if (navigator.share && window.innerWidth < 768) {
                navigator.share({ title: t('shareTitle'), files: [file] })
                    .catch(() => fallbackDownload(blob));
            } else {
                fallbackDownload(blob);
            }
        }, 'image/png');
    }).catch(err => { console.error(err);
        showToast('❌ Failed to generate image.', 'error'); });
}

function fallbackDownload(blob) {
    const link = document.createElement('a');
    link.download = 'splitwise-share.png';
    link.href = URL.createObjectURL(blob);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
    showToast('📤 Image downloaded!');
}

// ================================================================
// NATIVE BACK BUTTON
// ================================================================
function handleBackNavigation() {
    if (document.getElementById('createModal').classList.contains('active')) { closeModal('createModal'); return true; }
    if (document.getElementById('accountPanel').classList.contains('active')) { closePanel(); return true; }
    if (!document.getElementById('detailView').classList.contains('hidden')) { goBack(); return true; }
    return false;
}

window.addEventListener('popstate', (e) => { handleBackNavigation(); });

// Override functions to maintain history
const originalGoBack = goBack;
goBack = function() { originalGoBack();
    history.pushState({ view: 'subjects' }, ''); };
const originalOpenSubject = openSubject;
openSubject = function(id) { originalOpenSubject(id);
    history.pushState({ view: 'detail' }, ''); };
const originalOpenCreateSubject = openCreateSubject;
openCreateSubject = function() { originalOpenCreateSubject();
    history.pushState({ view: 'modal' }, ''); };
const originalCloseModal = closeModal;
closeModal = function(id) { originalCloseModal(id); if (id === 'createModal' && history.state && history.state.view ===
        'modal') { history.back(); } };

// ================================================================
// ACCOUNT PANEL
// ================================================================
function openAccountPanel() {
    if (!currentUser) return;
    renderPanelAvatar();
    document.getElementById('panelName').textContent = currentUser.name || '—';
    document.getElementById('accountPanel').classList.add('active');
}

function closePanel() { document.getElementById('accountPanel').classList.remove('active'); }

function renderPanelAvatar() {
    if (currentUser) {
        renderAvatarElement(document.getElementById('panelAvatar'), currentUser.avatar);
        document.getElementById('panelName').textContent = currentUser.name || '—';
    }
}

function renderAvatarElement(element, avatarData) {
    element.innerHTML = '';
    if (avatarData && avatarData.startsWith('data:image')) {
        const img = document.createElement('img');
        img.src = avatarData;
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'cover';
        img.style.borderRadius = '50%';
        element.appendChild(img);
    } else {
        element.textContent = avatarData || '🧑';
        element.style.fontSize = '28px';
        element.style.display = 'flex';
        element.style.alignItems = 'center';
        element.style.justifyContent = 'center';
    }
}

// ================================================================
// PARTICLES
// ================================================================
function initParticles() {
    const container = document.getElementById('particles');
    for (let i = 0; i < 30; i++) {
        const span = document.createElement('span');
        const size = 2 + Math.random() * 4;
        span.style.width = size + 'px';
        span.style.height = size + 'px';
        span.style.left = Math.random() * 100 + '%';
        span.style.animationDelay = Math.random() * 20 + 's';
        span.style.animationDuration = 15 + Math.random() * 20 + 's';
        const colors = ['#7c3aed', '#8b5cf6', '#a78bfa', '#34d399', '#fbbf24'];
        span.style.background = colors[Math.floor(Math.random() * colors.length)];
        container.appendChild(span);
    }
}

// ================================================================
// PWA INSTALL
// ================================================================
const installBannerEl = document.getElementById('installBanner');

function isAppInstalled() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function showInstallOption() {
    if (isAppInstalled()) {
        document.getElementById('installHeaderBtn').style.display = 'none';
        installBannerEl.classList.remove('show');
        return;
    }
    document.getElementById('installHeaderBtn').style.display = 'flex';
}

// ================================================================
// SPLASH
// ================================================================
function hideSplash() {
    document.getElementById('splashScreen').classList.add('hidden');
}

// ================================================================
// DOM INIT
// ================================================================
document.addEventListener('DOMContentLoaded', function() {
    // Install button event listeners
    const installBtn = document.getElementById('installBtn');
    const installClose = document.getElementById('installClose');
    const installHeaderBtn = document.getElementById('installHeaderBtn');

    if (installBtn) {
        installBtn.addEventListener('click', async () => {
            if (deferredPrompt) {
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                if (outcome === 'accepted') {
                    showToast('✅ App installed!');
                } else {
                    showToast('Installation cancelled.');
                }
                deferredPrompt = null;
                installBannerEl.classList.remove('show');
            } else {
                showToast('Install prompt not available right now.', 'error');
            }
        });
    }

    if (installClose) {
        installClose.addEventListener('click', () => {
            installBannerEl.classList.remove('show');
        });
    }

    if (installHeaderBtn) {
        installHeaderBtn.addEventListener('click', async () => {
            if (deferredPrompt) {
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                if (outcome === 'accepted') {
                    showToast('✅ App installed!');
                } else {
                    showToast('Installation cancelled.');
                }
                deferredPrompt = null;
                installBannerEl.classList.remove('show');
            } else {
                showToast('Install not available – try opening in browser.', 'error');
            }
        });
    }

    // Show login overlay
    document.getElementById('loginOverlay').classList.add('active');
    
    // Render avatar grid
    renderAvatarGrid();
    
    // Set theme
    setTheme(getTheme());
    
    // Reset inactivity timer
    resetInactivityTimer();
    
    // Focus on username after splash
    setTimeout(() => document.getElementById('loginUsername').focus(), 500);
    
    // Hide splash
    setTimeout(hideSplash, 1200);
    
    // Show install option
    showInstallOption();
    
    // Init particles
    initParticles();

    // Autocomplete for person name input
    const nameInput = document.getElementById('personNameInput');
    if (nameInput) {
        nameInput.addEventListener('input', function() { showNameSuggestions(this); });
        nameInput.addEventListener('blur', function() {
            setTimeout(() => { document.getElementById('nameAutocompleteList').style.display = 'none'; }, 200);
        });
        nameInput.addEventListener('focus', function() {
            if (this.value.trim().length > 0) showNameSuggestions(this);
        });
        nameInput.addEventListener('keydown', function(e) {
            const list = document.getElementById('nameAutocompleteList');
            if (list.style.display === 'none') return;
            const items = list.querySelectorAll('.suggestion');
            let current = Array.from(items).findIndex(el => el.classList.contains('highlight'));
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (current < items.length - 1) current++;
                else current = 0;
                items.forEach(el => el.classList.remove('highlight'));
                if (items[current]) items[current].classList.add('highlight');
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (current > 0) current--;
                else current = items.length - 1;
                items.forEach(el => el.classList.remove('highlight'));
                if (items[current]) items[current].classList.add('highlight');
            } else if (e.key === 'Enter') {
                const highlighted = list.querySelector('.highlight');
                if (highlighted) {
                    e.preventDefault();
                    highlighted.click();
                }
            } else if (e.key === 'Escape') {
                list.style.display = 'none';
            }
        });
    }

    // Pin dots input handlers
    ['accPin', 'accPinConfirm', 'loginPin'].forEach(id => {
        const input = document.getElementById(id);
        if (input) {
            const dotsId = id + 'Dots';
            input.addEventListener('input', () => {
                input.value = input.value.replace(/\D/g, '').slice(0, 6);
                updatePinDots(id, dotsId);
            });
            input.addEventListener('focus', () => input.select());
        }
    });

    // PWA events
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        if (!isAppInstalled()) {
            installBannerEl.classList.add('show');
            document.getElementById('installHeaderBtn').style.display = 'flex';
        }
    });

    window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
        installBannerEl.classList.remove('show');
        document.getElementById('installHeaderBtn').style.display = 'none';
        showToast('✅ App installed successfully!');
    });

    console.log('✅ SplitWise Cloud loaded successfully!');
    console.log('🔥 Firebase is connected and ready!');
});