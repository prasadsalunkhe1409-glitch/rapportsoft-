const express = require("express");
const router = express.Router();

const authController = require("../controllers/authController");

router.post("/register", authController.register);
router.post("/bootstrap-admin", authController.bootstrapAdmin);
router.post("/login", authController.login);
router.post("/request-login-otp", authController.requestLoginOtp);
router.post("/verify-login-otp", authController.verifyLoginOtp);
router.post("/google", authController.googleLogin);
router.post("/forgot-password", authController.forgotPassword);
router.post("/reset-password", authController.resetPassword);

module.exports = router;