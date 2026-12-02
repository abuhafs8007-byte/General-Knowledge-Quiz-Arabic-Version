const quizData = {
    sarf: { easy: [], medium: [], hard: [], ss1: [], ss2: [], ss3: [] },
    nahw: { easy: [], medium: [], hard: [], ss1: [], ss2: [], ss3: [] },
    arabic: { easy: [], medium: [], hard: [], ss1: [], ss2: [], ss3: [] },
    fiqh: { easy: [], medium: [], hard: [], ss1: [], ss2: [], ss3: [] },
    usul_fiqh: { easy: [], medium: [], hard: [], ss1: [], ss2: [], ss3: [] },
    hadith: { easy: [], medium: [], hard: [], ss1: [], ss2: [], ss3: [] },
    mustalah: { easy: [], medium: [], hard: [], ss1: [], ss2: [], ss3: [] },
    faraid: { easy: [], medium: [], hard: [], ss1: [], ss2: [], ss3: [] },
    ulum_quran: { easy: [], medium: [], hard: [], ss1: [], ss2: [], ss3: [] },
    balagha: { easy: [], medium: [], hard: [], ss1: [], ss2: [], ss3: [] }
};

// Topic Names Mapping
const defaultTopicNames = {
    sarf: 'الصرف',
    nahw: 'النحو',
    arabic: 'العربية',
    fiqh: 'الفقه',
    usul_fiqh: 'أصول الفقه',
    hadith: 'الحديث',
    mustalah: 'المصطلح',
    faraid: 'الفرائض',
    ulum_quran: 'علوم القرآن',
    balagha: 'البلاغة'
};
const topicNames = { ...defaultTopicNames };
const CBT_STORAGE_KEYS = {
    students: 'cbt_students',
    subjects: 'cbt_subjects',
    questions: 'cbt_questions',
    attempts: 'cbt_attempts',
    results: 'cbt_results',
    settings: 'cbt_settings',
    legacyMigration: 'cbt_legacy_scores_migrated',
    removedSubjects: 'cbt_removed_subjects'
};

const defaultCbtSettings = {
    schoolName: 'Daarul-Hikam Academy',
    platformName: 'نظام الامتحان الإلكتروني CBT - منصة الاختبار المدرسي',
    defaultDuration: 30,
    numberOfQuestions: 40,
    passingScore: 50,
    allowResults: true,
    allowAnswerReview: false,
    examInstructions: 'اقرأ الأسئلة جيداً، واختر إجابة واحدة لكل سؤال.'
};
const supportedClasses = ['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'];
const questionBankLevels = ['easy', 'medium', 'hard', 'ss1', 'ss2', 'ss3'];

function normalizeClassName(className) {
    const compact = String(className || '').trim().replace(/\s+/g, '').toUpperCase();
    const match = compact.match(/^(JSS|SS)([123])$/);
    return match ? `${match[1]} ${match[2]}` : '';
}

function getQuestionBankLevel(className) {
    const normalized = normalizeClassName(className);
    return {
        'JSS 1': 'easy',
        'JSS 2': 'medium',
        'JSS 3': 'hard',
        'SS 1': 'ss1',
        'SS 2': 'ss2',
        'SS 3': 'ss3'
    }[normalized] || '';
}

// ---------------------------------------------------------------------------
// Storage policy
// ---------------------------------------------------------------------------
// Firestore (via window.cbtBackend) is the AUTHORITATIVE store for exam data
// and submissions. localStorage is kept ONLY as a non-authoritative cache for
// the world-readable collections (subjects, questions, settings), so the UI can
// paint immediately while the online load completes.
//
// 'students', 'attempts' and 'results' are deliberately NOT stored locally:
// caching the roster in localStorage would let a student read the whole roster,
// and caching attempts would make results available offline. Both would defeat
// the Firestore rules. Calls for those keys are silently ignored.
//
// Offline submissions are not supported: if the backend is unreachable, the
// exam is blocked rather than silently accepted.
const LOCAL_CACHE_ONLY_KEYS = new Set(['subjects', 'questions', 'settings', 'removedSubjects']);

function loadCbtData(key, fallback) {
    if (!LOCAL_CACHE_ONLY_KEYS.has(key)) return fallback;
    try {
        const savedValue = localStorage.getItem(CBT_STORAGE_KEYS[key]);
        return savedValue ? JSON.parse(savedValue) : fallback;
    } catch (error) {
        console.error(`Unable to load CBT ${key} from local storage.`, error);
        return fallback;
    }
}

function saveCbtData(key, value) {
    if (!LOCAL_CACHE_ONLY_KEYS.has(key)) return true;
    try {
        localStorage.setItem(CBT_STORAGE_KEYS[key], JSON.stringify(value));
        return true;
    } catch (error) {
        console.error(`Unable to save CBT ${key} to local storage.`, error);
        return false;
    }
}

// ADD NEW STUDENTS HERE
const sampleStudents = [
    { id: 'JSS2-001', name: 'Ahmed Ibrahim', className: 'JSS 2', studentId: 'JSS2-001' },
    { id: 'JSS2-002', name: 'Aisha Yusuf', className: 'JSS 2', studentId: 'JSS2-002' },
    { id: 'JSS2-003', name: 'Muhammad Abdullahi', className: 'JSS 2', studentId: 'JSS2-003' },
    { id: 'JSS2-004', name: 'Fatimah Bello', className: 'JSS 2', studentId: 'JSS2-004' }
];

// Initial state. Students, attempts and results start EMPTY and are filled
// from Firestore: they must never be seeded from (or cached to) localStorage.
let cbtStudents = loadCbtData('students', []);
let cbtSubjects = loadCbtData('subjects', null);
let cbtAttempts = loadCbtData('attempts', []);
let cbtResults = loadCbtData('results', []);
let cbtSettings = { ...defaultCbtSettings, ...loadCbtData('settings', {}) };
let cbtRemovedSubjects = loadCbtData('removedSubjects', []);

if (!Array.isArray(cbtStudents)) cbtStudents = [];
if (!Array.isArray(cbtAttempts)) cbtAttempts = [];
if (!Array.isArray(cbtResults)) cbtResults = [];
if (!Array.isArray(cbtRemovedSubjects)) cbtRemovedSubjects = [];
if (!Array.isArray(cbtSubjects)) {
    cbtSubjects = Object.keys(quizData).map((id, index) => {
        const button = document.querySelector(`.topic-btn[data-topic="${id}"]`);
        const label = button && button.textContent.trim()
            ? button.textContent.trim()
            : topicNames[id] || id;
        return {
            id,
            name: label,
            durationMinutes: defaultCbtSettings.defaultDuration,
            timers: {
                'JSS 1': defaultCbtSettings.defaultDuration,
                'JSS 2': defaultCbtSettings.defaultDuration,
                'JSS 3': defaultCbtSettings.defaultDuration
            },
            isEnabled: Boolean(button && !button.disabled),
            instructions: defaultCbtSettings.examInstructions
        };
    });
    saveCbtData('subjects', cbtSubjects);
}

cbtSubjects = cbtSubjects.map(subject => {
    const defaultDuration = Number(subject && subject.durationMinutes) || Number(cbtSettings.defaultDuration) || 30;
    const timers = subject && typeof subject.timers === 'object' ? { ...subject.timers } : {};
    ['JSS 1', 'JSS 2', 'JSS 3'].forEach(className => {
        if (!Number.isFinite(Number(timers[className]))) {
            timers[className] = defaultDuration;
        }
    });
    return {
        ...subject,
        durationMinutes: Number(subject && subject.durationMinutes) || defaultDuration,
        timers,
        instructions: subject && subject.instructions ? subject.instructions : cbtSettings.examInstructions
    };
});

Object.keys(quizData).forEach(id => {
    if (!cbtRemovedSubjects.includes(id) && !cbtSubjects.some(subject => subject.id === id)) {
        const button = document.querySelector(`.topic-btn[data-topic="${id}"]`);
        cbtSubjects.push({
            id,
            name: topicNames[id] || id,
            durationMinutes: cbtSettings.defaultDuration,
            timers: {
                'JSS 1': cbtSettings.defaultDuration,
                'JSS 2': cbtSettings.defaultDuration,
                'JSS 3': cbtSettings.defaultDuration
            },
            isEnabled: Boolean(button && !button.disabled),
            instructions: cbtSettings.examInstructions
        });
    }
});

const savedQuestions = loadCbtData('questions', null);
if (savedQuestions && typeof savedQuestions === 'object') {
    Object.keys(savedQuestions).forEach(subjectId => {
        if (!quizData[subjectId]) quizData[subjectId] = {};
        Object.keys(savedQuestions[subjectId] || {}).forEach(level => {
            if (Array.isArray(savedQuestions[subjectId][level])) {
                quizData[subjectId][level] = savedQuestions[subjectId][level];
            }
        });
    });
}

// Only the world-readable collections are cached locally. 'students',
// 'attempts' and 'results' are intentionally NOT written here.
saveCbtData('subjects', cbtSubjects);
saveCbtData('settings', cbtSettings);

// ---------------------------------------------------------------------------
// Firestore bootstrap
// ---------------------------------------------------------------------------
// Exams and the admin dashboard stay disabled until Firebase has initialized
// AND the online data load has finished. Nothing here writes to Firestore, so a
// student can never seed or overwrite data just by opening the page.
//
// cbtDataReady flips to true only on a successful online load; every exam gate
// checks it. cbtDataError holds the message shown to the user when the load
// fails (unconfigured project, offline, or a rules denial).
let cbtDataReady = false;
let cbtDataError = '';

function applyLoadedExamConfig(config) {
    if (config.settings && typeof config.settings === 'object') {
        cbtSettings = { ...defaultCbtSettings, ...config.settings };
        saveCbtData('settings', cbtSettings);
    }
    if (Array.isArray(config.removedSubjects)) {
        cbtRemovedSubjects = config.removedSubjects.slice();
    }
    if (Array.isArray(config.subjects) && config.subjects.length) {
        cbtSubjects = config.subjects.map(subject => ({
            ...subject,
            durationMinutes: Number(subject.durationMinutes) || Number(cbtSettings.defaultDuration) || 30,
            timers: subject && typeof subject.timers === 'object' ? subject.timers : {},
            isEnabled: Boolean(subject.isEnabled),
            instructions: subject && subject.instructions ? subject.instructions : cbtSettings.examInstructions
        }));
        saveCbtData('subjects', cbtSubjects);
    }
    if (config.questions && typeof config.questions === 'object') {
        Object.entries(config.questions).forEach(([subjectId, levels]) => {
            if (!quizData[subjectId]) quizData[subjectId] = {};
            questionBankLevels.forEach(level => {
                if (Array.isArray(levels[level])) quizData[subjectId][level] = levels[level];
            });
        });
        saveCbtData('questions', quizData);
    }
}

async function bootstrapCbtData() {
    const backend = window.cbtBackend;
    if (!backend) {
        cbtDataError = 'Firebase did not load. Check that firebase.config.js and firebase.js are reachable.';
        return false;
    }

    const ready = await backend.whenReady();
    if (!ready) {
        cbtDataError = backend.stateError || 'Firebase is not available.';
        return false;
    }

    try {
        const config = await backend.loadExamConfig();
        applyLoadedExamConfig(config);
        cbtDataReady = true;
        cbtDataError = '';
        return true;
    } catch (error) {
        cbtDataError = backend.stateError || 'Unable to load exam data. Check your internet connection.';
        console.error('[cbt] exam data load failed', error);
        return false;
    }
}

// Kick off the load immediately; callers await cbtDataLoaded.
const cbtDataLoaded = bootstrapCbtData();

function normalizeStudentId(studentId) {
    return String(studentId || '').trim().toUpperCase();
}

function findRegisteredStudent(studentId) {
    const normalizedId = normalizeStudentId(studentId);
    if (!normalizedId) return null;
    return cbtStudents.find(student =>
        normalizeStudentId(student.studentId || student.id) === normalizedId
    ) || null;
}

function getStudentKey(studentId) {
    return `id:${normalizeStudentId(studentId).toLowerCase()}`;
}

function findStudentSubjectAttempt(attempts, studentId, subjectId, status) {
    const studentKey = getStudentKey(studentId);
    return attempts.find(attempt =>
        (normalizeStudentId(attempt.studentId) === normalizeStudentId(studentId) ||
            attempt.studentKey === studentKey) &&
        attempt.subjectId === subjectId &&
        (!status || attempt.status === status)
    );
}

function getDifficultyForClass(className) {
    return getQuestionBankLevel(className);
}

// NOTE: the previous `migrateLegacyScores()` helper has been removed.
// localStorage is no longer an authoritative store for attempts or results, so
// migrating old local scores into the client arrays would produce records that
// can never be persisted to Firestore (and could not be trusted anyway, since
// they were never validated by the security rules). Historical results, if any,
// must be re-entered or imported by the administrator through the admin panel.

function getSubjectSettings(subjectId) {
    return cbtSubjects.find(subject => subject.id === subjectId);
}

function getClassSubjectTimer(subjectId, className) {
    const subject = getSubjectSettings(subjectId);
    const normalizedClass = normalizeClassName(className);
    const timers = subject && typeof subject.timers === 'object' ? subject.timers : {};

    if (normalizedClass && Number.isFinite(Number(timers[normalizedClass]))) {
        return Number(timers[normalizedClass]);
    }

    const fallbackKey = Object.keys(timers).find(key => normalizeClassName(key) === normalizedClass);
    if (normalizedClass && fallbackKey && Number.isFinite(Number(timers[fallbackKey]))) {
        return Number(timers[fallbackKey]);
    }

    if (normalizedClass.startsWith('SS ')) return 0;
    if (subject && Number.isFinite(Number(subject.durationMinutes))) return Number(subject.durationMinutes);
    return Number(cbtSettings.defaultDuration) || 30;
}

// Serializes attempt writes. Without this, an in-flight 'In Progress' autosave
// could land AFTER the final 'Completed' write and revert the attempt's status,
// which would make a finished exam look unfinished (and re-openable).
let attemptWriteChain = Promise.resolve();

function queueAttemptWrite(attempt) {
    const next = attemptWriteChain.then(() => window.cbtBackend.writeAttempt(attempt));
    // Keep the chain alive after a failure so later writes still run.
    attemptWriteChain = next.catch(() => { });
    return next;
}

async function persistInProgressAttempt() {
    if (!examStarted || examSubmitted || !selectedTopic || !currentAttemptId) return;
    const totalQuestions = Array.isArray(currentQuiz) ? currentQuiz.length : 0;
    const answeredCount = selectedAnswers.filter(answer => answer !== null && answer !== undefined).length;
    const scoreSoFar = currentQuiz.reduce((count, question, index) => {
        return count + (selectedAnswers[index] === question.ans ? 1 : 0);
    }, 0);

    const attempt = cbtAttempts.find(entry => entry.id === currentAttemptId) || {
        id: currentAttemptId,
        studentKey: currentStudentKey,
        studentName,
        studentId: currentStudentId,
        className: currentStudentClass,
        subjectId: selectedTopic,
        subjectName: (getSubjectSettings(selectedTopic) || {}).name || selectedTopic,
        status: 'In Progress',
        score: 0,
        totalQuestions,
        percentage: 0,
        timeUsed: '00:00',
        timestamp: new Date().toISOString()
    };

    const updatedAttempt = {
        ...attempt,
        id: currentAttemptId,
        studentKey: currentStudentKey,
        studentName,
        studentId: currentStudentId,
        className: currentStudentClass,
        class: currentStudentClass,
        subject: (getSubjectSettings(selectedTopic) || {}).name || selectedTopic,
        subjectId: selectedTopic,
        subjectName: (getSubjectSettings(selectedTopic) || {}).name || selectedTopic,
        status: 'In Progress',
        score: scoreSoFar,
        percentage: totalQuestions ? Math.round((scoreSoFar / totalQuestions) * 100) : 0,
        totalQuestions,
        answeredCount,
        unansweredCount: totalQuestions - answeredCount,
        timeUsed: (() => {
            const timeTaken = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
            const minutes = Math.floor(timeTaken / 60);
            const seconds = timeTaken % 60;
            return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        })(),
        timestamp: new Date().toISOString(),
        dateStarted: attempt.dateStarted || new Date().toISOString(),
        durationMinutes: getClassSubjectTimer(selectedTopic, currentStudentClass)
    };

    cbtAttempts = cbtAttempts.filter(entry => entry.id !== currentAttemptId).concat(updatedAttempt);
    cbtResults = cbtResults.filter(result => result.id !== currentAttemptId).concat(updatedAttempt);
    // Best-effort autosave of the in-progress state. The authoritative record is
    // the final 'Completed' write in saveCompletedAttempt; if this autosave fails
    // (e.g. the connection dropped) the exam keeps running and the student is
    // told at submit time if the final write also fails.
    try {
        await queueAttemptWrite(updatedAttempt);
    } catch (error) {
        console.warn('[cbt] in-progress autosave failed', error);
    }
}

function refreshCbtBranding() {
    document.title = cbtSettings.platformName || defaultCbtSettings.platformName;
    const schoolNameDisplay = document.getElementById('schoolNameDisplay');
    if (schoolNameDisplay) schoolNameDisplay.textContent = cbtSettings.schoolName || '';
}

window.cbtApp = {
    storageKeys: CBT_STORAGE_KEYS,
    get dataReady() { return cbtDataReady; },
    defaultTopicNames,
    get students() { return cbtStudents; },
    set students(value) { cbtStudents = value; saveCbtData('students', cbtStudents); },
    get subjects() { return cbtSubjects; },
    set subjects(value) { cbtSubjects = value; saveCbtData('subjects', cbtSubjects); },
    get attempts() { return cbtAttempts; },
    set attempts(value) { cbtAttempts = value; saveCbtData('attempts', cbtAttempts); },
    get results() { return cbtResults; },
    set results(value) { cbtResults = value; saveCbtData('results', cbtResults); },
    get removedSubjects() { return cbtRemovedSubjects; },
    set removedSubjects(value) { cbtRemovedSubjects = value; saveCbtData('removedSubjects', cbtRemovedSubjects); },
    get settings() { return cbtSettings; },
    set settings(value) { cbtSettings = value; saveCbtData('settings', cbtSettings); },
    questions: quizData,
    topicNames,
    sampleStudents,
    save(key) { return saveCbtData(key, this[key]); },
    saveQuestions() { return saveCbtData('questions', quizData); },
    refreshStudentSubjects,
    refreshDurationPreview: updateDurationPreview,
    refreshBranding: refreshCbtBranding
};

refreshCbtBranding();

// Progress Bar Helper
function updateProgressBar(current, total) {
    const bar = document.getElementById('progressBarFill');
    if (bar && total > 0) {
        const percent = Math.max(0, Math.min(100, (current / total) * 100));
        bar.style.width = percent + '%';
    }
}

// State
let currentQuiz = [];
let currentQuestion = 0;
let score = 0;
let selectedTopic = '';
let selectedDifficulty = 'medium';
let selectedAnswers = [];
let timeRemaining = 0;
let timerInterval = null;
let startTime = 0;
let visitedQuestions = [];

let studentName = '';
let currentStudentId = '';
let currentStudentKey = '';
let currentStudentClass = '';
let studentVerified = false;
let currentAttemptId = '';
let tabSwitchCount = 0;
let examSubmitted = false;
let examStarted = false;
let completedAttemptSaved = false;

const startScreen = document.getElementById('startScreen');
const quizScreen = document.getElementById('quizScreen');
const resultsScreen = document.getElementById('resultsScreen');

const numQuestionsInput = document.getElementById('numQuestions');
const topicGrid = document.querySelector('.topic-grid');
const studentIdInput = document.getElementById('studentId');
const studentLoginForm = document.getElementById('studentLoginForm');
const studentLoginMessage = document.getElementById('studentLoginMessage');
const studentExamOptions = document.getElementById('studentExamOptions');
const verifiedStudentSummary = document.getElementById('verifiedStudentSummary');
const classSelectionButtons = document.querySelectorAll('.class-selection-btn');
const registeredClassMessage = document.getElementById('registeredClassMessage');
const startBtn = document.getElementById('startbtn');
const nextBtn = document.getElementById('nextBtn');
const quitBtn = document.getElementById('quitBtn');
const restartBtn = document.getElementById('restartBtn');
const prevBtn = document.getElementById('prevBtn');
const clearAnswerBtn = document.getElementById('clearAnswerBtn');
const clearAnswerSidebarBtn = document.getElementById('clearAnswerSidebarBtn');
const prevBtnSidebar = document.getElementById('prevBtnSidebar');
const nextBtnSidebar = document.getElementById('nextBtnSidebar');
const questionSlider = document.getElementById('questionSlider');
const questionPalette = document.getElementById('questionPalette');
const paletteProgress = document.getElementById('paletteProgress');
const durationPreview = document.getElementById('durationPreview');
const selectedClassDisplay = document.getElementById('selectedClassDisplay');
const selectedTopicDisplay = document.getElementById('selectedTopicDisplay');
const quizMessageEl = document.getElementById('quizMessage');
const phoneThemeToggle = document.getElementById('phoneThemeToggle');

numQuestionsInput.value = String(cbtSettings.numberOfQuestions || 40);

phoneThemeToggle.addEventListener('click', () => {
    const isDark = document.body.classList.toggle('phone-dark-theme');
    phoneThemeToggle.setAttribute('aria-pressed', String(isDark));
    phoneThemeToggle.setAttribute('aria-label', isDark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن');
    phoneThemeToggle.textContent = isDark ? '☀' : '☾';
});

studentLoginForm.addEventListener('submit', event => {
    event.preventDefault();
    verifyStudentId();
});

studentIdInput.addEventListener('input', () => {
    studentVerified = false;
    studentName = '';
    currentStudentId = '';
    currentStudentKey = '';
    currentStudentClass = '';
    currentAttemptId = '';
    selectedTopic = '';
    selectedTopicDisplay.textContent = '';
    updateClassSelection('');
    verifiedStudentSummary.hidden = true;
    studentExamOptions.hidden = true;
    studentLoginMessage.textContent = '';
    refreshStudentSubjects();
});

async function verifyStudentId() {
    const enteredId = studentIdInput.value.trim();
    const reject = (message) => {
        studentVerified = false;
        studentName = '';
        currentStudentId = '';
        currentStudentKey = '';
        currentStudentClass = '';
        selectedTopic = '';
        selectedTopicDisplay.textContent = '';
        updateClassSelection('');
        studentLoginMessage.textContent = message;
        verifiedStudentSummary.hidden = true;
        studentExamOptions.hidden = true;
        refreshStudentSubjects();
        return false;
    };

    if (!enteredId) return reject('Please enter your Student ID.');

    // Never verify against data that has not been loaded from Firestore.
    await cbtDataLoaded;
    if (!cbtDataReady) return reject(cbtDataError || 'Exam data is not available yet. Please check your connection.');

    // Narrowly scoped lookup: one document read by exact ID. The roster itself is
    // never fetched or listed here, so this cannot be used to enumerate students.
    let student = null;
    try {
        student = await window.cbtBackend.verifyStudent(enteredId);
    } catch (error) {
        console.error('[cbt] Student ID verification failed', error);
        return reject(cbtDataError || 'Could not verify your Student ID. Check your connection and try again.');
    }
    if (!student) {
        cbtStudents = [];
        return reject('Invalid Student ID. Please enter a registered Student ID.');
    }

    const registeredClass = normalizeClassName(student.className);
    const difficulty = getDifficultyForClass(registeredClass);
    if (!difficulty) return reject('The registered class is not supported for examinations.');

    // Hold ONLY this student's own record. The full roster stays out of the
    // client entirely.
    cbtStudents = [{ ...student, className: registeredClass }];
    studentName = String(student.name || '').trim();
    currentStudentId = String(student.studentId || student.id).trim();
    currentStudentClass = registeredClass;
    currentStudentKey = getStudentKey(currentStudentId);
    selectedDifficulty = difficulty;
    studentVerified = true;
    updateClassSelection(currentStudentClass);
    studentLoginMessage.textContent = '';
    verifiedStudentSummary.textContent = `${studentName} — ${currentStudentClass}`;
    verifiedStudentSummary.hidden = false;
    studentExamOptions.hidden = false;
    refreshStudentSubjects();
    return true;
}

topicGrid.addEventListener('click', event => {
    const btn = event.target.closest('.topic-btn');
    if (!btn || btn.disabled) return;
    document.querySelectorAll('.topic-btn').forEach(b => {
            b.classList.remove('selected');
            b.setAttribute('aria-pressed', 'false');
    });
    btn.classList.add('selected');
    btn.setAttribute('aria-pressed', 'true');
    selectedTopic = btn.dataset.topic;
    selectedTopicDisplay.textContent = (getSubjectSettings(selectedTopic) || {}).name || topicNames[selectedTopic];
    refreshStudentSubjects();
    const subject = getSubjectSettings(selectedTopic);
    document.getElementById('subjectInstructions').textContent = subject ? subject.instructions : '';
    updateDurationPreview();
});

classSelectionButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const registeredClass = normalizeClassName(currentStudentClass);
        if (!studentVerified || normalizeClassName(btn.dataset.class) !== registeredClass) return;
        updateClassSelection(registeredClass);
    });
});

startBtn.addEventListener('click', startQuiz);
nextBtn.addEventListener('click', nextQuestion);
quitBtn.addEventListener('click', quitQuiz);
restartBtn.addEventListener('click', restartQuiz);
prevBtn.addEventListener('click', prevQuestion);
if (nextBtnSidebar) nextBtnSidebar.addEventListener('click', nextQuestion);
if (prevBtnSidebar) prevBtnSidebar.addEventListener('click', prevQuestion);

function clearCurrentAnswer() {
    if (!currentQuiz.length) return;
    selectedAnswers[currentQuestion] = null;
    persistInProgressAttempt();
    document.querySelectorAll('.option').forEach(option => {
        option.classList.remove('selected');
    });
    document.querySelectorAll('input[name="answer"]').forEach(radio => {
        radio.checked = false;
    });
    renderQuestionPalette();
}

if (clearAnswerBtn) clearAnswerBtn.addEventListener('click', clearCurrentAnswer);
if (clearAnswerSidebarBtn) clearAnswerSidebarBtn.addEventListener('click', clearCurrentAnswer);

if (questionSlider) {
questionSlider.addEventListener('input', (e) => {
    const targetQuestion = parseInt(e.target.value, 10) - 1;
    if (!Number.isNaN(targetQuestion) && targetQuestion !== currentQuestion && targetQuestion >= 0 && targetQuestion < currentQuiz.length) {
        currentQuestion = targetQuestion;
        displayQuestion();
    }
});
}

questionPalette.addEventListener('click', (event) => {
    const button = event.target.closest('[data-question-index]');
    if (!button) return;
    currentQuestion = Number(button.dataset.questionIndex);
    displayQuestion();
});

numQuestionsInput.addEventListener('input', updateDurationPreview);

function refreshStudentSubjects() {
    if (studentVerified) {
        const registeredStudent = findRegisteredStudent(currentStudentId);
        if (!registeredStudent) {
            studentVerified = false;
            studentName = '';
            currentStudentId = '';
            currentStudentKey = '';
            currentStudentClass = '';
            selectedTopic = '';
            selectedTopicDisplay.textContent = '';
            updateClassSelection('');
            studentExamOptions.hidden = true;
            verifiedStudentSummary.hidden = true;
            studentLoginMessage.textContent = 'Invalid Student ID. Please enter a registered Student ID.';
        } else {
            studentName = String(registeredStudent.name || '').trim();
            currentStudentClass = normalizeClassName(registeredStudent.className);
            selectedDifficulty = getDifficultyForClass(currentStudentClass);
            if (!selectedDifficulty) {
                studentVerified = false;
                studentName = '';
                currentStudentId = '';
                currentStudentKey = '';
                currentStudentClass = '';
                selectedTopic = '';
                selectedTopicDisplay.textContent = '';
                studentExamOptions.hidden = true;
                verifiedStudentSummary.hidden = true;
                updateClassSelection('');
                studentLoginMessage.textContent = 'The registered class is not supported for examinations.';
                return;
            }
            registeredStudent.className = currentStudentClass;
            verifiedStudentSummary.textContent = `${studentName} — ${currentStudentClass}`;
            updateClassSelection(currentStudentClass);
        }
    } else {
        updateClassSelection('');
    }
    const subjectsById = new Map(cbtSubjects.map(subject => [subject.id, subject]));
    Array.from(topicGrid.querySelectorAll('.topic-btn')).forEach(button => {
        if (!subjectsById.has(button.dataset.topic)) button.remove();
    });
    if (selectedTopic && (!subjectsById.has(selectedTopic) || !subjectsById.get(selectedTopic).isEnabled)) {
        selectedTopic = '';
        selectedTopicDisplay.textContent = '';
    }
    cbtSubjects.forEach(subject => {
        let button = Array.from(topicGrid.querySelectorAll('.topic-btn'))
            .find(existingButton => existingButton.dataset.topic === subject.id);
        if (!button) {
            button = document.createElement('button');
            button.type = 'button';
            button.className = 'topic-btn';
            button.dataset.topic = subject.id;
            topicGrid.appendChild(button);
        }
        button.textContent = subject.name;
        const levelQuestions = quizData[subject.id] && quizData[subject.id][selectedDifficulty];
        const hasQuestions = Array.isArray(levelQuestions) && levelQuestions.length > 0;
        const duration = getClassSubjectTimer(subject.id, currentStudentClass);
        const hasDuration = Number.isFinite(Number(duration)) && Number(duration) > 0;
        button.disabled = !studentVerified || !subject.isEnabled || !hasQuestions || !hasDuration;
        button.setAttribute('aria-pressed', String(subject.id === selectedTopic));
        button.classList.toggle('selected', subject.id === selectedTopic);
    });

    if (selectedTopic) {
        const selectedSubject = subjectsById.get(selectedTopic);
        selectedTopicDisplay.textContent = selectedSubject ? selectedSubject.name : '';
        document.getElementById('subjectInstructions').textContent = selectedSubject ? selectedSubject.instructions : '';
    } else {
        selectedTopicDisplay.textContent = '';
        document.getElementById('subjectInstructions').textContent = '';
    }
    if (studentVerified && registeredClassMessage) {
        const availableSubjectCount = cbtSubjects.filter(subject => {
            const questions = quizData[subject.id] && quizData[subject.id][selectedDifficulty];
            const duration = getClassSubjectTimer(subject.id, currentStudentClass);
            return subject.isEnabled && Array.isArray(questions) && questions.length > 0 &&
                Number.isFinite(Number(duration)) && Number(duration) > 0;
        }).length;
        if (availableSubjectCount === 0) {
            registeredClassMessage.textContent = `صفك المسجل: ${currentStudentClass} — لا توجد حالياً مواد بأسئلة ومدة اختبار مخصصة لهذا الصف. يرجى التواصل مع الإدارة.`;
        }
    }
    updateDurationPreview();
}

function updateClassSelection(registeredClass) {
    const normalizedClass = normalizeClassName(registeredClass);
    classSelectionButtons.forEach(button => {
        const isRegisteredClass = supportedClasses.includes(normalizedClass) &&
            normalizeClassName(button.dataset.class) === normalizedClass;
        button.disabled = !studentVerified || !normalizedClass || !isRegisteredClass;
        button.classList.toggle('selected', isRegisteredClass && studentVerified);
        button.setAttribute('aria-pressed', String(isRegisteredClass && studentVerified));
    });
    if (registeredClassMessage) {
        registeredClassMessage.textContent = studentVerified && normalizedClass
            ? `صفك المسجل: ${normalizedClass}`
            : '';
    }
}

refreshStudentSubjects();

const antiCheatSystem = {
    navigationAttemptCount: 0,
    maxAttemptsBeforeAutoSubmit: 3,
    navigationPreventionActive: false,
    isNavigationLocked: false,
    warningMessages: [],
    activeWarningModal: null,
    activeWarningInterval: null,
    tabSwitchPending: false,
    autoSubmitModal: null,
    autoSubmissionPending: false,
    autoSubmissionInProgress: false,
    handlers: {
        popstate: null,
        beforeunload: null,
        pagehide: null,
        visibilitychange: null,
        contextmenu: null,
        keydown: null
    },

    init() {
        if (examStarted && !examSubmitted) {
            this.navigationPreventionActive = true;
            this.attachGlobalListeners();
            this.blockBrowserNavigation();
        }
    },

    attachGlobalListeners() {
        this.handlers.popstate = (e) => this.handleNavigationAttempt('محاولة التنقل إلى الخلف/الأمام');
        this.handlers.beforeunload = (e) => this.handleBeforeUnload(e);
        this.handlers.pagehide = () => this.handlePageHide();
        this.handlers.visibilitychange = () => this.handleVisibilityChange();

        window.addEventListener('popstate', this.handlers.popstate);
        window.addEventListener('beforeunload', this.handlers.beforeunload);
        window.addEventListener('pagehide', this.handlers.pagehide);
        document.addEventListener('visibilitychange', this.handlers.visibilitychange);
    },

    handleNavigationAttempt(source) {
        if (!examStarted || examSubmitted || !this.navigationPreventionActive) return;

        history.pushState(null, null, window.location.href);
        this.navigationAttemptCount++;

        const attemptsLeft = Math.max(0, this.maxAttemptsBeforeAutoSubmit - this.navigationAttemptCount);
        if (this.navigationAttemptCount >= this.maxAttemptsBeforeAutoSubmit) {
            this.autoSubmitExam('تم اكتشاف العديد من محاولات الغش');
            return;
        }

        this.showCheatWarningModal(source, attemptsLeft);
    },

    handleBeforeUnload(e) {
        if (!examStarted || examSubmitted || !this.navigationPreventionActive) return;

        e.preventDefault();
        e.returnValue = '';
        this.finalizeInterruptedAttempt('تحديث الصفحة / إغلاق');
        return '';
    },

    handlePageHide() {
        if (!examStarted || examSubmitted || !this.navigationPreventionActive) return;
        this.finalizeInterruptedAttempt('تم إغلاق الصفحة أو تركها أثناء الامتحان');
    },

    handleVisibilityChange() {
        if (!examStarted || examSubmitted) return;

        if (document.visibilityState === 'hidden') {
            if (!this.navigationPreventionActive) return;
            if (!this.tabSwitchPending) this.navigationAttemptCount++;
            this.tabSwitchPending = true;
            return;
        }

        if (document.visibilityState !== 'visible') return;

        if (this.autoSubmissionPending) {
            this.performAutoSubmission(this.autoSubmitModal);
            return;
        }

        if (this.navigationPreventionActive && this.tabSwitchPending) {
            this.tabSwitchPending = false;
            const attemptsLeft = Math.max(0, this.maxAttemptsBeforeAutoSubmit - this.navigationAttemptCount);
            if (this.navigationAttemptCount >= this.maxAttemptsBeforeAutoSubmit) {
                this.autoSubmitExam('تم اكتشاف العديد من محاولات الغش');
                return;
            }
            this.showCheatWarningModal('تم تبديل التبويب. الرجاء العودة إلى نافذة الامتحان.', attemptsLeft);
        }
    },

    finalizeInterruptedAttempt(reason) {
        if (!examStarted || examSubmitted) return;
        if (this.isNavigationLocked) return;
        this.isNavigationLocked = true;
        this.navigationPreventionActive = false;
        persistInProgressAttempt();
        finishQuiz().catch(() => {
            showScreen('results');
        });
        this.clearActiveWarningModal();
        if (typeof reason === 'string' && reason) {
            console.log(`[ANTI-CHEAT] Finalizing interrupted exam: ${reason}`);
        }
    },

    showCheatWarningModal(message, attemptsLeft, countdownSeconds = 5) {
        if (!examStarted || examSubmitted || !this.navigationPreventionActive) return;
        if (this.activeWarningModal) return;

        const modalOverlay = document.createElement('div');
        modalOverlay.className = 'modal-overlay cheat-warning-modal';
        modalOverlay.innerHTML = `
            <div class="cheat-modal-content">
                <div class="cheat-icon">⚠️</div>
                <h2>تحذير: تم اكتشاف نشاط مشبوه</h2>
                <p class="cheat-message">${message}</p>
                <p class="cheat-message">محاولات متبقية: ${attemptsLeft}/${this.maxAttemptsBeforeAutoSubmit}</p>
                <div class="cheat-countdown">
                    <span id="warning-countdown">${countdownSeconds}</span>
                    <span>ثوانٍ متبقية</span>
                </div>
                <div class="cheat-progress">
                    <div class="cheat-progress-bar" id="warning-progress-bar"></div>
                </div>
            </div>
        `;

        document.body.appendChild(modalOverlay);
        modalOverlay.addEventListener('click', (e) => e.preventDefault());
        modalOverlay.addEventListener('keydown', (e) => e.preventDefault());
        modalOverlay.addEventListener('contextmenu', (e) => e.preventDefault());

        this.activeWarningModal = modalOverlay;
        let countdown = countdownSeconds;

        this.activeWarningInterval = setInterval(() => {
            countdown--;
            const countdownEl = modalOverlay.querySelector('#warning-countdown');
            const progressBar = modalOverlay.querySelector('#warning-progress-bar');

            if (countdownEl) countdownEl.textContent = String(countdown);
            if (progressBar) {
                const progress = ((countdownSeconds - countdown) / countdownSeconds) * 100;
                progressBar.style.width = `${progress}%`;
            }

            if (countdown <= 0) {
                this.clearActiveWarningModal();
            }
        }, 1000);
    },

    clearActiveWarningModal() {
        if (this.activeWarningInterval) {
            clearInterval(this.activeWarningInterval);
            this.activeWarningInterval = null;
        }
        if (this.activeWarningModal && this.activeWarningModal.parentNode) {
            this.activeWarningModal.remove();
        }
        this.activeWarningModal = null;
    },

    blockBrowserNavigation() {
        this.handlers.contextmenu = (e) => {
            if (examStarted && !examSubmitted) {
                e.preventDefault();
                return false;
            }
        };

        this.handlers.keydown = (e) => {
            if (!examStarted || examSubmitted) return;

            if ((e.altKey && e.key === 'ArrowLeft') || (e.key === 'Backspace' && e.target !== document.activeElement)) {
                e.preventDefault();
                this.handleNavigationAttempt('Backspace');
                return false;
            }

            if (e.key === 'F5') {
                e.preventDefault();
                this.handleNavigationAttempt('F5 (تحديث)');
                return false;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r') {
                e.preventDefault();
                this.handleNavigationAttempt('Ctrl+R (تحديث)');
                return false;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w') {
                e.preventDefault();
                this.handleNavigationAttempt('Ctrl+W (إغلاق التبويب)');
                return false;
            }
        };

        document.addEventListener('contextmenu', this.handlers.contextmenu);
        document.addEventListener('keydown', this.handlers.keydown);
    },

    autoSubmitExam(reason) {
        if (examSubmitted || this.autoSubmitModal) {
            console.log('[ANTI-CHEAT] Auto-submit already initiated, skipping duplicate');
            return;
        }

        console.log(`[ANTI-CHEAT] Cheating detected: ${reason}`);
        this.clearActiveWarningModal();

        const modalOverlay = document.createElement('div');
        modalOverlay.className = 'modal-overlay cheat-detection-modal';
        modalOverlay.innerHTML = `
            <div class="cheat-modal-content">
                <div class="cheat-icon">❌</div>
                <h2>تم اكتشاف غش!</h2>
                <p class="cheat-message">${reason}</p>
                <p class="cheat-message">سيتم تسليم الامتحان تلقائياً خلال 10 ثوانٍ...</p>
                <div class="cheat-countdown">
                    <span id="countdown-timer">10</span>
                    <span>ثوانٍ متبقية</span>
                </div>
                <div class="cheat-progress">
                    <div class="cheat-progress-bar" id="progress-bar"></div>
                </div>
            </div>
        `;

        document.body.appendChild(modalOverlay);
        this.autoSubmitModal = modalOverlay;
        modalOverlay.addEventListener('click', (e) => e.preventDefault());
        modalOverlay.addEventListener('keydown', (e) => e.preventDefault());
        modalOverlay.addEventListener('contextmenu', (e) => e.preventDefault());

        this.navigationPreventionActive = false;

        let countdown = 10;
        const countdownEl = modalOverlay.querySelector('#countdown-timer');
        const progressBar = modalOverlay.querySelector('#progress-bar');

        const countdownInterval = setInterval(() => {
            countdown--;
            if (countdownEl) countdownEl.textContent = String(countdown);
            if (progressBar) {
                const progress = ((10 - countdown) / 10) * 100;
                progressBar.style.width = `${progress}%`;
            }

            if (countdown <= 0) {
                clearInterval(countdownInterval);
                this.performAutoSubmission(modalOverlay);
            }
        }, 1000);
    },

    async performAutoSubmission(modalOverlay) {
        if (document.visibilityState !== 'visible') {
            this.autoSubmissionPending = true;
            return;
        }
        if (this.autoSubmissionInProgress) return;

        this.autoSubmissionPending = false;
        this.autoSubmissionInProgress = true;
        try {
            await finishQuiz();
            setTimeout(() => {
                if (modalOverlay && modalOverlay.parentNode) {
                    modalOverlay.remove();
                }
                this.autoSubmitModal = null;
                showScreen('results');
            }, 300);
        } catch (error) {
            console.error('[ANTI-CHEAT] Automatic submission failed', error);
            showScreen('results');
            if (modalOverlay && modalOverlay.parentNode) {
                modalOverlay.remove();
            }
            this.autoSubmitModal = null;
        }
    },

    disable() {
        this.navigationPreventionActive = false;
        this.navigationAttemptCount = 0;
        examSubmitted = true;
        this.clearActiveWarningModal();
    },

    cleanup() {
        if (this.handlers.popstate) {
            window.removeEventListener('popstate', this.handlers.popstate);
            this.handlers.popstate = null;
        }

        if (this.handlers.beforeunload) {
            window.removeEventListener('beforeunload', this.handlers.beforeunload);
            this.handlers.beforeunload = null;
        }

        if (this.handlers.pagehide) {
            window.removeEventListener('pagehide', this.handlers.pagehide);
            this.handlers.pagehide = null;
        }

        if (this.handlers.visibilitychange) {
            document.removeEventListener('visibilitychange', this.handlers.visibilitychange);
            this.handlers.visibilitychange = null;
        }

        if (this.handlers.contextmenu) {
            document.removeEventListener('contextmenu', this.handlers.contextmenu);
            this.handlers.contextmenu = null;
        }

        if (this.handlers.keydown) {
            document.removeEventListener('keydown', this.handlers.keydown);
            this.handlers.keydown = null;
        }

        this.clearActiveWarningModal();
        this.reset();
    },

    reset() {
        this.navigationAttemptCount = 0;
        this.isNavigationLocked = false;
        this.navigationPreventionActive = false;
        this.warningMessages = [];
        this.tabSwitchPending = false;
        this.autoSubmitModal = null;
        this.autoSubmissionPending = false;
        this.autoSubmissionInProgress = false;
    }
};

/**
 * Click wrapper for startQuiz.
 *
 * Disables the Start button for the whole (now asynchronous) start sequence so a
 * double click cannot create two attempt documents, and always re-enables it if
 * the exam did not actually begin.
 */
function startQuiz() {
    if (examStarted || examSubmitted || startBtn.disabled) return;
    startBtn.disabled = true;
    Promise.resolve()
        .then(runStartQuiz)
        .catch(error => {
            console.error('[cbt] exam start failed', error);
            alert('تعذر بدء الاختبار. يرجى المحاولة مرة أخرى.');
        })
        .then(() => {
            // Keep the button disabled while the exam screen is showing.
            if (!examStarted) startBtn.disabled = false;
        });
}

async function runStartQuiz() {
    antiCheatSystem.reset();
    // The exam cannot start until Firestore is initialized and the online data
    // load succeeded. This is the single gate that keeps the platform online-only.
    if (!cbtDataReady) {
        alert(cbtDataError || 'Exam data is still loading. Please wait a moment and try again.');
        return;
    }

    const registeredStudent = studentVerified && normalizeStudentId(studentIdInput.value) === normalizeStudentId(currentStudentId)
        ? findRegisteredStudent(currentStudentId)
        : null;
    if (!registeredStudent) {
        studentVerified = false;
        studentName = '';
        currentStudentId = '';
        currentStudentKey = '';
        currentStudentClass = '';
        selectedTopic = '';
        selectedTopicDisplay.textContent = '';
        studentExamOptions.hidden = true;
        verifiedStudentSummary.hidden = true;
        studentLoginMessage.textContent = studentIdInput.value.trim()
            ? 'Invalid Student ID. Please enter a registered Student ID.'
            : 'Please enter your Student ID.';
        refreshStudentSubjects();
        return;
    }
    studentName = String(registeredStudent.name || '').trim();
    currentStudentId = String(registeredStudent.studentId || registeredStudent.id).trim();
    currentStudentClass = normalizeClassName(registeredStudent.className);
    selectedDifficulty = getQuestionBankLevel(currentStudentClass);
    if (!selectedDifficulty) {
        studentVerified = false;
        studentExamOptions.hidden = true;
        updateClassSelection('');
        studentLoginMessage.textContent = 'The registered class is not supported for examinations.';
        return;
    }
    currentStudentKey = getStudentKey(currentStudentId);

    if (!selectedTopic) {
        alert('يرجى اختيار المادة')
        return;
    }

    const subjectSettings = getSubjectSettings(selectedTopic);
    if (!subjectSettings || !subjectSettings.isEnabled) {
        alert('THIS EXAM IS CURRENTLY DISABLED.');
        refreshStudentSubjects();
        return;
    }
    const configuredDuration = getClassSubjectTimer(selectedTopic, currentStudentClass);
    if (!Number.isFinite(Number(configuredDuration)) || Number(configuredDuration) < 1) {
        alert('مدة الاختبار غير محددة لهذا الصف والمادة. يرجى التواصل مع الإدارة.');
        return;
    }

    const classLevel = currentStudentClass;

    // Ask Firestore (via the public status marker) whether this student already
    // has an attempt for this subject. This is the authoritative check: the local
    // arrays start empty, so a page reload cannot be used to retake an exam.
    let existingStatus = null;
    try {
        existingStatus = await window.cbtBackend.readAttemptStatus(currentStudentId, selectedTopic);
    } catch (error) {
        console.error('[cbt] could not read the attempt status', error);
        alert('تعذر التحقق من محاولاتك السابقة. تحقق من اتصال الإنترنت وحاول مرة أخرى.');
        return;
    }

    if (existingStatus && existingStatus.status === 'Completed') {
        alert('You have already completed this examination. لقد أكملت هذا الامتحان من قبل.');
        return;
    }

    const localCompletedAttempt = findStudentSubjectAttempt(cbtAttempts, currentStudentId, selectedTopic, 'Completed');
    if (localCompletedAttempt) {
        alert('You have already completed this examination. لقد أكملت هذا الامتحان من قبل.');
        return;
    }

    // An attempt left 'In Progress' on the server cannot be resumed safely: the
    // questions and timer live only in this browser. Finalize it so it counts,
    // and do not allow a retake.
    if (existingStatus && existingStatus.status === 'In Progress') {
        const staleAttemptId = window.cbtBackend.buildAttemptId(currentStudentId, selectedTopic);
        const staleAttempt = cbtAttempts.find(entry => entry.id === staleAttemptId) || {
            id: staleAttemptId,
            studentKey: currentStudentKey,
            studentName,
            studentId: currentStudentId,
            className: classLevel,
            class: classLevel,
            subjectId: selectedTopic,
            subject: subjectSettings.name,
            subjectName: subjectSettings.name,
            totalQuestions: 0,
            status: 'In Progress',
            dateStarted: new Date().toISOString()
        };
        const finalizedAttempt = {
            ...staleAttempt,
            status: 'Completed',
            score: Number(staleAttempt.score) || 0,
            percentage: Number(staleAttempt.percentage) || 0,
            timeUsed: staleAttempt.timeUsed || '00:00',
            dateCompleted: new Date().toISOString(),
            timestamp: new Date().toISOString()
        };
        cbtAttempts = cbtAttempts.filter(attempt => attempt.id !== staleAttemptId).concat(finalizedAttempt);
        cbtResults = cbtResults.filter(result => result.id !== staleAttemptId).concat(finalizedAttempt);
        try {
            await queueAttemptWrite(finalizedAttempt);
        } catch (error) {
            console.error('[cbt] could not finalize the interrupted attempt', error);
        }
        alert('A previous attempt for this exam was interrupted and has already been finalized. You cannot retake it.');
        return;
    }

    let numQuestion = Number.parseInt(numQuestionsInput.value, 10);
    if (!Number.isInteger(numQuestion) || numQuestion < 5 || numQuestion > 60) {
        alert('يرجى إدخال عدد بين 5 و 60!');
        return;
    }

    const topic = quizData[selectedTopic];
    const topicQuestions = topic && topic[selectedDifficulty];
    if (!Array.isArray(topicQuestions) || topicQuestions.length === 0) {
        alert('لا توجد أسئلة متاحة للمادة والمرحلة المحددتين. يرجى اختيار مادة أخرى.');
        return;
    }
    if (numQuestion > topicQuestions.length) {
        numQuestion = topicQuestions.length;
        numQuestionsInput.value = String(numQuestion);
        updateDurationPreview();
    }
    if (topicQuestions.some(question => !question || typeof question.q !== 'string' ||
        !Array.isArray(question.opts) || question.opts.length !== 4 ||
        !Number.isInteger(question.ans) || question.ans < 0 || question.ans >= question.opts.length)) {
        alert('تعذر بدء الاختبار بسبب مشكلة في بيانات الأسئلة. يرجى إبلاغ مسؤول النظام.');
        return;
    }

    currentQuiz = [];

    while (currentQuiz.length < numQuestion && currentQuiz.length < topicQuestions.length) {
        const randomQuestion = topicQuestions[Math.floor(Math.random() * topicQuestions.length)];
        if (!currentQuiz.includes(randomQuestion)) {
            currentQuiz.push(randomQuestion);
        }
    }

    // Shuffle options ONLY once per question set
    currentQuiz = currentQuiz.map(q => {
        const shuffled = q.opts
            .map((option, index) => ({ option, originalIndex: index }))
            .sort(() => Math.random() - 0.5);

        return {
            ...q,
            shuffledOptions: shuffled
        };
    });

    currentQuestion = 0;
    score = 0;
    selectedAnswers = new Array(currentQuiz.length).fill(null);
    visitedQuestions = new Array(currentQuiz.length).fill(false);
    startTime = Date.now();

    const subjectTimerMinutes = getClassSubjectTimer(selectedTopic, currentStudentClass);
    timeRemaining = Math.max(1, Number(subjectTimerMinutes) || cbtSettings.defaultDuration) * 60;
    // Deterministic ID: one attempt document per student + subject. This is what
    // lets the rules block a duplicate create and lock the attempt once done.
    currentAttemptId = window.cbtBackend.buildAttemptId(currentStudentId, selectedTopic);
    const pendingAttempt = {
        id: currentAttemptId,
        studentKey: currentStudentKey,
        studentName,
        studentId: currentStudentId,
        name: studentName,
        className: classLevel,
        class: classLevel,
        subjectId: selectedTopic,
        subject: subjectSettings.name,
        subjectName: subjectSettings.name,
        status: 'In Progress',
        score: 0,
        totalQuestions: currentQuiz.length,
        percentage: 0,
        dateStarted: new Date().toISOString(),
        timestamp: new Date().toISOString(),
        timeUsed: '00:00',
        durationMinutes: subjectTimerMinutes
    };
    cbtAttempts = cbtAttempts.filter(attempt => attempt.id !== currentAttemptId).concat(pendingAttempt);
    cbtResults = cbtResults.filter(result => result.id !== currentAttemptId).concat(pendingAttempt);
    // Firestore is the authoritative store. A failed write means we cannot record
    // the attempt, so the exam must NOT start (no offline submission).
    let attemptPersisted = false;
    try {
        await queueAttemptWrite(pendingAttempt);
        attemptPersisted = true;
    } catch (error) {
        console.error('[cbt] could not persist the attempt to Firestore', error);
        cbtDataReady = false;
        alert(cbtDataError || 'تعذر حفظ محاولة الاختبار. تحقق من اتصال الإنترنت وحاول مرة أخرى.');
    }
    if (!attemptPersisted) {
        cbtAttempts = cbtAttempts.filter(attempt => attempt.id !== currentAttemptId);
        cbtResults = cbtResults.filter(result => result.id !== currentAttemptId);
        currentAttemptId = '';
        return;
    }
    examStarted = true;
    examSubmitted = false;
    completedAttemptSaved = false;
    if (toggleReviewBtn) {
        toggleReviewBtn.hidden = true;
        toggleReviewBtn.disabled = true;
        toggleReviewBtn.setAttribute('aria-expanded', 'false');
    }
    if (quizReview) {
        quizReview.hidden = true;
        quizReview.replaceChildren();
    }
    startTimer();

    tabSwitchCount = 0;
    antiCheatSystem.init(); // Initialize anti-cheat protection
    showScreen('quiz');
    quitBtn.disabled = false;
    if (toggleReviewBtn) toggleReviewBtn.disabled = true;
    selectedClassDisplay.textContent = currentStudentClass;
    displayQuestion();
    document.getElementById('studentNameDisplay').textContent = studentName;
    document.getElementById('selectedTopicDisplay').textContent = subjectSettings.name;
}
function startTimer() {
    if (!examStarted || examSubmitted || timerInterval !== null) return;
    const timerEl = document.getElementById('timer');
    const examDeadline = Date.now() + timeRemaining * 1000;

    const updateTimer = () => {
        timeRemaining = Math.max(0, Math.ceil((examDeadline - Date.now()) / 1000));
        const minutes = Math.floor(timeRemaining / 60);
        const seconds = timeRemaining % 60;
        const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        timerEl.textContent = formattedTime;
        const examTimerValue = document.getElementById('examTimerValue');
        if (examTimerValue) examTimerValue.textContent = formattedTime;
        timerEl.classList.toggle('warning', timeRemaining <= 30);

        if (timeRemaining === 0) {
            clearInterval(timerInterval);
            timerInterval = null;
            finishQuiz();
        }
    };

    updateTimer();
    if (timeRemaining === 0) return;
    timerInterval = setInterval(() => {
        if (!examStarted || examSubmitted) {
            clearInterval(timerInterval);
            timerInterval = null;
            return;
        }
        updateTimer();
    }, 1000);
}

function displayQuestion() {
    const question = currentQuiz[currentQuestion];
    if (!question) return;
    visitedQuestions[currentQuestion] = true;

    document.getElementById('questionText').textContent = question.q;
    document.getElementById('currentQuestion').textContent = currentQuestion + 1;
    document.getElementById('totalQuestions').textContent = currentQuiz.length;
    const subjectCardName = document.getElementById('subjectCardName');
    if (subjectCardName) {
        const subjectSettings = getSubjectSettings(selectedTopic);
        subjectCardName.textContent = subjectSettings ? subjectSettings.name : '';
    }
    updateExamStatistics();
    updateProgressBar(currentQuestion + 1, currentQuiz.length);

    // Sync slider
    if (questionSlider) {
        questionSlider.value = currentQuestion + 1;
        questionSlider.max = currentQuiz.length;
    }

    // Update class display
    selectedClassDisplay.textContent = currentStudentClass;

    const optionsContainer = document.getElementById('options');
    optionsContainer.innerHTML = '';

    const shuffledOptions = question.shuffledOptions;

    shuffledOptions.forEach(({ option, originalIndex }, displayIndex) => {
        const optionWrapper = document.createElement('label');
        optionWrapper.className = 'option';

        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'answer';
        radio.value = originalIndex;
        radio.setAttribute('aria-label', option);

        if (selectedAnswers[currentQuestion] === originalIndex) {
            radio.checked = true;
            optionWrapper.classList.add('selected');
        }

        radio.addEventListener('change', () => {
            selectedAnswers[currentQuestion] = originalIndex;
            persistInProgressAttempt();
            document.querySelectorAll('.option').forEach(opt => {
                opt.classList.remove('selected');
            });

            optionWrapper.classList.add('selected');
            renderQuestionPalette();

            // Show prompt if this is the last question
            if (currentQuestion === currentQuiz.length - 1) {
                setTimeout(() => {
                    alert('لقد أجبت على السؤال الأخير. انقر على "تسليم الاختبار" عند الاستعداد.');
                }, 500);
            }
        });

        const textSpan = document.createElement('span');
        textSpan.textContent = option;
        const optionLetter = document.createElement('span');
        optionLetter.className = 'option-letter';
        optionLetter.textContent = `${String.fromCharCode(65 + displayIndex)}.`;

        optionWrapper.appendChild(radio);
        optionWrapper.appendChild(optionLetter);
        optionWrapper.appendChild(textSpan);

        optionsContainer.appendChild(optionWrapper);
    });

    // Previous button control
    if (prevBtn) {
        prevBtn.disabled = currentQuestion === 0;
    }
    if (prevBtnSidebar) {
        prevBtnSidebar.disabled = currentQuestion === 0;
    }
    if (nextBtnSidebar) {
        nextBtnSidebar.disabled = currentQuestion === currentQuiz.length - 1;
    }
    renderQuestionPalette();
}

function renderQuestionPalette() {
    if (!questionPalette) return;
    const fragment = document.createDocumentFragment();
    let answeredCount = 0;

    currentQuiz.forEach((question, index) => {
        const isCurrent = index === currentQuestion;
        const isAnswered = selectedAnswers[index] !== null && selectedAnswers[index] !== undefined;
        if (isAnswered) answeredCount++;

        const state = isCurrent ? 'current' : isAnswered ? 'answered' : visitedQuestions[index] ? 'visited' : 'unanswered';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `palette-question ${state}`;
        button.dataset.questionIndex = index;
        button.textContent = String(index + 1);
        button.setAttribute('aria-label', `السؤال ${index + 1}: ${isAnswered ? 'تمت الإجابة' : visitedQuestions[index] ? 'تمت الزيارة دون إجابة' : 'لم تتم زيارته'}`);
        button.setAttribute('aria-pressed', String(isCurrent));
        if (isCurrent) button.setAttribute('aria-current', 'step');
        fragment.appendChild(button);
    });

    questionPalette.replaceChildren(fragment);
    if (paletteProgress) paletteProgress.textContent = `تمت الإجابة عن ${answeredCount} من ${currentQuiz.length}`;
    updateExamStatistics();
}

function updateExamStatistics() {
    if (!currentQuiz.length) return;
    const answeredCount = selectedAnswers.filter(answer => answer !== null && answer !== undefined).length;
    const unansweredCount = currentQuiz.length - answeredCount;
    const totalElement = document.getElementById('examTotalCount');
    const answeredElement = document.getElementById('examAnsweredCount');
    const unansweredElement = document.getElementById('examUnansweredCount');
    if (totalElement) totalElement.textContent = String(currentQuiz.length);
    if (answeredElement) answeredElement.textContent = String(answeredCount);
    if (unansweredElement) unansweredElement.textContent = String(unansweredCount);
}

function updateDurationPreview() {
    if (!durationPreview) return;
    const count = Number.parseInt(numQuestionsInput.value, 10);
    if (!Number.isInteger(count) || count < 1) {
        durationPreview.textContent = 'أدخل عدداً صحيحاً من الأسئلة.';
        return;
    }
    const availableQuestions = selectedTopic && quizData[selectedTopic] && quizData[selectedTopic][selectedDifficulty]
        ? quizData[selectedTopic][selectedDifficulty].length
        : 60;
    const configuredDuration = getClassSubjectTimer(selectedTopic, currentStudentClass);
    if (selectedTopic && (!Number.isFinite(Number(configuredDuration)) || Number(configuredDuration) < 1)) {
        durationPreview.textContent = 'لم تحدد الإدارة مدة الاختبار لهذه المادة والصف بعد.';
        return;
    }
    const minutes = Math.max(1, Number(configuredDuration) || Number(cbtSettings.defaultDuration) || 30);
    const formatArabic = value => new Intl.NumberFormat('ar').format(value);
    const durationText = `مدة الاختبار: ${formatArabic(minutes)} دقيقة.`;
    durationPreview.textContent = count > availableQuestions
        ? `المتاح لهذه المادة ${formatArabic(availableQuestions)} سؤالاً كحد أقصى. ${durationText}`
        : durationText;
}

function showTemporaryQuizMessage(message) {
    if (!quizMessageEl) return;
    quizMessageEl.textContent = message;
    clearTimeout(showTemporaryQuizMessage.timeoutId);
    showTemporaryQuizMessage.timeoutId = setTimeout(() => {
        quizMessageEl.textContent = '';
    }, 3500);
}

function nextQuestion() {
    if (currentQuestion < currentQuiz.length - 1) {
        currentQuestion++;
        displayQuestion();
    } else {
        showTemporaryQuizMessage('لقد وصلت إلى السؤال الأخير. استخدم زر تسليم الامتحان عندما تكون جاهزاً.');
    }
}

async function finishQuiz() {

    if (!examStarted || examSubmitted || !currentQuiz.length) return;
    examSubmitted = true;
    antiCheatSystem.disable();

    clearInterval(timerInterval);
    timerInterval = null;
    examStarted = false;

    calculateScore();
    // Await the Firestore write so the student is told the truth about whether
    // their result was actually recorded. A failed write is reported as a
    // failure, never as a silent success.
    const resultSaved = await saveCompletedAttempt(studentName, score, currentStudentClass, currentQuiz.length);
    completedAttemptSaved = resultSaved;
    document.getElementById('saveStatus').textContent = resultSaved
        ? (cbtSettings.allowResults ? 'تم حفظ النتيجة بنجاح.' : 'تم حفظ النتيجة، وسيتم إعلانها من إدارة المدرسة.')
        : 'تعذر حفظ النتيجة. تحقق من اتصال الإنترنت وأبلغ مسؤول الاختبار فوراً.';
    if (toggleReviewBtn) {
        toggleReviewBtn.hidden = !cbtSettings.allowAnswerReview || !resultSaved;
        toggleReviewBtn.disabled = !resultSaved;
        toggleReviewBtn.textContent = 'مراجعة الإجابات';
        toggleReviewBtn.setAttribute('aria-expanded', 'false');
    }
    if (quizReview) quizReview.hidden = true;
    restartBtn.disabled = false;
    resultsScreen.classList.toggle('results-hidden', !cbtSettings.allowResults);
    showScreen('results');

    antiCheatSystem.disable();
    antiCheatSystem.reset();
    antiCheatSystem.cleanup();

}

function calculateScore() {
    if (!currentQuiz.length || selectedAnswers.length !== currentQuiz.length) return;
    score = 0;
    selectedAnswers.forEach((answer, index) => {
        if (answer === currentQuiz[index].ans) {
            score++;
        }
    });

    const answeredCount = selectedAnswers.filter(answer => answer !== null && answer !== undefined).length;
    const unansweredCount = currentQuiz.length - answeredCount;
    const percentage = Math.round((score / currentQuiz.length) * 100);
    const timeTaken = Math.floor((Date.now() - startTime) / 1000);
    const minutes = Math.floor(timeTaken / 60);
    const seconds = timeTaken % 60;

    let message = '';
    let passed = false;
    if (percentage === 100) {
        message = `🌟 Excellent Performance!<br>Grade: A (Distinction)`;
        passed = true;
    } else if (percentage >= 80) {
        message = `🎉 Very Good Performance.<br>Grade: A`;
        passed = true;
    } else if (percentage >= 70) {
        message = `👍 Good Performance.<br>Grade: B`;
        passed = true;
    } else if (percentage >= 60) {
        message = `✔ Fair Performance.<br>Grade: C`;
        passed = true;
    } else if (percentage >= 50) {
        message = `⚠ Pass.<br>Grade: D`;
        passed = true;
    } else {
        message = `❌ Fail.<br>Grade: F`;
        passed = false;
    }
    const passingScore = Number.isFinite(Number(cbtSettings.passingScore))
        ? Number(cbtSettings.passingScore)
        : 50;
    passed = percentage >= passingScore;
    if (!passed) message = '❌ Fail.<br>Grade: F';
    else if (percentage < 50) message = '⚠ Pass.<br>Grade: D';
    document.getElementById('finalScore').textContent = `${score}/${currentQuiz.length}`;
    document.getElementById('scoreMessage').innerHTML = message;
    document.getElementById('correctCount').textContent = score;
    document.getElementById('wrongCount').textContent = answeredCount - score;
    document.getElementById('answeredCount').textContent = answeredCount;
    document.getElementById('unansweredCount').textContent = unansweredCount;
    document.getElementById('percentage').textContent = `${percentage}%`;
    document.getElementById('timeTaken').textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    const subjectSettings = getSubjectSettings(selectedTopic);
    document.getElementById('topicResult').textContent = subjectSettings
        ? subjectSettings.name
        : topicNames[selectedTopic] || selectedTopic.charAt(0).toUpperCase() + selectedTopic.slice(1);

    document.getElementById('studentNameResult').textContent = studentName || 'N/A';
    document.getElementById('classResult').textContent = currentStudentClass;
    document.getElementById('saveStatus').textContent = 'جارٍ حفظ النتيجة...';

    // Play sound and show effect
    setTimeout(() => {
        if (passed) {
            launchConfetti();
            const passSound = document.getElementById('passSound');
            if (passSound) {
                passSound.pause();
                passSound.currentTime = 0;
                passSound.volume = 1;
                passSound.play().catch(() => { });
            }
        } else if (!passed) {
            if (typeof launchFailEffect === 'function') launchFailEffect();
            const failSound = document.getElementById('failSound');
            if (failSound) {
                failSound.pause();
                failSound.currentTime = 0;
                failSound.volume = 1;
                failSound.play().catch(() => { });
            }
        }
    }, 100);
}

async function saveCompletedAttempt(name, score, classLevel, totalQuestions) {
    const answeredCount = selectedAnswers.filter(answer => answer !== null && answer !== undefined).length;
    const timeTaken = Math.floor((Date.now() - startTime) / 1000);
    const timeUsed = `${String(Math.floor(timeTaken / 60)).padStart(2, '0')}:${String(timeTaken % 60).padStart(2, '0')}`;
    const subjectSettings = getSubjectSettings(selectedTopic);
    const scoreData = {
        id: currentAttemptId,
        studentKey: currentStudentKey,
        studentName: name,
        studentId: currentStudentId,
        name,
        class: classLevel,
        className: classLevel,
        subject: subjectSettings ? subjectSettings.name : selectedTopic,
        subjectId: selectedTopic,
        subjectName: subjectSettings ? subjectSettings.name : selectedTopic,
        score,
        percentage: Math.round((score / totalQuestions) * 100),
        totalQuestions,
        answeredCount,
        unansweredCount: totalQuestions - answeredCount,
        status: 'Completed',
        timeUsed,
        durationMinutes: getClassSubjectTimer(selectedTopic, currentStudentClass),
        timestamp: new Date().toISOString()
    };

    cbtAttempts = cbtAttempts.map(attempt => attempt.id === currentAttemptId
        ? { ...attempt, ...scoreData, dateCompleted: scoreData.timestamp }
        : attempt);
    cbtResults = cbtResults.filter(result => result.id !== currentAttemptId).concat(scoreData);

    // Firestore is authoritative. Scoring is client-side (documented, accepted
    // risk); what the rules guarantee is that once this write lands with status
    // 'Completed' the student can never edit it again.
    try {
        await queueAttemptWrite({ ...scoreData, dateCompleted: scoreData.timestamp });
        return true;
    } catch (error) {
        console.error('[cbt] could not save the completed attempt to Firestore', error);
        return false;
    }
}

function quitQuiz() {
    const confirmSubmit = confirm('هل أنت متأكد من أنك تريد تسليم امتحانك؟ لا يمكنك تغيير إجاباتك بعد التسليم.');
    if (confirmSubmit) {
        finishQuiz();
    }
}

function restartQuiz() {
    // === CLEANUP ANTI-CHEAT FIRST ===
    antiCheatSystem.cleanup();
    antiCheatSystem.reset();

    studentName = '';
    document.getElementById('studentNameDisplay').textContent = '';
    currentStudentClass = '';
    studentVerified = false;
    studentExamOptions.hidden = true;
    verifiedStudentSummary.hidden = true;
    studentLoginMessage.textContent = '';
    tabSwitchCount = 0;
    examSubmitted = false;
    examStarted = false;
    completedAttemptSaved = false;
    document.body.style.pointerEvents = ''; // Unlock interaction

    currentQuiz = [];
    currentQuestion = 0;
    score = 0;
    selectedTopic = '';
    selectedTopicDisplay.textContent = '';
    selectedDifficulty = 'medium';
    selectedAnswers = [];
    visitedQuestions = [];
    timeRemaining = 0;
    clearInterval(timerInterval);
    timerInterval = null;
    if (toggleReviewBtn) {
        toggleReviewBtn.disabled = true;
        toggleReviewBtn.hidden = true;
        toggleReviewBtn.setAttribute('aria-expanded', 'false');
    }
    document.getElementById('saveStatus').textContent = '';
    quizReview.hidden = true;
    quizReview.replaceChildren();
    if (toggleReviewBtn) toggleReviewBtn.textContent = 'مراجعة الإجابات';

    // Reset UI
    document.querySelectorAll('.topic-btn').forEach(btn => {
        btn.classList.remove('selected');
        btn.setAttribute('aria-pressed', 'false');
    });
    numQuestionsInput.value = String(cbtSettings.numberOfQuestions || 40);
    restartBtn.disabled = true;
    studentIdInput.value = '';
    currentStudentId = '';
    currentStudentKey = '';
    currentStudentClass = '';
    currentAttemptId = '';
    studentVerified = false;
    startBtn.disabled = false;
    updateClassSelection('');
    resultsScreen.classList.remove('results-hidden');
    // === END ADD ===

    showScreen('start');
    refreshStudentSubjects();
    updateDurationPreview();
    antiCheatSystem.cleanup();

}

function showScreen(screen) {
    startScreen.classList.remove('active');
    quizScreen.classList.remove('active');
    resultsScreen.classList.remove('active');

    if (screen === 'start') startScreen.classList.add('active');
    else if (screen === 'quiz') quizScreen.classList.add('active');
    else if (screen === 'results') resultsScreen.classList.add('active');

}

function launchConfetti() {
    const canvas = document.getElementById('confettiCanvas');
    const ctx = canvas.getContext('2d');

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const confettiPieces = [];
    const colors = [
        '#4F46E5', // Indigo  
        '#ffd000', // Soft Blue  
        '#8B5CF6', // Purple  
        '#FFD700', // Gold  
        '#F9FAFB', // Soft White  
    ];
    for (let i = 0; i < 150; i++) {
        confettiPieces.push({
            x: Math.random() * canvas.width,  // random across top
            y: -20,                            // start above screen
            size: Math.random() * 8 + 4,
            color: colors[Math.floor(Math.random() * colors.length)],
            speedX: (Math.random() - 0.5) * 2,  // small side movement
            speedY: Math.random() * 3 + 2,     // falling speed
            gravity: 0.05,
            rotation: Math.random() * 360
        });
    }

    function update() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        confettiPieces.forEach((piece, index) => {
            piece.speedY += piece.gravity;
            piece.x += piece.speedX;
            piece.y += piece.speedY;
            piece.rotation += 5;

            ctx.save();
            ctx.translate(piece.x, piece.y);
            ctx.rotate(piece.rotation * Math.PI / 180);
            ctx.fillStyle = piece.color;
            ctx.beginPath();
            ctx.arc(0, 0, piece.size / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            if (piece.y > canvas.height) {
                confettiPieces.splice(index, 1);
            }
        });

        if (confettiPieces.length > 0) {
            requestAnimationFrame(update);
        } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    update();
}

const guidelineModal = document.getElementById('guidelineModal');
const confirmBtn = document.getElementById('confirmGuidelines');

if (confirmBtn && guidelineModal) {
    confirmBtn.addEventListener('click', () => {
        guidelineModal.style.display = 'none';
    });
}

const toggleReviewBtn = document.getElementById('toggleReviewBtn');
const quizReview = document.getElementById('quizReview');

if (toggleReviewBtn && quizReview) {
    toggleReviewBtn.addEventListener('click', () => {
        if (!examSubmitted || !completedAttemptSaved || !cbtSettings.allowAnswerReview) return;
        const isVisible = !quizReview.hidden;
        if (isVisible) {
            quizReview.hidden = true;
            toggleReviewBtn.textContent = 'مراجعة الإجابات';
        } else {
            renderQuizReview();
            quizReview.hidden = false;
            toggleReviewBtn.textContent = 'إخفاء المراجعة';
        }
        toggleReviewBtn.setAttribute('aria-expanded', String(!isVisible));
    });
}

function renderQuizReview() {
    if (!quizReview || !examSubmitted || !completedAttemptSaved || !cbtSettings.allowAnswerReview) return;
    quizReview.innerHTML = '';

    currentQuiz.forEach((question, qIndex) => {
        const questionWrapper = document.createElement('div');
        const selected = selectedAnswers[qIndex];
        const isAnswered = selected !== null && selected !== undefined;
        const isCorrect = isAnswered && selected === question.ans;
        questionWrapper.className = `quiz-review-question ${isCorrect ? 'review-correct' : isAnswered ? 'review-incorrect' : 'review-unanswered'}`;

        const questionTitle = document.createElement('div');
        questionTitle.textContent = `${qIndex + 1}. ${question.q}`;
        questionTitle.className = 'quiz-review-title';
        questionWrapper.appendChild(questionTitle);

        const questionStatus = document.createElement('p');
        questionStatus.className = 'quiz-review-status';
        questionStatus.textContent = isCorrect
            ? 'إجابة صحيحة'
            : isAnswered
                ? 'إجابة خاطئة'
                : 'لم تتم الإجابة';
        questionWrapper.appendChild(questionStatus);

        question.opts.forEach((option, oIndex) => {
            const optionDiv = document.createElement('div');
            const isSelected = oIndex === selected;
            const isAnswer = oIndex === question.ans;
            optionDiv.className = 'quiz-review-option';
            if (isAnswer) optionDiv.classList.add('review-option-correct');
            if (isSelected) optionDiv.classList.add('review-option-selected');
            if (isSelected && !isAnswer) optionDiv.classList.add('review-option-wrong');

            const letter = document.createElement('span');
            letter.className = 'quiz-review-letter';
            letter.textContent = String.fromCharCode(65 + oIndex);

            const optionText = document.createElement('span');
            optionText.className = 'quiz-review-option-text';
            optionText.textContent = option;

            const markers = document.createElement('span');
            markers.className = 'quiz-review-markers';
            if (isSelected) {
                const selectedMarker = document.createElement('span');
                selectedMarker.textContent = 'إجابتك';
                selectedMarker.className = isAnswer ? 'review-marker-correct' : 'review-marker-wrong';
                markers.appendChild(selectedMarker);
            }
            if (isAnswer) {
                const correctMarker = document.createElement('span');
                correctMarker.textContent = 'الإجابة الصحيحة';
                correctMarker.className = 'review-marker-correct';
                markers.appendChild(correctMarker);
            }

            optionDiv.append(letter, optionText, markers);
            questionWrapper.appendChild(optionDiv);
        });

        quizReview.appendChild(questionWrapper);
    });
}


function prevQuestion() {
    if (currentQuestion > 0) {
        currentQuestion--;
        displayQuestion();
    }
}
