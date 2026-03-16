// ============================================
// GeoGuru - Game Engine
// ============================================

class GeoGame {
    constructor() {
        this.mode = 'capitals'; // capitals, flags, mixed
        this.questions = [];
        this.currentIndex = 0;
        this.score = 0;
        this.xpEarned = 0;
        this.streak = 0;
        this.bestStreak = 0;
        this.correctCount = 0;
        this.totalTime = 0;
        this.timer = null;
        this.timeLeft = 15;
        this.maxTime = 15;
        this.isAnswered = false;
        this.questionsPerRound = 10;
        this.region = 'all';
        this.difficulty = 'medium';
    }

    init(mode) {
        this.mode = mode;
        this.currentIndex = 0;
        this.score = 0;
        this.xpEarned = 0;
        this.streak = 0;
        this.bestStreak = 0;
        this.correctCount = 0;
        this.totalTime = 0;
        this.isAnswered = false;

        // Load settings
        const settings = loadSettings();
        this.questionsPerRound = parseInt(settings.questionsPerRound) || 10;
        this.region = settings.region || 'all';
        this.difficulty = settings.difficulty || 'medium';

        switch (this.difficulty) {
            case 'easy': this.maxTime = 20; break;
            case 'medium': this.maxTime = 15; break;
            case 'hard': this.maxTime = 10; break;
            case 'expert': this.maxTime = 7; break;
            default: this.maxTime = 15;
        }

        this.generateQuestions();
    }

    getFilteredCountries() {
        if (this.region === 'all') return [...COUNTRIES];
        return COUNTRIES.filter(c => c.region === this.region);
    }

    generateQuestions() {
        const pool = this.getFilteredCountries();
        const shuffled = this.shuffle([...pool]);
        const selected = shuffled.slice(0, Math.min(this.questionsPerRound, pool.length));

        this.questions = selected.map(country => {
            const type = this.mode === 'mixed'
                ? (Math.random() > 0.5 ? 'capital' : 'flag')
                : (this.mode === 'capitals' ? 'capital' : 'flag');

            return this.createQuestion(country, type, pool);
        });
    }

    createQuestion(country, type, pool) {
        // Generate 3 wrong options
        const wrongOptions = this.getWrongOptions(country, type, pool, 3);

        let question, correctAnswer, options;

        if (type === 'capital') {
            question = {
                text: `What is the capital of ${country.name}?`,
                flag: country.flag,
                showFlag: true,
                type: 'capital',
            };
            correctAnswer = country.capital;
            options = this.shuffle([country.capital, ...wrongOptions.map(c => c.capital)]);
        } else {
            // Flag question - show flag, ask which country
            question = {
                text: `Which country does this flag belong to?`,
                flag: country.flag,
                showFlag: true,
                type: 'flag',
            };
            correctAnswer = country.name;
            options = this.shuffle([country.name, ...wrongOptions.map(c => c.name)]);
        }

        return {
            ...question,
            correctAnswer,
            options,
            country,
        };
    }

    getWrongOptions(correct, type, pool, count) {
        // Try to pick from same region for harder questions
        let candidates = pool.filter(c => c.name !== correct.name);
        if (this.difficulty === 'hard' || this.difficulty === 'expert') {
            const sameRegion = candidates.filter(c => c.region === correct.region);
            if (sameRegion.length >= count) {
                candidates = sameRegion;
            }
        }
        return this.shuffle(candidates).slice(0, count);
    }

    getCurrentQuestion() {
        return this.questions[this.currentIndex] || null;
    }

    submitAnswer(selectedAnswer) {
        if (this.isAnswered) return null;
        this.isAnswered = true;
        this.stopTimer();

        const question = this.getCurrentQuestion();
        const isCorrect = selectedAnswer === question.correctAnswer;
        const timeTaken = this.maxTime - this.timeLeft;
        this.totalTime += timeTaken;

        if (isCorrect) {
            this.correctCount++;
            this.streak++;
            if (this.streak > this.bestStreak) this.bestStreak = this.streak;

            // Score: base + time bonus + streak bonus
            const basePoints = 100;
            const timeBonus = Math.round((this.timeLeft / this.maxTime) * 50);
            const streakBonus = Math.min(this.streak * 10, 50);
            const points = basePoints + timeBonus + streakBonus;
            this.score += points;
            this.xpEarned += points;
        } else {
            this.streak = 0;
        }

        return {
            isCorrect,
            correctAnswer: question.correctAnswer,
            timeTaken,
            streak: this.streak,
            funFact: question.country.funFact,
        };
    }

    nextQuestion() {
        this.currentIndex++;
        this.isAnswered = false;
        return this.currentIndex < this.questions.length;
    }

    startTimer(onTick, onTimeout) {
        this.timeLeft = this.maxTime;
        this.stopTimer();

        this.timer = setInterval(() => {
            this.timeLeft--;
            onTick(this.timeLeft, this.maxTime);

            if (this.timeLeft <= 0) {
                this.stopTimer();
                onTimeout();
            }
        }, 1000);
    }

    stopTimer() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }

    getResults() {
        const accuracy = this.questions.length > 0
            ? Math.round((this.correctCount / this.questions.length) * 100)
            : 0;
        const avgTime = this.questions.length > 0
            ? (this.totalTime / this.questions.length).toFixed(1)
            : 0;

        return {
            score: this.correctCount,
            total: this.questions.length,
            xp: this.xpEarned,
            streak: this.bestStreak,
            accuracy,
            avgTime,
        };
    }

    isFinished() {
        return this.currentIndex >= this.questions.length;
    }

    // Utility
    shuffle(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }
}

// ============================================
// Daily Challenge Logic
// ============================================

class DailyChallenge {
    constructor() {
        this.maxAttempts = 5;
        this.country = null;
        this.attempts = [];
        this.solved = false;
    }

    init() {
        // Use today's date as seed for consistent daily puzzle
        const today = new Date();
        const seed = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
        const index = seed % COUNTRIES.length;
        this.country = COUNTRIES[index];

        // Check if already played today
        const saved = this.loadState();
        if (saved && saved.date === this.getTodayStr()) {
            this.attempts = saved.attempts || [];
            this.solved = saved.solved || false;
            return { alreadyPlayed: this.solved || this.attempts.length >= this.maxAttempts, restored: true };
        }

        this.attempts = [];
        this.solved = false;
        return { alreadyPlayed: false, restored: false };
    }

    getTodayStr() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    submitGuess(guess) {
        const normalizedGuess = guess.trim().toLowerCase();
        const normalizedAnswer = this.country.capital.toLowerCase();
        const isCorrect = normalizedGuess === normalizedAnswer;

        // Letter-by-letter comparison for visual feedback
        const answerLetters = this.country.capital.toUpperCase().split('');
        const guessLetters = guess.toUpperCase().split('');
        const letterResults = answerLetters.map((letter, i) => {
            if (letter === ' ') return { letter: ' ', status: 'space' };
            const guessLetter = guessLetters[i] || '';
            if (guessLetter === letter) return { letter: guessLetter, status: 'correct' };
            if (normalizedAnswer.includes(guessLetter.toLowerCase())) return { letter: guessLetter, status: 'present' };
            return { letter: guessLetter || '_', status: 'wrong' };
        });

        this.attempts.push({ guess, letterResults, isCorrect });

        if (isCorrect) {
            this.solved = true;
        }

        this.saveState();

        return {
            isCorrect,
            letterResults,
            attemptsLeft: this.maxAttempts - this.attempts.length,
            isOver: isCorrect || this.attempts.length >= this.maxAttempts,
            answer: this.country.capital,
        };
    }

    saveState() {
        const state = {
            date: this.getTodayStr(),
            attempts: this.attempts,
            solved: this.solved,
        };
        localStorage.setItem('geoguru_daily', JSON.stringify(state));
    }

    loadState() {
        try {
            return JSON.parse(localStorage.getItem('geoguru_daily'));
        } catch {
            return null;
        }
    }

    getShareText() {
        const emoji = this.solved ? '\u2705' : '\u274c';
        const attempts = this.attempts.length;
        const squares = this.attempts.map(a =>
            a.isCorrect ? '\ud83d\udfe9' : '\ud83d\udfe5'
        ).join('');

        return `\ud83c\udf0f GeoGuru Daily - ${this.getTodayStr()}\n${this.country.flag} ${this.country.name}\n${emoji} ${this.solved ? attempts + '/' + this.maxAttempts : 'X/' + this.maxAttempts}\n${squares}\n\nPlay at geoguru.app!`;
    }
}
