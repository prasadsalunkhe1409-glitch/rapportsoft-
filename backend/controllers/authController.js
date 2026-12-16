const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const ALLOWED_ROLES = ["admin", "manager", "employee", "viewer"];
const LOGIN_OTP_TTL_MS = 10 * 60 * 1000;
const LOGIN_OTP_RESEND_DELAY_MS = 60 * 1000;
const LOGIN_OTP_MAX_ATTEMPTS = 5;
const LOGIN_OTP_MESSAGE = "If an account exists for this email and role, a verification code has been sent.";

const createToken = (userId, role) => jwt.sign(
    { id: userId, role },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
);

const safeUser = (user) => ({
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role || "employee",
});

const hashLoginOtp = (userId, code) => crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(`${userId}:${code}`)
    .digest("hex");

// Register
exports.register = async (req, res) => {
    try {
        const { name, email, password, role } = req.body;

        if (!name || !email || !password || password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Name, email, and a password of at least 8 characters are required"
            });
        }

        if (!ALLOWED_ROLES.includes(role) || role === "admin") {
            return res.status(400).json({
                success: false,
                message: "Choose Employee, Manager, or Viewer. Administrator access must be assigned by an administrator."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const existingUser = await User.findOne({ email: normalizedEmail });

        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: "User already exists"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            role
        });

        res.status(201).json({
            success: true,
            message: "User Registered Successfully",
            user: safeUser(user)
        });

    } catch (error) {
        console.log(error);

        res.status(500).json({
            success: false,
            message: "Server Error"
        });
    }
};

// One-time bootstrap: use a private high-entropy key, then remove it from the server environment.
exports.bootstrapAdmin = async (req, res) => {
    try {
        const configuredKey = process.env.ADMIN_BOOTSTRAP_KEY;
        const { name, email, password, setupKey } = req.body;
        if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !email.trim() || typeof password !== "string" || password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Name, email, and a password of at least 8 characters are required"
            });
        }
        if (!configuredKey || configuredKey.length < 32) {
            return res.status(503).json({ success: false, message: "Admin bootstrap is not configured" });
        }

        const providedKey = typeof setupKey === "string" ? setupKey : "";
        const keyMatches = providedKey.length === configuredKey.length &&
            crypto.timingSafeEqual(Buffer.from(providedKey), Buffer.from(configuredKey));
        if (!keyMatches) {
            return res.status(401).json({ success: false, message: "Invalid setup key" });
        }

        if (await User.exists({ role: "admin" })) {
            return res.status(409).json({ success: false, message: "An administrator is already configured" });
        }

        const normalizedEmail = email.trim().toLowerCase();
        if (await User.exists({ email: normalizedEmail })) {
            return res.status(409).json({ success: false, message: "An account with this email already exists" });
        }

        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            password: await bcrypt.hash(password, 10),
            role: "admin",
        });

        res.status(201).json({ success: true, message: "First administrator account created", user: safeUser(user) });
    } catch (error) {
        console.error("Admin bootstrap error:", error);
        res.status(500).json({ success: false, message: "Unable to configure the first administrator" });
    }
};

// Login
exports.login = async (req, res) => {
    try {

        const { email, password, role } = req.body;

        if (!ALLOWED_ROLES.includes(role)) {
            return res.status(400).json({
                success: false,
                message: "Select a valid company role to sign in"
            });
        }

        const user = await User.findOne({ email: email?.trim().toLowerCase() });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid Password"
            });
        }

        const userRole = user.role || "employee";
        if (userRole !== role) {
            return res.status(403).json({
                success: false,
                message: `This account is not authorized for the ${role} role`
            });
        }

        const token = createToken(user._id, userRole);

        res.json({
            success: true,
            token,
            user: safeUser(user)
        });

    } catch (error) {
        console.log(error);

        res.status(500).json({
            success: false,
            message: "Server Error"
        });
    }
};

exports.requestLoginOtp = async (req, res) => {
    try {
        const { email, role } = req.body;
        if (typeof email !== "string" || !email.trim() || !ALLOWED_ROLES.includes(role)) {
            return res.status(400).json({ success: false, message: "Enter a valid email address and company role" });
        }

        const user = await User.findOne({ email: email.trim().toLowerCase() });
        if (!user || (user.role || "employee") !== role) {
            return res.json({ success: true, message: LOGIN_OTP_MESSAGE });
        }

        const now = new Date();
        if (user.loginOtpRequestedAt && now - user.loginOtpRequestedAt < LOGIN_OTP_RESEND_DELAY_MS) {
            return res.json({ success: true, message: LOGIN_OTP_MESSAGE });
        }

        const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
        const localCodeEnabled = process.env.NODE_ENV !== "production" && process.env.OTP_DEV_MODE !== "false";
        if (!smtpConfigured && !localCodeEnabled) {
            return res.status(503).json({
                success: false,
                message: "Email delivery is not configured. Configure SMTP on the backend, or enable OTP_DEV_MODE for local testing.",
            });
        }

        const code = crypto.randomInt(100000, 1000000).toString();
        user.loginOtpHash = hashLoginOtp(user._id, code);
        user.loginOtpExpiresAt = new Date(now.getTime() + LOGIN_OTP_TTL_MS);
        user.loginOtpRequestedAt = now;
        user.loginOtpAttempts = 0;
        await user.save();

        if (!smtpConfigured) {
            return res.json({
                success: true,
                message: "For local development, enter the one-time code shown here. It expires in 10 minutes.",
                developmentOtp: code,
            });
        }

        const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === "true",
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        });

        try {
            await transporter.sendMail({
                from: process.env.SMTP_FROM || process.env.SMTP_USER,
                to: user.email,
                subject: "Your RapportSoft sign-in code",
                text: `Your RapportSoft sign-in code is ${code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`,
                html: `<p>Your RapportSoft sign-in code is:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${code}</p><p>It expires in 10 minutes. If you did not request it, you can ignore this email.</p>`,
            });
        } catch (mailError) {
            user.loginOtpHash = undefined;
            user.loginOtpExpiresAt = undefined;
            user.loginOtpRequestedAt = undefined;
            await user.save();
            throw mailError;
        }

        return res.json({ success: true, message: LOGIN_OTP_MESSAGE });
    } catch (error) {
        console.error("Login OTP request error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to send a sign-in code right now" });
    }
};

exports.verifyLoginOtp = async (req, res) => {
    try {
        const { email, role, code } = req.body;
        if (typeof email !== "string" || !email.trim() || !ALLOWED_ROLES.includes(role) ||
            typeof code !== "string" || !/^\d{6}$/.test(code)) {
            return res.status(400).json({ success: false, message: "Enter your email, company role, and 6-digit code" });
        }

        const user = await User.findOne({ email: email.trim().toLowerCase() });
        const invalidCodeMessage = "The code is invalid or expired. Request a new code and try again.";
        if (!user || (user.role || "employee") !== role || !user.loginOtpHash ||
            !user.loginOtpExpiresAt || user.loginOtpExpiresAt <= new Date()) {
            return res.status(401).json({ success: false, message: invalidCodeMessage });
        }

        if (user.loginOtpAttempts >= LOGIN_OTP_MAX_ATTEMPTS) {
            user.loginOtpHash = undefined;
            user.loginOtpExpiresAt = undefined;
            user.loginOtpRequestedAt = undefined;
            user.loginOtpAttempts = 0;
            await user.save();
            return res.status(401).json({ success: false, message: invalidCodeMessage });
        }

        user.loginOtpAttempts += 1;
        const expectedHash = Buffer.from(user.loginOtpHash, "hex");
        const suppliedHash = Buffer.from(hashLoginOtp(user._id, code), "hex");
        const isMatch = expectedHash.length === suppliedHash.length && crypto.timingSafeEqual(expectedHash, suppliedHash);
        if (!isMatch) {
            if (user.loginOtpAttempts >= LOGIN_OTP_MAX_ATTEMPTS) {
                user.loginOtpHash = undefined;
                user.loginOtpExpiresAt = undefined;
                user.loginOtpRequestedAt = undefined;
                user.loginOtpAttempts = 0;
            }
            await user.save();
            return res.status(401).json({ success: false, message: invalidCodeMessage });
        }

        user.loginOtpHash = undefined;
        user.loginOtpExpiresAt = undefined;
        user.loginOtpRequestedAt = undefined;
        user.loginOtpAttempts = 0;
        await user.save();

        return res.json({
            success: true,
            token: createToken(user._id, user.role || "employee"),
            user: safeUser(user),
        });
    } catch (error) {
        console.error("Login OTP verification error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to verify the sign-in code right now" });
    }
};

// Validate the token's issuing client and identity against Google's OAuth endpoints.
exports.googleLogin = async (req, res) => {
    try {
        if (!process.env.GOOGLE_CLIENT_ID) {
            return res.status(503).json({ success: false, message: "Google sign-in is not configured" });
        }

        const { accessToken, role } = req.body;
        if (!ALLOWED_ROLES.includes(role)) {
            return res.status(400).json({ success: false, message: "Select a valid company role to sign in" });
        }
        if (!accessToken) {
            return res.status(400).json({ success: false, message: "Google access token is required" });
        }

        const tokenResponse = await fetch(
            `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
        );
        if (!tokenResponse.ok) {
            return res.status(401).json({ success: false, message: "Google token is invalid or expired" });
        }
        const tokenInfo = await tokenResponse.json();
        if (tokenInfo.issued_to !== process.env.GOOGLE_CLIENT_ID) {
            return res.status(401).json({ success: false, message: "Google token was issued to a different application" });
        }

        const response = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!response.ok) {
            return res.status(401).json({ success: false, message: "Google token is invalid or expired" });
        }

        const googleUser = await response.json();
        if (!googleUser.email || !googleUser.email_verified) {
            return res.status(401).json({ success: false, message: "A verified Google email is required" });
        }

        let user = await User.findOne({
            $or: [{ googleId: googleUser.sub }, { email: googleUser.email.toLowerCase() }],
        });

        if (!user) {
            if (role !== "employee") {
                return res.status(403).json({
                    success: false,
                    message: "New Google accounts can only be created with the employee role. Ask an administrator to assign another role."
                });
            }
            const randomPassword = crypto.randomBytes(32).toString("hex");
            user = await User.create({
                name: googleUser.name || googleUser.email.split("@")[0],
                email: googleUser.email.toLowerCase(),
                password: await bcrypt.hash(randomPassword, 10),
                googleId: googleUser.sub,
                role: "employee",
            });
        } else if (!user.googleId) {
            user.googleId = googleUser.sub;
            await user.save();
        }

        const userRole = user.role || "employee";
        if (userRole !== role) {
            return res.status(403).json({
                success: false,
                message: `This account is not authorized for the ${role} role`
            });
        }

        res.json({ success: true, token: createToken(user._id, userRole), user: safeUser(user) });
    } catch (error) {
        console.error("Google sign-in error:", error);
        res.status(500).json({ success: false, message: "Google sign-in failed" });
    }
};

exports.forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).json({ success: false, message: "Email is required" });

        const user = await User.findOne({ email: email.trim().toLowerCase() });
        const genericMessage = "If an account exists for that email, a reset link has been sent.";
        if (!user) return res.json({ success: true, message: genericMessage });

        if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
            if (process.env.NODE_ENV !== "production" && process.env.DEV_RESET_LINK !== "false") {
                const resetToken = crypto.randomBytes(32).toString("hex");
                user.passwordResetToken = crypto.createHash("sha256").update(resetToken).digest("hex");
                user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
                await user.save();

                const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
                return res.json({
                    success: true,
                    message: "Mail is not configured. For local testing, use this one-time reset link (valid for 30 minutes):",
                    resetUrl: `${frontendUrl}/?resetToken=${resetToken}`,
                });
            }

            return res.status(503).json({ success: false, message: "Password reset email is not configured on the server" });
        }

        const resetToken = crypto.randomBytes(32).toString("hex");
        user.passwordResetToken = crypto.createHash("sha256").update(resetToken).digest("hex");
        user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
        await user.save();

        const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
        const resetUrl = `${frontendUrl}/?resetToken=${resetToken}`;
        const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === "true",
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        });

        await transporter.sendMail({
            from: process.env.SMTP_FROM || process.env.SMTP_USER,
            to: user.email,
            subject: "Reset your RapportSoft password",
            text: `Use this link within 30 minutes to reset your password: ${resetUrl}`,
            html: `<p>Use this link within 30 minutes to reset your password:</p><p><a href="${resetUrl}">Reset password</a></p>`,
        });

        res.json({ success: true, message: genericMessage });
    } catch (error) {
        console.error("Password reset request error:", error);
        res.status(500).json({ success: false, message: "Unable to send a password reset email right now" });
    }
};

exports.resetPassword = async (req, res) => {
    try {
        const { token, password } = req.body;
        if (!token || !password || password.length < 8) {
            return res.status(400).json({ success: false, message: "A valid reset link and password of at least 8 characters are required" });
        }

        const hashedToken = crypto.createHash("sha256").update(token).digest("hex");
        const user = await User.findOne({
            passwordResetToken: hashedToken,
            passwordResetExpires: { $gt: new Date() },
        });
        if (!user) {
            return res.status(400).json({ success: false, message: "This password reset link is invalid or expired" });
        }

        user.password = await bcrypt.hash(password, 10);
        user.passwordResetToken = undefined;
        user.passwordResetExpires = undefined;
        await user.save();

        res.json({ success: true, message: "Password updated successfully. You can now sign in." });
    } catch (error) {
        console.error("Password reset error:", error);
        res.status(500).json({ success: false, message: "Unable to reset your password right now" });
    }
};