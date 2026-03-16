// ============================================
// GeoGuru - Main Application Controller
// ============================================

// State
let game = new GeoGame();
let daily = new DailyChallenge();
let playerData = loadPlayerData();
let currentScreen = 'screen-home';
let ambassadorTimeout = null;
let lastGameMode = 'capitals';

// ---- Initialization ----
document.addEventListener('DOMContentLoaded', () => {
    initParticles();
    updateHomeStats();
    generateLeaderboard();
    checkDailyBadge();

    // Ambassador greeting after short delay
    setTimeout(() => {
        ambassadorSpeak('greeting');
    }, 1500);

    // Daily input enter key
    const dailyInput = document.getElementById('daily-input');
    if (dailyInput) {
        dailyInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') submitDailyGuess();
            updateLetterBoxes();
        });
        dailyInput.addEventListener('input', updateLetterBoxes);
    }
});

// ---- Screen Navigation ----
function showScreen(screenId) {
    // Hide current
    const current = document.querySelector('.screen.active');
    if (current) {
        current.classList.remove('active');
        setTimeout(() => { current.style.display = 'none'; }, 400);
    }

    // Show new
    setTimeout(() => {
        const next = document.getElementById(screenId);
        next.style.display = 'flex';
        requestAnimationFrame(() => {
            next.classList.add('active');
        });
        currentScreen = screenId;
    }, 100);
}

// ---- Player Data ----
function loadPlayerData() {
    try {
        const data = JSON.parse(localStorage.getItem('geoguru_player'));
        return data || getDefaultPlayerData();
    } catch {
        return getDefaultPlayerData();
    }
}

function getDefaultPlayerData() {
    return {
        xp: 0,
        gamesPlayed: 0,
        totalCorrect: 0,
        totalQuestions: 0,
        bestStreak: 0,
        dayStreak: 0,
        lastPlayDate: null,
        dailyCompleted: {},
        whatsappPhone: null,
        whatsappTime: '08:00',
        whatsappEnabled: false,
    };
}

function savePlayerData() {
    localStorage.setItem('geoguru_player', JSON.stringify(playerData));
}

function loadSettings() {
    try {
        return JSON.parse(localStorage.getItem('geoguru_settings')) || {};
    } catch {
        return {};
    }
}

function saveSetting(key, value) {
    const settings = loadSettings();
    settings[key] = value;
    localStorage.setItem('geoguru_settings', JSON.stringify(settings));

    // Update corresponding input
    const el = document.getElementById('setting-' + key);
    if (el) {
        if (el.type === 'checkbox') el.checked = value;
        else el.value = value;
    }
}

function updateHomeStats() {
    document.getElementById('home-streak').textContent = playerData.dayStreak;
    document.getElementById('home-xp').textContent = playerData.xp;
    const rank = getRank(playerData.xp);
    document.getElementById('home-rank').textContent = rank.emoji + ' ' + rank.name;
}

function getRank(xp) {
    let rank = RANKS[0];
    for (const r of RANKS) {
        if (xp >= r.minXP) rank = r;
    }
    return rank;
}

// ---- Start Game ----
function startGame(mode) {
    lastGameMode = mode;
    game.init(mode);
    showScreen('screen-game');
    setTimeout(() => renderQuestion(), 300);
    playSound('start');
}

function renderQuestion() {
    const q = game.getCurrentQuestion();
    if (!q) return showResults();

    // Update progress
    const total = game.questions.length;
    const current = game.currentIndex + 1;
    document.getElementById('progress-fill').style.width = `${((current - 1) / total) * 100}%`;
    document.getElementById('question-counter').textContent = `${current}/${total}`;
    document.getElementById('game-score').textContent = game.score;

    // Question
    const flagEl = document.getElementById('question-flag');
    if (q.showFlag) {
        flagEl.textContent = q.flag;
        flagEl.classList.remove('hidden');
    } else {
        flagEl.classList.add('hidden');
    }
    document.getElementById('question-text').textContent = q.text;
    document.getElementById('question-hint').classList.add('hidden');

    // Options
    const container = document.getElementById('options-container');
    container.innerHTML = '';
    const letters = ['A', 'B', 'C', 'D'];
    q.options.forEach((option, i) => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.innerHTML = `<span class="option-letter">${letters[i]}</span><span>${option}</span>`;
        btn.addEventListener('click', () => handleAnswer(option, btn));
        container.appendChild(btn);
    });

    // Hide overlay
    document.getElementById('answer-overlay').classList.add('hidden');

    // Update streak indicator
    if (game.streak >= 2) {
        const si = document.getElementById('streak-indicator');
        si.classList.remove('hidden');
        document.getElementById('streak-count').textContent = `\uD83D\uDD25 ${game.streak} streak!`;
    } else {
        document.getElementById('streak-indicator').classList.add('hidden');
    }

    // Start timer
    game.startTimer(
        (timeLeft, maxTime) => {
            document.getElementById('timer-text').textContent = timeLeft;
            const circumference = 2 * Math.PI * 45;
            const offset = circumference * (1 - timeLeft / maxTime);
            document.getElementById('timer-ring').style.strokeDashoffset = offset;

            const ring = document.getElementById('timer-ring');
            ring.classList.remove('warning', 'danger');
            if (timeLeft <= 3) ring.classList.add('danger');
            else if (timeLeft <= 5) ring.classList.add('warning');
        },
        () => handleTimeout()
    );
}

function handleAnswer(answer, btnEl) {
    const result = game.submitAnswer(answer);
    if (!result) return;

    // Disable all buttons
    document.querySelectorAll('.option-btn').forEach(btn => {
        btn.classList.add('disabled');
        if (btn.querySelector('span:last-child').textContent === result.correctAnswer) {
            btn.classList.add('correct');
        }
    });

    if (!result.isCorrect) {
        btnEl.classList.add('wrong');
    }

    // Update score display
    document.getElementById('game-score').textContent = game.score;

    // Update streak
    if (result.streak >= 2) {
        const si = document.getElementById('streak-indicator');
        si.classList.remove('hidden');
        document.getElementById('streak-count').textContent = `\uD83D\uDD25 ${result.streak} streak!`;
    }

    // Show overlay
    showAnswerOverlay(result);

    // Sounds & haptics
    if (result.isCorrect) {
        playSound('correct');
        vibrate(50);
    } else {
        playSound('wrong');
        vibrate([50, 50, 50]);
    }

    // Ambassador comment
    if (result.isCorrect && result.streak >= 3) {
        ambassadorSpeak('streak');
    } else if (result.isCorrect) {
        ambassadorSpeak('correct');
    } else {
        ambassadorSpeak('wrong');
    }

    // Next question after delay
    setTimeout(() => {
        if (game.nextQuestion()) {
            renderQuestion();
        } else {
            showResults();
        }
    }, 2200);
}

function handleTimeout() {
    const result = game.submitAnswer(null);
    document.querySelectorAll('.option-btn').forEach(btn => {
        btn.classList.add('disabled');
        const q = game.getCurrentQuestion();
        if (btn.querySelector('span:last-child').textContent === q.correctAnswer) {
            btn.classList.add('correct');
        }
    });

    showAnswerOverlay({
        isCorrect: false,
        correctAnswer: game.getCurrentQuestion().correctAnswer,
        funFact: game.getCurrentQuestion().country.funFact,
        streak: 0,
    });

    playSound('timeout');
    ambassadorSpeak('timeout');

    setTimeout(() => {
        if (game.nextQuestion()) {
            renderQuestion();
        } else {
            showResults();
        }
    }, 2200);
}

function showAnswerOverlay(result) {
    const overlay = document.getElementById('answer-overlay');
    overlay.classList.remove('hidden');

    document.getElementById('overlay-icon').textContent = result.isCorrect ? '\u2705' : '\u274c';
    document.getElementById('overlay-text').textContent = result.isCorrect ? 'Correct!' : 'Wrong!';
    document.getElementById('overlay-detail').textContent = result.isCorrect
        ? `+${game.score > 0 ? Math.min(200, game.score) : 100} points`
        : `The answer was: ${result.correctAnswer}`;
    document.getElementById('overlay-fun-fact').textContent = `\uD83D\uDCA1 ${result.funFact}`;
}

// ---- Results ----
function showResults() {
    game.stopTimer();
    const results = game.getResults();

    // Update player data
    playerData.xp += results.xp;
    playerData.gamesPlayed++;
    playerData.totalCorrect += results.score;
    playerData.totalQuestions += results.total;
    if (results.streak > playerData.bestStreak) {
        playerData.bestStreak = results.streak;
    }

    // Day streak logic
    const today = new Date().toDateString();
    if (playerData.lastPlayDate !== today) {
        const yesterday = new Date(Date.now() - 86400000).toDateString();
        if (playerData.lastPlayDate === yesterday) {
            playerData.dayStreak++;
        } else if (playerData.lastPlayDate !== today) {
            playerData.dayStreak = 1;
        }
        playerData.lastPlayDate = today;
    }

    savePlayerData();
    updateHomeStats();

    // Show results screen
    showScreen('screen-results');

    const accuracy = results.accuracy;
    let emoji, title;
    if (accuracy >= 90) { emoji = '\uD83C\uDFC6'; title = 'LEGENDARY!'; }
    else if (accuracy >= 70) { emoji = '\uD83C\uDF1F'; title = 'Excellent!'; }
    else if (accuracy >= 50) { emoji = '\uD83D\uDC4D'; title = 'Good Job!'; }
    else if (accuracy >= 30) { emoji = '\uD83D\uDCAA'; title = 'Keep Practicing!'; }
    else { emoji = '\uD83D\uDE05'; title = 'Oops! Try Again!'; }

    document.getElementById('results-animation').textContent = emoji;
    document.getElementById('results-title').textContent = title;
    document.getElementById('results-score').textContent = results.score;
    document.getElementById('results-total').textContent = results.total;
    document.getElementById('results-xp').textContent = `+${results.xp}`;
    document.getElementById('results-streak').textContent = results.streak;
    document.getElementById('results-accuracy').textContent = `${results.accuracy}%`;
    document.getElementById('results-time').textContent = `${results.avgTime}s`;

    // Ambassador comment on results
    let quoteCategory;
    if (accuracy >= 70) quoteCategory = 'results_great';
    else if (accuracy >= 40) quoteCategory = 'results_good';
    else quoteCategory = 'results_poor';

    const quote = getRandomQuote(quoteCategory);
    document.getElementById('results-ambassador').innerHTML = `\uD83D\uDE0E <em>"${quote}"</em> - GeoGuru Ambassador`;

    // Confetti for great results
    if (accuracy >= 70) {
        launchConfetti();
    }

    // XP toast
    setTimeout(() => showToast(`+${results.xp} XP earned!`, 'xp'), 500);

    // Rank up check
    const oldRank = getRank(playerData.xp - results.xp);
    const newRank = getRank(playerData.xp);
    if (newRank.name !== oldRank.name) {
        setTimeout(() => showToast(`\uD83C\uDF89 Ranked up to ${newRank.emoji} ${newRank.name}!`, 'success'), 1500);
    }
}

function playAgain() {
    startGame(lastGameMode);
}

function confirmQuit() {
    if (game.currentIndex > 0 && !game.isFinished()) {
        if (confirm('Quit the game? Your progress will be lost!')) {
            game.stopTimer();
            showScreen('screen-home');
        }
    } else {
        game.stopTimer();
        showScreen('screen-home');
    }
}

function shareResults() {
    const results = game.getResults();
    const text = `\uD83C\uDF0F GeoGuru Quiz Results!\n\uD83C\uDFAF ${results.score}/${results.total} correct (${results.accuracy}%)\n\uD83D\uDD25 Best streak: ${results.streak}\n\u2B50 ${results.xp} XP earned\n\nCan you beat my score? Play GeoGuru!`;
    shareText(text);
}

// ---- Daily Challenge ----
function startDailyChallenge() {
    const result = daily.init();
    showScreen('screen-daily');

    const today = new Date();
    document.getElementById('daily-date').textContent = today.toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });

    document.getElementById('daily-flag').textContent = daily.country.flag;
    document.getElementById('daily-country').textContent = daily.country.name;

    // Set up letter boxes
    setupLetterBoxes(daily.country.capital);

    // Restore previous attempts
    if (result.restored) {
        renderDailyAttempts();
    }

    if (result.alreadyPlayed) {
        document.getElementById('daily-input').disabled = true;
        document.getElementById('daily-submit').disabled = true;
        showDailyResult(daily.solved);
    } else {
        document.getElementById('daily-input').disabled = false;
        document.getElementById('daily-submit').disabled = false;
        document.getElementById('daily-result').classList.add('hidden');
        document.getElementById('daily-share-btn').classList.add('hidden');
        document.getElementById('daily-input').value = '';
        document.getElementById('daily-input').focus();
    }

    ambassadorSpeak('daily');
}

function setupLetterBoxes(answer) {
    const container = document.getElementById('daily-letter-boxes');
    container.innerHTML = '';
    answer.split('').forEach((letter) => {
        const box = document.createElement('div');
        box.className = 'letter-box';
        if (letter === ' ') {
            box.classList.add('space-box');
        }
        container.appendChild(box);
    });
}

function updateLetterBoxes() {
    const input = document.getElementById('daily-input').value.toUpperCase();
    const boxes = document.querySelectorAll('#daily-letter-boxes .letter-box:not(.space-box)');
    let inputIdx = 0;
    boxes.forEach((box) => {
        box.textContent = input[inputIdx] || '';
        box.classList.toggle('filled', !!input[inputIdx]);
        inputIdx++;
    });
}

function submitDailyGuess() {
    const input = document.getElementById('daily-input');
    const guess = input.value.trim();
    if (!guess) return;

    const result = daily.submitGuess(guess);
    renderDailyAttempts();
    input.value = '';
    updateLetterBoxes();

    if (result.isCorrect) {
        playSound('correct');
        showDailyResult(true);
        launchConfetti();

        // Award XP
        const xp = Math.max(50, 200 - (daily.attempts.length - 1) * 30);
        playerData.xp += xp;
        savePlayerData();
        updateHomeStats();
        showToast(`+${xp} XP for daily puzzle!`, 'xp');
    } else if (result.isOver) {
        playSound('wrong');
        showDailyResult(false, result.answer);
    } else {
        playSound('wrong');
        showToast(`${result.attemptsLeft} attempts remaining`, 'info');
        input.focus();
    }
}

function renderDailyAttempts() {
    const container = document.getElementById('daily-attempts');
    container.innerHTML = '';
    daily.attempts.forEach(attempt => {
        const row = document.createElement('div');
        row.className = 'attempt-row';
        attempt.letterResults.forEach(lr => {
            const box = document.createElement('div');
            box.className = `letter-box ${lr.status}`;
            box.textContent = lr.letter === ' ' ? '' : lr.letter;
            if (lr.status === 'space') box.classList.add('space-box');
            row.appendChild(box);
        });
        container.appendChild(row);
    });
}

function showDailyResult(won, answer) {
    const el = document.getElementById('daily-result');
    el.classList.remove('hidden', 'win', 'lose');
    if (won) {
        el.classList.add('win');
        el.innerHTML = `\u2705 <strong>Correct!</strong> You got it in ${daily.attempts.length} attempt${daily.attempts.length > 1 ? 's' : ''}!<br>\uD83D\uDCA1 ${daily.country.funFact}`;
    } else {
        el.classList.add('lose');
        el.innerHTML = `\u274c The answer was <strong>${answer || daily.country.capital}</strong><br>\uD83D\uDCA1 ${daily.country.funFact}`;
    }
    document.getElementById('daily-share-btn').classList.remove('hidden');
    document.getElementById('daily-input').disabled = true;
    document.getElementById('daily-submit').disabled = true;
}

function shareDailyResult() {
    const text = daily.getShareText();
    // Open WhatsApp with the share text
    const encoded = encodeURIComponent(text);
    window.open(`https://wa.me/?text=${encoded}`, '_blank');
}

function checkDailyBadge() {
    const saved = daily.loadState();
    const today = daily.getTodayStr ? new DailyChallenge().getTodayStr() : null;
    const badge = document.getElementById('daily-badge');
    if (!saved || saved.date !== today) {
        badge.style.display = 'inline-block';
    } else {
        badge.style.display = 'none';
    }
}

// ---- WhatsApp Integration ----
function subscribeWhatsApp() {
    const phone = document.getElementById('wa-phone').value.replace(/\s+/g, '');
    const time = document.getElementById('wa-time').value;
    const statusEl = document.getElementById('wa-status');

    if (!phone || phone.length < 10) {
        statusEl.className = 'wa-status error';
        statusEl.textContent = 'Please enter a valid phone number with country code';
        statusEl.classList.remove('hidden');
        return;
    }

    // Save subscription locally
    playerData.whatsappPhone = phone;
    playerData.whatsappTime = time;
    playerData.whatsappEnabled = true;
    savePlayerData();

    // Show success (in a real app this would call a backend API)
    statusEl.className = 'wa-status success';
    statusEl.innerHTML = `\u2705 Reminders enabled! You'll receive daily puzzles at ${formatTime(time)} on +${phone}.<br><br><small>Note: In production, this connects to WhatsApp Business API. For now, we'll send you a sample!</small>`;
    statusEl.classList.remove('hidden');

    // Update button
    const btn = document.getElementById('wa-subscribe-btn');
    btn.innerHTML = '<span class="btn-icon">\u2705</span><span class="btn-text">Subscribed!</span>';
    btn.style.opacity = '0.7';

    // Open WhatsApp with a sample message
    setTimeout(() => {
        const sampleCountry = COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)];
        const msg = encodeURIComponent(
            `\uD83C\uDF0F *GeoGuru Daily Puzzle!*\n\n${sampleCountry.flag} What is the capital of *${sampleCountry.name}*?\n\n\uD83D\uDCA1 Hint: It starts with "${sampleCountry.capital[0]}"\n\n\uD83D\uDD17 Tap to play: geoguru.app/daily\n\n_Reply with your answer!_`
        );
        const waUrl = `https://wa.me/${phone}?text=${msg}`;
        if (confirm('Send a sample daily puzzle to your WhatsApp?')) {
            window.open(waUrl, '_blank');
        }
    }, 1000);

    ambassadorSpeak('whatsapp');
    showToast('WhatsApp reminders activated!', 'success');
}

function formatTime(time24) {
    const [h, m] = time24.split(':');
    const hour = parseInt(h);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const h12 = hour % 12 || 12;
    return `${h12}:${m} ${ampm}`;
}

// ---- Leaderboard ----
function generateLeaderboard() {
    const list = document.getElementById('leaderboard-list');
    list.innerHTML = '';

    // Generate fake scores
    const scores = LEADERBOARD_NAMES.map((player, i) => ({
        ...player,
        score: Math.max(500, Math.floor(15000 - i * 800 + Math.random() * 500)),
    })).sort((a, b) => b.score - a.score);

    scores.forEach((player, i) => {
        const item = document.createElement('div');
        item.className = `lb-item ${i < 3 ? 'top-3' : ''}`;
        const medal = i === 0 ? '\uD83E\uDD47' : i === 1 ? '\uD83E\uDD48' : i === 2 ? '\uD83E\uDD49' : `${i + 1}`;
        item.innerHTML = `
            <span class="lb-rank">${medal}</span>
            <span class="lb-avatar">${player.avatar}</span>
            <span class="lb-name">${player.name}</span>
            <span class="lb-score">${player.score.toLocaleString()} XP</span>
        `;
        list.appendChild(item);
    });

    // Your position
    const yourRank = scores.filter(s => s.score > playerData.xp).length + 1;
    document.getElementById('lb-your-rank').textContent = yourRank;
    document.getElementById('lb-your-score').textContent = `${playerData.xp.toLocaleString()} XP`;
}

function switchLBTab(btn, tab) {
    document.querySelectorAll('.lb-tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    // In a real app, would fetch different data. For now just regenerate.
    generateLeaderboard();
}

// ---- Ambassador ----
function ambassadorSpeak(category) {
    const settings = loadSettings();
    if (settings.ambassador === false) return;

    if (!category) {
        // Random idle quote
        category = 'idle';
    }

    const quotes = AMBASSADOR_QUOTES[category] || AMBASSADOR_QUOTES.idle;
    const quote = quotes[Math.floor(Math.random() * quotes.length)];

    const speechBubble = document.getElementById('ambassador-speech');
    const textEl = document.getElementById('ambassador-text');
    textEl.textContent = quote;
    speechBubble.classList.remove('hidden');

    // Auto-hide after a few seconds
    clearTimeout(ambassadorTimeout);
    ambassadorTimeout = setTimeout(() => {
        speechBubble.classList.add('hidden');
    }, 4000);
}

function getRandomQuote(category) {
    const quotes = AMBASSADOR_QUOTES[category] || AMBASSADOR_QUOTES.idle;
    return quotes[Math.floor(Math.random() * quotes.length)];
}

// ---- Sound Effects (Web Audio API) ----
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(type) {
    const settings = loadSettings();
    if (settings.sound === false) return;

    try {
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        gainNode.gain.value = 0.1;

        switch (type) {
            case 'correct':
                oscillator.frequency.setValueAtTime(523.25, audioCtx.currentTime); // C5
                oscillator.frequency.setValueAtTime(659.25, audioCtx.currentTime + 0.1); // E5
                oscillator.frequency.setValueAtTime(783.99, audioCtx.currentTime + 0.2); // G5
                gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);
                oscillator.start(audioCtx.currentTime);
                oscillator.stop(audioCtx.currentTime + 0.4);
                break;
            case 'wrong':
                oscillator.type = 'sawtooth';
                oscillator.frequency.setValueAtTime(200, audioCtx.currentTime);
                oscillator.frequency.setValueAtTime(150, audioCtx.currentTime + 0.15);
                gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);
                oscillator.start(audioCtx.currentTime);
                oscillator.stop(audioCtx.currentTime + 0.3);
                break;
            case 'timeout':
                oscillator.type = 'triangle';
                oscillator.frequency.setValueAtTime(440, audioCtx.currentTime);
                oscillator.frequency.linearRampToValueAtTime(220, audioCtx.currentTime + 0.5);
                gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
                oscillator.start(audioCtx.currentTime);
                oscillator.stop(audioCtx.currentTime + 0.5);
                break;
            case 'start':
                oscillator.frequency.setValueAtTime(440, audioCtx.currentTime);
                oscillator.frequency.setValueAtTime(550, audioCtx.currentTime + 0.1);
                oscillator.frequency.setValueAtTime(660, audioCtx.currentTime + 0.2);
                oscillator.frequency.setValueAtTime(880, audioCtx.currentTime + 0.3);
                gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
                oscillator.start(audioCtx.currentTime);
                oscillator.stop(audioCtx.currentTime + 0.5);
                break;
        }
    } catch (e) {
        // Audio not available, silently fail
    }
}

function vibrate(pattern) {
    const settings = loadSettings();
    if (settings.vibration === false) return;
    if (navigator.vibrate) navigator.vibrate(pattern);
}

// ---- Toast Notifications ----
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => toast.remove(), 3000);
}

// ---- Share Helper ----
function shareText(text) {
    if (navigator.share) {
        navigator.share({ text }).catch(() => {});
    } else {
        // Fallback: copy to clipboard
        navigator.clipboard.writeText(text).then(() => {
            showToast('Copied to clipboard!', 'success');
        }).catch(() => {
            // Final fallback
            prompt('Copy this text:', text);
        });
    }
}

// ---- Settings ----
function resetProgress() {
    if (confirm('This will reset ALL your progress, XP, and streaks. Are you sure?')) {
        if (confirm('Really? This cannot be undone!')) {
            playerData = getDefaultPlayerData();
            savePlayerData();
            localStorage.removeItem('geoguru_daily');
            updateHomeStats();
            generateLeaderboard();
            showToast('All progress reset', 'error');
            ambassadorSpeak('idle');
        }
    }
}

// ---- Particles Background ----
function initParticles() {
    const canvas = document.getElementById('particles-canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const particles = [];
    const particleCount = 50;

    for (let i = 0; i < particleCount; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            radius: Math.random() * 2 + 0.5,
            vx: (Math.random() - 0.5) * 0.3,
            vy: (Math.random() - 0.5) * 0.3,
            alpha: Math.random() * 0.3 + 0.1,
        });
    }

    function animate() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        particles.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;

            if (p.x < 0) p.x = canvas.width;
            if (p.x > canvas.width) p.x = 0;
            if (p.y < 0) p.y = canvas.height;
            if (p.y > canvas.height) p.y = 0;

            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(99, 102, 241, ${p.alpha})`;
            ctx.fill();
        });

        // Draw connections
        for (let i = 0; i < particles.length; i++) {
            for (let j = i + 1; j < particles.length; j++) {
                const dx = particles[i].x - particles[j].x;
                const dy = particles[i].y - particles[j].y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < 120) {
                    ctx.beginPath();
                    ctx.moveTo(particles[i].x, particles[i].y);
                    ctx.lineTo(particles[j].x, particles[j].y);
                    ctx.strokeStyle = `rgba(99, 102, 241, ${0.05 * (1 - dist / 120)})`;
                    ctx.lineWidth = 0.5;
                    ctx.stroke();
                }
            }
        }

        requestAnimationFrame(animate);
    }

    animate();

    window.addEventListener('resize', () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    });
}

// ---- Confetti ----
function launchConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const confetti = [];
    const colors = ['#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#f97316'];

    for (let i = 0; i < 100; i++) {
        confetti.push({
            x: canvas.width / 2 + (Math.random() - 0.5) * 200,
            y: canvas.height / 2,
            vx: (Math.random() - 0.5) * 12,
            vy: -Math.random() * 15 - 5,
            color: colors[Math.floor(Math.random() * colors.length)],
            size: Math.random() * 8 + 4,
            rotation: Math.random() * 360,
            rotationSpeed: (Math.random() - 0.5) * 10,
            gravity: 0.3,
            alpha: 1,
        });
    }

    let frame = 0;
    function animateConfetti() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        frame++;

        let alive = false;
        confetti.forEach(c => {
            if (c.alpha <= 0) return;
            alive = true;

            c.x += c.vx;
            c.vy += c.gravity;
            c.y += c.vy;
            c.rotation += c.rotationSpeed;
            c.vx *= 0.99;

            if (frame > 60) c.alpha -= 0.02;

            ctx.save();
            ctx.translate(c.x, c.y);
            ctx.rotate((c.rotation * Math.PI) / 180);
            ctx.globalAlpha = Math.max(0, c.alpha);
            ctx.fillStyle = c.color;
            ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size / 2);
            ctx.restore();
        });

        if (alive) {
            requestAnimationFrame(animateConfetti);
        } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    animateConfetti();
}

// Load saved settings into UI on startup
document.addEventListener('DOMContentLoaded', () => {
    const settings = loadSettings();
    if (settings.sound !== undefined) {
        document.getElementById('setting-sound').checked = settings.sound;
    }
    if (settings.vibration !== undefined) {
        document.getElementById('setting-vibration').checked = settings.vibration;
    }
    if (settings.difficulty) {
        document.getElementById('setting-difficulty').value = settings.difficulty;
    }
    if (settings.questionsPerRound) {
        document.getElementById('setting-questions').value = settings.questionsPerRound;
    }
    if (settings.region) {
        document.getElementById('setting-region').value = settings.region;
    }
    if (settings.ambassador !== undefined) {
        document.getElementById('setting-ambassador').checked = settings.ambassador;
    }

    // Load WhatsApp settings
    if (playerData.whatsappPhone) {
        document.getElementById('wa-phone').value = playerData.whatsappPhone;
    }
    if (playerData.whatsappTime) {
        document.getElementById('wa-time').value = playerData.whatsappTime;
    }
    if (playerData.whatsappEnabled) {
        const btn = document.getElementById('wa-subscribe-btn');
        btn.innerHTML = '<span class="btn-icon">\u2705</span><span class="btn-text">Subscribed!</span>';
        btn.style.opacity = '0.7';
    }
});
