const express = require("express");
const bodyParser = require("body-parser");
const path = require("path");
const session = require("express-session");

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT || 3000;

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "PRINCE1558";

app.use(bodyParser.json());
app.use(express.urlencoded({ extended: true }));

app.use(
    session({
        secret: process.env.SESSION_SECRET || "change-this-session-secret-please",
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: "lax",
            secure: "auto",
            maxAge: 1000 * 60 * 60 * 4
        }
    })
);

// Sensitive server files ne browser mathi direct khulva thi rokva mate
app.use((req, res, next) => {
    let reqPath = req.path.toLowerCase();
    try {
        reqPath = decodeURIComponent(reqPath);
    } catch (e) {}

    const blocked = [
        "/server.js",
        "/package.json",
        "/package-lock.json",
        "/.env",
        "/.gitignore"
    ];

    if (blocked.includes(reqPath) || reqPath.startsWith("/.")) {
        return res.status(403).send("Access Denied");
    }
    next();
});

app.use(express.static(__dirname));
app.use("/songs", express.static(path.join(__dirname, "songs")));

// ===== IN-MEMORY DATA & MATCHMAKING STATE =====
let users = [];

const MODE_DEFAULTS = {
    SOLO:  { songs: 4, posters: 4 },
    DUO:   { songs: 3, posters: 3 },
    SQUAD: { songs: 2, posters: 2 }
};

const waitingQueue = {
    SOLO: null,
    DUO: null,
    SQUAD: null
};

const activeMatches = {};
const playerMatchMap = {};

function clearUserFromWaitingQueue(cleanId) {
    ["SOLO", "DUO", "SQUAD"].forEach(mode => {
        if (waitingQueue[mode] && waitingQueue[mode].studentId === cleanId) {
            waitingQueue[mode] = null;
        }
    });
}

function pickRandomFromPool(pool, count, fallbackSize) {
    const base = Array.isArray(pool) && pool.length > 0
        ? [...pool]
        : Array.from({ length: fallbackSize }, (_, i) => i);

    for (let i = base.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [base[i], base[j]] = [base[j], base[i]];
    }
    return base.slice(0, Math.min(count, base.length));
}

// ===== HOME REDIRECT =====
app.get("/", (req, res) => {
    res.redirect("/register.html");
});

// ===== REGISTRATION =====
app.post("/register", (req, res) => {
    const {
        name,
        role,
        studentId,
        collegeName,
        mobile,
        email
    } = req.body || {};

    if (!name || !studentId || !mobile || !email) {
        return res.json({
            success: false,
            message: "All fields are required."
        });
    }

    const alreadyExists = users.some(
        user =>
            String(user.studentId).trim().toLowerCase() ===
            String(studentId).trim().toLowerCase()
    );

    if (alreadyExists) {
        return res.json({
            success: false,
            message: "This Email is already registered."
        });
    }

    const participant = {
        name: String(name).trim(),
        role: role ? String(role).trim().toLowerCase() : "solo",
        studentId: String(studentId).trim(),
        collegeName: collegeName ? String(collegeName).trim() : "N/A",
        mobile: String(mobile).trim(),
        email: String(email).trim(),
        age: null,
        registration: true,
        quizJoined: false,
        quizStatus: "Not Joined",
        quizCompleted: false,
        score: null
    };

    users.push(participant);

    res.json({
        success: true,
        message: "Registered Successfully",
        studentId: participant.studentId
    });
});

app.get("/next-guest-ids", (req, res) => {
    const takenIds = new Set(
        users.map(u => String(u.studentId).trim().toLowerCase())
    );

    const available = [];
    let num = 1;

    while (available.length < 3) {
        const padded = String(num).padStart(2, "0");
        const plain = String(num);

        if (!takenIds.has(padded) && !takenIds.has(plain)) {
            available.push(padded);
        }
        num++;
    }

    res.json({
        success: true,
        nextIds: available
    });
});

app.get("/check-access/:studentId", (req, res) => {
    const id = String(req.params.studentId).trim().toLowerCase();
    const user = users.find(
        u => String(u.studentId).trim().toLowerCase() === id
    );

    if (!user) {
        return res.json({
            success: false,
            quizCompleted: false
        });
    }

    res.json({
        success: true,
        quizCompleted: user.quizCompleted === true,
        quizStatus: user.quizStatus
    });
});

// ===== QUIZ JOIN =====
app.post("/quiz-join", (req, res) => {
    const { studentId } = req.body || {};

    if (!studentId) {
        return res.json({
            success: false,
            message: "Student ID is required."
        });
    }

    const userIndex = users.findIndex(
        user =>
            String(user.studentId).trim().toLowerCase() ===
            String(studentId).trim().toLowerCase()
    );

    if (userIndex === -1) {
        return res.status(404).json({
            success: false,
            message: "Student is not registered."
        });
    }

    if (users[userIndex].quizCompleted === true) {
        return res.json({
            success: false,
            quizCompleted: true,
            quizStatus: "Completed",
            message: "You have already completed the quiz."
        });
    }

    users[userIndex].quizJoined = true;
    users[userIndex].quizStatus = "Playing";

    res.json({
        success: true,
        message: "Quiz Joined Successfully",
        participant: {
            name: users[userIndex].name,
            studentId: users[userIndex].studentId,
            quizJoined: users[userIndex].quizJoined,
            quizStatus: users[userIndex].quizStatus
        }
    });
});

// ===== ADMIN AUTH =====
app.post("/admin-login", (req, res) => {
    const { password } = req.body || {};

    if (password !== ADMIN_PASSWORD) {
        return res.json({
            success: false,
            message: "Wrong Password"
        });
    }

    req.session.isAdmin = true;

    res.json({
        success: true,
        message: "Admin Login Successful"
    });
});

function requireAdmin(req, res, next) {
    if (req.session && req.session.isAdmin === true) {
        next();
    } else {
        res.status(401).json({
            success: false,
            message: "Admin Login Required"
        });
    }
}

// ===== SCORE & LEADERBOARD =====
app.post("/save-score", (req, res) => {
    const { studentId, score, age } = req.body || {};

    if (!studentId || score === undefined || score === null) {
        return res.json({
            success: false,
            message: "Invalid score data"
        });
    }

    const userIndex = users.findIndex(
        user =>
            String(user.studentId).trim().toLowerCase() ===
            String(studentId).trim().toLowerCase()
    );

    if (userIndex === -1) {
        return res.json({
            success: false,
            message: "Participant is not registered."
        });
    }

    users[userIndex].quizCompleted = true;
    users[userIndex].score = Number(score);
    users[userIndex].quizStatus = "Completed";

    if (age !== undefined && age !== null && age !== "") {
        users[userIndex].age = Number(age);
    }

    res.json({
        success: true,
        message: "Score Saved Successfully",
        participant: {
            name: users[userIndex].name,
            studentId: users[userIndex].studentId,
            score: users[userIndex].score,
            quizJoined: users[userIndex].quizJoined,
            quizStatus: users[userIndex].quizStatus,
            quizCompleted: users[userIndex].quizCompleted
        }
    });
});

app.get("/leaderboard", (req, res) => {
    const publicLeaderboard = users
        .filter(user => user.quizCompleted === true && user.score !== null)
        .sort((a, b) => Number(b.score) - Number(a.score))
        .map(user => ({
            name: user.name,
            score: user.score
        }));

    res.json(publicLeaderboard);
});

// ===== ADMIN ROUTES =====
app.get("/verify-student/:studentId", requireAdmin, (req, res) => {
    const studentId = String(req.params.studentId).trim().toLowerCase();
    const user = users.find(
        u => String(u.studentId).trim().toLowerCase() === studentId
    );

    if (!user) {
        return res.json({
            success: false,
            message: "Student Not Found"
        });
    }

    res.json({
        success: true,
        participant: {
            name: user.name,
            studentId: user.studentId,
            mobile: user.mobile,
            email: user.email,
            registration: user.registration,
            quizJoined: user.quizJoined,
            quizStatus: user.quizStatus,
            quizCompleted: user.quizCompleted,
            score: user.score
        }
    });
});

app.get("/admin-participants", requireAdmin, (req, res) => {
    const adminData = [...users].sort((a, b) => {
        if (a.quizCompleted !== b.quizCompleted) {
            return a.quizCompleted ? -1 : 1;
        }
        return Number(b.score || 0) - Number(a.score || 0);
    });

    const numberedData = adminData.map((user, index) => ({
        number: index + 1,
        ...user
    }));

    res.json(numberedData);
});

app.post("/delete-participant", requireAdmin, (req, res) => {
    const { studentId } = req.body || {};

    if (!studentId) {
        return res.json({
            success: false,
            message: "Student ID is required."
        });
    }

    const cleanId = String(studentId).trim().toLowerCase();
    const index = users.findIndex(
        user => String(user.studentId).trim().toLowerCase() === cleanId
    );

    if (index === -1) {
        return res.json({
            success: false,
            message: "Participant Not Found"
        });
    }

    const removed = users.splice(index, 1);
    delete playerMatchMap[cleanId];
    clearUserFromWaitingQueue(cleanId);

    res.json({
        success: true,
        message: "Participant Removed",
        removed: removed[0]
    });
});

app.post("/clear-leaderboard", requireAdmin, (req, res) => {
    users = [];
    waitingQueue.SOLO = null;
    waitingQueue.DUO = null;
    waitingQueue.SQUAD = null;
    Object.keys(playerMatchMap).forEach(k => delete playerMatchMap[k]);
    Object.keys(activeMatches).forEach(k => delete activeMatches[k]);

    res.json({
        success: true,
        message: "All Participants Cleared"
    });
});

app.post("/admin-logout", requireAdmin, (req, res) => {
    req.session.destroy(err => {
        if (err) {
            return res.status(500).json({ success: false });
        }
        res.json({ success: true });
    });
});

app.post("/grant-all-access", requireAdmin, (req, res) => {
    users.forEach(user => {
        user.quizCompleted = false;
        user.quizJoined = false;
        user.quizStatus = "Not Joined";
    });

    waitingQueue.SOLO = null;
    waitingQueue.DUO = null;
    waitingQueue.SQUAD = null;
    Object.keys(playerMatchMap).forEach(k => delete playerMatchMap[k]);

    console.log("ACCESS GRANTED TO ALL USERS");

    res.json({
        success: true,
        message: "Access granted to all users."
    });
});

app.post("/grant-single-access", requireAdmin, (req, res) => {
    const { studentId } = req.body || {};

    if (!studentId) {
        return res.json({
            success: false,
            message: "Student ID is required."
        });
    }

    const cleanId = String(studentId).trim().toLowerCase();
    const user = users.find(
        u => String(u.studentId).trim().toLowerCase() === cleanId
    );

    if (!user) {
        return res.json({
            success: false,
            message: "Student not found."
        });
    }

    user.quizCompleted = false;
    user.quizJoined = false;
    user.quizStatus = "Not Joined";

    delete playerMatchMap[cleanId];
    clearUserFromWaitingQueue(cleanId);

    console.log("ACCESS GRANTED:", studentId);

    res.json({
        success: true,
        message: "Access granted successfully."
    });
});

// ===== BREVO OTP FEEDBACK SYSTEM =====
const otpStore = new Map(); // email -> { otp, expiresAt }

function generateSixDigitOtp() {
    return String(Math.floor(100000 + Math.random() * 900000));
}

async function sendBrevoEmail({ toEmail, toName, subject, htmlContent }) {
    const apiKey = process.env.BREVO_API_KEY;
    const senderEmail = process.env.OWNER_EMAIL;

    if (!apiKey || !senderEmail) {
        throw new Error("Missing BREVO_API_KEY or OWNER_EMAIL in environment variables");
    }

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
            "accept": "application/json",
            "api-key": apiKey,
            "content-type": "application/json"
        },
        body: JSON.stringify({
            sender: {
                name: "Guess The Song Quiz",
                email: senderEmail
            },
            to: [
                {
                    email: toEmail,
                    name: toName || toEmail
                }
            ],
            subject: subject,
            htmlContent: htmlContent
        })
    });

    if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Brevo API error (${response.status}): ${errText}`);
    }

    return response.json();
}

app.post("/send-feedback-otp", async (req, res) => {
    try {
        const rawEmail = req.body && req.body.email ? String(req.body.email) : "";
        const email = rawEmail.trim().toLowerCase();
        const emailRegex = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

        if (!emailRegex.test(email)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        const otp = generateSixDigitOtp();
        const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes
        otpStore.set(email, { otp, expiresAt });

        await sendBrevoEmail({
            toEmail: email,
            subject: "Your Guess The Song Feedback OTP",
            htmlContent: `
                <div style="font-family: Arial, sans-serif; line-height: 1.5;">
                    <h2>Guess The Song Quiz</h2>
                    <p>Your 6-digit OTP for feedback verification is:</p>
                    <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">${otp}</p>
                    <p>This OTP is valid for 5 minutes.</p>
                </div>
            `
        });

        return res.json({
            success: true,
            message: "OTP sent to your email. Please enter the 6-digit code below."
        });
    } catch (error) {
        console.error("Send Feedback OTP Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to send OTP. Please try again."
        });
    }
});

app.post("/submit-feedback-with-otp", async (req, res) => {
    try {
        const { studentId, name, email, otp, rating, message } = req.body || {};
        const cleanEmail = String(email || "").trim().toLowerCase();
        const cleanOtp = String(otp || "").trim();
        const cleanName = String(name || "").trim();

        if (!cleanName || !cleanEmail || !/^[0-9]{6}$/.test(cleanOtp)) {
            return res.status(400).json({
                success: false,
                message: "Name, valid email, and 6-digit OTP are required."
            });
        }

        const record = otpStore.get(cleanEmail);
        if (!record) {
            return res.status(400).json({
                success: false,
                message: "OTP not found or already used. Please request a new OTP."
            });
        }

        if (Date.now() > record.expiresAt) {
            otpStore.delete(cleanEmail);
            return res.status(400).json({
                success: false,
                message: "OTP has expired. Please click Resend OTP."
            });
        }

        if (record.otp !== cleanOtp) {
            return res.status(400).json({
                success: false,
                message: "Invalid OTP. Please check your email and try again."
            });
        }

        otpStore.delete(cleanEmail);

        await sendBrevoEmail({
            toEmail: process.env.OWNER_EMAIL,
            subject: `New Verified Feedback - ${cleanName}`,
            htmlContent: `
                <div style="font-family: Arial, sans-serif; line-height: 1.5;">
                    <h3>New Verified Quiz Feedback</h3>
                    <p><strong>Player ID:</strong> ${String(studentId || "Unknown")}</p>
                    <p><strong>Name:</strong> ${cleanName}</p>
                    <p><strong>Email:</strong> ${cleanEmail}</p>
                    <p><strong>Rating:</strong> ${String(rating || "Not Rated")}</p>
                    <p><strong>Suggestions:</strong> ${String(message || "No message")}</p>
                </div>
            `
        });

        return res.json({
            success: true,
            message: "OTP verified and feedback submitted!"
        });
    } catch (error) {
        console.error("Submit Feedback Error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to submit feedback right now."
        });
    }
});

// ===== FF / BGMI STYLE COMPETITIVE MATCHMAKING (SOLO 4+4, DUO 3+3, SQUAD 2+2) =====

// 1. Mode pramane opponent shodhva mate (1v1 / 2v2 / 4v4)
app.post("/find-match", (req, res) => {
    const {
        studentId,
        teamName,
        mode = "SOLO",
        songPool = [],
        posterPool = [],
        songCount,
        posterCount
    } = req.body || {};

    const cleanId = String(studentId || "").trim().toLowerCase();
    const cleanMode = ["SOLO", "DUO", "SQUAD"].includes(String(mode).toUpperCase())
        ? String(mode).toUpperCase()
        : "SOLO";

    const finalSongCount = Number(songCount) || MODE_DEFAULTS[cleanMode].songs;
    const finalPosterCount = Number(posterCount) || MODE_DEFAULTS[cleanMode].posters;

    if (!cleanId) {
        return res.json({ success: false, message: "Player ID missing" });
    }

    // Jo aa player/team already active match ma hoy to e j match moklo
    if (playerMatchMap[cleanId]) {
        const existingMatch = activeMatches[playerMatchMap[cleanId]];
        if (existingMatch) {
            const mySide = existingMatch.team1.studentId === cleanId
                ? existingMatch.team1
                : existingMatch.team2;

            if (!mySide.finished) {
                return res.json({ success: true, matched: true, match: existingMatch });
            } else {
                delete playerMatchMap[cleanId];
            }
        }
    }

    let waiting = waitingQueue[cleanMode];

    // 15 second thi vadhu samay inactive hoy (tab bandh karyu hoy) to queue clear karo
    if (waiting && Date.now() - waiting.lastSeen > 15000) {
        waitingQueue[cleanMode] = null;
        waiting = null;
    }

    // Jo same mode ma koi opponent pehla thi wait kari rahyu hoy to battle start karo
    if (waiting && waiting.studentId !== cleanId) {
        const matchId = `${cleanMode}_${Date.now()}`;

        const finalSongPool = waiting.songPool.length ? waiting.songPool : songPool;
        const finalPosterPool = waiting.posterPool.length ? waiting.posterPool : posterPool;

        const match = {
            matchId,
            mode: cleanMode,
            songCount: finalSongCount,
            posterCount: finalPosterCount,
            songOrder: pickRandomFromPool(finalSongPool, finalSongCount, 27),
            posterOrder: pickRandomFromPool(finalPosterPool, finalPosterCount, 10),
            team1: {
                studentId: waiting.studentId,
                teamName: waiting.teamName,
                score: 0,
                finished: false
            },
            team2: {
                studentId: cleanId,
                teamName: teamName || `${cleanMode} Team 2`,
                score: 0,
                finished: false
            }
        };

        activeMatches[matchId] = match;
        playerMatchMap[waiting.studentId] = matchId;
        playerMatchMap[cleanId] = matchId;
        waitingQueue[cleanMode] = null;

        return res.json({ success: true, matched: true, match });
    }

    // Nahitar aa mode ni waiting lobby ma muko (dar poll par lastSeen refresh thase)
    waitingQueue[cleanMode] = {
        studentId: cleanId,
        teamName: teamName || `${cleanMode} Team 1`,
        songPool,
        posterPool,
        lastSeen: Date.now()
    };

    return res.json({
        success: true,
        matched: false,
        message: `Searching for ${cleanMode} opponent...`
    });
});

// 2. Matchmaking cancel karva mate
app.post("/cancel-match", (req, res) => {
    const { studentId, mode = "SOLO" } = req.body || {};
    const cleanId = String(studentId || "").trim().toLowerCase();
    const cleanMode = String(mode).toUpperCase();

    if (waitingQueue[cleanMode] && waitingQueue[cleanMode].studentId === cleanId) {
        waitingQueue[cleanMode] = null;
    }
    res.json({ success: true });
});

// 3. Live battle score sync karva mate
app.get("/match-status/:matchId", (req, res) => {
    const match = activeMatches[req.params.matchId];
    if (!match) {
        return res.json({ success: false, message: "Match not found" });
    }
    res.json({ success: true, match });
});

// 4. Score ane finished status update karva mate
app.post("/update-match-score", (req, res) => {
    const { matchId, studentId, score, finished } = req.body || {};
    const cleanId = String(studentId || "").trim().toLowerCase();
    const match = activeMatches[matchId];

    if (!match) {
        return res.json({ success: false, message: "Match not found" });
    }

    if (match.team1.studentId === cleanId) {
        match.team1.score = Number(score) || 0;
        if (finished) match.team1.finished = true;
    } else if (match.team2.studentId === cleanId) {
        match.team2.score = Number(score) || 0;
        if (finished) match.team2.finished = true;
    }

    res.json({ success: true, match });
});

// ===== 404 HANDLER =====
app.use((req, res) => {
    res.status(404).send("❌ Page Not Found");
});

app.listen(PORT, () => {
    console.log("=================================");
    console.log("✅ Server Successfully Started");
    console.log(`🌍 Local URL: http://localhost:${PORT}`);
    console.log("=================================");
});
