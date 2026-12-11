const express = require("express");
const bodyParser = require("body-parser");
const path = require("path");
const session = require("express-session");

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;


const ADMIN_PASSWORD = "PRINCE1558";




app.use(bodyParser.json());

app.use(
    express.urlencoded({
        extended: true
    })
);

app.use(
    session({
        secret:
            process.env.SESSION_SECRET ||
            "change-this-session-secret-please",

        resave: false,

        saveUninitialized: false,

        cookie: {
            httpOnly: true,

            
            secure: true,

            maxAge: 1000 * 60 * 60 * 4
        }
    })
);




app.use(express.static(__dirname));

app.use(
    "/songs",
    express.static(
        path.join(__dirname, "songs")
    )
);




let users = [];






app.get("/", (req, res) => {

    res.redirect("/register.html");

});




app.post("/register", (req, res) => {

   const {
        name,
        role,
        studentId,
        collegeName,
        mobile,
        email
    } = req.body;


    if (
        !name ||
        !studentId ||
        !mobile ||
        !email
    ) {

        return res.json({

            success: false,

            message:
                "All fields are required."

        });

    }


    const alreadyExists =
        users.some(
            user =>
                String(user.studentId)
                    .trim()
                    .toLowerCase()
                ===
                String(studentId)
                    .trim()
                    .toLowerCase()
        );


    if (alreadyExists) {

        return res.json({

            success: false,

            message:
                "This Student ID is already registered."

        });

    }


    

const participant = {
        name: String(name).trim(),
        role: role ? String(role).trim() : "student",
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

        message:
            "Registered Successfully",

        studentId:
            participant.studentId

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

app.post("/quiz-join", (req, res) => {

    const {
        studentId
    } = req.body;


   

    if (!studentId) {

        return res.json({

            success: false,

            message:
                "Student ID is required."

        });

    }


  

    const userIndex =
        users.findIndex(
            user =>
                String(user.studentId)
                    .trim()
                    .toLowerCase()
                ===
                String(studentId)
                    .trim()
                    .toLowerCase()
        );


   

    if (userIndex === -1) {

        return res.status(404).json({

            success: false,

            message:
                "Student is not registered."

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

    

    users[userIndex].quizJoined =
        true;

    users[userIndex].quizStatus =
        "Playing";


  

    res.json({

        success: true,

        message:
            "Quiz Joined Successfully",

        participant: {

            name:
                users[userIndex].name,

            studentId:
                users[userIndex].studentId,

            quizJoined:
                users[userIndex].quizJoined,

            quizStatus:
                users[userIndex].quizStatus

        }

    });

});




app.post("/admin-login", (req, res) => {

    const {
        password
    } = req.body;


    if (
        password !==
        ADMIN_PASSWORD
    ) {

        return res.json({

            success: false,

            message:
                "Wrong Password"

        });

    }


    req.session.isAdmin = true;


    res.json({

        success: true,

        message:
            "Admin Login Successful"

    });

});




function requireAdmin(
    req,
    res,
    next
) {

    if (
        req.session &&
        req.session.isAdmin === true
    ) {

        next();

    } else {

        res.status(401).json({

            success: false,

            message:
                "Admin Login Required"

        });

    }

}



app.post("/save-score", (req, res) => {

    const {
        studentId,
        score,
        age
    } = req.body;


   

    if (
        !studentId ||
        score === undefined ||
        score === null
    ) {

        return res.json({

            success: false,

            message:
                "Invalid score data"

        });

    }


    

    const userIndex =
        users.findIndex(
            user =>
                String(user.studentId)
                    .trim()
                ===
                String(studentId)
                    .trim()
        );


    if (userIndex === -1) {

        return res.json({

            success: false,

            message:
                "Participant is not registered."

        });

    }


   

    users[userIndex].quizCompleted =
        true;


    users[userIndex].score =
        Number(score);


    

    users[userIndex].quizStatus =
        "Completed";



    if (
        age !== undefined &&
        age !== null &&
        age !== ""
    ) {

        users[userIndex].age =
            Number(age);

    }


    

    res.json({

        success: true,

        message:
            "Score Saved Successfully",

        participant: {

            name:
                users[userIndex].name,

            studentId:
                users[userIndex].studentId,

            score:
                users[userIndex].score,

            quizJoined:
                users[userIndex].quizJoined,

            quizStatus:
                users[userIndex].quizStatus,

            quizCompleted:
                users[userIndex].quizCompleted

        }

    });

});




app.get("/leaderboard", (req, res) => {

    const publicLeaderboard =

        users
            .filter(
                user =>
                    user.quizCompleted === true
                    &&
                    user.score !== null
            )

            .sort(
                (a, b) =>
                    Number(b.score)
                    -
                    Number(a.score)
            )

            .map(
                user => ({

                    name:
                        user.name,

                    score:
                        user.score

                })
            );


    res.json(
        publicLeaderboard
    );

});




app.get("/verify-student/:studentId", requireAdmin, (req, res) => {

    const studentId =
        String(req.params.studentId).trim();

    const user =
        users.find(user =>
            String(user.studentId).trim().toLowerCase()
            ===
            studentId.toLowerCase()
        );

    if(!user){

        return res.json({
            success:false,
            message:"Student Not Found"
        });

    }

    res.json({

        success:true,

        participant:{

            name:user.name,

            studentId:user.studentId,

            mobile:user.mobile,

            email:user.email,

            registration:user.registration,

            quizJoined:user.quizJoined,

            quizStatus:user.quizStatus,

            quizCompleted:user.quizCompleted,

            score:user.score

        }

    });

});

app.get(
    "/admin-participants",
    requireAdmin,
    (req, res) => {

        const adminData =

            [...users].sort(
                (a, b) => {

                    /*
                       Completed students first
                    */

                    if (
                        a.quizCompleted
                        !==
                        b.quizCompleted
                    ) {

                        return a.quizCompleted
                            ? -1
                            : 1;

                    }


                    /*
                       Then highest score
                    */

                    return (
                        Number(b.score || 0)
                        -
                        Number(a.score || 0)
                    );

                }
            );


        
        const numberedData =
            adminData.map(
                (user, index) => ({

                    number:
                        index + 1,

                    ...user

                })
            );


        res.json(
            numberedData
        );

    }
);




app.post(
    "/delete-participant",
    requireAdmin,
    (req, res) => {

        const {
            studentId
        } = req.body;


        const index =
            users.findIndex(
                user =>
                    String(user.studentId)
                    ===
                    String(studentId)
            );


        if (index === -1) {

            return res.json({

                success: false,

                message:
                    "Participant Not Found"

            });

        }


        const removed =
            users.splice(
                index,
                1
            );


        res.json({

            success: true,

            message:
                "Participant Removed",

            removed:
                removed[0]

        });

    }
);



app.post(
    "/clear-leaderboard",
    requireAdmin,
    (req, res) => {

        users = [];


        res.json({

            success: true,

            message:
                "All Participants Cleared"

        });

    }
);




app.post(
    "/admin-logout",
    requireAdmin,
    (req, res) => {

        req.session.destroy(
            err => {

                if (err) {

                    return res.status(500)
                        .json({

                            success: false

                        });

                }


                res.json({

                    success: true

                });

            }
        );

    }
);

app.post("/grant-all-access", requireAdmin, (req, res) => {
    users.forEach(user => {
        user.quizCompleted = false;
        user.quizJoined = false;
        user.quizStatus = "Not Joined";
    });

    console.log("ACCESS GRANTED TO ALL USERS");

    res.json({
        success: true,
        message: "Access granted to all users."
    });
});


app.post("/grant-single-access", requireAdmin, (req, res) => {
    const { studentId } = req.body;

    if (!studentId) {
        return res.json({
            success: false,
            message: "Student ID is required."
        });
    }

    const user = users.find(
        u => String(u.studentId).trim().toLowerCase() === String(studentId).trim().toLowerCase()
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

    console.log("ACCESS GRANTED:", studentId);

    res.json({
        success: true,
        message: "Access granted successfully."
    });
});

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

app.use(
    (req, res) => {

        res.status(404).send(
            "❌ Page Not Found"
        );

    }
);

app.listen(
    PORT,
    () => {

        console.log(
            "================================="
        );

        console.log(
            "✅ Server Successfully Started"
        );

        console.log(
            `🌍 Click Here: http://localhost:${PORT}`
        );

        console.log(
            "🔐 Admin Password:",
            ADMIN_PASSWORD
        );

        console.log(
            "================================="
        );

    }
);
