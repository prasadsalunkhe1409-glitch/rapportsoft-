const express = require("express");

const router = express.Router();

const auth = require("../middleware/authMiddleware");
const { authorizeRoles } = auth;

const { getProfile, getUsers } = require("../controllers/userController");

router.get("/profile", auth, getProfile);
router.get("/", auth, authorizeRoles("admin"), getUsers);

module.exports = router;